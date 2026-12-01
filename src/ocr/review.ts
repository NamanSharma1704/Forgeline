/**
 * The review a player confirms before a scan saves anything (build plan 12.9, "Review & Apply").
 *
 *   verdicts      recipe targets whose status would rise. Never pre-ticked: one misread target can
 *                 turn an ingredient's Keep into Safe to sell, so the player ticks each one.
 *   new           every other weapon the scan would add or raise. Pre-ticked.
 *   profile-only  weapons Profile shows at max rank that no Inventory screenshot showed and the
 *                 arsenal does not hold. Mastered for sure, but held or sold is a guess: players
 *                 send far more Profile screens than Inventory ones (22 to 4 in the first real set),
 *                 so pre-ticking Sold would mark weapons sold that the player still holds. Not
 *                 pre-ticked; the player answers for the group, or row by row.
 *   pick          a reading that could be more than one weapon. The player picks, or leaves it.
 *   recorded      weapons the scan saw that are already recorded as it would set them.
 *
 * Pure: the scanner component keeps the player's choices and renders what this returns.
 */

import type { OwnershipStatus } from '../data/types';
import { statusIn, type StoredArsenal } from '../store/arsenal';
import { planScanMerge, type ScanItem, type ScanPlan } from '../store/scan';
import { gatherEvidence, proposeStatus, shownMastered, type Evidence, type ScanSource, type Sighting } from './evidence';
import type { Detection, MatchResult, PickReason } from './match';

export interface ScannedImage {
  readonly source: ScanSource;
  readonly result: MatchResult;
}

export interface WeaponInfo {
  readonly name: string;
  /** Built from other weapons: its status changes its ingredients' verdicts. */
  readonly target: boolean;
  /** Used to build others: copies matter. */
  readonly ingredient: boolean;
}

export interface WeaponRow {
  readonly slug: string;
  readonly group: 'verdicts' | 'new' | 'profile-only' | 'recorded';
  readonly stored: OwnershipStatus;
  /** The status the scan would save, merged with what is stored; null when it proves too little. */
  readonly proposed: OwnershipStatus | null;
  /** A raised copy count, for ingredients. */
  readonly copies?: number;
  readonly preTicked: boolean;
  readonly evidence: Evidence;
}

export interface PickRow {
  /** Stable across re-reads, so a choice survives adding another screenshot. */
  readonly id: string;
  readonly text: string;
  readonly reason: PickReason;
  readonly candidates: readonly string[];
  /** How many times this reading turned up. */
  readonly count: number;
}

export interface Review {
  readonly weapons: readonly WeaponRow[];
  readonly picks: readonly PickRow[];
  readonly ignored: readonly string[];
}

const pickId = (detection: Detection) =>
  `${detection.reason}|${detection.candidates.join(',')}|${detection.text.toUpperCase()}`;

export function buildReview(
  arsenal: StoredArsenal,
  images: readonly ScannedImage[],
  /** Pick id to the weapon the player chose. */
  chosen: Readonly<Record<string, string>>,
  info: ReadonlyMap<string, WeaponInfo>
): Review {
  const sightings: Sighting[] = [];
  const picks = new Map<string, PickRow>();
  const seen = (slug: string, source: ScanSource, image: number, detection: Detection) => {
    const weapon = info.get(slug);
    if (!weapon) return;
    sightings.push({ slug, source, image, mastered: shownMastered(weapon.name, detection.rank, detection.max === true) });
  };

  images.forEach((image, index) => {
    for (const detection of image.result.detections) {
      // Profile lists every weapon of a category, never-levelled ones dim and with no rank line,
      // so a name there without a rank proves nothing about the player's arsenal.
      if (image.source === 'profile' && detection.rank === undefined && !detection.max) continue;
      if (detection.kind === 'exact') {
        seen(detection.candidates[0]!, image.source, index, detection);
        continue;
      }
      const id = pickId(detection);
      const choice = chosen[id];
      if (choice) {
        seen(choice, image.source, index, detection);
        continue;
      }
      const row = picks.get(id);
      picks.set(id, {
        id,
        text: detection.text,
        reason: detection.reason ?? 'typo',
        candidates: detection.candidates,
        count: (row?.count ?? 0) + 1,
      });
    }
  });

  const evidence = gatherEvidence(sightings);
  const items: Record<string, ScanItem> = {};
  for (const [slug, found] of evidence) {
    const status = proposeStatus(found);
    if (!status) continue;
    const copies = info.get(slug)?.ingredient && found.copies > 1 ? found.copies : undefined;
    items[slug] = { status, ...(copies ? { copies } : {}) };
  }
  const plan = planScanMerge(arsenal, items);

  const name = (slug: string) => info.get(slug)?.name ?? slug;
  const weapons: WeaponRow[] = [...evidence.entries()]
    .map(([slug, found]): WeaponRow => {
      const stored = statusIn(arsenal, slug);
      const target = info.get(slug)?.target === true;
      const copies = plan.qty[slug];
      if (!items[slug]) {
        return { slug, group: target ? 'verdicts' : 'new', stored, proposed: null, preTicked: false, evidence: found };
      }
      const changes = slug in plan.statuses || copies !== undefined;
      // Mastered on Profile, unseen in the Inventory screenshots, not held by the arsenal either.
      const unsure = !found.inventory && plan.statuses[slug] === 'sold';
      return {
        slug,
        group: !changes ? 'recorded' : target ? 'verdicts' : unsure ? 'profile-only' : 'new',
        stored,
        proposed: plan.statuses[slug] ?? stored,
        ...(copies !== undefined ? { copies } : {}),
        preTicked: changes && !target && !unsure,
        evidence: found,
      };
    })
    .sort((a, b) => name(a.slug).localeCompare(name(b.slug), 'en'));

  const ignored = [...new Set(images.flatMap((image) => image.result.ignored))];
  return { weapons, picks: [...picks.values()], ignored };
}

/** What the player confirmed in the review. */
export interface Choice {
  readonly ticked: boolean;
  /** A status the player set by hand, which is applied as set. */
  readonly status?: OwnershipStatus;
}

/** The changes to save: ticked rows only, at the status the player left them on. */
export function planFromReview(
  review: Review,
  choices: Readonly<Record<string, Choice>>
): ScanPlan {
  const statuses: Record<string, OwnershipStatus> = {};
  const qty: Record<string, number> = {};
  for (const row of review.weapons) {
    const choice = choices[row.slug];
    if (!(choice?.ticked ?? row.preTicked)) continue;
    const status = choice?.status ?? row.proposed;
    if (!status) continue;
    if (status !== row.stored) statuses[row.slug] = status;
    if (row.copies && (status === 'owned' || status === 'mastered')) qty[row.slug] = row.copies;
  }
  return { statuses, qty };
}
