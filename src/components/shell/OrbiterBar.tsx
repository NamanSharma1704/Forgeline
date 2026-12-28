'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { tally } from '@/store/arsenal';
import { useArsenal } from '@/store/useArsenal';
import { Icon } from '../Icon';
import { ThemeToggle } from '../ThemeToggle';
import { Emblem } from './Emblem';
import { openSearchOverlay } from './search-bus';
import { isCurrent, SEGMENTS } from './segments';

/**
 * The player's mastery, as the game's profile strip shows it. Read from this browser, so it is held
 * invisible (same text, same width) until the arsenal has loaded: no jump, no wrong number.
 */
function MasteryReadout({ total }: { total: number }) {
  const { ready, arsenal } = useArsenal();
  const mastered = ready ? tally(arsenal).masteryDone : 0;
  return (
    <Link href="/arsenal/" className="readout" data-ready={ready ? '' : undefined} title="Your mastery, from My Arsenal">
      <span className="readout__label">Mastered</span>
      <span className="readout__value">
        {mastered}/{total}
      </span>
    </Link>
  );
}

/**
 * The Orbiter bar (design plan 4.3): emblem and name on the left, the four screens in the middle
 * with the current one lit, and the player's mastery, search and theme on the right. On phones it
 * shrinks to the emblem, the name and the theme switch; the screens and search move to the bottom
 * bar (4.6). The screen's own name is in its title line, so the tabs never shift to make room for it.
 * It slides away five seconds after it was last used (game.css).
 */
export function OrbiterBar({ weaponCount }: { weaponCount: number }) {
  const path = usePathname() ?? '/';
  // A finger lands on the empty strip, the bar comes back under it, and the tap would press what is there now.
  const recalled = useRef(false);
  return (
    <header
      className="orbiter-bar"
      onPointerDown={(event) => {
        recalled.current = event.target === event.currentTarget;
      }}
      onClickCapture={(event) => {
        // Keyboard clicks (detail 0) have no pointer before them.
        if (!recalled.current || event.detail === 0) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className="container orbiter-bar__inner">
        <Link href="/" className="wordmark">
          <Emblem />
          <span className="wordmark__name" translate="no">
            Forgeline
          </span>
        </Link>

        <nav className="segment-tabs" aria-label="Screens">
          {SEGMENTS.map((segment) => (
            <Link
              key={segment.href}
              href={segment.href}
              className="segment-tab"
              aria-current={isCurrent(path, segment.href) ? 'page' : undefined}
            >
              {segment.label}
            </Link>
          ))}
        </nav>

        <div className="orbiter-bar__tools">
          <MasteryReadout total={weaponCount} />
          <button
            type="button"
            className="search-trigger"
            onClick={openSearchOverlay}
            aria-keyshortcuts="/ Control+K"
            aria-label="Search weapons"
          >
            <Icon name="search" size={16} />
            <span className="search-trigger__label">Search</span>
            <kbd className="keycap">/</kbd>
          </button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
