// Decides whether the best search result is shown as the card.
//
// Real phone photos score worse than the simulation: in the first 10 real
// scans every right answer landed between 45 and 61, above the old flat
// cutoff of 40. What separated right from wrong was the gap to the next
// *different* card: right answers were 20+ points clear of it, wrong ones
// were within 6. So a match is accepted when it is very close (40 or less,
// as the simulation supports), or reasonably close and clearly ahead.

import { baseName } from './printings';
import { MAX_SEARCH_DISTANCE, type Match } from './search';

/** Always accept at or below this distance (the simulation's cutoff). */
export const SURE_DISTANCE = MAX_SEARCH_DISTANCE;
/** Never accept above this distance. */
export const MAX_ACCEPT_DISTANCE = 70;
/** Between the two, the best card must beat the next different card by this many points. */
export const MIN_GAP = 15;

export interface Decision {
  accepted: boolean;
  /** Points between the best match and the next match that is a different card (not another printing). */
  gap: number;
}

export function decide(closest: readonly Match[]): Decision {
  const [best] = closest;
  if (!best) return { accepted: false, gap: 0 };
  const name = baseName(best.card.name);
  const rival = closest.find((m) => m !== best && (m.card.game !== best.card.game || baseName(m.card.name) !== name));
  const gap = rival ? rival.distance - best.distance : Infinity;
  const accepted = best.distance <= SURE_DISTANCE || (best.distance <= MAX_ACCEPT_DISTANCE && gap >= MIN_GAP);
  return { accepted, gap };
}
