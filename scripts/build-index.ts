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

const BASE = 'https://tcgcsv.com';
const USER_AGENT = 'CardScannerIndexBuilder/0.1.0 (+https://github.com/)';
const OUT_DIR = path.resolve('dist/index');
const CACHE_FILE = path.resolve('.cache/hash-cache.json');
const HISTORY_FILE = path.resolve('.cache/price-history.json');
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

async function hashImage(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const { data, info } = await sharp(buffer)
    .resize(SAMPLE_W, SAMPLE_H, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return dhashFromGray(new Uint8Array(data), info.width, info.height);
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
  const today = dayNumber(sourceUpdatedAt) || dayNumber(new Date().toISOString());
  const categories = await getResults<TcgcsvCategory>(`${BASE}/tcgplayer/categories`);
  const stats: Record<string, { cards: number; matchable: number; priced: number; sets: Record<string, number> }> = {};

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

    for (const group of groups) {
      const products = await getResults<TcgcsvProduct>(`${BASE}/tcgplayer/${categoryId}/${group.groupId}/products`);
      const prices = await getResults<TcgcsvPrice>(`${BASE}/tcgplayer/${categoryId}/${group.groupId}/prices`);
      const groupCards = toCardRecords(game.key, group, products, prices);
      const todo = groupCards.filter((c) => c.imageUrl && !cache[`${c.id}:${c.imageUrl}`]);
      for (let i = 0; i < todo.length; i += IMAGE_CONCURRENCY) {
        await Promise.all(
          todo.slice(i, i + IMAGE_CONCURRENCY).map(async (card) => {
            try {
              cache[`${card.id}:${card.imageUrl}`] = await hashImage(card.imageUrl);
              hashed++;
            } catch (error) {
              console.warn(`Could not hash ${card.name} (${card.id}): ${(error as Error).message}`);
            }
          }),
        );
      }
      for (const card of groupCards) {
        card.hash = cache[`${card.id}:${card.imageUrl}`] ?? '';
        cards.push(card);
      }
      // Save progress as we go so a timed-out run still keeps its hashes.
      if (todo.length) await writeFile(CACHE_FILE, JSON.stringify(cache));
      console.log(`${game.label} · ${group.name}: ${cards.length} cards so far`);
    }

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
    console.log(`${game.label}: ${cards.length} cards, ${hashed} new images hashed.`);

    const bySet = new Map<string, number>();
    for (const card of cards) bySet.set(card.set, (bySet.get(card.set) ?? 0) + 1);
    stats[game.key] = {
      cards: cards.length,
      matchable: cards.filter((c) => c.hash).length,
      priced: cards.filter((c) => Object.keys(c.prices).length).length,
      sets: Object.fromEntries([...bySet].sort((a, b) => b[1] - a[1])),
    };
  }

  // A small summary next to the index files, and on the workflow run page.
  await writeFile(path.join(OUT_DIR, 'stats.json'), JSON.stringify({ sourceUpdatedAt, games: stats }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = ['## Card index', '', '| Game | Cards | Matchable (image hashed) | With a price | Sets |', '| --- | --- | --- | --- | --- |'];
    for (const [game, s] of Object.entries(stats)) {
      lines.push(`| ${game} | ${s.cards} | ${s.matchable} | ${s.priced} | ${Object.keys(s.sets).length} |`);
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
