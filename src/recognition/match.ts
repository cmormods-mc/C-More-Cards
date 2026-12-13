import type { CardRecord } from '../data/types';
import { HASH_BITS, hammingDistance } from './dhash';

export interface Match {
  card: CardRecord;
  distance: number;
  /** 0–1, how close the photo's hash is to this card's hash. */
  confidence: number;
}

/**
 * Distances above this are treated as "no match". Two unrelated card images
 * land near HASH_BITS / 2 (about 128 of 256 bits); photos of the same card
 * usually land well under 60. Tune with real photos.
 */
export const MAX_MATCH_DISTANCE = 72;

/** Returns the closest cards to a photo hash, best first. */
export function findMatches(photoHash: string, cards: readonly CardRecord[], limit = 4): Match[] {
  const scored: Match[] = [];
  for (const card of cards) {
    if (!card.hash) continue;
    const distance = hammingDistance(photoHash, card.hash);
    if (distance > MAX_MATCH_DISTANCE) continue;
    scored.push({ card, distance, confidence: 1 - distance / HASH_BITS });
  }
  scored.sort((a, b) => a.distance - b.distance);
  return scored.slice(0, limit);
}
