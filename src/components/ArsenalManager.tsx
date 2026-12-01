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
import { arsenalActions, useArsenal } from '@/store/useArsenal';
import { FavouriteToggle } from './FavouriteToggle';
import { FilterSearch, FilterSelect, SlotTabs } from './Filters';
import { useScreenActions } from './shell/actions';
import { Icon } from './Icon';
import { QtyStepper } from './QtyStepper';
import { StatusPicker } from './StatusPicker';
import type { TileWeapon } from './parts/ArsenalTile';
import { TileGrid } from './parts/TileGrid';
import { QuickSetup } from './QuickSetup';
import { Telemetry } from './shell/ScreenHeader';
import { WeaponArt, type ArtWeapon } from './WeaponArt';

/**
 * My Arsenal (spec 5.4). Opens on the 87 recipe weapons, the ones that decide every Keep or Safe
 * (docs/spec-review.md gap 7); all 621 are one filter away.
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
              className="starter shape"
              aria-pressed={picked}
              onClick={() =>
                // Toggle Owned on and off; never downgrade a weapon already mastered or sold.
                status === 'notOwned'
                  ? arsenalActions.setStatus(row.slug, 'owned')
                  : status === 'owned' && arsenalActions.setStatus(row.slug, 'notOwned')
              }
            >
              <WeaponArt weapon={row} size="medium" />
              <span className="starter__name">{row.name}</span>
              <span className="starter__state">{picked ? STATUS_LABEL[status] : 'Tap to mark owned'}</span>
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
  const [scope, setScope] = useState<Scope>('recipe');
  const [slot, setSlot] = useState<Slot | 'all'>('all');
  const [variant, setVariant] = useState<Variant | 'all'>('all');
  const [status, setStatus] = useState<OwnershipStatus | 'any'>('any');
  const [text, setText] = useState('');
  // Grid first: the pictures are how players recognise their weapons at a glance.
  const [view, setView] = useState<'list' | 'grid'>('grid');
  // G and L switch the view (design plan 4.4); the switch itself shows the keys.
  useScreenActions('arsenal-view', [
    { id: 'grid', keyName: 'g', label: 'Grid view', keyOnly: true, run: () => setView('grid') },
    { id: 'list', keyName: 'l', label: 'List view', keyOnly: true, run: () => setView('list') },
  ]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [file, setFile] = useState<FileState>({ kind: 'idle' });
  const fileInput = useRef<HTMLInputElement>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [pasted, setPasted] = useState<{ id: number; files: File[] } | null>(null);

  // Ctrl+V anywhere on the page with a screenshot on the clipboard opens the scanner with it.
  useEffect(() => {
    let batch = 0;
    const onPaste = (event: ClipboardEvent) => {
      if (isTextEntry(event.target)) return;
      const files = pastedImages(event);
      if (files.length === 0) return;
      event.preventDefault();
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
  const toTile = (row: ArsenalRow): TileWeapon => ({ ...row, mr: row.masteryReq });
  const catalogue = useMemo(() => rows.map(toTile), [rows]);
  const visibleTiles = useMemo(() => visible.map(toTile), [visible]);

  // Orbiter setup opens by itself only while nothing is marked; after that it is the player's to open.
  const setupPanel = useRef<HTMLDetailsElement>(null);
  const setupDecided = useRef(false);
  useEffect(() => {
    if (!ready || setupDecided.current || !setupPanel.current) return;
    setupPanel.current.open = recipeMarked === 0;
    setupDecided.current = true;
  }, [ready, recipeMarked, setupOpen]);
  const filtered = slot !== 'all' || variant !== 'all' || status !== 'any' || text.trim() !== '';
  const clearFilters = () => {
    setSlot('all');
    setVariant('all');
    setStatus('any');
    setText('');
  };

  return (
    <>
      <section className="mastery-header" aria-label="Progress">
        <div className="mastery-header__figures">
          <Telemetry
            label="Mastered"
            value={
              <>
                {ready ? totals.masteryDone : '…'}
                <small>/{rows.length}</small>
              </>
            }
          />
          <Telemetry label="Owned" value={ready ? totals.owned : '…'} />
          <Telemetry
            label="Recipe weapons marked"
            value={
              <>
                {ready ? recipeMarked : '…'}
                <small>/{scopeCount.recipe}</small>
              </>
            }
          />
        </div>
        <div
          className="progress"
          role="progressbar"
          aria-label="Weapons mastered"
          aria-valuemin={0}
          aria-valuemax={rows.length}
          aria-valuenow={ready ? totals.masteryDone : 0}
        >
          <span className="progress__fill" style={{ width: `${ready ? masteredShare * 100 : 0}%` }} />
        </div>
        <p className="mastery-header__note">
          The recipe weapons decide every Keep or Safe verdict on the site.
          {ready && recipeMarked > 0 && !setupOpen && (
            <>
              {' '}
              <button type="button" className="link-button" onClick={() => setSetupOpen(true)}>
                Go through them again
              </button>
            </>
          )}
        </p>
      </section>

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

      {setupOpen ? (
        <QuickSetup rows={recipeRows} onClose={() => setSetupOpen(false)} />
      ) : (
        ready && (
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
                <button type="button" className="button" onClick={() => setSetupOpen(true)}>
                  Start quick setup
                </button>
              </div>
              <div className="setup-panel__part">
                <h2 className="setup-panel__heading">Have screenshots?</h2>
                <p className="muted">
                  Paste screenshots of your Inventory or Profile here with Ctrl+V. Forgeline reads the
                  weapon names in this browser, and you check them before anything is saved.
                </p>
                <button type="button" className="button button--quiet" onClick={() => setScannerOpen(true)}>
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
        )
      )}

      <div className="arsenal-filters">
        <div className="scope-tabs" role="group" aria-label="Which weapons">
          {(['recipe', 'ingredients', 'all'] as Scope[]).map((candidate) => (
            <button
              key={candidate}
              type="button"
              className="scope-tab"
              aria-pressed={scope === candidate}
              onClick={() => setScope(candidate)}
            >
              {SCOPE_LABEL[candidate]}
              <span className="scope-tab__count">{scopeCount[candidate]}</span>
            </button>
          ))}
        </div>

        <div className="filter-bar">
          <FilterSearch id={`${id}-text`} label="Filter by name" value={text} placeholder="Filter by name" onChange={setText} />
          <SlotTabs slots={slots} value={slot} onChange={setSlot} />
          <FilterSelect
            id={`${id}-variant`}
            label="Variant"
            value={variant}
            active={variant !== 'all'}
            onChange={(value) => setVariant(value as Variant | 'all')}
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
            label="Status"
            value={status}
            active={status !== 'any'}
            onChange={(value) => setStatus(value as OwnershipStatus | 'any')}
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
      </p>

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
                <WeaponArt weapon={row} />
                <span>
                  <span className="arsenal-row__name">{row.name}</span>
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
          <button type="button" className="button button--small" onClick={download} disabled={!ready || totals.recorded === 0}>
            <Icon name="download" size={18} />
            Save to a file
          </button>
          <button type="button" className="button button--small" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={18} />
            Load a file
          </button>
          <button type="button" className="button button--small" onClick={() => setScannerOpen(true)}>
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
            type="button"
            className="button button--small button--quiet"
            onClick={() => setFile({ kind: 'confirm-clear' })}
            disabled={!ready || totals.recorded === 0}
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
                  }}
                >
                  Replace my arsenal
                </button>
                <button type="button" className="button button--quiet" onClick={() => setFile({ kind: 'idle' })}>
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
                  }}
                >
                  Clear everything
                </button>
                <button type="button" className="button button--quiet" onClick={() => setFile({ kind: 'idle' })}>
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
