'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { SLOT_LABEL, type OwnershipStatus, type Slot } from '@/data/types';
import { VARIANT_LABEL, VARIANT_ORDER, type Variant } from '@/data/variants';
import type { OcrAssets } from '@/ocr/assets';
import { normalise } from '@/search/rank';
import {
  ArsenalFileError,
  exportFile,
  parseArsenal,
  STATUS_LABEL,
  STATUSES,
  statusIn,
  tally,
  type ParsedArsenal,
} from '@/store/arsenal';
import { oneOf } from '@/store/url';
import { arsenalActions, useArsenal } from '@/store/useArsenal';
import { useUrlParams } from '@/store/useUrlParams';
import { FavouriteToggle } from './FavouriteToggle';
import { FilterFold, FilterSearch, FilterSelect, SlotTabs } from './Filters';
import { useScreenActions } from './shell/actions';
import { Icon } from './Icon';
import { QtyStepper } from './QtyStepper';
import { StatusPicker } from './StatusPicker';
import { TileFace, type TileWeapon } from './parts/ArsenalTile';
import { TileGrid } from './parts/TileGrid';
import { QuickSetup } from './QuickSetup';
import { ScreenHeader, Telemetry } from './shell/ScreenHeader';
import { WeaponArt, type ArtWeapon } from './WeaponArt';

/**
 * My Arsenal (spec 5.4). Opens on the 87 recipe weapons, the ones that decide every Keep or Safe
 * (docs/spec-review.md gap 7); all 621 are one filter away. The filters and view live in the address, so
 * Back and a shared link keep them.
 */

// The screenshot scanner (build plan 12.9) loads only when opened, and its OCR engine only when a
// scan starts, so this page ships neither.
const InventoryScanner = dynamic(() => import('./InventoryScanner').then((m) => m.InventoryScanner), {
  ssr: false,
  loading: () => (
    <section className="scanner panel">
      <p className="muted">Opening the scanner…</p>
    </section>
  ),
});

const TEXT_INPUTS = new Set(['text', 'search', 'email', 'number', 'password', 'tel', 'url']);

/** Where a paste is the player typing, not a screenshot for the scanner. */
const isTextEntry = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && TEXT_INPUTS.has(target.type)) ||
  (target instanceof HTMLElement && target.isContentEditable);

function pastedImages(event: ClipboardEvent): File[] {
  const items = [...(event.clipboardData?.items ?? [])];
  return items
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

export type RecipeRole = 'ingredient' | 'target' | 'both' | 'none';

export interface ArsenalRow extends ArtWeapon {
  readonly slug: string;
  readonly role: RecipeRole;
  readonly variant: Variant;
  readonly masteryReq: number;
}

export const toTile = (row: ArsenalRow): TileWeapon => ({ ...row, mr: row.masteryReq });

type Scope = 'recipe' | 'ingredients' | 'all';

const SLOT_ORDER: Slot[] = ['primary', 'secondary', 'melee', 'arch-gun', 'arch-melee', 'companion'];

const inScope = (row: ArsenalRow, scope: Scope) =>
  scope === 'all' ||
  (scope === 'recipe' && row.role !== 'none') ||
  (scope === 'ingredients' && (row.role === 'ingredient' || row.role === 'both'));

const SCOPE_LABEL: Record<Scope, string> = {
  recipe: 'Recipe weapons',
  ingredients: 'Ingredients',
  all: 'All weapons',
};

const isIngredient = (row: ArsenalRow) => row.role === 'ingredient' || row.role === 'both';

function Starters({ rows }: { rows: readonly ArsenalRow[] }) {
  const { ready, arsenal } = useArsenal();
  return (
    <ul className="starters">
      {rows.map((row) => {
        const status = ready ? statusIn(arsenal, row.slug) : 'notOwned';
        const picked = status !== 'notOwned';
        return (
          <li key={row.slug}>
            <button
              type="button"
              className="tile"
              data-status={status}
              aria-pressed={picked}
              onClick={() =>
                // Toggle Owned on and off; never downgrade a weapon already mastered or sold.
                status === 'notOwned'
                  ? arsenalActions.setStatus(row.slug, 'owned')
                  : status === 'owned' && arsenalActions.setStatus(row.slug, 'notOwned')
              }
            >
              <TileFace weapon={toTile(row)} />
              <span className="tile__extra tile__state">{picked ? STATUS_LABEL[status] : 'Tap to mark owned'}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type FileState =
  | { kind: 'idle' }
  | { kind: 'confirm-import'; parsed: ParsedArsenal; fileName: string }
  | { kind: 'confirm-clear' }
  | { kind: 'message'; text: string; tone: 'ok' | 'error' };

export function ArsenalManager({
  rows,
  starters,
  ocr,
}: {
  rows: readonly ArsenalRow[];
  starters: readonly ArsenalRow[];
  ocr: OcrAssets;
}) {
  const id = useId();
  const { ready, arsenal } = useArsenal();
  const { params, setParams, follow } = useUrlParams();
  const scope = oneOf<Scope>(params.get('show'), ['ingredients', 'all'], 'recipe');
  const slot = oneOf<Slot | 'all'>(params.get('slot'), SLOT_ORDER, 'all');
  const variant = oneOf<Variant | 'all'>(params.get('variant'), VARIANT_ORDER, 'all');
  const status = oneOf<OwnershipStatus | 'any'>(params.get('status'), STATUSES, 'any');
  const text = params.get('q') ?? '';
  // Grid first: the pictures are how players recognise their weapons at a glance.
  const view = oneOf<'list' | 'grid'>(params.get('view'), ['list'], 'grid');
  const setView = (next: 'list' | 'grid') => setParams({ view: next === 'grid' ? null : next });
  // G and L switch the view (design plan 4.4); the switch itself shows the keys.
  useScreenActions('arsenal-view', [
    { id: 'grid', keyName: 'g', label: 'Grid view', run: () => setView('grid') },
    { id: 'list', keyName: 'l', label: 'List view', run: () => setView('list') },
  ]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [folded, setFolded] = useState(true);
  const [file, setFile] = useState<FileState>({ kind: 'idle' });
  const fileInput = useRef<HTMLInputElement>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [pasted, setPasted] = useState<{ id: number; files: File[] } | null>(null);
  const loadButton = useRef<HTMLButtonElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);

  // Closing the scanner or quick setup puts focus back on the button that opened it, or on the setup
  // panel where that button has gone.
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    if (!opener.current || document.activeElement !== document.body) return;
    const target = opener.current.isConnected ? opener.current : setupPanel.current?.querySelector('summary');
    if (target instanceof HTMLElement) target.focus();
  }, [setupOpen, scannerOpen]);
  const openScanner = (event?: React.MouseEvent<HTMLElement>) => {
    opener.current = event?.currentTarget ?? document.activeElement;
    setScannerOpen(true);
  };
  const openSetup = (event?: React.MouseEvent<HTMLElement>) => {
    opener.current = event?.currentTarget ?? document.activeElement;
    setSetupOpen(true);
  };
  // Ctrl+V anywhere on the page with a screenshot on the clipboard opens the scanner with it.
  useEffect(() => {
    let batch = 0;
    const onPaste = (event: ClipboardEvent) => {
      if (isTextEntry(event.target)) return;
      const files = pastedImages(event);
      if (files.length === 0) return;
      event.preventDefault();
      opener.current = document.activeElement;
      setScannerOpen(true);
      setPasted({ id: ++batch, files });
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  const known = useMemo(() => new Set(rows.map((row) => row.slug)), [rows]);
  const recipeRows = useMemo(() => rows.filter((row) => row.role !== 'none'), [rows]);
  const scopeCount = useMemo(
    () => ({
      recipe: rows.filter((row) => inScope(row, 'recipe')).length,
      ingredients: rows.filter((row) => inScope(row, 'ingredients')).length,
      all: rows.length,
    }),
    [rows]
  );

  const totals = tally(arsenal);
  const nothingSaved = !ready || totals.recorded === 0;
  const recipeMarked = rows.filter((row) => row.role !== 'none' && arsenal.entries[row.slug]).length;
  const masteredShare = rows.length ? totals.masteryDone / rows.length : 0;

  // Variant counts follow the scope, so "Prime 8" means eight Primes among the weapons shown. A
  // variant with none in scope is hidden, unless it is the one selected.
  const variantCounts = useMemo(() => {
    const counts = new Map<Variant, number>();
    for (const row of rows) {
      if (inScope(row, scope)) counts.set(row.variant, (counts.get(row.variant) ?? 0) + 1);
    }
    return counts;
  }, [rows, scope]);
  const variantCount = (candidate: Variant) => variantCounts.get(candidate) ?? 0;
  const variants = VARIANT_ORDER.filter(
    (candidate) => variantCount(candidate) > 0 || candidate === variant
  );

  const needle = normalise(text);
  const visible = rows.filter(
    (row) =>
      inScope(row, scope) &&
      (variant === 'all' || row.variant === variant) &&
      (slot === 'all' || row.slot === slot) &&
      (status === 'any' || (ready && statusIn(arsenal, row.slug) === status)) &&
      (!needle || normalise(row.name).includes(needle))
  );

  const download = () => {
    const blob = new Blob([exportFile(arsenal, new Date().toISOString())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `forgeline-arsenal-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFile({ kind: 'message', tone: 'ok', text: `Saved ${totals.recorded} weapons to a file.` });
  };

  const readFile = async (chosen: File | undefined) => {
    if (!chosen) return;
    try {
      const parsed = parseArsenal(JSON.parse(await chosen.text()), known);
      setFile({ kind: 'confirm-import', parsed, fileName: chosen.name });
    } catch (error) {
      setFile({
        kind: 'message',
        tone: 'error',
        text:
          error instanceof ArsenalFileError
            ? error.message
            : 'That file could not be read. Choose a file saved from Forgeline.',
      });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const slots = SLOT_ORDER.filter((candidate) => rows.some((row) => row.slot === candidate));

  // Tiles for the grid, and for anything the inspect panel shows that the filters hide.
  const catalogue = useMemo(() => rows.map(toTile), [rows]);
  const visibleTiles = useMemo(() => visible.map(toTile), [visible]);

  // Setup comes first while nothing is marked. A player who has marked weapons came for those, so it
  // waits at the foot. Decided once a visit, or marking the first starter would move the panel.
  const [returning, setReturning] = useState<boolean | null>(null);
  if (ready && returning === null) setReturning(recipeMarked > 0);

  // Orbiter setup opens by itself only while nothing is marked; after that it is the player's to open.
  const setupPanel = useRef<HTMLDetailsElement>(null);
  const setupDecided = useRef(false);
  useEffect(() => {
    if (!ready || setupDecided.current || !setupPanel.current) return;
    setupPanel.current.open = recipeMarked === 0;
    setupDecided.current = true;
  }, [ready, recipeMarked, setupOpen]);
  const filtered = slot !== 'all' || variant !== 'all' || status !== 'any' || text.trim() !== '';
  const clearFilters = () => setParams({ slot: null, variant: null, status: null, q: null });

  const setup = ready && (
    <details ref={setupPanel} className="setup-panel shape shape--frame">
      <summary className="setup-panel__summary">
        <Icon name="blueprint" size={20} />
        <span className="setup-panel__title">Orbiter setup</span>
        <span className="setup-panel__state">
          {recipeMarked === 0 ? 'Start here' : `${recipeMarked} of ${scopeCount.recipe} marked`}
        </span>
        <Icon name="arrow-down" size={16} className="setup-panel__chevron" />
      </summary>
      <div className="setup-panel__body">
        <div className="setup-panel__part">
          <h2 className="setup-panel__heading">Quick setup, about two minutes</h2>
          <p className="muted">
            Mark the {scopeCount.recipe} weapons that decide every verdict, one mastery-rank group at
            a time. A tap changes a weapon, and a whole group can be marked mastered at once.
          </p>
          <button type="button" className="button" onClick={openSetup}>
            Start quick setup
          </button>
        </div>
        <div className="setup-panel__part">
          <h2 className="setup-panel__heading">Have screenshots?</h2>
          <p className="muted">
            Paste screenshots of your Inventory or Profile here with Ctrl+V. Forgeline reads the
            weapon names in this browser, and you check them before anything is saved.
          </p>
          <button type="button" className="button button--quiet" onClick={openScanner}>
            Scan screenshots
          </button>
        </div>
        {starters.length > 0 && (
          <div className="setup-panel__part">
            <h2 className="setup-panel__heading">Starting out?</h2>
            <p className="muted">Tap the starter weapons you picked to mark them Owned.</p>
            <Starters rows={starters} />
          </div>
        )}
      </div>
    </details>
  );

  return (
    <>
      {follow}
      <ScreenHeader
        title="My Arsenal"
        context="Saved in this browser. Every verdict on the site follows it."
        telemetry={
          <div className="mastery-figures">
            <div>
              <Telemetry
                label="Mastered"
                value={
                  <>
                    {ready ? totals.masteryDone : '…'}
                    <small>/{rows.length}</small>
                  </>
                }
              />
              <div
                className="progress"
                role="progressbar"
                aria-label="Weapons mastered"
                aria-valuemin={0}
                aria-valuemax={rows.length}
                aria-valuenow={ready ? totals.masteryDone : 0}
              >
                <span className="progress__fill" style={{ transform: `scaleX(${ready ? masteredShare : 0})` }} />
              </div>
            </div>
            <Telemetry label="Owned" value={ready ? totals.owned : '…'} />
            <Telemetry
              label="Recipe weapons"
              value={
                <>
                  {ready ? recipeMarked : '…'}
                  <small>/{scopeCount.recipe}</small>
                </>
              }
            />
          </div>
        }
      />

      {scannerOpen && (
        <InventoryScanner
          rows={rows}
          ocr={ocr}
          incoming={pasted}
          onClose={() => {
            setScannerOpen(false);
            setPasted(null);
          }}
        />
      )}

      {setupOpen ? <QuickSetup rows={recipeRows} onClose={() => setSetupOpen(false)} /> : !returning && setup}

      <div className="arsenal-filters filter-frame">
        <div className="scope-tabs" role="group" aria-label="Which weapons">
          {(['recipe', 'ingredients', 'all'] as Scope[]).map((candidate) => (
            <button
              key={candidate}
              type="button"
              className="scope-tab"
              aria-pressed={scope === candidate}
              onClick={() => setParams({ show: candidate === 'recipe' ? null : candidate })}
            >
              {SCOPE_LABEL[candidate]}
              <span className="scope-tab__count">{scopeCount[candidate]}</span>
            </button>
          ))}
        </div>

        <div className="filter-bar" data-folded={folded ? '' : undefined}>
          <FilterSearch
            id={`${id}-text`}
            name="q"
            label="Filter by name"
            value={text}
            placeholder="Weapon name…"
            onChange={(q) => setParams({ q })}
          />
          <FilterFold
            folded={folded}
            inUse={[slot !== 'all', variant !== 'all', status !== 'any'].filter(Boolean).length}
            onToggle={() => setFolded(!folded)}
          />
          <SlotTabs slots={slots} value={slot} onChange={(next) => setParams({ slot: next === 'all' ? null : next })} />
          <FilterSelect
            id={`${id}-variant`}
            name="variant"
            label="Variant"
            value={variant}
            active={variant !== 'all'}
            onChange={(value) => setParams({ variant: value === 'all' ? null : value })}
          >
            <option value="all">Any variant</option>
            {variants.map((candidate) => (
              <option key={candidate} value={candidate}>
                {VARIANT_LABEL[candidate]} ({variantCount(candidate)})
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            id={`${id}-status`}
            name="status"
            label="Status"
            value={status}
            active={status !== 'any'}
            onChange={(value) => setParams({ status: value === 'any' ? null : value })}
          >
            <option value="any">Any status</option>
            {STATUSES.map((candidate) => (
              <option key={candidate} value={candidate}>
                {STATUS_LABEL[candidate]}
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
            Showing {visible.length} of {scopeCount[scope]}
          </span>
          {filtered && visible.length > 0 && (
            <button type="button" className="link-button result-count__clear" onClick={clearFilters}>
              Clear filters
            </button>
          )}
          {returning && (
            <span className="result-count__tools">
              <button
                type="button"
                className="button button--small"
                aria-expanded={setupOpen}
                onClick={(event) => (setupOpen ? setSetupOpen(false) : openSetup(event))}
              >
                <Icon name="blueprint" size={16} />
                Quick setup
              </button>
              <button type="button" className="button button--small" aria-expanded={scannerOpen} onClick={openScanner}>
                <Icon name="upload" size={16} />
                Scan screenshots
              </button>
            </span>
          )}
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <p>No weapon matches these filters.</p>
          <button type="button" className="button" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      ) : view === 'list' ? (
        <ul className="arsenal-list">
          {visible.map((row) => (
            <li key={row.slug} className="arsenal-row">
              <Link href={`/w/${row.slug}/`} className="arsenal-row__weapon">
                <WeaponArt weapon={row} decorative />
                <span>
                  <span className="arsenal-row__name" translate="no">
                    {row.name}
                  </span>
                  <span className="arsenal-row__meta">
                    {SLOT_LABEL[row.slot]}
                    {isIngredient(row) && <span className="arsenal-row__role"> · ingredient</span>}
                  </span>
                </span>
              </Link>
              <div className="arsenal-row__controls">
                <StatusPicker slug={row.slug} name={row.name} size="small" />
                {isIngredient(row) && <QtyStepper slug={row.slug} name={row.name} />}
                <FavouriteToggle slug={row.slug} name={row.name} compact />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <TileGrid weapons={visibleTiles} catalogue={catalogue} label="Weapons" />
      )}

      {returning && !setupOpen && setup}

      <section className="utility-bar" aria-labelledby={`${id}-files`}>
        <div className="utility-bar__text">
          <h2 id={`${id}-files`} className="utility-bar__title">
            Arsenal data
          </h2>
          <p className="utility-bar__note">
            Saved in this browser only. Save a file to move it to another device or keep it safe.
          </p>
        </div>
        <div className="files__actions">
          <button type="button" className="button button--small" onClick={download} disabled={nothingSaved}>
            <Icon name="download" size={18} />
            Save to a file
          </button>
          <button ref={loadButton} type="button" className="button button--small" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={18} />
            Load a file
          </button>
          <button type="button" className="button button--small" onClick={openScanner}>
            <Icon name="grid" size={18} />
            Scan screenshots
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => readFile(event.target.files?.[0])}
          />
          <button
            ref={clearButton}
            type="button"
            className="button button--small button--quiet"
            onClick={() => !nothingSaved && setFile({ kind: 'confirm-clear' })}
            // Not `disabled`: focus comes back here once everything is cleared.
            aria-disabled={nothingSaved}
          >
            Clear everything
          </button>
        </div>

        <div role="status" aria-live="polite" className="files__status">
          {file.kind === 'message' && <p className={`files__message files__message--${file.tone}`}>{file.text}</p>}
          {file.kind === 'confirm-import' && (
            <div className="confirm">
              <p>
                <strong>{file.fileName}</strong> holds {Object.keys(file.parsed.arsenal.entries).length} weapons
                {file.parsed.unknown.length > 0 &&
                  `, plus ${file.parsed.unknown.length} this version of Forgeline does not know, which will be skipped`}
                . Loading it replaces the {totals.recorded} weapons saved here.
              </p>
              <div className="confirm__actions">
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    arsenalActions.replace(file.parsed.arsenal);
                    setFile({
                      kind: 'message',
                      tone: 'ok',
                      text: `Loaded ${Object.keys(file.parsed.arsenal.entries).length} weapons.`,
                    });
                    loadButton.current?.focus();
                  }}
                >
                  Replace my arsenal
                </button>
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() => {
                    setFile({ kind: 'idle' });
                    loadButton.current?.focus();
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {file.kind === 'confirm-clear' && (
            <div className="confirm">
              <p>
                Clear all {totals.recorded} marked weapons? This cannot be undone unless you saved a file
                first.
              </p>
              <div className="confirm__actions">
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => {
                    arsenalActions.clear();
                    setFile({ kind: 'message', tone: 'ok', text: 'Arsenal cleared.' });
                    clearButton.current?.focus();
                  }}
                >
                  Clear everything
                </button>
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() => {
                    setFile({ kind: 'idle' });
                    clearButton.current?.focus();
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
