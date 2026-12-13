// Value tiers drive how loud the reveal is. Cutoffs match the plan doc:
// under $1 bulk, $1–$20 nice pull, $20–$100 hit, $100+ big hit.

export type TierKey = 'bulk' | 'nice' | 'hit' | 'big';

export interface Tier {
  key: TierKey;
  label: string;
  badge: string;
  color: string;
  /** Text color to use on top of `color`. */
  onColor: string;
  /** Lowest price (USD) that reaches this tier. */
  min: number;
}

export const TIERS: readonly Tier[] = [
  { key: 'bulk', label: 'Bulk', badge: 'BULK · UNDER $1', color: '#1A1C23', onColor: '#C9CCD4', min: 0 },
  { key: 'nice', label: 'Nice pull', badge: 'NICE PULL · $1–$20', color: '#60A5FA', onColor: '#0A1626', min: 1 },
  { key: 'hit', label: 'Hit', badge: 'HIT · $20–$100', color: '#F472B6', onColor: '#1F0A16', min: 20 },
  { key: 'big', label: 'Big hit', badge: 'BIG HIT · $100+', color: '#FFC93C', onColor: '#14120A', min: 100 },
];

/** Returns the tier for a market price. Unknown or invalid prices count as bulk. */
export function tierFor(price: number | null | undefined): Tier {
  if (price == null || !Number.isFinite(price) || price < 0) return TIERS[0];
  let found = TIERS[0];
  for (const tier of TIERS) {
    if (price >= tier.min) found = tier;
  }
  return found;
}

export function formatUsd(value: number): string {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
