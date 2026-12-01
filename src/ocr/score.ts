/**
 * Scoring the matcher against a screenshot whose weapons are known (build plan 12.9,
 * "Verification"). The bar: no wrong weapon is ever read exactly, since exact reads are the ones the
 * review ticks for the player; and most weapons on screen are found, exactly or as a pick.
 *
 * When the expected list also says which weapons the screen shows at max rank, the score checks the
 * mastery readings too. A weapon read as mastered that the screen shows below max rank is the
 * reading that matters most: it is the one that could turn an ingredient's Keep into Safe to sell.
 */

import { shownMastered, type ScanSource } from './evidence';
import type { MatchResult } from './match';

/**
 * The bar, set from the first 26 real captures (1 December 2026). Safety is absolute on every
 * screen: no weapon read exactly that is not there, none read as mastered that is not. How much is
 * found varies with the art behind the names (about 60 to 95 percent a screen), so that bar is
 * across all screens, with a floor per screen that only a broken pipeline would miss.
 */
export const BAR = { overall: 0.8, perScreen: 0.5 } as const;

/** The hand-written list that goes with a screenshot. */
export interface Expected {
  readonly source: ScanSource;
  /** Every weapon on the screenshot, with how many tiles of it there are. */
  readonly weapons: Readonly<Record<string, number>>;
  /** Shown at max rank. */
  readonly mastered?: readonly string[];
  /** Shown with a rank below max. */
  readonly levelled?: readonly string[];
  /** Shown dim, never levelled (Profile lists every weapon of a category). */
  readonly unlevelled?: readonly string[];
  readonly note?: string;
}

export interface Score {
  /** Weapons read exactly that are not on the screenshot. Must be empty. */
  readonly wrongExact: readonly string[];
  /** Weapons on the screenshot that no detection offered. */
  readonly missing: readonly string[];
  readonly exact: number;
  readonly picks: number;
  /**
   * Share of the weapons on screen that some detection offered. Dim, never-levelled weapons on a
   * Profile screen are left out: the review ignores them anyway, since they prove nothing.
   */
  readonly recall: number;
  /** How many weapons the recall is out of. */
  readonly counted: number;
  /** Weapons read as mastered that the screen shows below max rank or never levelled. Must be empty. */
  readonly falseMastered: readonly string[];
  /** Weapons shown at max rank and read exactly, and how many of those were read as mastered. */
  readonly masteredRead: { readonly read: number; readonly of: number };
}

export function scoreImage(
  result: MatchResult,
  expected: Expected,
  names: ReadonlyMap<string, string> = new Map()
): Score {
  const onScreen = new Set(Object.keys(expected.weapons));
  const unlevelled = new Set(expected.unlevelled ?? []);
  const counted = [...onScreen].filter((slug) => !unlevelled.has(slug));
  const exact = result.detections.filter((d) => d.kind === 'exact');
  const offered = new Set(result.detections.flatMap((d) => d.candidates));
  const missing = counted.filter((slug) => !offered.has(slug));

  const masteredOnScreen = new Set(expected.mastered ?? []);
  const readMastered = new Set<string>();
  const readExactly = new Set<string>();
  for (const detection of exact) {
    const slug = detection.candidates[0]!;
    readExactly.add(slug);
    if (shownMastered(names.get(slug) ?? slug, detection.rank, detection.max === true)) readMastered.add(slug);
  }
  const notMastered = new Set([...(expected.levelled ?? []), ...(expected.unlevelled ?? [])]);
  const eligible = [...masteredOnScreen].filter((slug) => readExactly.has(slug));

  return {
    wrongExact: [...readExactly].filter((slug) => !onScreen.has(slug)),
    missing,
    exact: exact.length,
    picks: result.detections.length - exact.length,
    recall: counted.length ? (counted.length - missing.length) / counted.length : 1,
    counted: counted.length,
    falseMastered: [...readMastered].filter((slug) => notMastered.has(slug) && !masteredOnScreen.has(slug)),
    masteredRead: { read: eligible.filter((slug) => readMastered.has(slug)).length, of: eligible.length },
  };
}
