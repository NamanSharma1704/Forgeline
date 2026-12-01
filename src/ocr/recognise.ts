/**
 * The browser side of the screenshot scanner (build plan 12.9): decode an image, clean it up, and
 * read its words with tesseract.js.
 *
 * tesseract.js is imported only when the first scan starts, so no page ships it. Its files come
 * from Forgeline itself (public/ocr/<version>/, copied by scripts/copy-ocr-assets.mjs), never from
 * a CDN, and the service worker keeps them after the first scan. tesseract.js's own IndexedDB copy
 * of the language file is turned off, so it is not stored twice.
 *
 * The worker reads sparse text (page segmentation mode 11): a screen of tiles is not a page of
 * prose, and read as one block a row of tiles comes out as one line.
 */

import type { ScanSource } from './evidence';
import type { OcrWord } from './match';
import { preprocess, PREPROCESS, type RgbaImage } from './preprocess';
import { wordsFromBlocks } from './words';

export interface OcrProgress {
  /** Fetching and starting the engine, or reading an image. */
  readonly stage: 'loading' | 'reading';
  /** 0 to 1 within the stage. */
  readonly share: number;
}

export interface Recogniser {
  /** Read one screenshot, cleaned up the way its kind of screen reads best. */
  read(image: RgbaImage, source: ScanSource): Promise<OcrWord[]>;
  close(): Promise<void>;
}

/** Decode a pasted, dropped or picked image to RGBA. */
export async function decodeImage(file: Blob): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('This browser cannot read images.');
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return { data, width, height };
  } finally {
    bitmap.close();
  }
}

function toPng(image: RgbaImage): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('This browser cannot draw images.'));
  context.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not prepare the image.'))), 'image/png')
  );
}

/**
 * Start the OCR engine. `base` is the folder holding the copied files, such as "/ocr/7.0.0/".
 * The first call downloads the engine and the English model; later calls in the same browser are
 * answered by the service worker's cache.
 */
export async function createRecogniser(base: string, onProgress: (progress: OcrProgress) => void): Promise<Recogniser> {
  const loaded = await import('tesseract.js');
  const tesseract = ('default' in loaded ? loaded.default : loaded) as typeof loaded;
  const folder = base.replace(/\/$/, '');
  const worker = await tesseract.createWorker('eng', tesseract.OEM.LSTM_ONLY, {
    workerPath: `${folder}/worker.min.js`,
    // Same origin, so no blob wrapper is needed: the worker loads from its own URL, which keeps
    // it plainly under the service worker's scope and needs no blob: allowance in any future CSP.
    workerBlobURL: false,
    corePath: folder,
    langPath: folder,
    cacheMethod: 'none',
    logger: (message) => {
      const reading = message.status.startsWith('recognizing');
      onProgress({ stage: reading ? 'reading' : 'loading', share: message.progress });
    },
  });
  await worker.setParameters({ tessedit_pageseg_mode: tesseract.PSM.SPARSE_TEXT });

  return {
    async read(image, source) {
      const png = await toPng(preprocess(image, PREPROCESS[source]));
      const { data } = await worker.recognize(png, {}, { blocks: true, text: false });
      return wordsFromBlocks(data.blocks);
    },
    async close() {
      await worker.terminate();
    },
  };
}
