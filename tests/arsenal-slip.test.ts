/**
 * Marking a weapon Sold or Not owned drops its copies and star. A slip put right within a minute gets
 * them back; anything later is a new copy, or an old count could call a needed weapon spare.
 */

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_ARSENAL } from '../src/store/arsenal';
import { arsenalActions } from '../src/store/useArsenal';

let saved = '';
const entry = () => JSON.parse(saved).entries.lato;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: (_: string, value: string) => (saved = value) });
  arsenalActions.replace({ ...EMPTY_ARSENAL, entries: { lato: { status: 'owned', qty: 2, favourite: true } } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('a slip through Sold and Not owned gives the copies and star back', () => {
  arsenalActions.setStatus('lato', 'sold');
  expect(entry()).toEqual({ status: 'sold' });
  arsenalActions.setStatus('lato', 'notOwned');
  arsenalActions.setStatus('lato', 'mastered');
  expect(entry()).toEqual({ status: 'mastered', qty: 2, favourite: true });
});

it('a weapon held again later starts from one copy', () => {
  arsenalActions.setStatus('lato', 'sold');
  vi.advanceTimersByTime(61_000);
  arsenalActions.setStatus('lato', 'owned');
  expect(entry()).toEqual({ status: 'owned' });
});

it('gives them back once: a count lowered since is left alone', () => {
  arsenalActions.setStatus('lato', 'sold');
  arsenalActions.setStatus('lato', 'owned');
  arsenalActions.setQty('lato', 1);
  arsenalActions.setStatus('lato', 'mastered');
  expect(entry()).toEqual({ status: 'mastered', favourite: true });
});
