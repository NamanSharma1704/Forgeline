'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { currentActions, keyLabel, markMovedInApp, useActions, type ScreenAction } from './actions';
import { growArtOnClick } from './growArt';
import { focusScreenSearch, openSearchOverlay } from './search-bus';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const matches = (action: ScreenAction, key: string) =>
  action.keyName === 'Escape' ? key === 'Escape' : action.keyName === key.toLowerCase();

/** The keys every screen has, before the screen's own. */
const GLOBAL_KEYS: readonly [string, string][] = [
  ['/', 'Search, or the screen’s own search box'],
  ['Ctrl K', 'Search from anywhere, even while typing'],
  ['?', 'This list'],
];

/**
 * The keyboard on every screen. Nothing of it shows: each action has its own control on the screen, and
 * "?" lists every key that works there.
 *
 * Keys never fire while the player is typing in a field (Ctrl+K is the one exception, as command
 * palettes do), while a dialog is open, or with Ctrl, Alt or Cmd held.
 */
export function ScreenKeys() {
  const actions = useActions();
  const path = usePathname();
  const help = useRef<HTMLDialogElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // "Back" stays on the site once the player has moved between screens here.
  const firstPath = useRef(path);
  useEffect(() => {
    if (path !== firstPath.current) markMovedInApp();
  }, [path]);

  useEffect(() => {
    document.addEventListener('click', growArtOnClick);
    return () => document.removeEventListener('click', growArtOnClick);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const { key } = event;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!document.querySelector('dialog[open]')) openSearchOverlay();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      if (document.querySelector('dialog[open]')) return;
      if (key === '/') {
        event.preventDefault();
        focusScreenSearch();
        return;
      }
      if (key === '?') {
        event.preventDefault();
        setHelpOpen(true);
        help.current?.showModal();
        return;
      }
      const action = currentActions().find((candidate) => matches(candidate, key));
      if (!action) return;
      event.preventDefault();
      action.run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <dialog ref={help} className="keys-help" aria-labelledby="keys-help-title" onClose={() => setHelpOpen(false)}>
      <div className="keys-help__frame shape shape--frame">
        <h2 id="keys-help-title" className="keys-help__title">
          Keys
        </h2>
        {helpOpen && (
          <dl className="keys-help__list">
            {GLOBAL_KEYS.map(([key, what]) => (
              <div key={key} className="keys-help__row">
                <dt>
                  <kbd className="keycap">{key}</kbd>
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
            {actions.map((action) => (
              <div key={action.id} className="keys-help__row">
                <dt>
                  <kbd className="keycap">{keyLabel(action.keyName)}</kbd>
                </dt>
                <dd>{action.label}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="keys-help__note">Keys do nothing while you are typing in a field.</p>
        <form method="dialog">
          <button type="submit" className="button button--small">
            Close
          </button>
        </form>
      </div>
    </dialog>
  );
}
