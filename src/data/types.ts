export type GameKey = 'pokemon' | 'magic' | 'riftbound';

export interface GameConfig {
  key: GameKey;
  label: string;
  /** Category name on TCGplayer / tcgcsv.com, matched case-insensitively. */
  categoryName: string;
}

export const GAMES: readonly GameConfig[] = [
  { key: 'pokemon', label: 'Pokémon', categoryName: 'Pokemon' },
  { key: 'magic', label: 'Magic: The Gathering', categoryName: 'Magic' },
  { key: 'riftbound', label: 'Riftbound', categoryName: 'Riftbound' },
];

/** One printing of one card, as shipped in the nightly index. */
export interface CardRecord {
  /** TCGplayer product id. */
  id: number;
  game: GameKey;
  name: string;
  set: string;
  number: string | null;
  rarity: string | null;
  imageUrl: string;
  /** TCGplayer product page, used for "See live listings". */
  url: string;
  /** 256-bit dHash, 64 hex characters. Empty when the image could not be hashed. */
  hash: string;
  /** Market price in USD by printing variant, e.g. { Normal: 0.45, Holofoil: 12.8 }. */
  prices: Record<string, number>;
  /** Official art from the game publisher's API (Riftbound: Riot), shown instead of `imageUrl` when present. */
  artUrl?: string;
  artist?: string;
  /** Official card name from the publisher's API, when it differs from TCGplayer's listing name. */
  officialName?: string;
  /**
   * Set when this card had no image of its own and `hash` was copied from
   * another printing of the same card (that card's id). Such cards score the
   * same as the printing they borrowed from, so the reveal asks which it is.
   */
  hashFrom?: number;
  /** Percent change of the best price over 7 and 30 days, from the nightly job's own history. */
  trend?: { d7: number | null; d30: number | null };
}

export interface GameIndex {
  game: GameKey;
  /** ISO timestamp of the tcgcsv build this index was made from. */
  sourceUpdatedAt: string;
  builtAt: string;
  cards: CardRecord[];
}

/** The highest market price across a card's variants, or null when none is known. */
export function bestPrice(card: Pick<CardRecord, 'prices'>): number | null {
  const values = Object.values(card.prices).filter((v) => Number.isFinite(v));
  return values.length ? Math.max(...values) : null;
}

/** The picture to show for a card: the publisher's official art when the index has it. */
export function displayImage(card: Pick<CardRecord, 'artUrl' | 'imageUrl'>): string {
  return card.artUrl || card.imageUrl;
}
