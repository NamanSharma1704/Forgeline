/**
 * The scanner's scoring harness (build plan 12.9, "Verification"). Run with `npm run ocr:eval`.
 *
 * For every screenshot that has an <name>.expected.json beside it, in tests/fixtures/ocr/ (the
 * synthetic screen) and in captures/ (the player's own game captures, gitignored):
 *
 *   1. decode it with Sharp and clean it up with the scanner's own preprocessing
 *   2. read it with tesseract.js, set up as in the browser (LSTM only, sparse text, best_int model)
 *   3. write the words to <name>.words.json beside it, the recorded output tests/ocr-match.test.ts
 *      checks. Recordings of captures stay in captures/: they hold whatever the screen showed,
 *      the player's in-game name included.
 *   4. match and score it: weapons read exactly that are not on screen (must be none), weapons read
 *      as mastered that are not (must be none), and the share of weapons on screen found
 *
 * Preprocessing steps can be switched for an experiment, without overwriting the recordings:
 *
 *   OCR_STEPS=upscale,grayscale OCR_RECORD=0 npm run ocr:eval
 *
 * OCR_ONLY=55,56 limits the run to screenshots whose names contain one of those strings.
 * OCR_REPLAY=1 skips the OCR and scores the recorded words, which takes seconds instead of minutes:
 * the way to tune the matcher. OCR_SHOW=1 prints every detection and the ignored text.
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import Tesseract from 'tesseract.js';
import { expect, it } from 'vitest';
import type { WeaponIndex } from '../src/data/types';
import { createMatcher, type OcrWord } from '../src/ocr/match';
import type { ScanSource } from '../src/ocr/evidence';
import { preprocess, PREPROCESS, type PreprocessOptions } from '../src/ocr/preprocess';
import { BAR, scoreImage, type Expected } from '../src/ocr/score';
import { wordsFromBlocks } from '../src/ocr/words';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIRS = [path.join(ROOT, 'tests', 'fixtures', 'ocr'), path.join(ROOT, 'captures')];
const IMAGE = /\.(png|jpe?g|webp)$/i;

// OCR_STEPS overrides the clean-up for every screenshot; otherwise each uses its screen's own, as the
// scanner does.
const steps = process.env.OCR_STEPS?.split(',').map((s) => s.trim());
const override: PreprocessOptions | null = steps
  ? {
      upscale: steps.includes('upscale'),
      grayscale: steps.includes('grayscale'),
      invert: steps.includes('invert'),
      threshold: steps.includes('threshold'),
    }
  : null;
const optionsFor = (source: ScanSource) => override ?? PREPROCESS[source];
const record = process.env.OCR_RECORD !== '0';
const only = process.env.OCR_ONLY?.split(',').map((s) => s.trim());
const replay = process.env.OCR_REPLAY === '1';
const show = process.env.OCR_SHOW === '1';

it('scores every screenshot with an expected list', async () => {
  const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'index.json'), 'utf8')) as WeaponIndex;
  const names = new Map(index.weapons.map((w) => [w.slug, w.name]));
  const match = createMatcher(index.weapons);
  const screenshots = DIRS.flatMap((dir) =>
    fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((file) => IMAGE.test(file) && fs.existsSync(path.join(dir, file.replace(IMAGE, '.expected.json'))))
          .filter((file) => !only || only.some((part) => file.includes(part)))
          .map((file) => ({ dir, file }))
      : []
  );
  if (screenshots.length === 0) {
    console.log('No screenshots with an expected list. Nothing to score.');
    return;
  }

  let worker: Tesseract.Worker | null = null;
  const read = async (dir: string, file: string, source: ScanSource): Promise<{ words: OcrWord[]; seconds: number }> => {
    const recorded = path.join(dir, `${file.replace(IMAGE, '')}.words.json`);
    if (replay && fs.existsSync(recorded)) {
      return { words: JSON.parse(fs.readFileSync(recorded, 'utf8')) as OcrWord[], seconds: 0 };
    }
    worker ??= await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
      langPath: path.join(ROOT, 'node_modules', '@tesseract.js-data', 'eng', '4.0.0_best_int'),
      cacheMethod: 'none',
    });
    await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });
    const { data, info } = await sharp(path.join(dir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const clean = preprocess({ data: new Uint8ClampedArray(data), width: info.width, height: info.height }, optionsFor(source));
    const png = await sharp(Buffer.from(clean.data.buffer, clean.data.byteOffset, clean.data.byteLength), {
      raw: { width: clean.width, height: clean.height, channels: 4 },
    })
      .png()
      .toBuffer();
    const started = Date.now();
    const { data: page } = await worker.recognize(png, {}, { blocks: true, text: false });
    const words = wordsFromBlocks(page.blocks);
    if (record) fs.writeFileSync(recorded, `${JSON.stringify(words, null, 1)}\n`);
    return { words, seconds: (Date.now() - started) / 1000 };
  };

  const rows: Record<string, unknown>[] = [];
  let failed = false;
  let found = 0;
  let total = 0;
  const perSource = new Map<string, { found: number; total: number }>();
  try {
    for (const { dir, file } of screenshots) {
      const name = file.replace(IMAGE, '');
      const expected = JSON.parse(fs.readFileSync(path.join(dir, `${name}.expected.json`), 'utf8')) as Expected;
      const { words, seconds } = await read(dir, file, expected.source);
      const result = match(words);
      const score = scoreImage(result, expected, names);
      if (show) {
        console.log(`\n${name}`);
        for (const d of result.detections) {
          const mark = d.kind === 'exact' ? (d.candidates[0]! in expected.weapons ? 'ok  ' : 'BAD ') : 'pick';
          const rank = `${d.rank !== undefined ? ` rank ${d.rank}` : ''}${d.max ? ' MAX' : ''}`;
          console.log(`  ${mark} ${d.candidates.join(' | ')}  <- "${d.text}"${rank}`);
        }
        console.log(`  missing: ${score.missing.join(', ') || 'none'}`);
        console.log(`  ignored: ${result.ignored.join(' / ')}`);
      }
      found += score.counted - score.missing.length;
      total += score.counted;
      const bySource = perSource.get(expected.source) ?? { found: 0, total: 0 };
      perSource.set(expected.source, {
        found: bySource.found + score.counted - score.missing.length,
        total: bySource.total + score.counted,
      });
      if (score.wrongExact.length > 0 || score.falseMastered.length > 0 || score.recall < BAR.perScreen) failed = true;
      rows.push({
        screenshot: name,
        source: expected.source,
        exact: score.exact,
        picks: score.picks,
        recall: `${Math.round(score.recall * 100)}%`,
        mastery: `${score.masteredRead.read}/${score.masteredRead.of}`,
        'wrong exact': score.wrongExact.join(', ') || 'none',
        'false mastered': score.falseMastered.join(', ') || 'none',
        missing: score.missing.join(', ') || 'none',
        seconds,
      });
    }
  } finally {
    await (worker as Tesseract.Worker | null)?.terminate();
  }

  const describe = (options: PreprocessOptions) =>
    Object.entries(options).filter(([, on]) => on).map(([step]) => step).join(', ') || 'none';
  console.log(
    override
      ? `Preprocessing, every screen: ${describe(override)}`
      : `Preprocessing: Profile ${describe(PREPROCESS.profile)}; Inventory ${describe(PREPROCESS.inventory)}`
  );
  console.table(rows);
  const wrong = rows.filter((row) => row['wrong exact'] !== 'none').length;
  const falseMastered = rows.filter((row) => row['false mastered'] !== 'none').length;
  const [masteredRead, masteredOf] = rows.reduce<[number, number]>(
    (sum, row) => {
      const [a, b] = String(row.mastery).split('/').map(Number);
      return [sum[0] + a!, sum[1] + b!];
    },
    [0, 0]
  );
  console.log(
    `SUMMARY found ${found}/${total} (${Math.round((found / total) * 100)}%), ` +
      `screens with a wrong exact read: ${wrong}, with a false mastered read: ${falseMastered}, ` +
      `mastery read ${masteredRead}/${masteredOf}`
  );
  for (const [source, sum] of perSource) {
    console.log(`SUMMARY ${source}: found ${sum.found}/${sum.total} (${Math.round((sum.found / sum.total) * 100)}%)`);
  }
  expect(failed, 'a screenshot read a wrong weapon, read one as mastered that is not, or found under half').toBe(false);
  expect(found / total, 'too few weapons found across all screenshots').toBeGreaterThanOrEqual(BAR.overall);
});
