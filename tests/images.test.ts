// 119 Riftbound cards (every Mind Rune printing among them) had no
// fingerprint because TCGplayer refused their 200px image. These check the
// fallbacks the nightly job now uses.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { borrowPrintingHashes, imageCandidates, MISS_RETRY_DAYS, recentlyMissed } from '../src/data/images';
import type { CardRecord } from '../src/data/types';

const card = (id: number, name: string, set: string, hash = '', extra: Partial<CardRecord> = {}): CardRecord => ({
  id,
  game: 'riftbound',
  name,
  set,
  number: null,
  rarity: null,
  imageUrl: `https://tcgplayer-cdn.tcgplayer.com/product/${id}_200w.jpg`,
  url: '',
  prices: {},
  hash,
  ...extra,
});

test('tries TCGplayer 200px, then larger sizes, then the publisher art', () => {
  const urls = imageCandidates(card(709313, 'Mind Rune (R03a)', 'Origins', '', { artUrl: 'https://riot.example/mind.png' }));
  assert.deepEqual(urls, [
    { url: 'https://tcgplayer-cdn.tcgplayer.com/product/709313_200w.jpg', source: 'tcgplayer' },
    { url: 'https://tcgplayer-cdn.tcgplayer.com/product/709313_400w.jpg', source: 'tcgplayer-large' },
    { url: 'https://tcgplayer-cdn.tcgplayer.com/product/709313_in_1000x1000.jpg', source: 'tcgplayer-large' },
    { url: 'https://riot.example/mind.png', source: 'publisher' },
  ]);
});

test('builds TCGplayer addresses from the product id when tcgcsv gives no image', () => {
  const urls = imageCandidates(card(42, 'Calm Rune', 'Origins', '', { imageUrl: '' })).map((c) => c.url);
  assert.deepEqual(urls, [
    'https://tcgplayer-cdn.tcgplayer.com/product/42_400w.jpg',
    'https://tcgplayer-cdn.tcgplayer.com/product/42_in_1000x1000.jpg',
  ]);
});

test('a refused picture is skipped for a week, then tried again', () => {
  const misses = { a: 100 };
  assert.equal(recentlyMissed(misses, 'a', 100 + MISS_RETRY_DAYS - 1), true);
  assert.equal(recentlyMissed(misses, 'a', 100 + MISS_RETRY_DAYS), false);
  assert.equal(recentlyMissed(misses, 'b', 100), false);
});

test('a card with no picture borrows a printing from its own set first', () => {
  const cards = [
    card(1, 'Mind Rune', 'Proving Grounds', 'aa'),
    card(2, 'Mind Rune', 'Origins', 'bb'),
    card(3, 'Mind Rune (R03a)', 'Origins'),
    card(4, 'Ekko, Boy Who Shattered Time (Signature)', 'Spiritforged'),
    card(5, 'Ekko, Boy Who Shattered Time', 'Spiritforged', 'cc'),
    card(6, 'Chaos Rune', 'Origins'),
  ];
  assert.equal(borrowPrintingHashes(cards), 2);
  assert.equal(cards[2].hash, 'bb');
  assert.equal(cards[2].hashFrom, 2);
  assert.equal(cards[3].hash, 'cc');
  assert.equal(cards[3].hashFrom, 5);
  assert.equal(cards[5].hash, '', 'nothing to borrow from');
});

test('borrows from another set when its own set has no printing with a picture', () => {
  const cards = [card(1, 'Mind Rune', 'Proving Grounds', 'aa'), card(2, 'Mind Rune (R03b)', 'Origins')];
  borrowPrintingHashes(cards);
  assert.equal(cards[1].hash, 'aa');
});

test('never borrows from a card that itself borrowed, or across games', () => {
  const cards = [
    card(1, 'Mind Rune', 'Origins', 'aa', { hashFrom: 9 }),
    card(2, 'Mind Rune (R03b)', 'Origins'),
    card(3, 'Mind Rune', 'Origins', 'dd', { game: 'magic' }),
  ];
  assert.equal(borrowPrintingHashes(cards), 0);
  assert.equal(cards[1].hash, '');
});
