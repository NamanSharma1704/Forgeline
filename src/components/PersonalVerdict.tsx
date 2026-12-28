'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { createEvaluator, explain, isArsenalSetUp, type Explanation, type Verdict } from '@/engine';
import { favouriteIn, toEngineArsenal } from '@/store/arsenal';
import { useRouter } from 'next/navigation';
import { useArsenal } from '@/store/useArsenal';
import { useRecipeGraph } from '@/store/useRecipeGraph';
import { Icon } from './Icon';
import { hasMovedInApp, useScreenActions } from './shell/actions';
import type { TileWeapon } from './parts/ArsenalTile';
import { TryAgain } from './parts/TryAgain';
import { useCopyText } from './useCopyText';
import { VerdictCard, type CardTarget } from './VerdictCard';

/**
 * The verdict card made personal (spec 5.2). The page is pre-rendered with the empty-arsenal
 * verdict, which is what everyone sees first and what search engines index. Once the player has
 * recorded anything, the same pure engine runs here against their arsenal and the card re-renders.
 * Marking a weapon on the card updates the verdict in place.
 */
export function PersonalVerdict({
  slug,
  initialVerdict,
  initialExplanation,
  targets,
  tiles,
  plan,
}: {
  slug: string;
  initialVerdict: Verdict;
  initialExplanation: Explanation;
  targets: readonly CardTarget[];
  tiles: Readonly<Record<string, TileWeapon>>;
  plan?: { readonly href: string; readonly label: string };
}) {
  const { ready, arsenal } = useArsenal();
  const entries = toEngineArsenal(arsenal);
  const personal = ready && isArsenalSetUp(entries);
  const { graph, status } = useRecipeGraph(personal);

  const computed = useMemo(() => {
    if (!personal || !graph) return null;
    const verdict = createEvaluator(graph, entries).verdict(slug);
    return { verdict, explanation: explain(verdict, graph) };
  }, [personal, graph, entries, slug]);

  const verdict = computed?.verdict ?? initialVerdict;
  const explanation = computed?.explanation ?? initialExplanation;

  // The weapon screen's keys: copy for clan chat, plan a build, back.
  const router = useRouter();
  const { state: copyState, copy } = useCopyText(explanation.copyText);
  useScreenActions('weapon', [
    { id: 'copy', keyName: 'c', label: 'Copy for clan chat', run: copy },
    ...(plan ? [{ id: 'plan', keyName: 'p', label: 'Plan a build', run: () => router.push(plan.href) }] : []),
    { id: 'back', keyName: 'Escape', label: 'Back', run: () => (hasMovedInApp() ? router.back() : router.push('/')) },
  ]);

  let footnote: React.ReactNode;
  if (computed) {
    footnote = (
      <>
        Based on your arsenal, saved in this browser. <Link href="/arsenal/">Open My Arsenal</Link>
      </>
    );
  } else if (personal && status === 'error') {
    footnote = (
      <>
        Could not load the recipe data to personalise this. <TryAgain />
      </>
    );
  } else if (personal) {
    footnote = 'Checking your arsenal…';
  } else if (targets.length > 0) {
    footnote = 'Mark these weapons and the verdict updates for your own arsenal.';
  }

  return (
    <>
      <VerdictCard
        verdict={verdict}
        explanation={explanation}
        targets={targets}
        tiles={tiles}
        controls={targets.length > 0}
        footnote={footnote}
        actions={
          <>
            {plan && (
              <Link href={plan.href} className="button button--small" aria-keyshortcuts="P" title={`${plan.label} ( P )`}>
                <Icon name="queue" size={16} />
                Plan a build
              </Link>
            )}
            <button type="button" className="button button--small" onClick={copy} aria-keyshortcuts="C" title="Copy for clan chat ( C )">
              <Icon name={copyState === 'copied' ? 'done' : 'copy'} size={16} />
              {copyState === 'copied' ? 'Copied' : 'Copy for clan chat'}
            </button>
          </>
        }
        favourite={ready && favouriteIn(arsenal, slug)}
      />
      <span className="sr-only" role="status" aria-live="polite">
        {copyState === 'copied' ? 'Result copied. Paste it into clan chat.' : ''}
      </span>
      {/* The verdict changes in place as weapons are marked: say so, since focus stays on the marking. */}
      <span className="sr-only" role="status">
        {computed ? `Verdict: ${explanation.headline}` : ''}
      </span>
      <div role="status">
        {copyState === 'failed' && (
          <p className="copy-result__fallback">
            Copying is blocked here. Select this instead:
            <span className="copy-result__text">{explanation.copyText}</span>
          </p>
        )}
      </div>
    </>
  );
}
