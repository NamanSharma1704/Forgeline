'use client';

import { useMemo } from 'react';
import { createEvaluator, explain, isArsenalSetUp, type Explanation } from '@/engine';
import { toEngineArsenal } from './arsenal';
import { useArsenal } from './useArsenal';
import { useRecipeGraph } from './useRecipeGraph';

export type Answer = Pick<Explanation, 'headline' | 'tone'>;

/**
 * Any weapon's verdict, as its own page gives it: the player's once their arsenal is set up, the one
 * for an empty arsenal before that. Null until the recipes have loaded, which starts when `enabled`
 * or when the player has an arsenal; undefined for a weapon the site does not know.
 */
export function useVerdicts(enabled: boolean): ((slug: string) => Answer | undefined) | null {
  const { ready, arsenal } = useArsenal();
  const entries = useMemo(() => toEngineArsenal(arsenal), [arsenal]);
  const { graph } = useRecipeGraph(enabled || (ready && isArsenalSetUp(entries)));
  return useMemo(() => {
    if (!graph || !ready) return null;
    const evaluator = createEvaluator(graph, entries);
    return (slug) => (graph.has(slug) ? explain(evaluator.verdict(slug), graph) : undefined);
  }, [graph, ready, entries]);
}
