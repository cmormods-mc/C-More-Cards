// Turns raw tcgcsv.com responses into CardRecords. Pure functions only, so
// they run in Node (the index builder) and in tests.
//
// tcgcsv.com mirrors TCGplayer's catalog once a day. Its rules: sync at most
// once every 24 hours, send a custom User-Agent, sleep ~100 ms between
// requests, and never call it from a user-facing app. The app therefore only
// ever reads the index files that scripts/build-index.ts publishes.

import type { CardRecord, GameKey } from './types';

export interface TcgcsvResponse<T> {
  success: boolean;
  errors: string[];
  results: T[];
}

export interface TcgcsvCategory {
  categoryId: number;
  name: string;
  displayName?: string;
}

export interface TcgcsvGroup {
  groupId: number;
  name: string;
  abbreviation?: string | null;
  publishedOn?: string;
}

export interface TcgcsvProduct {
  productId: number;
  name: string;
  cleanName?: string;
  imageUrl: string;
  url: string;
  groupId: number;
  modifiedOn?: string;
  extendedData?: { name: string; displayName?: string; value: string }[];
}

export interface TcgcsvPrice {
  productId: number;
  marketPrice: number | null;
  midPrice?: number | null;
  subTypeName: string;
}

export function findCategoryId(categories: TcgcsvCategory[], categoryName: string): number | null {
  const wanted = categoryName.toLowerCase();
  const exact = categories.find((c) => c.name.toLowerCase() === wanted || c.displayName?.toLowerCase() === wanted);
  if (exact) return exact.categoryId;
  const partial = categories.find((c) => c.name.toLowerCase().startsWith(wanted));
  return partial ? partial.categoryId : null;
}

function extended(product: TcgcsvProduct, key: string): string | null {
  const entry = product.extendedData?.find((e) => e.name.toLowerCase() === key.toLowerCase());
  return entry?.value?.trim() || null;
}

/** Single cards carry a collector number; sealed products (boxes, packs) don't. */
export function isSingleCard(product: TcgcsvProduct): boolean {
  return extended(product, 'Number') !== null;
}

/**
 * Builds card records for one set (group). Hashes are filled in later by the
 * index builder, which keeps a cache so unchanged images are not re-downloaded.
 */
export function toCardRecords(
  game: GameKey,
  group: TcgcsvGroup,
  products: TcgcsvProduct[],
  prices: TcgcsvPrice[],
): CardRecord[] {
  const pricesById = new Map<number, Record<string, number>>();
  for (const p of prices) {
    const value = p.marketPrice ?? p.midPrice ?? null;
    if (value == null || !Number.isFinite(value)) continue;
    const entry = pricesById.get(p.productId) ?? {};
    entry[p.subTypeName || 'Normal'] = value;
    pricesById.set(p.productId, entry);
  }

  return products.filter(isSingleCard).map((product) => ({
    id: product.productId,
    game,
    name: product.name,
    set: group.name,
    number: extended(product, 'Number'),
    rarity: extended(product, 'Rarity'),
    imageUrl: product.imageUrl,
    url: product.url,
    hash: '',
    prices: pricesById.get(product.productId) ?? {},
  }));
}
