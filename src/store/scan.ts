/**
 * Screenshot scans (build plan 12.9): how a scan's proposals merge into the stored arsenal.
 *
 * A scan proposes statuses read from the player's own screenshots, and the player confirms them
 * before anything is saved. Merging only ever raises: progress on a weapon lowers what its
 * ingredients are still needed for, so a scan that could lower a status, or clear a favourite,
 * would be a scan that could quietly lose the player's work.
 *
 * Kept apart from arsenal.ts so that only the scanner, which loads on demand, carries it; every
 * page loads the store.
 */

import type { OwnershipStatus } from '../data/types';
import { MAX_QTY, qtyIn, setQty, setStatuses, statusIn, type StoredArsenal } from './arsenal';

const held = (status: OwnershipStatus) => status === 'owned' || status === 'mastered';

/** What a scan can propose for a weapon. A scan never proposes Not owned. */
export type ScanProposal = Exclude<OwnershipStatus, 'notOwned'>;

/**
 * A proposal merged with what is stored, along notOwned, owned, mastered, with sold counting as
 * mastered but not held:
 *
 *   stored     proposed           result
 *   notOwned   anything           the proposal
 *   owned      owned              owned
 *   owned      mastered or sold   mastered (still held; the screen adds the mastery)
 *   mastered   anything           mastered
 *   sold       owned or mastered  mastered (bought back, and mastery is permanent)
 *   sold       sold               sold
 *
 * So a held weapon is never moved to Sold, which would drop its copy count and favourite.
 */
export function mergeScanStatus(stored: OwnershipStatus, proposed: ScanProposal): OwnershipStatus {
  switch (stored) {
    case 'notOwned':
      return proposed;
    case 'owned':
      return proposed === 'owned' ? 'owned' : 'mastered';
    case 'mastered':
      return 'mastered';
    case 'sold':
      return proposed === 'sold' ? 'sold' : 'mastered';
  }
}

export interface ScanItem {
  readonly status: ScanProposal;
  /** Copies seen, for ingredients only. */
  readonly copies?: number;
}

/** The changes a scan would make. Weapons it would leave as they are do not appear. */
export interface ScanPlan {
  readonly statuses: Readonly<Record<string, OwnershipStatus>>;
  /** Raised copy counts, for weapons that will be held. */
  readonly qty: Readonly<Record<string, number>>;
}

export function planScanMerge(
  arsenal: StoredArsenal,
  items: Readonly<Record<string, ScanItem>>
): ScanPlan {
  const statuses: Record<string, OwnershipStatus> = {};
  const qty: Record<string, number> = {};
  for (const [slug, item] of Object.entries(items)) {
    const stored = statusIn(arsenal, slug);
    const merged = mergeScanStatus(stored, item.status);
    if (merged !== stored) statuses[slug] = merged;
    if (item.copies && held(merged)) {
      // A weapon coming back from Sold starts at one copy: the sale dropped its count.
      const current = held(stored) ? qtyIn(arsenal, slug) : 1;
      const copies = Math.min(MAX_QTY, Math.floor(item.copies));
      if (copies > current) qty[slug] = copies;
    }
  }
  return { statuses, qty };
}

/**
 * Apply a scan as one change. Statuses are applied as given, since the player may have set one by
 * hand in the review; copy counts only ever rise, and only for weapons still held afterwards.
 */
export function applyScan(arsenal: StoredArsenal, plan: ScanPlan, nowIso: string): StoredArsenal {
  let next = setStatuses(arsenal, plan.statuses, nowIso);
  for (const [slug, copies] of Object.entries(plan.qty)) {
    if (copies > qtyIn(next, slug)) next = setQty(next, slug, copies, nowIso);
  }
  return next;
}
