// Where the nightly job looks for a card's picture, and what it does when it
// finds none.
//
// tcgcsv gives each product a 200px TCGplayer image. For some products
// (mostly promos and Signature printings) TCGplayer's image server answers
// 403 for that size, so the job also tries TCGplayer's larger sizes, then the
// publisher's official art. A card that still has no picture borrows the
// fingerprint of another printing of the same card, so a scan of it at least
// lands on the right card and the reveal asks which printing it is.

import { baseName } from '../recognition/printings';
import type { CardRecord } from './types';

export type ImageSource = 'tcgplayer' | 'tcgplayer-large' | 'publisher';

const TCGPLAYER_IMAGE = /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/(\d+)_[^/]*\.jpg$/;
const LARGER_SIZES = ['400w', 'in_1000x1000'];

/** Every picture worth trying for a card, best first, with where each comes from. */
export function imageCandidates(card: Pick<CardRecord, 'id' | 'imageUrl' | 'artUrl'>): { url: string; source: ImageSource }[] {
  const out: { url: string; source: ImageSource }[] = [];
  if (card.imageUrl) out.push({ url: card.imageUrl, source: 'tcgplayer' });
  const m = card.imageUrl?.match(TCGPLAYER_IMAGE);
  const productId = m ? m[1] : card.imageUrl ? null : String(card.id);
  if (productId) {
    for (const size of LARGER_SIZES) {
      out.push({ url: `https://tcgplayer-cdn.tcgplayer.com/product/${productId}_${size}.jpg`, source: 'tcgplayer-large' });
    }
  }
  if (card.artUrl) out.push({ url: card.artUrl, source: 'publisher' });
  const seen = new Set<string>();
  return out.filter((c) => !seen.has(c.url) && seen.add(c.url));
}

/** Days to wait before asking again for a picture the server refused. */
export const MISS_RETRY_DAYS = 7;

/** url -> day number it was last refused. */
export type ImageMisses = Record<string, number>;

export function recentlyMissed(misses: ImageMisses, url: string, today: number): boolean {
  const day = misses[url];
  return day != null && today - day < MISS_RETRY_DAYS;
}

/**
 * Gives each card that has no hash the hash of another printing of the same
 * card: one in the same set first (Signature and foil printings there usually
 * share the art), otherwise one from any set. Sets `hashFrom`. Returns how
 * many cards borrowed.
 */
export function borrowPrintingHashes(cards: CardRecord[]): number {
  const sameSet = new Map<string, CardRecord>();
  const anySet = new Map<string, CardRecord>();
  for (const card of cards) {
    if (!card.hash || card.hashFrom != null) continue;
    const name = `${card.game}|${baseName(card.name)}`;
    if (!sameSet.has(`${name}|${card.set}`)) sameSet.set(`${name}|${card.set}`, card);
    if (!anySet.has(name)) anySet.set(name, card);
  }
  let borrowed = 0;
  for (const card of cards) {
    if (card.hash) continue;
    const name = `${card.game}|${baseName(card.name)}`;
    const donor = sameSet.get(`${name}|${card.set}`) ?? anySet.get(name);
    if (!donor) continue;
    card.hash = donor.hash;
    card.hashFrom = donor.id;
    borrowed++;
  }
  return borrowed;
}
