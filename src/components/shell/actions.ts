'use client';

import { useEffect, useSyncExternalStore } from 'react';

/**
 * The registry of keys. A screen registers what its keys do for as long as it is mounted; ScreenKeys, in
 * the layout, runs them and lists them under "?". The control itself is the screen's own.
 */
export interface ScreenAction {
  readonly id: string;
  readonly label: string;
  /** One key: a letter, or "Escape". Letters are matched without case. */
  readonly keyName: string;
  readonly run: () => void;
}

const owners = new Map<string, readonly ScreenAction[]>();
const listeners = new Set<() => void>();
const NONE: readonly ScreenAction[] = [];
let snapshot: readonly ScreenAction[] = NONE;

function publish() {
  snapshot = owners.size ? [...owners.values()].flat() : NONE;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Every action registered now, for the key handler, which reads them when a key is pressed. */
export const currentActions = () => snapshot;

export function useActions() {
  return useSyncExternalStore(subscribe, currentActions, () => NONE);
}

/**
 * Registers `actions` for as long as the calling component is mounted. They are re-registered on
 * each render, so labels and handlers are always the current ones.
 */
export function useScreenActions(owner: string, actions: readonly ScreenAction[]) {
  useEffect(() => {
    owners.set(owner, actions);
    publish();
  });
  useEffect(
    () => () => {
      owners.delete(owner);
      publish();
    },
    [owner]
  );
}

/** "Escape" reads as "Esc"; letters as capitals. */
export const keyLabel = (keyName: string) => (keyName === 'Escape' ? 'Esc' : keyName.toUpperCase());

/** Whether the player has moved between screens in this tab, so "Back" stays on the site. */
let movedInApp = false;
export const markMovedInApp = () => {
  movedInApp = true;
};
export const hasMovedInApp = () => movedInApp;
