import type { FrameRect } from './capture';

/** Card proportions (width / height) for the on-screen guide frame. */
export const CARD_ASPECT = 5 / 7;

export interface Size {
  width: number;
  height: number;
}

/** Where the guide frame sits inside the camera view, in view points. */
export function guideFrameInView(view: Size, widthFraction = 0.62): { x: number; y: number; width: number; height: number } {
  let width = view.width * widthFraction;
  let height = width / CARD_ASPECT;
  if (height > view.height * 0.8) {
    height = view.height * 0.8;
    width = height * CARD_ASPECT;
  }
  return { x: (view.width - width) / 2, y: (view.height - height) / 2, width, height };
}

/**
 * Converts the guide frame from view points to fractions of the captured
 * photo. The preview fills the view like CSS `object-fit: cover`, so the photo
 * usually extends past the view on two sides.
 */
export function frameInPhoto(view: Size, photo: Size, frame: { x: number; y: number; width: number; height: number }): FrameRect {
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const offsetX = (photo.width * scale - view.width) / 2;
  const offsetY = (photo.height * scale - view.height) / 2;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const x = clamp((frame.x + offsetX) / scale / photo.width);
  const y = clamp((frame.y + offsetY) / scale / photo.height);
  return {
    x,
    y,
    width: Math.min(1 - x, frame.width / scale / photo.width),
    height: Math.min(1 - y, frame.height / scale / photo.height),
  };
}
