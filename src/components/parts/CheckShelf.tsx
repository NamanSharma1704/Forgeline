'use client';

import { useVerdicts, type Answer } from '@/store/useVerdicts';
import type { TileWeapon } from './ArsenalTile';
import { LiveTile } from './LiveTile';

/**
 * A shelf of weapons on Home, each tile with its verdict, since that is what Home asks. The page is
 * pre-rendered with the verdicts for an empty arsenal (`answers`); once the player has recorded
 * anything, their own replace them, as on the weapon pages. Weapons without an answer, such as the
 * recently checked, get one as soon as the recipes have loaded.
 */
export function CheckShelf({
  id,
  title,
  weapons,
  answers = {},
  isNew,
}: {
  id: string;
  title: string;
  weapons: readonly TileWeapon[];
  answers?: Readonly<Record<string, Answer>>;
  isNew?: boolean;
}) {
  const verdictOf = useVerdicts(weapons.some((weapon) => !answers[weapon.slug]));
  // One checked long ago may have been renamed since.
  const known = weapons.filter((weapon) => !verdictOf || verdictOf(weapon.slug));

  return (
    <section className="shelf" aria-labelledby={id}>
      <h2 id={id} className="section-title">
        {title}
      </h2>
      <ul className="tile-row">
        {known.map((weapon) => {
          const answer = verdictOf?.(weapon.slug) ?? answers[weapon.slug];
          return (
            <li key={weapon.slug}>
              <LiveTile weapon={weapon} href={`/w/${weapon.slug}/`} isNew={isNew}>
                <span className="tile__extra tile__verdict" data-tone={answer?.tone}>
                  <span className="sr-only">, </span>
                  {answer?.headline ?? '…'}
                </span>
              </LiveTile>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
