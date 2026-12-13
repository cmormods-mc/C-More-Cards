// Finds which card a photo shows when the card isn't perfectly lined up.
//
// A dHash changes a lot when the card sits a little off-centre, tilted or
// small in the guide frame. So instead of hashing the frame once, this tries
// many nearby crops of the photo and keeps each card's best distance: first a
// coarse sweep against every card, then a fine sweep around the leaders.

import type { CardRecord } from '../data/types';
import { FLAT_MARGIN, HASH_BITS, HASH_H, HASH_W } from './dhash';

export interface Match {
  card: CardRecord;
  distance: number;
  /** 0–1, how close the photo is to this card. */
  confidence: number;
}

/** A grayscale photo, and where the guide frame sits in it (in pixels). */
export interface FramedPhoto {
  gray: Uint8Array;
  width: number;
  height: number;
  frame: { x: number; y: number; width: number; height: number };
}

/**
 * Distances above this are "no match". After the search a photo of the right
 * card usually lands under 30, while the closest other card is rarely under 45.
 */
export const MAX_SEARCH_DISTANCE = 40;

/** One trial crop: shift as a fraction of the frame, size relative to it, tilt in degrees. */
interface Crop {
  dx: number;
  dy: number;
  scale: number;
  tilt: number;
}

const WORDS = HASH_BITS / 32;
const LEADERS = 10;

function popcount(v: number): number {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

interface Packed {
  cards: CardRecord[];
  words: Int32Array;
}

const packedCache = new WeakMap<readonly CardRecord[], Packed>();

/** Hex hashes as 32-bit words, kept per card list so it is only done once. */
function pack(cards: readonly CardRecord[]): Packed {
  let packed = packedCache.get(cards);
  if (!packed) {
    const usable = cards.filter((c) => c.hash.length === HASH_BITS / 4);
    const words = new Int32Array(usable.length * WORDS);
    usable.forEach((card, i) => {
      for (let w = 0; w < WORDS; w++) words[i * WORDS + w] = parseInt(card.hash.slice(w * 8, w * 8 + 8), 16) | 0;
    });
    packed = { cards: usable, words };
    packedCache.set(cards, packed);
  }
  return packed;
}

/** Averages every pixel over one hash cell, so a crop can be hashed with one sample per cell. */
function boxBlur(photo: FramedPhoto): Float32Array {
  const { gray, width, height, frame } = photo;
  const rx = Math.max(1, Math.round(frame.width / (HASH_W + 1) / 2));
  const ry = Math.max(1, Math.round(frame.height / HASH_H / 2));
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - ry);
    const y1 = Math.min(height, y + ry);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - rx);
      const x1 = Math.min(width, x + rx);
      out[y * width + x] =
        (sums[y1 * stride + x1] - sums[y0 * stride + x1] - sums[y1 * stride + x0] + sums[y0 * stride + x0]) / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** The same bits as dhashFromGray, for one trial crop of the blurred photo. */
function hashCrop(blurred: Float32Array, photo: FramedPhoto, crop: Crop, out: Int32Array): void {
  const { width, height, frame } = photo;
  const angle = (crop.tilt * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = frame.x + frame.width * (0.5 + crop.dx);
  const cy = frame.y + frame.height * (0.5 + crop.dy);
  const w = frame.width * crop.scale;
  const h = frame.height * crop.scale;
  out.fill(0);
  let bit = 0;
  for (let row = 0; row < HASH_H; row++) {
    const v = ((row + 0.5) / HASH_H - 0.5) * h;
    let left = 0;
    for (let col = 0; col <= HASH_W; col++) {
      const u = ((col + 0.5) / (HASH_W + 1) - 0.5) * w;
      const px = Math.min(width - 1, Math.max(0, Math.round(cx + u * cos - v * sin)));
      const py = Math.min(height - 1, Math.max(0, Math.round(cy + u * sin + v * cos)));
      const value = blurred[py * width + px];
      if (col > 0) {
        if (left > value + FLAT_MARGIN) out[bit >> 5] |= 1 << (31 - (bit & 31));
        bit++;
      }
      left = value;
    }
  }
}

/** Returns the closest cards to a framed photo, best first. Empty when nothing is close enough. */
export function searchPhoto(photo: FramedPhoto, cards: readonly CardRecord[], limit = 4, maxDistance = MAX_SEARCH_DISTANCE): Match[] {
  const { cards: usable, words } = pack(cards);
  if (!usable.length) return [];
  const blurred = boxBlur(photo);
  const hash = new Int32Array(WORDS);
  const best = new Uint16Array(usable.length).fill(HASH_BITS);
  const bestCrop: (Crop | undefined)[] = new Array(usable.length);

  const tryCard = (i: number, crop: Crop) => {
    let distance = 0;
    const limitNow = best[i];
    for (let w = 0, at = i * WORDS; w < WORDS; w++, at++) {
      distance += popcount(hash[w] ^ words[at]);
      if (distance >= limitNow) return;
    }
    best[i] = distance;
    bestCrop[i] = crop;
  };

  for (const scale of [0.86, 0.93, 1]) {
    for (const tilt of [-3.5, 0, 3.5]) {
      for (const dx of [-0.03, 0, 0.03]) {
        for (const dy of [-0.03, 0, 0.03]) {
          const crop = { dx, dy, scale, tilt };
          hashCrop(blurred, photo, crop, hash);
          for (let i = 0; i < usable.length; i++) tryCard(i, crop);
        }
      }
    }
  }

  const ranked = () => Array.from(best.keys()).sort((a, b) => best[a] - best[b]);
  for (const i of ranked().slice(0, LEADERS)) {
    for (const step of [1, 0.5]) {
      const from = bestCrop[i];
      if (!from) continue;
      for (const a of [-0.015, 0, 0.015]) {
        for (const b of [-0.015, 0, 0.015]) {
          for (const c of [-0.03, 0, 0.03]) {
            for (const d of [-1.5, 0, 1.5]) {
              const crop = { dx: from.dx + a * step, dy: from.dy + b * step, scale: from.scale + c * step, tilt: from.tilt + d * step };
              hashCrop(blurred, photo, crop, hash);
              tryCard(i, crop);
            }
          }
        }
      }
    }
  }

  return ranked()
    .slice(0, limit)
    .filter((i) => best[i] <= maxDistance)
    .map((i) => ({ card: usable[i], distance: best[i], confidence: 1 - best[i] / HASH_BITS }));
}
