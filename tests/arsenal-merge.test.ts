/**
 * Screenshot scans (build plan 12.9): what a session of screenshots proposes, and how that merges
 * into a stored arsenal. The rule under test is that a scan only ever adds: it never lowers a
 * status, never drops a copy count or a favourite, and never removes a weapon.
 */

import { describe, expect, it } from 'vitest';
import { gatherEvidence, maxRank, proposeStatus, shownMastered, type Sighting } from '../src/ocr/evidence';
import {
  EMPTY_ARSENAL,
  favouriteIn,
  qtyIn,
  setFavourite,
  setQty,
  setStatus,
  statusIn,
  type StoredArsenal,
} from '../src/store/arsenal';
import { applyScan, mergeScanStatus, planScanMerge, type ScanProposal } from '../src/store/scan';
import type { OwnershipStatus } from '../src/data/types';

const NOW = '2026-12-01T09:00:00.000Z';

const build = (...steps: [string, OwnershipStatus, number?][]): StoredArsenal =>
  steps.reduce<StoredArsenal>((arsenal, [slug, status, qty]) => {
    const next = setStatus(arsenal, slug, status, NOW);
    return qty ? setQty(next, slug, qty, NOW) : next;
  }, EMPTY_ARSENAL);

describe('merging one proposal into what is stored', () => {
  // The table in build plan 12.9, row by row.
  const table: [OwnershipStatus, ScanProposal, OwnershipStatus][] = [
    ['notOwned', 'owned', 'owned'],
    ['notOwned', 'mastered', 'mastered'],
    ['notOwned', 'sold', 'sold'],
    ['owned', 'owned', 'owned'],
    ['owned', 'mastered', 'mastered'],
    ['owned', 'sold', 'mastered'],
    ['mastered', 'owned', 'mastered'],
    ['mastered', 'mastered', 'mastered'],
    ['mastered', 'sold', 'mastered'],
    ['sold', 'owned', 'mastered'],
    ['sold', 'mastered', 'mastered'],
    ['sold', 'sold', 'sold'],
  ];
  it.each(table)('stored %s, proposed %s: %s', (stored, proposed, result) => {
    expect(mergeScanStatus(stored, proposed)).toBe(result);
  });

  it('never moves a held weapon to Sold', () => {
    for (const stored of ['owned', 'mastered'] as const) {
      for (const proposed of ['owned', 'mastered', 'sold'] as const) {
        expect(mergeScanStatus(stored, proposed)).not.toBe('sold');
      }
    }
  });

  it('never lowers progress, ordered notOwned, owned, mastered, with sold as mastered', () => {
    const rank: Record<OwnershipStatus, number> = { notOwned: 0, owned: 1, mastered: 2, sold: 2 };
    for (const stored of ['notOwned', 'owned', 'mastered', 'sold'] as const) {
      for (const proposed of ['owned', 'mastered', 'sold'] as const) {
        expect(rank[mergeScanStatus(stored, proposed)]).toBeGreaterThanOrEqual(rank[stored]);
      }
    }
  });
});

describe('planning a scan', () => {
  it('lists only what would change', () => {
    const arsenal = build(['bolto', 'mastered'], ['lato', 'owned']);
    const plan = planScanMerge(arsenal, {
      bolto: { status: 'owned' },
      lato: { status: 'owned' },
      braton: { status: 'owned' },
      akbolto: { status: 'sold' },
    });
    expect(plan.statuses).toEqual({ braton: 'owned', akbolto: 'sold' });
    expect(plan.qty).toEqual({});
  });

  it('only ever raises a copy count, and only for weapons that will be held', () => {
    const arsenal = build(['bolto', 'owned', 3], ['lato', 'owned']);
    const plan = planScanMerge(arsenal, {
      bolto: { status: 'owned', copies: 2 },
      lato: { status: 'owned', copies: 2 },
      viper: { status: 'sold', copies: 2 },
      skana: { status: 'owned', copies: 1 },
    });
    expect(plan.qty).toEqual({ lato: 2 });
  });

  it('starts a weapon bought back after a sale at one copy', () => {
    const arsenal = build(['bolto', 'sold']);
    expect(planScanMerge(arsenal, { bolto: { status: 'owned', copies: 2 } })).toEqual({
      statuses: { bolto: 'mastered' },
      qty: { bolto: 2 },
    });
  });
});

describe('applying a scan', () => {
  it('keeps favourites and copy counts the player already recorded', () => {
    let arsenal = build(['bolto', 'owned', 2], ['lato', 'mastered']);
    arsenal = setFavourite(arsenal, 'bolto', true, NOW);
    arsenal = setFavourite(arsenal, 'lato', true, NOW);
    const plan = planScanMerge(arsenal, {
      bolto: { status: 'sold', copies: 1 },
      lato: { status: 'sold' },
    });
    const next = applyScan(arsenal, plan, NOW);
    expect(statusIn(next, 'bolto')).toBe('mastered');
    expect(qtyIn(next, 'bolto')).toBe(2);
    expect(favouriteIn(next, 'bolto')).toBe(true);
    expect(statusIn(next, 'lato')).toBe('mastered');
    expect(favouriteIn(next, 'lato')).toBe(true);
  });

  it('never removes a weapon the scan did not see', () => {
    const arsenal = build(['bolto', 'mastered'], ['akbolto', 'sold']);
    const next = applyScan(arsenal, planScanMerge(arsenal, { lato: { status: 'owned' } }), NOW);
    expect(next.entries).toEqual({ ...arsenal.entries, lato: { status: 'owned' } });
  });

  it('applies a status the player set by hand, as set', () => {
    const arsenal = build(['bolto', 'owned', 2]);
    const next = applyScan(arsenal, { statuses: { bolto: 'sold' }, qty: {} }, NOW);
    expect(statusIn(next, 'bolto')).toBe('sold');
  });

  it('ignores a copy count for a weapon the player marked sold in the review', () => {
    const next = applyScan(EMPTY_ARSENAL, { statuses: { bolto: 'sold' }, qty: { bolto: 2 } }, NOW);
    expect(next.entries.bolto).toEqual({ status: 'sold' });
  });

  it('never mutates the arsenal it was given', () => {
    const arsenal = build(['bolto', 'owned']);
    const before = JSON.stringify(arsenal);
    applyScan(arsenal, planScanMerge(arsenal, { bolto: { status: 'mastered', copies: 2 } }), NOW);
    expect(JSON.stringify(arsenal)).toBe(before);
  });
});

describe('what a session of screenshots proves', () => {
  const seen = (slug: string, source: Sighting['source'], image: number, mastered = false): Sighting => ({
    slug,
    source,
    image,
    mastered,
  });

  // The table in build plan 12.9, row by row.
  it('in Inventory and shown mastered: Mastered', () => {
    const evidence = gatherEvidence([seen('bolto', 'inventory', 0), seen('bolto', 'profile', 1, true)]);
    expect(proposeStatus(evidence.get('bolto')!)).toBe('mastered');
  });

  it('in Inventory, not shown mastered: Owned', () => {
    const evidence = gatherEvidence([seen('bolto', 'inventory', 0), seen('bolto', 'profile', 1)]);
    expect(proposeStatus(evidence.get('bolto')!)).toBe('owned');
  });

  it('shown mastered, not in Inventory: Sold', () => {
    const evidence = gatherEvidence([seen('bolto', 'profile', 1, true)]);
    expect(proposeStatus(evidence.get('bolto')!)).toBe('sold');
  });

  it('on Profile only, not shown mastered: nothing proposed', () => {
    const evidence = gatherEvidence([seen('bolto', 'profile', 1)]);
    expect(proposeStatus(evidence.get('bolto')!)).toBeNull();
  });

  it('counts copies per image, taking the most seen on any one', () => {
    const evidence = gatherEvidence([
      // Two tiles on the first screenshot, and one of them again on an overlapping second one.
      seen('bolto', 'inventory', 0),
      seen('bolto', 'inventory', 0),
      seen('bolto', 'inventory', 1),
      seen('bolto', 'profile', 2, true),
    ]);
    expect(evidence.get('bolto')!.copies).toBe(2);
  });

  it('reads max rank as 40 for the Kuva, Tenet and Coda lines and Paracesis, 30 otherwise', () => {
    expect(maxRank('Bolto')).toBe(30);
    expect(maxRank('Kuva Bramma')).toBe(40);
    expect(maxRank('Tenet Arca Plasmor')).toBe(40);
    expect(maxRank('Paracesis')).toBe(40);
    expect(shownMastered('Kuva Bramma', 30, false)).toBe(false);
    expect(shownMastered('Kuva Bramma', 40, false)).toBe(true);
    expect(shownMastered('Bolto', 30, false)).toBe(true);
    expect(shownMastered('Bolto', undefined, true)).toBe(true);
    expect(shownMastered('Bolto', undefined, false)).toBe(false);
  });
});
