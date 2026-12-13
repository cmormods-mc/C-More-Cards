// Turns a camera photo into a card hash on the phone.
//
// The scan screen asks the user to line the card up inside a guide frame, so
// we crop the photo to that frame, shrink it to the same SAMPLE_W x SAMPLE_H
// grid the index builder uses, decode the pixels and hash them.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Buffer } from 'buffer';
import jpeg from 'jpeg-js';
import { dhashFromGray, SAMPLE_H, SAMPLE_W, toGrayscale } from './dhash';

/** The guide frame as fractions of the photo (0–1), matching the on-screen overlay. */
export interface FrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function hashPhoto(uri: string, photoWidth: number, photoHeight: number, frame: FrameRect): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  context.crop({
    originX: Math.round(frame.x * photoWidth),
    originY: Math.round(frame.y * photoHeight),
    width: Math.round(frame.width * photoWidth),
    height: Math.round(frame.height * photoHeight),
  });
  context.resize({ width: SAMPLE_W, height: SAMPLE_H });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true });
  if (!result.base64) throw new Error('Image manipulator returned no pixel data');

  const decoded = jpeg.decode(Buffer.from(result.base64, 'base64'), { useTArray: true, formatAsRGBA: true });
  const gray = toGrayscale(decoded.data, decoded.width, decoded.height, 4);
  return dhashFromGray(gray, decoded.width, decoded.height);
}
