'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SLOT_LABEL } from '@/data/types';
import { createSearcher, type SearchEntry, type Searcher } from '@/search/rank';
import { useVerdicts } from '@/store/useVerdicts';
import { Icon } from './Icon';
import { WeaponArt } from './WeaponArt';

/**
 * The search box (spec 5.1): matches as you type, tolerates typos, shows each weapon's picture and
 * its verdict, and opens the weapon's page. Picking a weapon to build (`onSelect`) shows no verdicts:
 * selling is not the question there.
 *
 * Follows the ARIA combobox pattern: the input keeps focus while arrow keys move the active
 * option, Enter opens it, Escape closes the list and then clears the field.
 *
 * The index is one small static file shared by every search box on the page, fetched once.
 */

let pending: Promise<Searcher> | null = null;

function loadSearcher(): Promise<Searcher> {
  if (!pending) {
    pending = fetch('/search-index.json')
      .then((response) => {
        if (!response.ok) throw new Error(`search index: HTTP ${response.status}`);
        return response.json() as Promise<SearchEntry[]>;
      })
      .then((entries) => createSearcher(entries));
    // A failed load must not poison later attempts.
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

type Status = 'idle' | 'loading' | 'ready' | 'error';

export function WeaponSearch({
  variant,
  onSelect,
  placeholder,
  label = 'Search weapons',
  filter,
}: {
  variant: 'hero' | 'compact';
  /** Pick a weapon instead of opening its page (the build planner uses this). */
  onSelect?: (entry: SearchEntry) => void;
  placeholder?: string;
  label?: string;
  /** Narrow the results, as the home page's category strip does. Keep it stable (memoised). */
  filter?: (entry: SearchEntry) => boolean;
}) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);

  const [searcher, setSearcher] = useState<Searcher | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const ensureLoaded = useCallback(() => {
    if (searcher || status === 'loading') return;
    setStatus('loading');
    loadSearcher().then(
      (loaded) => {
        setSearcher(() => loaded);
        setStatus('ready');
      },
      () => setStatus('error')
    );
  }, [searcher, status]);

  // The home page's search is the page: have the index ready before the first keystroke.
  useEffect(() => {
    if (variant === 'hero') ensureLoaded();
  }, [variant, ensureLoaded]);

  const verdictOf = useVerdicts(!onSelect && searcher !== null);

  const trimmed = query.trim();
  // With a filter (the home page's category strip), rank wider first so eight still survive it.
  const results = useMemo(
    () =>
      searcher && trimmed
        ? filter
          ? searcher(trimmed, 80).filter(filter).slice(0, 8)
          : searcher(trimmed, 8)
        : [],
    [searcher, trimmed, filter]
  );
  const activeEntry = results[Math.min(active, results.length - 1)];

  // Warm the page the player is most likely to open next.
  useEffect(() => {
    if (activeEntry && !onSelect) router.prefetch(`/w/${activeEntry.s}/`);
  }, [activeEntry, router, onSelect]);

  const go = (entry: SearchEntry) => {
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    if (onSelect) onSelect(entry);
    else router.push(`/w/${entry.s}/`);
  };

  const move = (step: 1 | -1) => {
    setOpen(true);
    if (!results.length) return;
    const next = (Math.min(active, results.length - 1) + step + results.length) % results.length;
    setActive(next);
    document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(-1);
        break;
      case 'Enter':
        if (activeEntry) {
          event.preventDefault();
          go(activeEntry);
        }
        break;
      // Each Esc does one thing, and claims the key when it does, so a dialog around the search
      // (the overlay) closes only once the field is already empty.
      case 'Escape':
        if (open && trimmed) {
          event.preventDefault();
          setOpen(false);
        } else if (query) {
          event.preventDefault();
          setQuery('');
        } else {
          inputRef.current?.blur();
        }
        break;
    }
  };

  const showPanel = open && trimmed.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  const loadError = 'Couldn’t load the weapon list. Check your connection, then type again to retry.';
  let panel: React.ReactNode = null;
  if (showPanel) {
    if (status === 'error') {
      panel = <p className="search__status">{loadError}</p>;
    } else if (!searcher) {
      panel = <p className="search__status">Loading weapons…</p>;
    } else if (results.length === 0) {
      panel = (
        <p className="search__status">
          No weapon matches &ldquo;{trimmed}&rdquo;. Try part of the name, like &ldquo;bolt&rdquo;.
        </p>
      );
    } else {
      panel = (
        <ul className="search__list" role="listbox" id={listId} aria-label="Weapons">
          {results.map((entry, index) => {
            const answer = onSelect ? undefined : verdictOf?.(entry.s);
            return (
              <li key={entry.s} role="none">
                {/* A link, so Ctrl+click and middle-click open the weapon in a new tab. */}
                <a
                  href={`/w/${entry.s}/`}
                  id={optionId(index)}
                  role="option"
                  aria-selected={entry === activeEntry}
                  tabIndex={-1}
                  className="search__option"
                  // Keep focus in the input so the list does not close before the click lands.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={(event) => {
                    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                    event.preventDefault();
                    go(entry);
                  }}
                >
                  <WeaponArt
                    decorative
                    weapon={{
                      name: entry.n,
                      slot: entry.t,
                      thumb: `img/thumb/${entry.s}.webp`,
                      image: `img/${entry.s}.webp`,
                    }}
                  />
                  <span className="search__option-text">
                    <span className="search__option-name" translate="no">
                      {entry.n}
                    </span>
                    <span className="search__option-meta">
                      {SLOT_LABEL[entry.t]}
                      {entry.b > 0 && ` · used in ${entry.b} ${entry.b === 1 ? 'recipe' : 'recipes'}`}
                    </span>
                  </span>
                  {answer && (
                    <span className="search__verdict" data-tone={answer.tone}>
                      <span className="sr-only">, </span>
                      {answer.headline}
                    </span>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      );
    }
  }

  return (
    <form
      role="search"
      className={`search search--${variant}`}
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="search__field shape">
        <Icon name="search" className="search__icon" />
        <input
          ref={inputRef}
          className="search__input"
          data-search-input={variant}
          type="text"
          name="weapon"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={
            placeholder ?? (variant === 'hero' ? 'Type a weapon, like Bolto…' : 'Search weapons…')
          }
          aria-label={label}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPanel && results.length > 0}
          // Only while the list is on the page: a reference to a missing element is invalid ARIA.
          aria-controls={showPanel && results.length > 0 ? listId : undefined}
          aria-activedescendant={
            showPanel && activeEntry ? optionId(results.indexOf(activeEntry)) : undefined
          }
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
            ensureLoaded();
          }}
          onFocus={() => {
            ensureLoaded();
            if (trimmed) setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="search__clear"
            aria-label="Clear search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            <Icon name="close" size={18} />
          </button>
        ) : (
          <kbd className="search__kbd" aria-hidden="true">
            /
          </kbd>
        )}
      </div>
      {panel && <div className="search__panel">{panel}</div>}
      <p className="sr-only" role="status" aria-live="polite">
        {showPanel && status === 'error'
          ? loadError
          : showPanel && searcher
            ? results.length === 0
              ? 'No matching weapons'
              : `${results.length} ${results.length === 1 ? 'weapon' : 'weapons'} found`
            : ''}
      </p>
    </form>
  );
}
