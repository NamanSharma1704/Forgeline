'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { OwnershipStatus } from '@/data/types';
import type { OcrAssets } from '@/ocr/assets';
import { SOURCE_LABEL, type Evidence, type ScanSource } from '@/ocr/evidence';
import { createMatcher, type MatchResult, type PickReason } from '@/ocr/match';
import type { OcrProgress, Recogniser } from '@/ocr/recognise';
import { buildReview, planFromReview, type Choice, type PickRow, type WeaponInfo, type WeaponRow } from '@/ocr/review';
import { STATUS_LABEL, type StoredArsenal } from '@/store/arsenal';
import { applyScan } from '@/store/scan';
import { arsenalActions, useArsenal } from '@/store/useArsenal';
import type { ArsenalRow } from './ArsenalManager';
import { Icon } from './Icon';
import { CloseButton } from './parts/CloseButton';
import { useScreenActions } from './shell/actions';
import { StatusRadios } from './StatusPicker';
import { WeaponArt } from './WeaponArt';

/**
 * The screenshot scanner (build plan 12.9). The player pastes, drops or picks screenshots of their
 * Inventory or Profile, the text is read in this browser, and nothing is saved until they confirm
 * the review. Recipe targets are never ticked for them: one misread target can turn an
 * ingredient's Keep into Safe to sell.
 *
 * Loaded only when opened (next/dynamic in ArsenalManager), and the OCR engine only when the first
 * screenshot is read, so My Arsenal itself ships none of it.
 */

interface Shot {
  readonly id: number;
  readonly file: File;
  readonly url: string;
  source: ScanSource;
  state: 'waiting' | 'reading' | 'done' | 'failed';
  result?: MatchResult;
}

type Phase =
  | { kind: 'collect' }
  | { kind: 'reading'; index: number; total: number; progress: OcrProgress }
  | { kind: 'review' }
  | { kind: 'saved'; count: number; previous: StoredArsenal; result: StoredArsenal };

const SOURCES: readonly ScanSource[] = ['inventory', 'profile'];
const REVIEW_STATUSES: readonly OwnershipStatus[] = ['owned', 'mastered', 'sold'];

const PICK_REASON: Record<PickReason, string> = {
  typo: 'Read with a typo',
  'longer-name': 'Could be a longer name',
  'cut-off': 'Name cut off',
  short: 'Short name, read faintly',
  faint: 'Read faintly',
  'same-reading': 'Reads as more than one weapon',
};

const megabytes = (bytes: number) => `${(Math.ceil(bytes / 100_000) / 10).toFixed(1)}\u00a0MB`;

const DISCARD = 'Leave without saving? The scan and anything you picked will be lost.';

function seenText(evidence: Evidence): string {
  const parts: string[] = [];
  if (evidence.inventory) parts.push(evidence.copies > 1 ? `Inventory, ${evidence.copies} tiles` : 'Inventory');
  if (evidence.profile) parts.push('Profile');
  if (evidence.masteredShown) parts.push('at max rank');
  return parts.join(' · ');
}

let nextShotId = 1;

export function InventoryScanner({
  rows,
  ocr,
  incoming,
  onClose,
}: {
  rows: readonly ArsenalRow[];
  ocr: OcrAssets;
  /** Images pasted on the page; each new batch joins the queue. */
  incoming: { readonly id: number; readonly files: readonly File[] } | null;
  onClose: () => void;
}) {
  const { ready, arsenal } = useArsenal();
  const [shots, setShots] = useState<Shot[]>([]);
  const [source, setSource] = useState<ScanSource>('inventory');
  const [phase, setPhase] = useState<Phase>({ kind: 'collect' });
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [dragging, setDragging] = useState(false);
  const recogniser = useRef<Recogniser | null>(null);
  const alive = useRef(true);
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** The line that says how the current step came out: "Found 6 weapons…", "Saved 6 weapons…". */
  const outcome = useRef<HTMLParagraphElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const shotsRef = useRef(shots);
  shotsRef.current = shots;

  const bySlug = useMemo(() => new Map(rows.map((row) => [row.slug, row])), [rows]);
  const info = useMemo(
    () =>
      new Map<string, WeaponInfo>(
        rows.map((row) => [
          row.slug,
          { name: row.name, target: row.role === 'target' || row.role === 'both', ingredient: row.role === 'ingredient' || row.role === 'both' },
        ])
      ),
    [rows]
  );
  const match = useMemo(() => createMatcher(rows), [rows]);

  useEffect(() => {
    heading.current?.scrollIntoView({ block: 'nearest' });
    alive.current = true;
    return () => {
      alive.current = false;
      for (const shot of shotsRef.current) URL.revokeObjectURL(shot.url);
      void recogniser.current?.close();
      recogniser.current = null;
    };
  }, []);

  // Each step removes the button that led to it, so focus moves to the outcome, which reads it out.
  // Left alone if the player has gone on to something else while the scan ran.
  const entered = useRef(false);
  useEffect(() => {
    const active = document.activeElement;
    if (entered.current && active !== document.body && !section.current?.contains(active)) return;
    entered.current = true;
    (outcome.current ?? heading.current)?.focus();
  }, [phase.kind]);

  /** Start over after a save: the next screenshots are a new scan. */
  const clear = () => {
    for (const shot of shotsRef.current) URL.revokeObjectURL(shot.url);
    setShots([]);
    setChosen({});
    setChoices({});
    setPhase({ kind: 'collect' });
  };

  const addFiles = (files: readonly File[]) => {
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) {
      setError('Those are not images. Add screenshots: PNG, JPEG or WebP.');
      return;
    }
    setError(null);
    const fresh = images.map((file) => ({
      id: nextShotId++,
      file,
      url: URL.createObjectURL(file),
      source,
      state: 'waiting' as const,
    }));
    if (phase.kind === 'saved') clear();
    setShots((current) => [...current, ...fresh]);
  };

  // Pastes are caught by My Arsenal, which passes each batch down. Each batch is added once.
  const lastIncoming = useRef<number | null>(null);
  useEffect(() => {
    if (!incoming || incoming.id === lastIncoming.current) return;
    lastIncoming.current = incoming.id;
    addFiles(incoming.files);
  });

  const removeShot = (id: number) => {
    setShots((current) => {
      const shot = current.find((s) => s.id === id);
      if (shot) URL.revokeObjectURL(shot.url);
      return current.filter((s) => s.id !== id);
    });
  };

  const setShotSource = (id: number, next: ScanSource) => {
    setSource(next);
    setShots((current) => current.map((shot) => (shot.id === id ? { ...shot, source: next } : shot)));
  };

  const waiting = shots.filter((shot) => shot.state === 'waiting' || shot.state === 'failed');
  const read = useMemo(() => shots.filter((shot) => shot.state === 'done'), [shots]);

  const readAll = async () => {
    const queue = shotsRef.current.filter((shot) => shot.state === 'waiting' || shot.state === 'failed');
    if (queue.length === 0) return;
    setError(null);
    const update = (id: number, patch: Partial<Shot>) =>
      setShots((current) => current.map((shot) => (shot.id === id ? { ...shot, ...patch } : shot)));

    try {
      if (!recogniser.current) {
        setPhase({ kind: 'reading', index: 0, total: queue.length, progress: { stage: 'loading', share: 0 } });
        const { createRecogniser } = await import('@/ocr/recognise');
        recogniser.current = await createRecogniser(ocr.base, (progress) => {
          if (!alive.current) return;
          setPhase((current) => (current.kind === 'reading' ? { ...current, progress } : current));
        });
      }
    } catch {
      if (!alive.current) return;
      setPhase({ kind: 'collect' });
      setError(
        'The text reader could not start. The first scan needs a connection to download it; after that it works offline.'
      );
      return;
    }

    const { decodeImage } = await import('@/ocr/recognise');
    let failures = 0;
    for (const [index, shot] of queue.entries()) {
      if (!alive.current) return;
      setPhase({ kind: 'reading', index, total: queue.length, progress: { stage: 'reading', share: 0 } });
      update(shot.id, { state: 'reading' });
      try {
        const words = await recogniser.current!.read(await decodeImage(shot.file), shot.source);
        update(shot.id, { state: 'done', result: match(words) });
      } catch {
        failures++;
        update(shot.id, { state: 'failed' });
      }
    }
    if (!alive.current) return;
    if (failures) setError(`${failures === 1 ? 'One screenshot' : `${failures} screenshots`} could not be read. Try again, or remove ${failures === 1 ? 'it' : 'them'}.`);
    setPhase({ kind: 'review' });
  };

  const review = useMemo(
    () =>
      buildReview(
        arsenal,
        read.map((shot) => ({ source: shot.source, result: shot.result! })),
        chosen,
        info
      ),
    [arsenal, read, chosen, info]
  );

  const ticked = (row: WeaponRow) => choices[row.slug]?.ticked ?? row.preTicked;
  const statusOf = (row: WeaponRow) => choices[row.slug]?.status ?? row.proposed;
  const plan = planFromReview(review, choices);
  const changeCount = new Set([...Object.keys(plan.statuses), ...Object.keys(plan.qty)]).size;

  const setChoice = (slug: string, patch: Partial<Choice>, row: WeaponRow) =>
    setChoices((current) => ({
      ...current,
      [slug]: { ticked: current[slug]?.ticked ?? row.preTicked, ...current[slug], ...patch },
    }));

  const save = () => {
    if (changeCount === 0) return;
    // One save, so storage and other open tabs see a single change.
    const previous = arsenal;
    const result = arsenalActions.replace(applyScan(previous, plan, new Date().toISOString()));
    setPhase({ kind: 'saved', count: changeCount, previous, result });
  };

  // Undo holds only until the arsenal changes again, here or in another tab.
  const canUndo = phase.kind === 'saved' && arsenal === phase.result;

  const recorded = review.weapons.filter((row) => row.group === 'recorded');
  const unsaved =
    phase.kind === 'reading' ||
    (phase.kind === 'review' && review.weapons.length - recorded.length + review.picks.length > 0);
  const close = () => {
    if (!unsaved || window.confirm(DISCARD)) onClose();
  };
  useScreenActions('scanner', [{ id: 'scanner-close', keyName: 'Escape', label: 'Close the scanner', keyOnly: true, run: close }]);

  // shortcut: guards closing the tab and clicking a link. Back, and opening a weapon from the
  // keyboard, still leave without asking: Next has no hook to stop those.
  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      // A weapon tile only selects on the first click.
      if (!link || link.matches('[target="_blank"], [href^="#"], .tile[aria-selected="false"]')) return;
      if (window.confirm(DISCARD)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('click', onClick, true);
    };
  }, [unsaved]);

  const groups: { key: WeaponRow['group']; title: string; note: string }[] = [
    {
      key: 'verdicts',
      title: 'Changes verdicts',
      note: 'These are built from other weapons, so their status decides whether those are Keep or Safe to sell. Nothing here is ticked for you: tick each one you are sure of.',
    },
    { key: 'new', title: 'New', note: 'Weapons the scan would add or move on. Untick any it got wrong.' },
    {
      key: 'profile-only',
      title: 'Mastered, not in your Inventory screenshots',
      note: 'Profile shows these at max rank, so they are mastered. No Inventory screenshot showed them, so Forgeline cannot tell whether you still have them. Answer for all of them at once, or one by one.',
    },
  ];

  /** Answer for a whole group at once: tick every row at one status. */
  const answerAll = (rows: readonly WeaponRow[], status: OwnershipStatus) =>
    setChoices((current) => ({
      ...current,
      ...Object.fromEntries(rows.map((row) => [row.slug, { ticked: true, status }])),
    }));

  const weaponRow = (row: WeaponRow) => {
    const weapon = bySlug.get(row.slug);
    if (!weapon) return null;
    const status = statusOf(row);
    const id = `scan-${row.slug}`;
    return (
      <li key={row.slug} className="scanner-row" data-ticked={ticked(row) && status ? 'true' : 'false'}>
        <label className="scanner-row__weapon" htmlFor={id}>
          <input
            id={id}
            type="checkbox"
            className="scanner-row__check"
            checked={ticked(row) && status !== null}
            disabled={status === null}
            onChange={(event) => setChoice(row.slug, { ticked: event.target.checked }, row)}
          />
          <WeaponArt weapon={weapon} decorative />
          <span>
            <span className="scanner-row__name" translate="no">
              {weapon.name}
            </span>
            <span className="scanner-row__meta">
              Seen: {seenText(row.evidence)}
              {row.stored !== 'notOwned' && <> · saved now as {STATUS_LABEL[row.stored]}</>}
              {row.copies && <> · {row.copies} copies</>}
            </span>
          </span>
        </label>
        <StatusRadios
          label={`${weapon.name}: status to save`}
          options={REVIEW_STATUSES}
          value={status}
          onChange={(option) => setChoice(row.slug, { status: option, ticked: true }, row)}
          size="small"
        />
        {status === null && <p className="scanner-row__hint">Seen on Profile below max rank: set a status to save it.</p>}
      </li>
    );
  };

  const pickRow = (pick: PickRow) => (
    <li key={pick.id} className="scanner-pick">
      <p className="scanner-pick__read">
        <span className="scanner-pick__text">“{pick.text}”</span>
        <span className="scanner-pick__reason">
          {PICK_REASON[pick.reason]}
          {pick.count > 1 && `, ${pick.count} times`}
        </span>
      </p>
      <div className="chips" role="group" aria-label={`Which weapon is “${pick.text}”?`}>
        {pick.candidates.map((slug) => {
          const weapon = bySlug.get(slug);
          return weapon ? (
            <button
              key={slug}
              type="button"
              className="chip scanner-pick__choice"
              translate="no"
              onClick={(event) => {
                // This row goes once picked: focus moves to the one beside it, or back to the summary.
                const row = event.currentTarget.closest('li');
                const beside = row?.nextElementSibling ?? row?.previousElementSibling;
                (beside?.querySelector('button') ?? outcome.current)?.focus();
                setChosen((c) => ({ ...c, [pick.id]: slug }));
              }}
            >
              {weapon.name}
            </button>
          ) : null;
        })}
      </div>
    </li>
  );

  const reading = phase.kind === 'reading';

  return (
    <section ref={section} className="scanner panel" aria-labelledby="scanner-title">
      <div className="setup__head">
        <h2 id="scanner-title" className="setup__title" ref={heading} tabIndex={-1}>
          Scan screenshots
        </h2>
        <CloseButton onClick={close} />
      </div>

      {phase.kind === 'saved' ? (
        <div>
          <p ref={outcome} tabIndex={-1} className="scanner__outcome">
            Saved {phase.count} {phase.count === 1 ? 'weapon' : 'weapons'} to your arsenal.
            {canUndo && (
              <>
                {' '}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    arsenalActions.replace(phase.previous);
                    setPhase({ kind: 'review' });
                  }}
                >
                  Undo
                </button>
              </>
            )}
          </p>
          <div className="setup__actions">
            <button type="button" className="button" onClick={clear}>
              Scan more
            </button>
            <button type="button" className="button button--quiet" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="setup__help">
            Take screenshots of your Inventory&apos;s weapons, or your Profile&apos;s Equipment tab, then paste
            them here with Ctrl+V, drop them, or choose them. They are read in this browser and never
            uploaded, and nothing is saved until you confirm. Works with the game in English.
          </p>

          <div
            className="scanner__drop"
            data-dragging={dragging}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              addFiles([...event.dataTransfer.files]);
            }}
          >
            <Icon name="upload" size={22} />
            <span>Paste, drop or</span>
            <button type="button" className="button button--small" onClick={() => fileInput.current?.click()} disabled={reading}>
              Choose screenshots
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                addFiles([...(event.target.files ?? [])]);
                event.target.value = '';
              }}
            />
          </div>

          {shots.length > 0 && (
            <ul className="scanner__shots" aria-label="Screenshots">
              {shots.map((shot) => (
                <li key={shot.id} className="scanner-shot" data-state={shot.state}>
                  {/* The player's own screenshot, shown only on their screen. */}
                  <img className="scanner-shot__thumb" src={shot.url} alt="" width={96} height={54} />
                  <div className="scanner-shot__body">
                    <span className="scanner-shot__name">{shot.file.name || 'Pasted screenshot'}</span>
                    <div className="chips" role="group" aria-label="Which screen is this?">
                      {SOURCES.map((option) => (
                        <button
                          key={option}
                          type="button"
                          className="chip"
                          aria-pressed={shot.source === option}
                          disabled={shot.state !== 'waiting' && shot.state !== 'failed'}
                          onClick={() => setShotSource(shot.id, option)}
                        >
                          {SOURCE_LABEL[option]}
                        </button>
                      ))}
                    </div>
                    <span className="scanner-shot__state">
                      {shot.state === 'done'
                        ? `${shot.result!.detections.length} names read`
                        : shot.state === 'reading'
                          ? 'Reading…'
                          : shot.state === 'failed'
                            ? 'Could not be read'
                            : 'Waiting'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="scanner-shot__remove"
                    aria-label={`Remove ${shot.file.name || 'pasted screenshot'}`}
                    disabled={reading}
                    onClick={() => removeShot(shot.id)}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div role="status" aria-live="polite" className="scanner__status">
            {reading && (
              <>
                <p>
                  {phase.progress.stage === 'loading'
                    ? 'Starting the text reader…'
                    : `Reading screenshot ${phase.index + 1} of ${phase.total}…`}
                </p>
                <div
                  className="progress"
                  role="progressbar"
                  aria-label="Scan progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(phase.progress.share * 100)}
                >
                  <span className="progress__fill" style={{ transform: `scaleX(${phase.progress.share})` }} />
                </div>
              </>
            )}
            {error && <p className="files__message files__message--error">{error}</p>}
          </div>

          {waiting.length > 0 && !reading && (
            <div className="setup__actions">
              <button type="button" className="button" disabled={!ready} onClick={readAll}>
                Read {waiting.length} {waiting.length === 1 ? 'screenshot' : 'screenshots'}
              </button>
              {!recogniser.current && (
                <p className="scanner__size">The first scan downloads the text reader, up to {megabytes(ocr.downloadBytes)}, once.</p>
              )}
            </div>
          )}

          {phase.kind === 'review' && read.length > 0 && (
            <div className="scanner__review">
              <p ref={outcome} tabIndex={-1} className="scanner__outcome">
                Found {review.weapons.length} {review.weapons.length === 1 ? 'weapon' : 'weapons'} in {read.length}{' '}
                {read.length === 1 ? 'screenshot' : 'screenshots'}
                {review.picks.length > 0 && `, and ${review.picks.length} to pick`}.
              </p>

              {groups.map((group) => {
                const list = review.weapons.filter((row) => row.group === group.key);
                return list.length ? (
                  <section key={group.key} className="scanner-group" data-group={group.key} aria-labelledby={`scanner-${group.key}`}>
                    <h3 id={`scanner-${group.key}`} className="scanner-group__title">
                      {group.title} <span className="scanner-group__count">{list.length}</span>
                    </h3>
                    <p className="scanner-group__note">{group.note}</p>
                    {group.key === 'profile-only' && (
                      <div className="scanner-group__actions">
                        <button type="button" className="button button--small" onClick={() => answerAll(list, 'mastered')}>
                          All still in my arsenal
                        </button>
                        <button type="button" className="button button--small button--quiet" onClick={() => answerAll(list, 'sold')}>
                          All sold
                        </button>
                      </div>
                    )}
                    <ul className="scanner-group__list">{list.map(weaponRow)}</ul>
                  </section>
                ) : null;
              })}

              {review.picks.length > 0 && (
                <section className="scanner-group" data-group="pick" aria-labelledby="scanner-pick">
                  <h3 id="scanner-pick" className="scanner-group__title">
                    Needs a pick <span className="scanner-group__count">{review.picks.length}</span>
                  </h3>
                  <p className="scanner-group__note">These could be more than one weapon. Pick the right one, or leave it out.</p>
                  <ul className="scanner-group__list">{review.picks.map(pickRow)}</ul>
                </section>
              )}

              {recorded.length > 0 && (
                <details className="scanner-more">
                  <summary>Already recorded ({recorded.length})</summary>
                  <p className="scanner-more__list">
                    {recorded.map((row) => bySlug.get(row.slug)?.name ?? row.slug).join(', ')}
                  </p>
                </details>
              )}
              {review.ignored.length > 0 && (
                <details className="scanner-more">
                  <summary>Ignored text ({review.ignored.length})</summary>
                  <p className="scanner-more__list">{review.ignored.join(' · ')}</p>
                </details>
              )}

              <div className="setup__nav">
                <button type="button" className="button" disabled={changeCount === 0} onClick={save}>
                  {changeCount === 0 ? 'Nothing to save' : `Save ${changeCount} ${changeCount === 1 ? 'change' : 'changes'}`}
                </button>
                <button type="button" className="button button--quiet" onClick={close}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
