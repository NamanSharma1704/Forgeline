'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef } from 'react';
import type { RecipeSummary } from '@/data/recipe';
import type { RecipeFile } from '@/data/recipe-file';
import { DECAYING_RESOURCES, RARE_RESOURCES } from '@/data/resources';
import { foundryTime, heldCount, listOf, planBuild, totalResources, type PlanLine } from '@/engine';
import { toEngineArsenal } from '@/store/arsenal';
import { useArsenal } from '@/store/useArsenal';
import { useRecipeGraph } from '@/store/useRecipeGraph';
import { useStaticJson } from '@/store/useStaticJson';
import { useUrlParams } from '@/store/useUrlParams';
import type { TileWeapon } from './parts/ArsenalTile';
import { FoundrySlot } from './parts/FoundrySlot';
import { LiveTile } from './parts/LiveTile';
import { RecipeSlots } from './parts/RecipeSlots';
import { TryAgain } from './parts/TryAgain';
import { QtyStepper } from './QtyStepper';
import { ScreenHeader, Telemetry } from './shell/ScreenHeader';
import { StatusPicker } from './StatusPicker';
import { longTime, shortTime } from '@/format/time';
import { WeaponSearch } from './WeaponSearch';

/**
 * The build planner (spec 5.6) as the Foundry (immersion plan 5.5): pick a weapon you want, and see
 * every weapon needed down the whole chain as a wall of blueprint cards, two across, in the order to
 * start them. The title line holds the target, its Foundry times and its credits; each card the
 * weapon's picture, the player's status and copies for it, what that step takes as Foundry slots, and
 * along its foot the credits, the time and what it waits for. Then every weapon in the chain, and the
 * materials for everything left. Marking what you get shrinks the
 * plan as you go. The target lives in the URL (?w=akjagara), so a plan can be bookmarked or shared.
 */

const SUGGESTED = ['akjagara', 'redeemer', 'proboscis-cernos', 'dual-raza', 'lesion', 'twin-basolk'];

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** A stage tray's code and when it can start: "STAGE 01 // start now", "FINAL // the final build". */
function stageLabel(number: number, last: number): [string, string] {
  const code = last > 1 && number === last ? 'Final' : `Stage ${String(number).padStart(2, '0')}`;
  if (number === 1) return [code, 'start now'];
  if (number === last) return [code, 'the final build'];
  return [code, `once stage ${String(number - 1).padStart(2, '0')} is built`];
}

export function BuildPlanner() {
  const { params, setParams, follow } = useUrlParams();
  const target = params.get('w');
  const { arsenal } = useArsenal();
  const { graph, slots, ranks, status } = useRecipeGraph(true);
  const { data: recipes, failed: recipesFailed } = useStaticJson<RecipeFile>('/materials.json', target !== null);

  // Choosing a weapon clears the search or removes the suggestion that had focus: the plan's title
  // takes it, which also reads out what is now on screen.
  const title = useRef<HTMLSpanElement>(null);
  const chosen = useRef(false);
  const choose = (slug: string) => {
    if (slug === target) title.current?.focus();
    else chosen.current = true;
    setParams({ w: slug });
  };

  const entries = toEngineArsenal(arsenal);
  const plan = useMemo(
    () => (graph && target && graph.has(target) ? planBuild(graph, entries, target) : null),
    [graph, target, entries]
  );
  const totals = useMemo(
    () => (plan && recipes ? totalResources(plan, (slug) => recipes[slug]?.materials) : null),
    [plan, recipes]
  );
  const foundry = useMemo(
    () => (graph && plan && recipes ? foundryTime(graph, plan, (slug) => recipes[slug]?.buildTime) : null),
    [graph, plan, recipes]
  );

  useEffect(() => {
    if (!plan || !chosen.current) return;
    chosen.current = false;
    title.current?.focus();
  }, [plan]);

  const name = (slug: string) => graph?.get(slug).name ?? slug;
  const held = plan ? heldCount(entries, plan.target) : 0;
  const creditsFor = (step: PlanLine) => (recipes?.[step.slug]?.buildPrice ?? 0) * step.toMake;
  const credits = plan?.steps.reduce((sum, step) => sum + creditsFor(step), 0) ?? 0;
  /** The weapons this step uses that are still to be made. */
  const waitsFor = (step: PlanLine) =>
    (graph?.get(step.slug).madeFrom ?? [])
      .filter((edge) => plan?.steps.some((other) => other.slug === edge.slug))
      .map((edge) => name(edge.slug));
  const tile = (slug: string): TileWeapon => ({
    slug,
    name: name(slug),
    slot: slots?.get(slug) ?? 'primary',
    thumb: `img/thumb/${slug}.webp`,
    image: `img/${slug}.webp`,
    mr: ranks?.get(slug) ?? 0,
  });

  /** What one step takes, for every copy it makes: its weapons, then the rest. */
  const stepRecipe = (line: PlanLine): RecipeSummary => ({
    slug: line.slug,
    name: name(line.slug),
    weapons: (graph?.get(line.slug).madeFrom ?? []).map((edge) => ({
      slug: edge.slug,
      name: name(edge.slug),
      copies: edge.copies * line.toMake,
    })),
    materials: (recipes?.[line.slug]?.materials ?? []).map((material) => ({
      ...material,
      count: material.count * line.toMake,
    })),
  });
  const artFor = (line: PlanLine) =>
    Object.fromEntries((graph?.get(line.slug).madeFrom ?? []).map((edge) => [edge.slug, tile(edge.slug)]));

  let notice: string | null = null;
  const failed = status === 'error' || recipesFailed;
  if (target && status === 'error') notice = 'Could not load the recipe data.';
  else if (target && !graph) notice = 'Loading the recipe data…';
  else if (target && !graph?.has(target)) notice = `There is no weapon called “${target}”. Search for one above.`;
  else if (plan && recipesFailed) notice = 'Could not load the build times and materials.';

  return (
    <>
      {follow}
      <ScreenHeader
        title={
          plan ? (
            <>
              <span className="screen-header__path">Foundry/</span>
              <span className="planner-title" ref={title} tabIndex={-1} translate="no">
                {name(plan.target)}
              </span>
            </>
          ) : (
            'Foundry'
          )
        }
        context={
          plan
            ? undefined
            : 'Pick a weapon to build: every weapon down the chain, what is left once your arsenal is counted, and what it costs.'
        }
        telemetry={
          foundry &&
          foundry.fastest > 0 && (
            <div className="mastery-figures">
              <Telemetry label="Fastest" value={shortTime(foundry.fastest)} />
              {foundry.oneAtATime > foundry.fastest && (
                <Telemetry label="One at a time" value={shortTime(foundry.oneAtATime)} />
              )}
              <Telemetry label="Credits" value={credits.toLocaleString('en-GB')} />
            </div>
          )
        }
      />
      <div className="planner-bar">
        <div className="planner-search">
          <WeaponSearch
            variant="hero"
            onSelect={(entry) => choose(entry.s)}
            placeholder="Weapon to build…"
            label="Weapon to plan"
          />
        </div>
        {plan && (
          <p className="planner-bar__summary">
            {held > 0 && <strong>You already have {held === 1 ? 'one' : held}: this plans another. </strong>}
            {plan.lines.length - 1 === 0
              ? 'No other weapons go into it.'
              : `${plan.lines.length - 1} other ${plural(plan.lines.length - 1, 'weapon', 'weapons')} in the chain, ${plan.steps.length} ${plural(plan.steps.length, 'step', 'steps')} left.`}
          </p>
        )}
      </div>

      {!target && graph && (
        <p className="search-hint">
          Try{' '}
          {SUGGESTED.filter((slug) => graph.has(slug)).map((slug, index, list) => (
            <span key={slug}>
              <button type="button" className="link-button" translate="no" onClick={() => choose(slug)}>
                {name(slug)}
              </button>
              {index < list.length - 2 ? ', ' : index === list.length - 2 ? ' or ' : '.'}
            </span>
          ))}
        </p>
      )}

      <div role="status">
        {notice && (
          <p className="result-count">
            {notice} {failed && <TryAgain />}
          </p>
        )}
      </div>

      {plan && (
        <>
          <section aria-labelledby="plan-steps">
            <h2 id="plan-steps" className="sr-only">
              Foundry queue
            </h2>

            <div className="stages">
              {(foundry ? foundry.stages : [{ number: 1, steps: plan.steps }]).map((stage, _, stages) => {
                const [code, when] = stageLabel(stage.number, stages.length);
                return (
                  <div key={stage.number} className="stage-tray" data-wide={stage.steps.length > 1 || undefined}>
                    <h3 className="stage-tray__label">
                      <span className="stage-tray__code">{code}</span>
                      <span aria-hidden="true">{' // '}</span>
                      <span className="sr-only">: </span>
                      {when}
                    </h3>
                    <ol className="stage-tray__cards">
                      {stage.steps.map((step) => {
                        const verb = step.craftable ? 'Build' : 'Get';
                        const isTarget = step.slug === plan.target;
                        const seconds = recipes?.[step.slug]?.buildTime;
                        const recipe = stepRecipe(step);
                        const hasSlots = recipe.weapons.length > 0 || recipe.materials.length > 0;
                        const waits = waitsFor(step);
                        return (
                          <li key={step.slug} className="blueprint blueprint--plan">
                            <LiveTile weapon={tile(step.slug)} href={`/w/${step.slug}/`} named={false} />
                            <div className="blueprint__body">
                              <p className="blueprint__head">
                                <span className="blueprint__name">
                                  {verb} {isTarget && held > 0 ? 'another ' : step.toMake > 1 ? `${step.toMake} ` : ''}
                                  <span translate="no">{name(step.slug)}</span>
                                </span>
                              </p>
                              <p className="blueprint__note">
                                {step.usedFor.length > 0 &&
                                  `For ${step.usedFor.map((u) => `${name(u.slug)} (${u.copies})`).join(', ')}. `}
                                {step.have > 0 && `You have ${step.have} of the ${step.needed} needed.`}
                              </p>
                              {!isTarget && (
                                <div className="blueprint__controls">
                                  <StatusPicker slug={step.slug} name={name(step.slug)} size="small" />
                                  {step.needed > 1 && <QtyStepper slug={step.slug} name={name(step.slug)} />}
                                </div>
                              )}
                            </div>
                            {hasSlots && (
                              <div className="blueprint__slots">
                                <RecipeSlots recipe={recipe} art={artFor(step)} />
                              </div>
                            )}
                            {recipes && (
                              <p className="blueprint__foot">
                                {creditsFor(step) > 0 && <span className="blueprint__credits">{creditsFor(step).toLocaleString('en-GB')} credits</span>}{' '}
                                <span className="blueprint__time">
                                  {seconds
                                    ? `${shortTime(seconds)}${step.toMake > 1 ? ', all at once' : ''}`
                                    : 'Time unknown'}
                                </span>{' '}
                                <span className="blueprint__state" data-ready={waits.length === 0 || undefined}>
                                  {waits.length === 0 ? 'Start now' : `Waits for ${listOf(waits)}`}
                                </span>
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                );
              })}
            </div>
            {foundry && foundry.fastest > 0 && (
              <p className="verdict__footnote">
                {longTime(foundry.fastest)} in the Foundry at best, starting each build as soon as what it
                needs is ready: the Foundry runs any number at once.
                {foundry.unknown.length > 0 &&
                  ` ${foundry.unknown.map(name).join(' and ')} ${plural(foundry.unknown.length, 'has', 'have')} no build time in the data, so ${plural(foundry.unknown.length, 'it is', 'they are')} not counted.`}
              </p>
            )}
            <p className="verdict__footnote">
              Mark what you get as you go: copies you hold count towards the plan, and the steps below
              them drop away. Times assume you build every step; a weapon bought ready-made from the
              Market takes no Foundry time.
            </p>
          </section>

          {plan.lines.length > 1 && (
            <section className="section" aria-labelledby="plan-all">
              <h2 id="plan-all" className="section-title">
                Every weapon in the chain
              </h2>
              <div className="table-wrap shape">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Weapon</th>
                      <th scope="col">Needed</th>
                      <th scope="col">You have</th>
                      <th scope="col">To make</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.lines.map((line) => (
                      <tr key={line.slug}>
                        <th scope="row">
                          <Link href={`/w/${line.slug}/`} className="cell-weapon">
                            <span className="cell-weapon__mr">MR {ranks?.get(line.slug) ?? 0}</span>
                            <span translate="no">{name(line.slug)}</span>
                          </Link>
                        </th>
                        <td>{line.needed}</td>
                        <td className="cell-muted">
                          {line.slug === plan.target ? (held > 0 ? `${held}, not counted` : 0) : line.have}
                        </td>
                        <td>{line.toMake === 0 ? <span className="cell-muted">covered</span> : line.toMake}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {totals && totals.length > 0 && (
            <section className="section" aria-labelledby="plan-resources">
              <h2 id="plan-resources" className="section-title">
                Materials for the steps left
              </h2>
              <ul className="recipe-slots materials">
                {totals.map((total) => (
                  <li key={total.name}>
                    <FoundrySlot
                      name={total.name}
                      need={total.count}
                      tag={
                        DECAYING_RESOURCES.has(total.name)
                          ? 'Decays daily'
                          : RARE_RESOURCES.has(total.name)
                            ? 'Rare'
                            : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
              <p className="verdict__footnote">
                Listed, not tracked. Blueprints and weapon parts are in each step above.
              </p>
            </section>
          )}
        </>
      )}
    </>
  );
}
