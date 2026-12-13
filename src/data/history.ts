// Price history built from the nightly index's own daily snapshots.
//
// tcgcsv.com only gives today's TCGplayer market price, so the nightly job
// records each card's price once a day and keeps the last KEEP_DAYS days.
// From that we work out 7- and 30-day changes. History starts on the first
// run, so trends appear after a week and a month respectively.

export const KEEP_DAYS = 35;

/** productId -> list of [day, price], oldest first. `day` is days since 1970-01-01 (UTC). */
export type PriceHistory = Record<string, [number, number][]>;

export interface Trend {
  /** Percent change over the last 7 days, e.g. 12.5 for +12.5%. Null when there isn't a week of history. */
  d7: number | null;
  d30: number | null;
}

export function dayNumber(isoDate: string): number {
  return Math.floor(Date.parse(isoDate) / 86_400_000);
}

/** Records today's prices and drops points older than KEEP_DAYS. Mutates and returns `history`. */
export function recordPrices(history: PriceHistory, day: number, prices: Map<number, number>): PriceHistory {
  for (const [id, price] of prices) {
    if (!Number.isFinite(price)) continue;
    const key = String(id);
    const points = (history[key] ?? []).filter(([d]) => d !== day && d > day - KEEP_DAYS);
    points.push([day, Math.round(price * 100) / 100]);
    points.sort((a, b) => a[0] - b[0]);
    history[key] = points;
  }
  for (const key of Object.keys(history)) {
    history[key] = history[key].filter(([d]) => d > day - KEEP_DAYS);
    if (!history[key].length) delete history[key];
  }
  return history;
}

/** Price on the latest day at or before `day`, if it is no more than 3 days older than asked. */
function priceAround(points: [number, number][], day: number): number | null {
  let found: [number, number] | null = null;
  for (const point of points) {
    if (point[0] <= day) found = point;
    else break;
  }
  return found && day - found[0] <= 3 ? found[1] : null;
}

export function trendFor(points: [number, number][] | undefined, today: number): Trend {
  if (!points?.length) return { d7: null, d30: null };
  const now = priceAround(points, today);
  const change = (daysAgo: number) => {
    const then = priceAround(points, today - daysAgo);
    if (now == null || then == null || then <= 0) return null;
    return Math.round(((now - then) / then) * 1000) / 10;
  };
  return { d7: change(7), d30: change(30) };
}
