'use client';

import Link from 'next/link';
import { useId, useMemo } from 'react';
import { SLOT_LABEL, type Slot } from '@/data/types';
import { VARIANT_LABEL, VARIANT_ORDER, type Variant } from '@/data/variants';
import { normalise } from '@/search/rank';
import { STATUS_LABEL, statusIn } from '@/store/arsenal';
import { oneOf } from '@/store/url';
import { useArsenal } from '@/store/useArsenal';
import { useUrlParams } from '@/store/useUrlParams';
import { FilterSearch, FilterSelect, FilterToggle, SlotTabs } from './Filters';
import { Icon } from './Icon';
import type { TileWeapon } from './parts/ArsenalTile';
import { TileGrid } from './parts/TileGrid';
import { useScreenActions } from './shell/actions';
import { WeaponArt, type ArtWeapon } from './WeaponArt';

/**
 * Spec 5.7, as the component matrix (design plan 7): every ingredient weapon, sortable and
 * filterable, with a toggle for only the ones the player holds. The grid (the default) shows each
 * as an Arsenal tile with its demand under the nameplate and opens the inspect panel when one is
 * selected; the list is the table, for scanning. G and L switch between them. Filters, sort order and
 * view live in the address, so Back and a shared link keep them.
 */

export interface IngredientRow extends ArtWeapon {
  readonly slug: string;
  /** Mastery rank needed to build it. */
  readonly mr: number;
  /** Made from other weapons as well as used in a later recipe. */
  readonly intermediate: boolean;
  readonly variant: Variant;
  readonly builds: readonly { slug: string; name: string; copies: number }[];
  /** Copies its recipes need in total, for sorting. */
  readonly totalCopies: number;
}

type SortKey = 'name' | 'slot' | 'copies';

const SORT_LABEL: Record<SortKey, string> = {
  name: 'Sort: Name',
  slot: 'Sort: Slot',
  copies: 'Sort: Most copies needed',
};

const SLOT_ORDER: Slot[] = ['primary', 'secondary', 'melee', 'arch-gun', 'arch-melee', 'companion'];

export function IngredientIndex({
  rows,
  catalogue,
}: {
  rows: readonly IngredientRow[];
  /** Tiles for the weapons these build, for the inspect panel. */
  catalogue: readonly TileWeapon[];
}) {
  const id = useId();
  const { params, setParams, follow } = useUrlParams();
  const slot = oneOf<Slot | 'all'>(params.get('slot'), SLOT_ORDER, 'all');
  const variant = oneOf<Variant | 'all'>(params.get('variant'), VARIANT_ORDER, 'all');
  const sort = oneOf<SortKey>(params.get('sort'), ['slot', 'copies'], 'name');
  const text = params.get('q') ?? '';
  const mine = params.get('mine') === '1';
  const view = oneOf<'grid' | 'list'>(params.get('view'), ['list'], 'grid');
  const setView = (next: 'grid' | 'list') => setParams({ view: next === 'grid' ? null : next });
  useScreenActions('ingredients-view', [
    { id: 'grid', keyName: 'g', label: 'Grid view', keyOnly: true, run: () => setView('grid') },
    { id: 'list', keyName: 'l', label: 'List view', keyOnly: true, run: () => setView('list') },
  ]);
  const { ready, arsenal } = useArsenal();
  const holds = (slug: string) => {
    const status = statusIn(arsenal, slug);
    return status === 'owned' || status === 'mastered';
  };

  const slots = useMemo(
    () => SLOT_ORDER.filter((candidate) => rows.some((row) => row.slot === candidate)),
    [rows]
  );

  const variants = useMemo(
    () =>
      VARIANT_ORDER.flatMap((candidate) => {
        const count = rows.filter((row) => row.variant === candidate).length;
        return count > 0 ? [{ variant: candidate, count }] : [];
      }),
    [rows]
  );

  const visible = useMemo(() => {
    const needle = normalise(text);
    const filtered = rows.filter(
      (row) =>
        (slot === 'all' || row.slot === slot) &&
        (variant === 'all' || row.variant === variant) &&
        (!mine || (ready && holds(row.slug))) &&
        (!needle ||
          normalise(row.name).includes(needle) ||
          row.builds.some((b) => normalise(b.name).includes(needle)))
    );
    const byName = (a: IngredientRow, b: IngredientRow) => a.name.localeCompare(b.name, 'en');
    return [...filtered].sort((a, b) => {
      if (sort === 'slot') {
        return SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot) || byName(a, b);
      }
      if (sort === 'copies') return b.totalCopies - a.totalCopies || byName(a, b);
      return byName(a, b);
    });
    // `holds` reads the arsenal, so the arsenal is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, slot, variant, sort, text, mine, ready, arsenal]);

  const filtered = slot !== 'all' || variant !== 'all' || mine || text.trim() !== '';
  const visibleTiles = useMemo(() => visible.map((row): TileWeapon => ({ ...row })), [visible]);
  const byslug = useMemo(() => new Map(rows.map((row) => [row.slug, row])), [rows]);

  const reset = () => setParams({ slot: null, variant: null, q: null, mine: null });

  return (
    <>
      {follow}
      <div className="index-frame filter-frame">
        <div className="filter-bar index-filters">
          <FilterSearch
            id={`${id}-text`}
            name="q"
            label="Filter by weapon, or by what it builds"
            value={text}
            placeholder="Weapon or what it builds…"
            onChange={(q) => setParams({ q })}
          />
          <SlotTabs slots={slots} value={slot} onChange={(next) => setParams({ slot: next === 'all' ? null : next })} />
          {variants.length > 1 && (
            <FilterSelect
              id={`${id}-variant`}
              name="variant"
              label="Variant"
              value={variant}
              active={variant !== 'all'}
              onChange={(value) => setParams({ variant: value === 'all' ? null : value })}
            >
              <option value="all">Any variant</option>
              {variants.map(({ variant: candidate, count }) => (
                <option key={candidate} value={candidate}>
                  {VARIANT_LABEL[candidate]} ({count})
                </option>
              ))}
            </FilterSelect>
          )}
          <FilterToggle pressed={mine} onToggle={() => setParams({ mine: mine ? null : '1' })}>
            Only ones I own
          </FilterToggle>
          <FilterSelect
            id={`${id}-sort`}
            name="sort"
            label="Sort order"
            value={sort}
            className="filter-bar__sort"
            onChange={(value) => setParams({ sort: value === 'name' ? null : value })}
          >
            {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABEL[key]}
              </option>
            ))}
          </FilterSelect>
          <div className="view-toggle" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')} title="Grid" aria-keyshortcuts="G">
              <Icon name="grid" size={18} label="Grid" />
              <kbd className="keycap" aria-hidden="true">G</kbd>
            </button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} title="List" aria-keyshortcuts="L">
              <Icon name="list" size={18} label="List" />
              <kbd className="keycap" aria-hidden="true">L</kbd>
            </button>
          </div>
        </div>

        <p className="result-count">
          <span role="status" aria-live="polite">
            {visible.length === rows.length
              ? `All ${rows.length} ingredient weapons`
              : `${visible.length} of ${rows.length} ingredient weapons`}
          </span>
          {filtered && visible.length > 0 && (
            <button type="button" className="link-button result-count__clear" onClick={reset}>
              Clear filters
            </button>
          )}
        </p>
      </div>

      {visible.length > 0 && view === 'grid' ? (
        <TileGrid
          weapons={visibleTiles}
          catalogue={catalogue}
          label="Ingredient weapons"
          extra={(weapon) => {
            const row = byslug.get(weapon.slug)!;
            return (
              <span className="demand">
                <span className="demand__needed">
                  Needed <strong>×{row.totalCopies}</strong>
                </span>
                {row.intermediate && <span className="tile__tag">Needs building</span>}
                <span className="demand__builds">
                  Builds <span translate="no">{row.builds.map((build) => build.name).join(', ')}</span>
                </span>
              </span>
            );
          }}
        />
      ) : (
      <div className="table-wrap shape">
        {visible.length === 0 ? (
          <div className="empty">
            <p>
              {mine
                ? 'You have not marked any of these as owned or mastered yet. '
                : 'No ingredient weapon matches that. It may still exist and simply build nothing. '}
              {mine && <Link href="/arsenal/">Open My Arsenal</Link>}
            </p>
            <button type="button" className="button" onClick={reset}>
              Clear filters
            </button>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Weapon</th>
                <th scope="col" className="col-slot">
                  Slot
                </th>
                <th scope="col">Used to build</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.slug}>
                  <th scope="row">
                    <Link href={`/w/${row.slug}/`} className="cell-weapon">
                      <WeaponArt weapon={row} decorative />
                      <span>
                        <span translate="no">{row.name}</span>
                        <span className="cell-weapon__slot">{SLOT_LABEL[row.slot]}</span>
                        {ready && statusIn(arsenal, row.slug) !== 'notOwned' && (
                          <span className="status-tag" data-status={statusIn(arsenal, row.slug)}>
                            {STATUS_LABEL[statusIn(arsenal, row.slug)]}
                          </span>
                        )}
                      </span>
                    </Link>
                  </th>
                  <td className="cell-muted col-slot">{SLOT_LABEL[row.slot]}</td>
                  <td>
                    <span className="builds">
                      {row.builds.map((build) => (
                        <span key={build.slug}>
                          <Link href={`/w/${build.slug}/`} translate="no">
                            {build.name}
                          </Link>{' '}
                          <span className="builds__copies">
                            {build.copies} {build.copies === 1 ? 'copy' : 'copies'}
                          </span>
                        </span>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}
    </>
  );
}
