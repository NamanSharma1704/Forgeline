'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
 * The top of every screen, as in the game: no bar. The emblem on the left, which the page's own title
 * follows; search, the theme and the player's mastery in thin frames on the right; and under them a
 * see-through band with the four screens, the current one lit. The same on phones, less the mastery.
 */
export function OrbiterBar({ weaponCount }: { weaponCount: number }) {
  const path = usePathname() ?? '/';
  return (
    <header className="orbiter-bar">
      <div className="container orbiter-bar__inner">
        <Link href="/" className="wordmark" aria-label="Forgeline, home">
          <Emblem size={36} />
        </Link>
        <div className="orbiter-bar__tools">
          <button
            type="button"
            className="search-trigger"
            onClick={openSearchOverlay}
            aria-keyshortcuts="/ Control+K"
            aria-label="Search weapons"
            title="Search weapons ( / )"
          >
            <Icon name="search" size={18} />
          </button>
          <ThemeToggle />
          <MasteryReadout total={weaponCount} />
        </div>
      </div>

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
    </header>
  );
}
