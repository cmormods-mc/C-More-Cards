// Printings of the same card (regular, Signature, Overnumbered, Metal, Starter
// and so on) often share their art, so the image search can't tell them
// apart, but their prices can differ a lot. When printings of the best match
// score about as well as it does, the reveal screen asks which one it is.

import type { Match } from './search';

/** How much worse (in hash bits) another printing may score and still be offered. */
export const PRINTING_MARGIN = 12;

const TAG = /\s*\(([^()]*)\)\s*$/;

/** "Ivern, Green Father (Signature)" -> "Ivern, Green Father". Strips every trailing tag. */
export function baseName(name: string): string {
  let base = name.trim();
  while (TAG.test(base)) base = base.replace(TAG, '').trim();
  return base.replace(/\s*,\s*/g, ', ').toLowerCase();
}

/** The printing tags of a card name, e.g. "Metal · Best Of", or "Regular" when there are none. */
export function printingLabel(name: string): string {
  const tags: string[] = [];
  let rest = name.trim();
  let m: RegExpMatchArray | null;
  while ((m = rest.match(TAG))) {
    tags.unshift(m[1].trim());
    rest = rest.slice(0, m.index).trim();
  }
  return tags.length ? tags.join(' · ') : 'Regular';
}

/**
 * The best match plus every other printing of the same card that scored
 * within PRINTING_MARGIN of it. Returns just the best match when there are
 * no close printings.
 */
export function closePrintings(matches: readonly Match[], margin = PRINTING_MARGIN): Match[] {
  const [best] = matches;
  if (!best) return [];
  const name = baseName(best.card.name);
  const seen = new Set<number>([best.card.id]);
  const others = matches.filter((m) => {
    if (seen.has(m.card.id)) return false;
    seen.add(m.card.id);
    return m.card.game === best.card.game && baseName(m.card.name) === name && m.distance - best.distance <= margin;
  });
  return [best, ...others];
}

/**
 * Name to show for a card: the publisher's official name when the index has
 * it, keeping TCGplayer's printing tags, e.g. "Ivern, Green Father (Signature)".
 */
export function displayName(card: { name: string; officialName?: string }): string {
  if (!card.officialName) return card.name;
  const label = printingLabel(card.name);
  return label === 'Regular' ? card.officialName : `${card.officialName} (${label.replace(/ · /g, ') (')})`;
}
