/**
 * Reading weapon names out of OCR words (build plan 12.9, "Name Matching"), against the real
 * catalogue. Most cases lay words out on a grid of tiles the way an Inventory screen does; the last
 * block runs the matcher over recorded OCR output from tests/fixtures/ocr/ and holds it to the bar.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { WeaponIndex } from '../src/data/types';
import { createMatcher, nameKey, STOPWORDS, type Detection, type OcrWord } from '../src/ocr/match';
import { BAR, scoreImage, type Expected } from '../src/ocr/score';
import { normalise } from '../src/search/rank';

const ROOT = path.resolve(import.meta.dirname, '..');
const index = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'index.json'), 'utf8')
) as WeaponIndex;
const match = createMatcher(index.weapons);

/**
 * A screen of tiles. Each cell is one tile's text: lines split by "\n", words by spaces. A word may
 * end in "@NN" to give its OCR confidence. Tiles are 200 by 160 pixels, text 20 pixels high,
 * centred under the picture.
 */
function screen(grid: readonly (readonly string[])[], confidence = 95): OcrWord[] {
  const words: OcrWord[] = [];
  grid.forEach((row, r) => {
    row.forEach((cell, c) => {
      cell.split('\n').forEach((line, l) => {
        const parts = line.split(' ').filter(Boolean);
        const widths = parts.map((p) => p.replace(/@\d+$/, '').length * 12);
        const total = widths.reduce((a, b) => a + b, 0) + (parts.length - 1) * 8;
        let x = c * 200 + 100 - total / 2;
        const y = r * 160 + 100 + l * 24;
        parts.forEach((part, p) => {
          const [, text, conf] = /^(.*?)(?:@(\d+))?$/.exec(part)!;
          words.push({ text: text!, x0: x, y0: y, x1: x + widths[p]!, y1: y + 20, confidence: conf ? Number(conf) : confidence });
          x += widths[p]! + 8;
        });
      });
    });
  });
  return words;
}

const exact = (detections: readonly Detection[]) =>
  detections.filter((d) => d.kind === 'exact').map((d) => d.candidates[0]);

describe('the misread map and the stoplist', () => {
  it('gives every weapon its own key', () => {
    const keys = new Map<string, string>();
    for (const weapon of index.weapons) {
      const key = nameKey(weapon.name);
      expect(keys.get(key), `${weapon.name} and ${keys.get(key)} read the same`).toBeUndefined();
      keys.set(key, weapon.name);
    }
  });

  it('never drops a word that is part of a weapon name', () => {
    for (const weapon of index.weapons) {
      for (const word of normalise(weapon.name).split(' ')) {
        expect(STOPWORDS.has(word), `${weapon.name} uses "${word}"`).toBe(false);
      }
    }
  });

  it('keeps the numbers in names, rather than taking them for ranks', () => {
    const { detections } = match(screen([['AX-52', 'VESPER 77', 'PURGATOR 1']]));
    expect(exact(detections)).toEqual(['ax-52', 'vesper-77', 'purgator-1']);
    expect(detections.every((d) => d.rank === undefined)).toBe(true);
  });

  it('reads common misreads as the same name', () => {
    expect(nameKey('MKI-BRAT0N')).toBe(nameKey('Mk1-Braton'));
    expect(nameKey('AK80LT0')).toBe(nameKey('Akbolto'));
    expect(nameKey('AK BOLTO')).toBe(nameKey('Akbolto'));
  });
});

describe('reading a screen of tiles', () => {
  it('reads a row of tiles as separate names', () => {
    expect(exact(match(screen([['BOLTO', 'BRATON', 'LATO']])).detections)).toEqual(['bolto', 'braton', 'lato']);
  });

  it('reads misread names exactly', () => {
    expect(exact(match(screen([['MKI-BRAT0N', 'AK80LT0']])).detections)).toEqual(['mk1-braton', 'akbolto']);
  });

  it('joins a name that wraps onto a second line, and never stops at the first', () => {
    const { detections } = match(screen([['BRATON\nPRIME', 'KUVA\nBRAMMA', 'DUAL\nSKANA']]));
    expect(exact(detections)).toEqual(['braton-prime', 'kuva-bramma', 'dual-skana']);
  });

  it('keeps tiles in the next row apart', () => {
    expect(exact(match(screen([['BOLTO'], ['PRIME']])).detections)).toEqual(['bolto']);
  });

  it('counts each tile, so duplicates are copies', () => {
    expect(exact(match(screen([['BOLTO', 'BOLTO', 'LATO']])).detections)).toEqual(['bolto', 'bolto', 'lato']);
  });

  it('drops screen words, and lists other text as ignored', () => {
    const { detections, ignored } = match(screen([['SELL', 'CREDITS', 'ZXQW VVKQ']]));
    expect(detections).toEqual([]);
    expect(ignored).toEqual(['ZXQW VVKQ']);
  });
});

describe('when a match could be wrong, the player picks', () => {
  it('a word beside the name that would make a longer one', () => {
    const [detection] = match(screen([['BRATON PRIMF']])).detections;
    expect(detection).toMatchObject({ kind: 'pick', reason: 'longer-name' });
    expect(detection!.candidates[0]).toBe('braton-prime');
    expect(detection!.candidates).toContain('braton');
  });

  it('a word beside the name that could be the start of a longer one', () => {
    const [detection] = match(screen([['BRATON PRI']])).detections;
    expect(detection).toMatchObject({ kind: 'pick', reason: 'longer-name' });
    expect(detection!.candidates[0]).toBe('braton-prime');
  });

  it('a typo', () => {
    const [detection] = match(screen([['BOLOT']])).detections;
    expect(detection).toMatchObject({ kind: 'pick', reason: 'typo' });
    expect(detection!.candidates[0]).toBe('bolto');
  });

  it('a name cut off with an ellipsis', () => {
    const [detection] = match(screen([['BRATON...']])).detections;
    expect(detection).toMatchObject({ kind: 'pick', reason: 'cut-off' });
    expect(detection!.candidates).toEqual(expect.arrayContaining(['braton', 'braton-prime']));
  });

  it('a very short name read without confidence', () => {
    expect(match(screen([['BO@60']])).detections[0]).toMatchObject({ kind: 'pick', reason: 'short' });
    expect(match(screen([['BO@96']])).detections[0]).toMatchObject({ kind: 'exact', candidates: ['bo'] });
  });

  it('never matches community shorthand, which the game never shows', () => {
    for (const alias of ['AKBO', 'DSS', 'BWAR']) {
      expect(exact(match(screen([[alias]])).detections)).toEqual([]);
    }
  });
});

describe('ranks beside a name', () => {
  it('reads a rank under the name', () => {
    expect(match(screen([['BOLTO\nRANK 30', 'LATO\n12']])).detections).toMatchObject([
      { candidates: ['bolto'], rank: 30 },
      { candidates: ['lato'], rank: 12 },
    ]);
  });

  it('reads a rank in brackets on the name line, misread brackets included', () => {
    const { detections } = match(screen([['Bolto [30]', 'Lato 130]', 'Viper [40', 'Hek (0]']]));
    expect(detections.map((d) => [d.candidates[0], d.rank])).toEqual([
      ['bolto', 30],
      ['lato', 30],
      ['viper', 40],
      ['hek', 0],
    ]);
  });

  it('prefers the rank on the name line to a stray number nearby', () => {
    const words = [...screen([['Bolto [30]']]), { text: '3', x0: 70, y0: 60, x1: 80, y1: 80, confidence: 40 }];
    expect(match(words).detections[0]!.rank).toBe(30);
  });

  it('reads MAX, and ignores a rank it cannot pin to one number', () => {
    const [bolto, lato] = match(screen([['BOLTO\nMAX', 'LATO\n12 30']])).detections;
    expect(bolto).toMatchObject({ max: true });
    expect(lato!.rank).toBeUndefined();
  });
});

/**
 * Recorded OCR output from `npm run ocr:eval`: the synthetic screen in tests/fixtures/ocr/, which
 * CI has, and the player's own game captures in captures/, which stay on the machine that has them
 * (gitignored: they show the player's in-game name). Both are held to the same bar.
 */
describe('recorded OCR output', () => {
  const names = new Map(index.weapons.map((w) => [w.slug, w.name]));
  const recorded = [path.join(ROOT, 'tests', 'fixtures', 'ocr'), path.join(ROOT, 'captures')].flatMap((dir) =>
    fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((file) => file.endsWith('.words.json') && fs.existsSync(path.join(dir, file.replace('.words.json', '.expected.json'))))
          .map((file) => ({ dir, name: file.replace('.words.json', '') }))
      : []
  );

  const scores = recorded.map(({ dir, name }) => {
    const words = JSON.parse(fs.readFileSync(path.join(dir, `${name}.words.json`), 'utf8')) as OcrWord[];
    const expected = JSON.parse(fs.readFileSync(path.join(dir, `${name}.expected.json`), 'utf8')) as Expected;
    return { name, score: scoreImage(match(words), expected, names) };
  });

  if (scores.length === 0) it.skip('no recorded OCR output yet', () => {});
  else {
    it.each(scores.map((s) => [s.name, s.score] as const))('%s: nothing wrong read exactly or as mastered', (_, score) => {
      expect(score.wrongExact, `read exactly but not on screen: ${score.wrongExact.join(', ')}`).toEqual([]);
      expect(score.falseMastered, `read as mastered but not: ${score.falseMastered.join(', ')}`).toEqual([]);
      expect(score.recall, `found under the floor; missing: ${score.missing.join(', ')}`).toBeGreaterThanOrEqual(BAR.perScreen);
    });

    it(`finds at least ${BAR.overall * 100} percent of the weapons across all recorded screens`, () => {
      const counted = scores.reduce((sum, s) => sum + s.score.counted, 0);
      const missing = scores.reduce((sum, s) => sum + s.score.missing.length, 0);
      expect((counted - missing) / counted).toBeGreaterThanOrEqual(BAR.overall);
    });
  }
});
