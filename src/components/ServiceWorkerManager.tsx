'use client';

import { useEffect, useState } from 'react';

/** A newer build is in charge: its worker clears the caches of every build before it, this page's too. */
const outdated = async () => {
  const worker = navigator.serviceWorker.controller;
  // It is announced while still clearing them.
  if (worker?.state === 'activating') {
    await new Promise((done) => worker.addEventListener('statechange', done, { once: true }));
  }
  return !(await caches.keys()).includes(`forgeline-${process.env.BUILD_VERSION}`);
};

/**
 * Registers the service worker (/sw.js), whose newest build takes over by itself. A page opened
 * before that offers to reload into it. It never swaps silently: a page halfway through a check
 * should not change under the player, and a stale page should not stay without saying so (M6).
 *
 * Skipped in development, where Next's dev server and a caching worker would fight.
 */
export function ServiceWorkerManager() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((found) => {
        registration = found;
      })
      .catch(() => {
        // No worker: the site still works online, just not offline.
      });

    // Look for a new build whenever the player comes back to the tab.
    const onVisible = () => {
      if (document.visibilityState === 'visible') registration?.update().catch(() => undefined);
    };
    const onControllerChange = async () => {
      if (await outdated()) setStale(true);
    };
    // Back can bring up a page kept in memory from before the update. The player is only just
    // arriving on it, so it loads afresh.
    const onPageShow = async (event: PageTransitionEvent) => {
      if (event.persisted && navigator.serviceWorker.controller && (await outdated())) window.location.reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  if (!stale) return null;

  return (
    <div className="update-bar" role="status">
      <p>Forgeline has new weapon data or features.</p>
      <button type="button" className="button button--small" onClick={() => window.location.reload()}>
        Reload
      </button>
      <button type="button" className="icon-button" aria-label="Later" onClick={() => setStale(false)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
          <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
        </svg>
      </button>
    </div>
  );
}
