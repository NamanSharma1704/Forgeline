/**
 * Image clean-up before OCR (build plan 12.9, "Image Preprocessing").
 *
 * Tesseract already converts to black and white and retries inverted lines by itself, so each step
 * here is a candidate, kept on only while it helps the score on the screenshot set (npm run
 * ocr:eval). Scored on 26 real captures at 2560x1600 (1 December 2026), the two screens want
 * different things, and the scanner knows which screen each image is:
 *
 *                                     Profile found   Inventory found   wrong reads
 *   grayscale, invert (the guess)     391             73                0
 *   nothing                           354             77                1 screen
 *   grayscale                         392             74                0
 *   grayscale, threshold              391             80                0
 *   grayscale, invert, threshold      390             81                1 screen
 *
 * Profile names are dark text on a light plate, Inventory names light text on a dark tile: Otsu's
 * threshold cuts the Inventory's art away from its text, and does nothing for Profile's plates.
 * Inverting buys nothing on either, since Tesseract handles both polarities.
 *
 * Works on raw RGBA arrays, not a canvas, so the same code runs in the browser and in the Node
 * scoring script.
 */

import type { ScanSource } from './evidence';

export interface RgbaImage {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

export interface PreprocessOptions {
  /** Enlarge images below 1080 pixels tall, where game text is small. */
  readonly upscale: boolean;
  /** Grey by luminance, so gold, white and cyan text stands apart from coloured art. */
  readonly grayscale: boolean;
  /** Swap light and dark. Kept as an option to score; neither screen needs it. */
  readonly invert: boolean;
  /** Black and white at Otsu's threshold. */
  readonly threshold: boolean;
}

/** The clean-up each kind of screen reads best with, by the scores above. */
export const PREPROCESS: Readonly<Record<ScanSource, PreprocessOptions>> = {
  profile: { upscale: true, grayscale: true, invert: false, threshold: false },
  inventory: { upscale: true, grayscale: true, invert: false, threshold: true },
};

/** 2x below 720 pixels tall, 1.5x below 1080, otherwise as it is. */
export const upscaleFactor = (height: number): number => (height < 720 ? 2 : height < 1080 ? 1.5 : 1);

/** Bilinear resize. */
function resize(image: RgbaImage, factor: number): RgbaImage {
  const width = Math.round(image.width * factor);
  const height = Math.round(image.height * factor);
  const data = new Uint8ClampedArray(width * height * 4);
  const src = image.data;
  const maxX = image.width - 1;
  const maxY = image.height - 1;
  for (let y = 0; y < height; y++) {
    const sy = Math.min(maxY, (y + 0.5) / factor - 0.5);
    const y0 = Math.max(0, Math.floor(sy));
    const y1 = Math.min(maxY, y0 + 1);
    const fy = Math.max(0, sy - y0);
    for (let x = 0; x < width; x++) {
      const sx = Math.min(maxX, (x + 0.5) / factor - 0.5);
      const x0 = Math.max(0, Math.floor(sx));
      const x1 = Math.min(maxX, x0 + 1);
      const fx = Math.max(0, sx - x0);
      const a = (y0 * image.width + x0) * 4;
      const b = (y0 * image.width + x1) * 4;
      const c = (y1 * image.width + x0) * 4;
      const d = (y1 * image.width + x1) * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 4; k++) {
        const top = src[a + k]! + (src[b + k]! - src[a + k]!) * fx;
        const bottom = src[c + k]! + (src[d + k]! - src[c + k]!) * fx;
        data[o + k] = top + (bottom - top) * fy;
      }
    }
  }
  return { data, width, height };
}

/** Otsu's threshold over the grey levels (the red channel, once the image is grey). */
function otsu(data: Uint8ClampedArray): number {
  const histogram = new Array<number>(256).fill(0);
  for (let i = 0; i < data.length; i += 4) histogram[data[i]!]!++;
  const total = data.length / 4;
  let sum = 0;
  for (let level = 0; level < 256; level++) sum += level * histogram[level]!;
  let sumBack = 0;
  let weightBack = 0;
  let best = 0;
  let threshold = 127;
  for (let level = 0; level < 256; level++) {
    weightBack += histogram[level]!;
    if (weightBack === 0) continue;
    const weightFore = total - weightBack;
    if (weightFore === 0) break;
    sumBack += level * histogram[level]!;
    const meanBack = sumBack / weightBack;
    const meanFore = (sum - sumBack) / weightFore;
    const between = weightBack * weightFore * (meanBack - meanFore) ** 2;
    if (between > best) {
      best = between;
      threshold = level;
    }
  }
  return threshold;
}

export function preprocess(image: RgbaImage, options: PreprocessOptions): RgbaImage {
  const factor = options.upscale ? upscaleFactor(image.height) : 1;
  const scaled = factor === 1 ? { ...image, data: new Uint8ClampedArray(image.data) } : resize(image, factor);
  const data = scaled.data;
  if (options.grayscale || options.threshold) {
    for (let i = 0; i < data.length; i += 4) {
      const grey = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
      data[i] = data[i + 1] = data[i + 2] = grey;
    }
  }
  if (options.invert) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i]!;
      data[i + 1] = 255 - data[i + 1]!;
      data[i + 2] = 255 - data[i + 2]!;
    }
  }
  if (options.threshold) {
    const cut = otsu(data);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i + 1] = data[i + 2] = data[i]! > cut ? 255 : 0;
    }
  }
  return scaled;
}
