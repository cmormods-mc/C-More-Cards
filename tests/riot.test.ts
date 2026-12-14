import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachRiotContent, collectorNumber, isVariantNumber, type RiotContent } from '../src/data/riot';
import { displayImage, type CardRecord } from '../src/data/types';
import { displayName } from '../src/recognition/printings';

const card = (id: number, name: string, set: string, number: string | null): CardRecord => ({
  id, game: 'riftbound', name, set, number, rarity: null, imageUrl: `tcg/${id}.jpg`, url: '', hash: '', prices: {},
});

const riot: RiotContent = {
  sets: [
    { id: 'OGN', name: 'Origins', cards: [
      { name: 'Mageseeker Warden', collectorNumber: 70, art: { fullURL: 'riot/ogn-070.png', artist: 'Polar Engine Studio' } },
      { name: 'Ahri, Nine-Tailed Fox', collectorNumber: 66, art: { thumbnailURL: 'riot/ogn-066-small.png' } },
    ] },
  ],
};

test('collector numbers and variant markers parse from TCGplayer numbers', () => {
  assert.equal(collectorNumber('070/298'), 70);
  assert.equal(collectorNumber('233*/219'), 233);
  assert.equal(collectorNumber('R06a'), null);
  assert.equal(isVariantNumber('233*/219'), true);
  assert.equal(isVariantNumber('070a/298'), true);
  assert.equal(isVariantNumber('070/298'), false);
});

test('Riot content attaches by set and number; variants keep their own art', () => {
  const cards = [
    card(1, 'Mageseeker Warden', 'Origins', '070/298'),
    card(2, 'Ahri, Nine-Tailed Fox (Signature)', 'Origins', '066*/298'),
    card(3, 'Mageseeker Warden', 'Spiritforged', '070/221'),
    { ...card(4, 'Gust', 'Origins', '070/298'), game: 'magic' as const },
  ];
  assert.equal(attachRiotContent(cards, riot), 2);
  assert.equal(displayImage(cards[0]), 'riot/ogn-070.png');
  assert.equal(cards[0].artist, 'Polar Engine Studio');
  assert.equal(displayImage(cards[1]), 'tcg/2.jpg');
  assert.equal(displayName(cards[1]), 'Ahri, Nine-Tailed Fox (Signature)');
  assert.equal(cards[2].artUrl, undefined);
  assert.equal(cards[3].officialName, undefined);
});
