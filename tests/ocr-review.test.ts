/**
 * The scan review (build plan 12.9, "Review & Apply"): what is pre-ticked, what waits for the
 * player, and what an Apply would save. The safety rule under test is that a recipe target, whose
 * status decides its ingredients' verdicts, is never ticked for the player.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { WeaponIndex } from '../src/data/types';
import type { Detection, MatchResult } from '../src/ocr/match';
import { buildReview, planFromReview, type ScannedImage, type WeaponInfo } from '../src/ocr/review';
import { EMPTY_ARSENAL, setStatus, type StoredArsenal } from '../src/store/arsenal';

const NOW = '2026-12-01T09:00:00.000Z';
const ROOT = path.resolve(import.meta.dirname, '..');
const index = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'index.json'), 'utf8')
) as WeaponIndex;
const info = new Map<string, WeaponInfo>(
  index.weapons.map((w) => [w.slug, { name: w.name, target: w.madeFrom.length > 0, ingredient: w.usedToBuild.length > 0 }])
);

const BOX = { x0: 0, y0: 0, x1: 10, y1: 10 };
const exact = (slug: string, extra: Partial<Detection> = {}): Detection => ({
  kind: 'exact',
  candidates: [slug],
  text: slug.toUpperCase(),
  box: BOX,
  ...extra,
});
const image = (source: ScannedImage['source'], detections: Detection[], ignored: string[] = []): ScannedImage => ({
  source,
  result: { detections, ignored } satisfies MatchResult,
});
const stored = (...entries: [string, Parameters<typeof setStatus>[2]][]): StoredArsenal =>
  entries.reduce<StoredArsenal>((a, [slug, status]) => setStatus(a, slug, status, NOW), EMPTY_ARSENAL);

const row = (review: ReturnType<typeof buildReview>, slug: string) => review.weapons.find((r) => r.slug === slug)!;

describe('grouping and ticking', () => {
  it('never ticks a recipe target, and ticks other new weapons', () => {
    const review = buildReview(EMPTY_ARSENAL, [image('inventory', [exact('akbolto'), exact('braton')])], {}, info);
    expect(row(review, 'akbolto')).toMatchObject({ group: 'verdicts', proposed: 'owned', preTicked: false });
    expect(row(review, 'braton')).toMatchObject({ group: 'new', proposed: 'owned', preTicked: true });
    expect(planFromReview(review, {})).toEqual({ statuses: { braton: 'owned' }, qty: {} });
    expect(planFromReview(review, { akbolto: { ticked: true } }).statuses).toEqual({ akbolto: 'owned', braton: 'owned' });
  });

  it('files what is already recorded under Already recorded, and saves nothing for it', () => {
    const review = buildReview(stored(['bolto', 'mastered']), [image('inventory', [exact('bolto')])], {}, info);
    expect(row(review, 'bolto')).toMatchObject({ group: 'recorded', proposed: 'mastered', preTicked: false });
    expect(planFromReview(review, { bolto: { ticked: true } })).toEqual({ statuses: {}, qty: {} });
  });

  it('ignores a Profile name with no rank: Profile lists never-levelled weapons too', () => {
    const pick: Detection = { kind: 'pick', reason: 'typo', candidates: ['lato'], text: 'LAT0O', box: BOX };
    const review = buildReview(EMPTY_ARSENAL, [image('profile', [exact('braton'), pick])], {}, info);
    expect(review.weapons).toEqual([]);
    expect(review.picks).toEqual([]);
  });

  it('proposes nothing for a weapon only seen on Profile below max rank', () => {
    const review = buildReview(EMPTY_ARSENAL, [image('profile', [exact('braton', { rank: 12 })])], {}, info);
    expect(row(review, 'braton')).toMatchObject({ proposed: null, preTicked: false });
    expect(planFromReview(review, { braton: { ticked: true } }).statuses).toEqual({});
    expect(planFromReview(review, { braton: { ticked: true, status: 'sold' } }).statuses).toEqual({ braton: 'sold' });
  });

  it('reads Inventory plus a mastered Profile as Mastered, and Profile alone as Sold', () => {
    const review = buildReview(
      EMPTY_ARSENAL,
      [image('inventory', [exact('braton')]), image('profile', [exact('braton', { rank: 30 }), exact('lato', { max: true })])],
      {},
      info
    );
    expect(row(review, 'braton').proposed).toBe('mastered');
    expect(row(review, 'lato').proposed).toBe('sold');
  });

  it('asks about weapons mastered on Profile but unseen in the Inventory, rather than ticking Sold', () => {
    const review = buildReview(EMPTY_ARSENAL, [image('profile', [exact('braton', { max: true })])], {}, info);
    expect(row(review, 'braton')).toMatchObject({ group: 'profile-only', proposed: 'sold', preTicked: false });
    expect(planFromReview(review, {}).statuses).toEqual({});
    expect(planFromReview(review, { braton: { ticked: true, status: 'mastered' } }).statuses).toEqual({ braton: 'mastered' });
  });

  it('still raises a held weapon to Mastered when Profile shows it at max rank', () => {
    const review = buildReview(stored(['braton', 'owned']), [image('profile', [exact('braton', { max: true })])], {}, info);
    expect(row(review, 'braton')).toMatchObject({ group: 'new', proposed: 'mastered', preTicked: true });
  });

  it('applies a status the player set by hand, as set', () => {
    const review = buildReview(stored(['braton', 'owned']), [image('inventory', [exact('braton', { rank: 30 })])], {}, info);
    expect(planFromReview(review, { braton: { ticked: true, status: 'sold' } }).statuses).toEqual({ braton: 'sold' });
  });
});

describe('copies', () => {
  it('raises the count for an ingredient, and only for an ingredient', () => {
    const review = buildReview(
      EMPTY_ARSENAL,
      [image('inventory', [exact('bolto'), exact('bolto'), exact('braton'), exact('braton')])],
      {},
      info
    );
    expect(row(review, 'bolto').copies).toBe(2);
    expect(row(review, 'braton').copies).toBeUndefined();
  });

  it('drops the count when the player marks the weapon sold', () => {
    const review = buildReview(EMPTY_ARSENAL, [image('inventory', [exact('bolto'), exact('bolto')])], {}, info);
    expect(planFromReview(review, { bolto: { ticked: true, status: 'sold' } })).toEqual({
      statuses: { bolto: 'sold' },
      qty: {},
    });
  });
});

describe('picks', () => {
  const pick: Detection = {
    kind: 'pick',
    reason: 'longer-name',
    candidates: ['braton-prime', 'braton'],
    text: 'BRATON PRIMF',
    box: BOX,
  };

  it('lists a reading once, however many screenshots show it', () => {
    const review = buildReview(EMPTY_ARSENAL, [image('inventory', [pick]), image('inventory', [pick])], {}, info);
    expect(review.picks).toHaveLength(1);
    expect(review.picks).toHaveLength(1);
    expect(review.picks[0]).toMatchObject({ count: 2, candidates: ['braton-prime', 'braton'] });
    expect(review.weapons).toEqual([]);
  });

  it('turns a pick into a weapon once the player chooses', () => {
    const first = buildReview(EMPTY_ARSENAL, [image('inventory', [pick])], {}, info);
    const review = buildReview(EMPTY_ARSENAL, [image('inventory', [pick])], { [first.picks[0]!.id]: 'braton-prime' }, info);
    expect(review.picks).toEqual([]);
    expect(row(review, 'braton-prime')).toMatchObject({ group: 'new', proposed: 'owned', preTicked: true });
  });

  it('collects ignored text once', () => {
    const review = buildReview(EMPTY_ARSENAL, [image('inventory', [], ['ZXQW']), image('profile', [], ['ZXQW'])], {}, info);
    expect(review.ignored).toEqual(['ZXQW']);
  });
});
