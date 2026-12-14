// Nightly index builder.
//
// Pulls today's catalog and prices from tcgcsv.com for each game, hashes every
// card image (reusing a cache so only new cards are downloaded), and writes
// one JSON file per game to dist/index/. The GitHub Actions workflow publishes
// that folder; the app downloads it at most once a day.
//
// Usage:
//   npx tsx scripts/build-index.ts                 # all games
//   npx tsx scripts/build-index.ts --game pokemon  # one game
//   npx tsx scripts/build-index.ts --max-groups 2  # quick test run
//
// tcgcsv.com rules followed here: custom User-Agent, ~100 ms between
// requests, skip the sync when last-updated.txt hasn't changed.

import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { dhashFromGray, SAMPLE_H, SAMPLE_W } from '../src/recognition/dhash';
import {
  findCategoryId,
  toCardRecords,
  type TcgcsvCategory,
  type TcgcsvGroup,
  type TcgcsvPrice,
  type TcgcsvProduct,
  type TcgcsvResponse,
} from '../src/data/tcgcsv';
import { GAMES, bestPrice, type CardRecord, type GameIndex } from '../src/data/types';
import { dayNumber, recordPrices, trendFor, type PriceHistory } from '../src/data/history';
import { attachRiotContent, RIOT_CONTENT_PATH, RIOT_HOST, type RiotContent } from '../src/data/riot';
import { borrowPrintingHashes, imageCandidates, recentlyMissed, type ImageMisses, type ImageSource } from '../src/data/images';

const BASE = 'https://tcgcsv.com';
const USER_AGENT = 'QuickdrawIndexBuilder/0.1.0 (+https://github.com/cmormods-mc/Quickdraw)';
const OUT_DIR = path.resolve('dist/index');
const CACHE_FILE = path.resolve('.cache/hash-cache.json');
const HISTORY_FILE = path.resolve('.cache/price-history.json');
const MISSES_FILE = path.resolve('.cache/image-misses.json');
const REQUEST_GAP_MS = 110;

type HashCache = Record<string, string>; // `${productId}:${imageUrl}` -> hash

const args = process.argv.slice(2);
const argValue = (flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const onlyGame = argValue('--game');
const maxGroups = Number(argValue('--max-groups') ?? Infinity);
const force = args.includes('--force');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let requestCount = 0;

async function get(url: string): Promise<Response> {
  await sleep(REQUEST_GAP_MS);
  requestCount++;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res;
}

async function getResults<T>(url: string): Promise<T[]> {
  const body = (await (await get(url)).json()) as TcgcsvResponse<T>;
  if (!body.success) throw new Error(`tcgcsv error for ${url}: ${body.errors.join('; ')}`);
  return body.results;
}

// Card images come from TCGplayer's image CDN, not from tcgcsv.com, so they
// skip the tcgcsv pacing and run a few at a time instead.
const IMAGE_CONCURRENCY = 6;

class RefusedError extends Error {}

async function hashImage(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (res.status === 403 || res.status === 404) throw new RefusedError(`${res.status} ${res.statusText} for ${url}`);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const { data, info } = await sharp(buffer)
    .resize(SAMPLE_W, SAMPLE_H, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return dhashFromGray(new Uint8Array(data), info.width, info.height);
}

/**
 * Riot's official Riftbound content. Needs RIOT_API_KEY (a GitHub Actions
 * secret). Returns null, and the index is built without it, when the key is
 * missing, expired or not approved for Riftbound.
 */
async function fetchRiotContent(): Promise<RiotContent | null> {
  const key = process.env.RIOT_API_KEY;
  if (!key) {
    console.log('RIOT_API_KEY not set; building Riftbound without official Riot content.');
    return null;
  }
  try {
    const res = await fetch(`${RIOT_HOST}${RIOT_CONTENT_PATH}`, { headers: { 'X-Riot-Token': key, 'User-Agent': USER_AGENT } });
    if (!res.ok) {
      const hint = res.status === 401 || res.status === 403 ? ' (key expired, revoked or not approved for Riftbound)' : '';
      console.warn(`Riot content request failed: ${res.status} ${res.statusText}${hint}. Continuing without it.`);
      return null;
    }
    const content = (await res.json()) as RiotContent;
    const count = (content.sets ?? []).reduce((n, s) => n + (s.cards?.length ?? 0), 0);
    console.log(`Riot content ${content.version ?? ''} (${content.lastUpdated ?? 'unknown date'}): ${content.sets?.length ?? 0} sets, ${count} cards.`);
    return content;
  } catch (error) {
    console.warn(`Riot content request failed: ${(error as Error).message}. Continuing without it.`);
    return null;
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(path.dirname(CACHE_FILE), { recursive: true });

  const sourceUpdatedAt = (await (await get(`${BASE}/last-updated.txt`)).text()).trim();
  const stampFile = path.join(OUT_DIR, 'last-updated.txt');
  if (!force && existsSync(stampFile) && (await readFile(stampFile, 'utf8')).trim() === sourceUpdatedAt) {
    console.log(`tcgcsv unchanged since ${sourceUpdatedAt}; nothing to do.`);
    return;
  }

  const cache: HashCache = existsSync(CACHE_FILE) ? JSON.parse(await readFile(CACHE_FILE, 'utf8')) : {};
  const history: PriceHistory = existsSync(HISTORY_FILE) ? JSON.parse(await readFile(HISTORY_FILE, 'utf8')) : {};
  const misses: ImageMisses = existsSync(MISSES_FILE) ? JSON.parse(await readFile(MISSES_FILE, 'utf8')) : {};
  const today = dayNumber(sourceUpdatedAt) || dayNumber(new Date().toISOString());
  const categories = await getResults<TcgcsvCategory>(`${BASE}/tcgplayer/categories`);
  type GameStats = {
    cards: number;
    matchable: number;
    priced: number;
    officialArt: number;
    /** Where each matchable card's fingerprint came from. */
    hashSources: Record<ImageSource | 'other-printing', number>;
    sets: Record<string, number>;
  };
  const stats: Record<string, GameStats> = {};
  const failures: { game: string; id: number; name: string; set: string; reason: string }[] = [];

  for (const game of GAMES) {
    if (onlyGame && game.key !== onlyGame) continue;
    const categoryId = findCategoryId(categories, game.categoryName);
    if (categoryId == null) {
      console.warn(`No tcgcsv category found for ${game.label}; skipping.`);
      continue;
    }

    const groups = (await getResults<TcgcsvGroup>(`${BASE}/tcgplayer/${categoryId}/groups`)).slice(0, maxGroups);
    const cards: CardRecord[] = [];
    let hashed = 0;
    const riot = game.key === 'riftbound' ? await fetchRiotContent() : null;
    const lastErrors = new Map<number, string>();
    let riotMatched = 0;

    for (const group of groups) {
      const products = await getResults<TcgcsvProduct>(`${BASE}/tcgplayer/${categoryId}/${group.groupId}/products`);
      const prices = await getResults<TcgcsvPrice>(`${BASE}/tcgplayer/${categoryId}/${group.groupId}/prices`);
      const groupCards = toCardRecords(game.key, group, products, prices);
      if (riot) riotMatched += attachRiotContent(groupCards, riot);
      // Try TCGplayer's image, then its larger sizes, then the publisher's
      // art. Pictures a server refused are not asked for again for a week.
      const cachedHash = (c: CardRecord) => imageCandidates(c).map((x) => cache[`${c.id}:${x.url}`]).find(Boolean);
      const todo = groupCards.filter((c) => !cachedHash(c));
      for (let i = 0; i < todo.length; i += IMAGE_CONCURRENCY) {
        await Promise.all(
          todo.slice(i, i + IMAGE_CONCURRENCY).map(async (card) => {
            const errors: string[] = [];
            for (const { url } of imageCandidates(card)) {
              if (recentlyMissed(misses, url, today)) {
                errors.push(`refused within the last week: ${url}`);
                continue;
              }
              try {
                cache[`${card.id}:${url}`] = await hashImage(url);
                delete misses[url];
                hashed++;
                return;
              } catch (error) {
                if (error instanceof RefusedError) misses[url] = today;
                errors.push((error as Error).message);
              }
            }
            lastErrors.set(card.id, errors.join('; ') || 'no picture');
          }),
        );
      }
      for (const card of groupCards) {
        card.hash = cachedHash(card) ?? '';
        cards.push(card);
      }
      // Save progress as we go so a timed-out run still keeps its hashes.
      if (todo.length) {
        await writeFile(CACHE_FILE, JSON.stringify(cache));
        await writeFile(MISSES_FILE, JSON.stringify(misses));
      }
      console.log(`${game.label} · ${group.name}: ${cards.length} cards so far`);
    }

    // Cards still without a picture borrow another printing's fingerprint.
    const hashSources: GameStats['hashSources'] = { tcgplayer: 0, 'tcgplayer-large': 0, publisher: 0, 'other-printing': 0 };
    for (const card of cards) {
      const hit = imageCandidates(card).find((x) => cache[`${card.id}:${x.url}`]);
      if (hit) hashSources[hit.source]++;
    }
    hashSources['other-printing'] = borrowPrintingHashes(cards);
    for (const card of cards) {
      if (card.hash) continue;
      const reason = lastErrors.get(card.id) ?? 'no picture and no other printing to borrow from';
      failures.push({ game: game.key, id: card.id, name: card.name, set: card.set, reason });
      console.warn(`No fingerprint for ${card.name} (${card.id}): ${reason}`);
    }
    console.log(`${game.label} fingerprints: ${JSON.stringify(hashSources)}, ${cards.filter((c) => !c.hash).length} without.`);

    // Record today's best price per card, then attach 7- and 30-day changes.
    const todaysPrices = new Map<number, number>();
    for (const card of cards) {
      const price = bestPrice(card);
      if (price != null) todaysPrices.set(card.id, price);
    }
    recordPrices(history, today, todaysPrices);
    for (const card of cards) {
      const trend = trendFor(history[String(card.id)], today);
      if (trend.d7 != null || trend.d30 != null) card.trend = trend;
    }
    await writeFile(HISTORY_FILE, JSON.stringify(history));

    const index: GameIndex = { game: game.key, sourceUpdatedAt, builtAt: new Date().toISOString(), cards };
    await writeFile(path.join(OUT_DIR, `${game.key}.json`), JSON.stringify(index));
    await writeFile(CACHE_FILE, JSON.stringify(cache));
    await writeFile(MISSES_FILE, JSON.stringify(misses));
    console.log(`${game.label}: ${cards.length} cards, ${hashed} new images hashed.`);
    if (riot) console.log(`${game.label}: ${riotMatched} cards matched to Riot's official content.`);

    const bySet = new Map<string, number>();
    for (const card of cards) bySet.set(card.set, (bySet.get(card.set) ?? 0) + 1);
    stats[game.key] = {
      cards: cards.length,
      matchable: cards.filter((c) => c.hash).length,
      priced: cards.filter((c) => Object.keys(c.prices).length).length,
      officialArt: cards.filter((c) => c.artUrl).length,
      hashSources,
      sets: Object.fromEntries([...bySet].sort((a, b) => b[1] - a[1])),
    };
  }

  // A small summary next to the index files, and on the workflow run page.
  await writeFile(path.join(OUT_DIR, 'stats.json'), JSON.stringify({ sourceUpdatedAt, games: stats, unmatchable: failures }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = ['## Card index', '', '| Game | Cards | Matchable | With a price | Official art | Sets |', '| --- | --- | --- | --- | --- | --- |'];
    for (const [game, s] of Object.entries(stats)) {
      lines.push(`| ${game} | ${s.cards} | ${s.matchable} | ${s.priced} | ${s.officialArt} | ${Object.keys(s.sets).length} |`);
    }
    lines.push('', '### Where fingerprints came from', '', '| Game | TCGplayer 200px | TCGplayer larger size | Publisher art | Another printing | None |', '| --- | --- | --- | --- | --- | --- |');
    for (const [game, s] of Object.entries(stats)) {
      const h = s.hashSources;
      lines.push(`| ${game} | ${h.tcgplayer} | ${h['tcgplayer-large']} | ${h.publisher} | ${h['other-printing']} | ${s.cards - s.matchable} |`);
    }
    if (failures.length) {
      lines.push('', `### Still without a fingerprint (${failures.length})`, '', '| Game | Card | Set |', '| --- | --- | --- |');
      for (const f of failures.slice(0, 200)) lines.push(`| ${f.game} | ${f.name} | ${f.set} |`);
    }
    for (const [game, s] of Object.entries(stats)) {
      lines.push('', `### ${game} by set`, '', '| Set | Cards |', '| --- | --- |');
      for (const [set, n] of Object.entries(s.sets)) lines.push(`| ${set} | ${n} |`);
    }
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  }

  await writeFile(stampFile, sourceUpdatedAt + '\n');
  console.log(`Done with ${requestCount} requests.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
