/**
 * Copy the screenshot scanner's OCR files out of node_modules into public/ocr/<version>/, so the
 * site serves them itself (build plan 12.9). Left to its defaults, tesseract.js would fetch them
 * from jsDelivr, which would send every scan's first request to another site and make a deploy
 * depend on a server that is not ours. All three packages are pinned by the lockfile.
 *
 * Copied, for the LSTM-only engine the scanner uses:
 *   worker.min.js                                     the worker script (workerPath)
 *   tesseract-core{,-simd,-relaxedsimd}-lstm.wasm.js  the engine builds; tesseract.js picks the one
 *                                                     the device supports (corePath is the folder)
 *   eng.traineddata.gz                                the English model, 4.0.0_best_int (langPath)
 *
 * The folder carries the tesseract.js version, so an upgrade gets new URLs and never mixes with
 * files a browser cached from the old one. Older version folders are removed. public/ocr/ is
 * generated and gitignored. Runs before `next dev` and `next build` (package.json).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const modules = path.join(ROOT, 'node_modules');
const { version } = JSON.parse(fs.readFileSync(path.join(modules, 'tesseract.js', 'package.json'), 'utf8'));
const OUT_ROOT = path.join(ROOT, 'public', 'ocr');
const out = path.join(OUT_ROOT, version);

const core = path.join(modules, 'tesseract.js-core');
const files = [
  [path.join(modules, 'tesseract.js', 'dist', 'worker.min.js'), 'worker.min.js'],
  ...fs
    .readdirSync(core)
    .filter((name) => /^tesseract-core(-[a-z]+)?-lstm\.wasm\.js$/.test(name))
    .map((name) => [path.join(core, name), name]),
  [path.join(modules, '@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), 'eng.traineddata.gz'],
];

if (files.length < 5) {
  console.error(`copy-ocr-assets: expected the worker, three engine builds and the model, found ${files.length} files.`);
  process.exit(1);
}

fs.mkdirSync(out, { recursive: true });
for (const entry of fs.readdirSync(OUT_ROOT)) {
  if (entry !== version) fs.rmSync(path.join(OUT_ROOT, entry), { recursive: true, force: true });
}

let copied = 0;
for (const [from, name] of files) {
  const to = path.join(out, name);
  if (fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size) continue;
  fs.copyFileSync(from, to);
  copied++;
}
console.log(`copy-ocr-assets: ${files.length} files in public/ocr/${version}/ (${copied} copied).`);
