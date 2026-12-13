// Checks that the phone's path (JPEG -> jpeg-js -> grayscale) and the index
// builder's path (sharp grayscale) produce nearly the same hash for one image.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import jpeg from 'jpeg-js';
import { dhashFromGray, hammingDistance, SAMPLE_H, SAMPLE_W, toGrayscale } from '../src/recognition/dhash';

async function makeCardImage(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="350">
    <rect width="250" height="350" rx="14" fill="#E98B4A"/>
    <rect x="16" y="40" width="218" height="160" fill="#2A1A2E"/>
    <circle cx="125" cy="118" r="46" fill="#F6B04A"/>
    <path d="M30 140 C70 80 100 100 115 130 C90 118 60 130 30 140Z" fill="#E9604A"/>
    <rect x="16" y="220" width="218" height="100" fill="#F7E7D2"/>
    <rect x="30" y="236" width="150" height="10" fill="#555"/>
    <rect x="30" y="256" width="180" height="10" fill="#777"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

test('phone and builder pipelines agree on a card image', async () => {
  const source = await makeCardImage();

  const builder = await sharp(source).resize(SAMPLE_W, SAMPLE_H, { fit: 'fill' }).grayscale().raw().toBuffer({ resolveWithObject: true });
  const builderHash = dhashFromGray(new Uint8Array(builder.data), builder.info.width, builder.info.height);

  // The phone resizes natively, then saves a full-quality JPEG we decode in JS.
  const phoneJpeg = await sharp(source).resize(SAMPLE_W, SAMPLE_H, { fit: 'fill' }).jpeg({ quality: 100 }).toBuffer();
  const decoded = jpeg.decode(phoneJpeg, { useTArray: true, formatAsRGBA: true });
  const phoneHash = dhashFromGray(toGrayscale(decoded.data, decoded.width, decoded.height, 4), decoded.width, decoded.height);

  const distance = hammingDistance(builderHash, phoneHash);
  assert.ok(distance <= 16, `pipelines differ by ${distance} bits`);
});
