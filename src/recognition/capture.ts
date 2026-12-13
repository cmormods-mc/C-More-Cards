// Turns a camera photo into a small grayscale picture the card search can read.
//
// The scan screen asks the user to line the card up inside a guide frame. We
// keep that frame plus a margin, because cards are rarely lined up exactly;
// src/recognition/search.ts then finds the best alignment inside it.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Buffer } from 'buffer';
import jpeg from 'jpeg-js';
import { toGrayscale } from './dhash';
import type { FramedPhoto } from './search';

/** The guide frame as fractions of the photo (0–1), matching the on-screen overlay. */
export interface FrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How much to keep around the frame, as a fraction of its size on each side. */
const MARGIN = 0.15;
/** The frame's width in the shrunken photo, in pixels: enough for a 17-column hash, quick to decode. */
const FRAME_PIXELS = 150;

export async function readPhoto(uri: string, photoWidth: number, photoHeight: number, frame: FrameRect): Promise<FramedPhoto> {
  const x0 = Math.max(0, Math.round((frame.x - frame.width * MARGIN) * photoWidth));
  const y0 = Math.max(0, Math.round((frame.y - frame.height * MARGIN) * photoHeight));
  const x1 = Math.min(photoWidth, Math.round((frame.x + frame.width * (1 + MARGIN)) * photoWidth));
  const y1 = Math.min(photoHeight, Math.round((frame.y + frame.height * (1 + MARGIN)) * photoHeight));
  const shrink = FRAME_PIXELS / (frame.width * photoWidth);

  const context = ImageManipulator.manipulate(uri);
  context.crop({ originX: x0, originY: y0, width: x1 - x0, height: y1 - y0 });
  context.resize({ width: Math.round((x1 - x0) * shrink), height: Math.round((y1 - y0) * shrink) });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true });
  if (!result.base64) throw new Error('Image manipulator returned no pixel data');

  const { data, width, height } = jpeg.decode(Buffer.from(result.base64, 'base64'), { useTArray: true, formatAsRGBA: true });
  const scaleX = width / (x1 - x0);
  const scaleY = height / (y1 - y0);
  return {
    gray: toGrayscale(data, width, height, 4),
    width,
    height,
    frame: {
      x: (frame.x * photoWidth - x0) * scaleX,
      y: (frame.y * photoHeight - y0) * scaleY,
      width: frame.width * photoWidth * scaleX,
      height: frame.height * photoHeight * scaleY,
    },
  };
}
