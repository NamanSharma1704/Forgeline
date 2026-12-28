'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useLayoutEffect, useMemo, useState } from 'react';
import { changeQuery } from './url';

/**
 * Follows the address: Back, a reload, a link to this same screen. useSearchParams keeps its whole
 * Suspense boundary out of the pre-rendered page, so it lives alone in here. It reads the address
 * itself, not the router's copy, which can lag a keystroke behind.
 */
function Follow({ onChange }: { onChange: (query: string) => void }) {
  const params = useSearchParams();
  useLayoutEffect(() => onChange(changeQuery(window.location.search, {})), [params, onChange]);
  return null;
}

/**
 * A screen's filters, kept in its address. Render `follow` somewhere in the screen; pages are
 * pre-rendered with no parameters, so the first render always sees the defaults.
 */
export function useUrlParams() {
  const [query, setQuery] = useState('');
  const params = useMemo(() => new URLSearchParams(query), [query]);

  const setParams = (changes: Readonly<Record<string, string | null>>) => {
    const next = changeQuery(query, changes);
    setQuery(next);
    try {
      // null, not history.state: with its own state passed back, the router ignores the change.
      window.history.replaceState(null, '', next ? `?${next}` : window.location.pathname);
    } catch {
      // Safari refuses more than 100 changes in 30 seconds: the filter still applies, unsaved.
    }
  };

  const follow = (
    <Suspense fallback={null}>
      <Follow onChange={setQuery} />
    </Suspense>
  );
  return { params, setParams, follow };
}
