// Checks the alignment search: a card that is off-centre, small and tilted in
// the frame is still found, and a card that isn't in the list matches nothing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { dhashFromGray, SAMPLE_H, SAMPLE_W } from '../src/recognition/dhash';
import { searchPhoto, type FramedPhoto } from '../src/recognition/search';
import type { CardRecord } from '../src/data/types';

/** A made-up card: random blocks, different for every seed. */
function cardImage(seed: number): Promise<Buffer> {
  let s = seed * 7919 + 1;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let blocks = '';
  for (let i = 0; i < 40; i++) {
    const level = Math.round(next() * 255);
    blocks += `<rect x="${next() * 220}" y="${next() * 320}" width="${30 + next() * 90}" height="${30 + next() * 90}" fill="rgb(${level},${level},${level})"/>`;
  }
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="250" height="350"><rect width="250" height="350" fill="#888"/>${blocks}</svg>`)).png().toBuffer();
}

async function record(id: number): Promise<CardRecord> {
  const { data, info } = await sharp(await cardImage(id)).resize(SAMPLE_W, SAMPLE_H, { fit: 'fill' }).grayscale().raw().toBuffer({ resolveWithObject: true });
  return {
    id, game: 'riftbound', name: `Card ${id}`, set: 'Test', number: String(id), rarity: null, imageUrl: '', url: '', prices: {},
    hash: dhashFromGray(new Uint8Array(data), info.width, info.height),
  };
}

/** The card smaller than the frame, tilted and off-centre, on a table. The frame is 150x210 in a 195x273 photo. */
async function sloppyPhoto(id: number): Promise<FramedPhoto> {
  const card = await sharp(await cardImage(id)).resize(135, 189, { fit: 'fill' }).ensureAlpha().rotate(3, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true });
  const left = Math.round((195 - card.info.width) / 2) + 4;
  const top = Math.round((273 - card.info.height) / 2) - 6;
  const flat = await sharp({ create: { width: 195, height: 273, channels: 3, background: '#554433' } }).composite([{ input: card.data, left, top }]).png().toBuffer();
  const gray = await sharp(flat).grayscale().raw().toBuffer();
  return { gray: new Uint8Array(gray), width: 195, height: 273, frame: { x: 22.5, y: 31.5, width: 150, height: 210 } };
}

test('search finds a card that is small, tilted and off-centre', async () => {
  const cards = await Promise.all(Array.from({ length: 30 }, (_, i) => record(i + 1)));
  for (const id of [3, 12, 27]) assert.equal(searchPhoto(await sloppyPhoto(id), cards)[0]?.card.id, id);
});

test('search matches nothing when the card is not in the list', async () => {
  const cards = await Promise.all(Array.from({ length: 30 }, (_, i) => record(i + 1)));
  for (const id of [101, 102, 103]) assert.deepEqual(searchPhoto(await sloppyPhoto(id), cards), []);
});

test('search skips cards that have no hash', async () => {
  const blank = { ...(await record(5)), hash: '' };
  assert.deepEqual(searchPhoto(await sloppyPhoto(5), [blank]), []);
});
