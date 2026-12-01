/**
 * Where the scanner's OCR files are served from, and how much the first scan downloads. Read at
 * build time by the My Arsenal page (a server component), from the folder
 * scripts/copy-ocr-assets.mjs fills, so the figure the scanner shows is the real one.
 */

import fs from 'node:fs';
import path from 'node:path';

export interface OcrAssets {
  /** The folder, as a URL: "/ocr/7.0.0/". */
  readonly base: string;
  /** The worker, the largest engine build and the model: the most a first scan can fetch. */
  readonly downloadBytes: number;
}

export function ocrAssets(): OcrAssets {
  const root = process.cwd();
  const { version } = JSON.parse(
    fs.readFileSync(path.join(root, 'node_modules', 'tesseract.js', 'package.json'), 'utf8')
  ) as { version: string };
  const folder = path.join(root, 'public', 'ocr', version);
  if (!fs.existsSync(folder)) {
    throw new Error(`public/ocr/${version}/ is missing. Run node scripts/copy-ocr-assets.mjs (npm run build does).`);
  }
  const size = (name: string) => fs.statSync(path.join(folder, name)).size;
  const engines = fs.readdirSync(folder).filter((name) => name.endsWith('-lstm.wasm.js'));
  return {
    base: `/ocr/${version}/`,
    downloadBytes: size('worker.min.js') + size('eng.traineddata.gz') + Math.max(...engines.map(size)),
  };
}
