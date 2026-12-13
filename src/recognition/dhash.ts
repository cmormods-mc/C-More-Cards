// Difference hash ("dHash") of a card image.
//
// The same function runs in two places so their hashes agree:
//   - on the phone, on the framed camera photo (src/recognition/capture.ts)
//   - in the nightly index builder, on each card image (scripts/build-index.ts)
//
// Both sides first shrink the image to a small grayscale grid. This function
// box-averages that grid down to (HASH_W + 1) x HASH_H and records, for every
// pixel, whether it is brighter than its right-hand neighbour.

export const HASH_W = 16;
export const HASH_H = 16;
export const HASH_BITS = HASH_W * HASH_H; // 256 bits, 64 hex characters

/** Size both sides resize to before hashing. Must stay a multiple-friendly size above the hash grid. */
export const SAMPLE_W = 68;
export const SAMPLE_H = 64;

/** Brightness difference (0–255 scale) below which two neighbours count as equal. */
export const FLAT_MARGIN = 2;

/** Converts interleaved RGB or RGBA bytes to 8-bit grayscale (ITU-R BT.601 weights). */
export function toGrayscale(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number, channels: 3 | 4): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += channels) {
    gray[i] = Math.round(0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]);
  }
  return gray;
}

/** Box-averages a grayscale image down to outW x outH. */
export function downsample(gray: Uint8Array, width: number, height: number, outW: number, outH: number): Float64Array {
  const out = new Float64Array(outW * outH);
  for (let oy = 0; oy < outH; oy++) {
    const y0 = Math.floor((oy * height) / outH);
    const y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * height) / outH));
    for (let ox = 0; ox < outW; ox++) {
      const x0 = Math.floor((ox * width) / outW);
      const x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * width) / outW));
      let sum = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) sum += gray[y * width + x];
      }
      out[oy * outW + ox] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Computes the 256-bit dHash of a grayscale image and returns it as 64 hex characters. */
export function dhashFromGray(gray: Uint8Array, width: number, height: number): string {
  if (gray.length !== width * height) {
    throw new Error(`Expected ${width * height} gray pixels, got ${gray.length}`);
  }
  const grid = downsample(gray, width, height, HASH_W + 1, HASH_H);
  const bytes = new Uint8Array(HASH_BITS / 8);
  let bit = 0;
  for (let y = 0; y < HASH_H; y++) {
    for (let x = 0; x < HASH_W; x++) {
      const left = grid[y * (HASH_W + 1) + x];
      const right = grid[y * (HASH_W + 1) + x + 1];
      // The margin keeps flat areas (borders, solid backgrounds) at 0 instead
      // of flipping on camera noise.
      if (left > right + FLAT_MARGIN) bytes[bit >> 3] |= 0x80 >> (bit & 7);
      bit++;
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const POPCOUNT = Array.from({ length: 16 }, (_, n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1));

/** Number of differing bits between two hex hashes of the same length. */
export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) throw new Error('Hashes must be the same length');
  let distance = 0;
  for (let i = 0; i < a.length; i++) {
    distance += POPCOUNT[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  }
  return distance;
}
