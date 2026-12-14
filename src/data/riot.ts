// Riot's official Riftbound content (riftbound-content-v1), joined onto the
// TCGplayer card list. Pure functions only, so they run in the index builder
// and in tests.
//
// Riot's Riftbound policy allows only card art and text that come from the
// Riot API in apps, so when a card has Riot data the app shows Riot's art and
// official name. TCGplayer still supplies the prices.

import type { CardRecord } from './types';

export interface RiotCardArt {
  artist?: string;
  fullURL?: string;
  thumbnailURL?: string;
}

export interface RiotCard {
  id?: string;
  name?: string;
  set?: string;
  rarity?: string;
  collectorNumber?: number;
  art?: RiotCardArt;
}

export interface RiotSet {
  id?: string;
  name?: string;
  cards?: RiotCard[];
}

export interface RiotContent {
  game?: string;
  lastUpdated?: string;
  version?: string;
  sets?: RiotSet[];
}

export const RIOT_CONTENT_PATH = '/riftbound/content/v1/contents?locale=en';
export const RIOT_HOST = 'https://americas.api.riotgames.com';

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Leading number of a TCGplayer collector number: "070/298" -> 70,
 * "233*\/219" -> 233. Null for codes without a leading number.
 */
export function collectorNumber(number: string | null): number | null {
  const m = number?.match(/^\s*0*(\d+)/);
  return m ? Number(m[1]) : null;
}

/** True when the TCGplayer number marks a variant (e.g. "233*", "070a") rather than the base printing. */
export function isVariantNumber(number: string | null): boolean {
  return !!number && /^\s*\d+[^\d/\s]/.test(number);
}

/**
 * Adds Riot's official name and art to Riftbound cards, matched by set name
 * and collector number. Variant printings (Signature "233*", alternate "070a")
 * get the official name but keep their own art, since Riot's art for that
 * number is the base printing's. Returns how many cards were matched.
 */
export function attachRiotContent(cards: CardRecord[], content: RiotContent): number {
  const byKey = new Map<string, RiotCard>();
  for (const set of content.sets ?? []) {
    for (const card of set.cards ?? []) {
      if (!set.name || card.collectorNumber == null) continue;
      byKey.set(`${normalize(set.name)}#${card.collectorNumber}`, card);
    }
  }
  let matched = 0;
  for (const card of cards) {
    if (card.game !== 'riftbound') continue;
    const n = collectorNumber(card.number);
    if (n == null) continue;
    const riot = byKey.get(`${normalize(card.set)}#${n}`);
    if (!riot) continue;
    matched++;
    if (riot.name) card.officialName = riot.name;
    if (!isVariantNumber(card.number) && (riot.art?.fullURL || riot.art?.thumbnailURL)) {
      card.artUrl = riot.art.fullURL || riot.art.thumbnailURL;
      card.artist = riot.art.artist;
    }
  }
  return matched;
}
