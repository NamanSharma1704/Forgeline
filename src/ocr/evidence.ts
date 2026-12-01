/**
 * What a scan session proves about each weapon (build plan 12.9, "Scan Sources & Merge").
 *
 * Inventory shows what the player holds now, each name with its rank in brackets ("Bolto [30]").
 * Profile → Equipment lists every weapon of a category: mastered ones with "MAX RANK", partly
 * levelled ones with "RANK 32", and never-levelled ones dim with no rank at all. So a Profile name
 * without a rank proves nothing and is not a sighting (review.ts drops it), and a weapon counts as
 * mastered only when a screen shows it at max rank.
 *
 *   in Inventory   shown mastered   proposed
 *   yes            yes              mastered
 *   yes            no               owned
 *   no             yes              sold
 *   no             no               nothing: on Profile below max rank, the player sets it
 *
 * Sold is the cautious answer for a mastered weapon the Inventory did not show: it counts as
 * mastered without claiming a copy the player may no longer have (verdict-rules.md, fixture row 6).
 *
 * Pure: no OCR, no React, no storage.
 */

import { variantOf } from '../data/variants';
import type { ScanProposal } from '../store/scan';

export type ScanSource = 'inventory' | 'profile';

export const SOURCE_LABEL: Record<ScanSource, string> = {
  inventory: 'Inventory',
  profile: 'Profile → Equipment',
};

/** One weapon seen once, on one screenshot. */
export interface Sighting {
  readonly slug: string;
  readonly source: ScanSource;
  /** Which screenshot of the session, so copies are counted per image. */
  readonly image: number;
  /** The screen showed it at max rank. */
  readonly mastered: boolean;
}

export interface Evidence {
  readonly inventory: boolean;
  readonly profile: boolean;
  readonly masteredShown: boolean;
  /**
   * Copies held: the most tiles of this weapon on any one Inventory screenshot. Summing would
   * count a tile twice where scrolled screenshots overlap. Zero when no Inventory image showed it.
   */
  readonly copies: number;
}

/** Max rank: 40 for the Kuva, Tenet and Coda lines and Paracesis, 30 for everything else. */
export function maxRank(name: string): number {
  return variantOf(name).variant === 'lich' || name === 'Paracesis' ? 40 : 30;
}

/** Whether a rank read beside a weapon's name shows it mastered. `max` is a "MAX" label. */
export function shownMastered(name: string, rank: number | undefined, max: boolean): boolean {
  return max || (rank !== undefined && rank >= maxRank(name));
}

export function gatherEvidence(sightings: readonly Sighting[]): Map<string, Evidence> {
  const bySlug = new Map<string, Sighting[]>();
  for (const sighting of sightings) {
    const list = bySlug.get(sighting.slug);
    if (list) list.push(sighting);
    else bySlug.set(sighting.slug, [sighting]);
  }
  const evidence = new Map<string, Evidence>();
  for (const [slug, list] of bySlug) {
    const perImage = new Map<number, number>();
    for (const sighting of list) {
      if (sighting.source === 'inventory') {
        perImage.set(sighting.image, (perImage.get(sighting.image) ?? 0) + 1);
      }
    }
    evidence.set(slug, {
      inventory: list.some((s) => s.source === 'inventory'),
      profile: list.some((s) => s.source === 'profile'),
      masteredShown: list.some((s) => s.mastered),
      copies: Math.max(0, ...perImage.values()),
    });
  }
  return evidence;
}

/** The status the session proposes, or null when it proves too little to propose one. */
export function proposeStatus(evidence: Evidence): ScanProposal | null {
  if (evidence.inventory) return evidence.masteredShown ? 'mastered' : 'owned';
  return evidence.masteredShown ? 'sold' : null;
}
