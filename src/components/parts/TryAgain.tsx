'use client';

/**
 * Beside "Could not load". Reloading loses nothing: the arsenal is saved, and a screen keeps its
 * filters in its address.
 */
export function TryAgain() {
  return (
    <button type="button" className="link-button" onClick={() => window.location.reload()}>
      Try again
    </button>
  );
}
