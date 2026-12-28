'use client';

import { useMemo } from 'react';
import { createEvaluator, explain, isArsenalSetUp, type Explanation } from '@/engine';
import { toEngineArsenal } from '@/store/arsenal';
import { useArsenal } from '@/store/useArsenal';
import { useRecipeGraph } from '@/store/useRecipeGraph';
import type { TileWeapon } from './ArsenalTile';
import { LiveTile } from './LiveTile';

export type Answer = Pick<Explanation, 'headline' | 'tone'>;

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
  const { ready, arsenal } = useArsenal();
  const entries = useMemo(() => toEngineArsenal(arsenal), [arsenal]);
  const personal = ready && isArsenalSetUp(entries);
  const { graph } = useRecipeGraph(personal || weapons.some((weapon) => !answers[weapon.slug]));
  const evaluator = useMemo(() => (graph && ready ? createEvaluator(graph, entries) : null), [graph, ready, entries]);
  // One checked long ago may have been renamed since.
  const known = weapons.filter((weapon) => !graph || graph.has(weapon.slug));

  return (
    <section className="shelf" aria-labelledby={id}>
      <h2 id={id} className="section-title">
        {title}
      </h2>
      <ul className="tile-row">
        {known.map((weapon) => {
          const answer: Answer | undefined =
            graph && evaluator ? explain(evaluator.verdict(weapon.slug), graph) : answers[weapon.slug];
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
