import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tierFor } from '../src/pricing/tiers';
import { dhashFromGray, hammingDistance, HASH_BITS, SAMPLE_W, SAMPLE_H } from '../src/recognition/dhash';
import { findMatches } from '../src/recognition/match';
import { findCategoryId, isSingleCard, toCardRecords, type TcgcsvProduct } from '../src/data/tcgcsv';
import { bestPrice, type CardRecord } from '../src/data/types';
import { frameInPhoto, guideFrameInView } from '../src/recognition/frame';
import { dayNumber, KEEP_DAYS, recordPrices, trendFor, type PriceHistory } from '../src/data/history';

// A deterministic fake "card art": blobs placed by a seed.
function fakeCard(seed: number, brightness = 0, noise = 0): Uint8Array {
  const gray = new Uint8Array(SAMPLE_W * SAMPLE_H);
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const blobs = Array.from({ length: 6 }, () => ({ x: rand() * SAMPLE_W, y: rand() * SAMPLE_H, r: 6 + rand() * 14, v: rand() * 255 }));
  let n = 7;
  const jitter = () => ((n = (n * 69069 + 1) & 0xffff) / 0xffff - 0.5) * 2 * noise;
  for (let y = 0; y < SAMPLE_H; y++) {
    for (let x = 0; x < SAMPLE_W; x++) {
      let v = (x / SAMPLE_W) * 60;
      for (const b of blobs) if ((x - b.x) ** 2 + (y - b.y) ** 2 < b.r ** 2) v = b.v;
      gray[y * SAMPLE_W + x] = Math.max(0, Math.min(255, Math.round(v + brightness + jitter())));
    }
  }
  return gray;
}

test('tiers follow the plan cutoffs', () => {
  assert.equal(tierFor(0.45).key, 'bulk');
  assert.equal(tierFor(0.99).key, 'bulk');
  assert.equal(tierFor(1).key, 'nice');
  assert.equal(tierFor(12.8).key, 'nice');
  assert.equal(tierFor(20).key, 'hit');
  assert.equal(tierFor(99.99).key, 'hit');
  assert.equal(tierFor(100).key, 'big');
  assert.equal(tierFor(null).key, 'bulk');
  assert.equal(tierFor(Number.NaN).key, 'bulk');
});

test('dHash is 256 bits and stable for the same image', () => {
  const hash = dhashFromGray(fakeCard(1), SAMPLE_W, SAMPLE_H);
  assert.equal(hash.length, HASH_BITS / 4);
  assert.equal(hammingDistance(hash, dhashFromGray(fakeCard(1), SAMPLE_W, SAMPLE_H)), 0);
});

test('dHash tolerates lighting changes and sensor noise', () => {
  const base = dhashFromGray(fakeCard(42), SAMPLE_W, SAMPLE_H);
  const brighter = dhashFromGray(fakeCard(42, 25, 6), SAMPLE_W, SAMPLE_H);
  assert.ok(hammingDistance(base, brighter) < 40, 'same card under different light should stay close');
});

test('dHash separates different cards', () => {
  const a = dhashFromGray(fakeCard(3), SAMPLE_W, SAMPLE_H);
  const b = dhashFromGray(fakeCard(9001), SAMPLE_W, SAMPLE_H);
  assert.ok(hammingDistance(a, b) > 60, 'different art should be far apart');
});

test('findMatches returns the closest card first and drops far ones', () => {
  const card = (id: number, seed: number): CardRecord => ({
    id, game: 'pokemon', name: `Card ${id}`, set: 'Test', number: String(id), rarity: null,
    imageUrl: '', url: '', prices: { Normal: id }, hash: dhashFromGray(fakeCard(seed), SAMPLE_W, SAMPLE_H),
  });
  const cards = [card(1, 100), card(2, 200), card(3, 300)];
  const photo = dhashFromGray(fakeCard(200, 15, 5), SAMPLE_W, SAMPLE_H);
  const matches = findMatches(photo, cards);
  assert.equal(matches[0].card.id, 2);
  assert.ok(matches[0].confidence > 0.85);
  assert.ok(matches.every((m) => m.card.id === 2 || m.distance > matches[0].distance));
});

test('tcgcsv parsing keeps singles, joins prices and finds categories', () => {
  assert.equal(findCategoryId([{ categoryId: 3, name: 'Pokemon' }, { categoryId: 1, name: 'Magic' }], 'magic'), 1);
  assert.equal(findCategoryId([{ categoryId: 99, name: 'Riftbound League of Legends Trading Card Game' }], 'Riftbound'), 99);

  const products: TcgcsvProduct[] = [
    { productId: 10, name: 'Moss Golem', imageUrl: 'img10', url: 'u10', groupId: 5, extendedData: [{ name: 'Number', value: '077/160' }, { name: 'Rarity', value: 'Common' }] },
    { productId: 11, name: 'Booster Box', imageUrl: 'img11', url: 'u11', groupId: 5, extendedData: [] },
  ];
  assert.equal(isSingleCard(products[0]), true);
  assert.equal(isSingleCard(products[1]), false);

  const records = toCardRecords('pokemon', { groupId: 5, name: 'Deepwood' }, products, [
    { productId: 10, marketPrice: 0.45, subTypeName: 'Normal' },
    { productId: 10, marketPrice: 2.1, subTypeName: 'Reverse Holofoil' },
    { productId: 11, marketPrice: 120, subTypeName: 'Normal' },
  ]);
  assert.equal(records.length, 1);
  assert.deepEqual(records[0].prices, { Normal: 0.45, 'Reverse Holofoil': 2.1 });
  assert.equal(records[0].number, '077/160');
  assert.equal(bestPrice(records[0]), 2.1);
});


test('guide frame maps from the cover-scaled preview into the photo', () => {
  const view = { width: 360, height: 520 };
  const frame = guideFrameInView(view);
  assert.ok(Math.abs(frame.width / frame.height - 5 / 7) < 1e-9);
  // A 3:4 photo is wider than the 360x520 view, so it is cropped left and right.
  const rect = frameInPhoto(view, { width: 3000, height: 4000 }, frame);
  const scale = Math.max(360 / 3000, 520 / 4000);
  const offsetX = (3000 * scale - 360) / 2;
  assert.ok(Math.abs(rect.x - (frame.x + offsetX) / scale / 3000) < 1e-9);
  assert.ok(Math.abs(rect.y - frame.y / scale / 4000) < 1e-9);
  assert.ok(rect.x > 0 && rect.y > 0 && rect.x + rect.width <= 1 && rect.y + rect.height <= 1);
  // Centered frame stays centered in the photo.
  assert.ok(Math.abs(rect.x + rect.width / 2 - 0.5) < 1e-9);
  assert.ok(Math.abs(rect.y + rect.height / 2 - 0.5) < 1e-9);
});

test('price history keeps 35 days and reports 7- and 30-day changes', () => {
  const history: PriceHistory = {};
  const start = dayNumber('2026-11-01');
  for (let i = 0; i <= 40; i++) recordPrices(history, start + i, new Map([[7, 10 + i]]));
  const today = start + 40;
  assert.equal(history['7'].length, KEEP_DAYS);
  assert.equal(history['7'][0][0], today - KEEP_DAYS + 1);
  const trend = trendFor(history['7'], today);
  assert.equal(trend.d7, Math.round(((50 - 43) / 43) * 1000) / 10);
  assert.equal(trend.d30, Math.round(((50 - 20) / 20) * 1000) / 10);
  // Too little history: no trend instead of a made-up number.
  assert.deepEqual(trendFor([[today, 5]], today), { d7: null, d30: null });
  // Re-recording the same day replaces, not duplicates.
  recordPrices(history, today, new Map([[7, 60]]));
  assert.equal(history['7'].filter(([d]) => d === today).length, 1);
});
