'use client';

import { useEffect, useState } from 'react';
import type { TileWeapon } from './ArsenalTile';
import { CheckShelf } from './CheckShelf';
import { readRecent } from './recent';

/** Home's "Recently checked" shelf: hidden until this browser has opened a weapon. */
export function RecentChecks() {
  const [recent, setRecent] = useState<readonly TileWeapon[]>([]);
  // Read after hydration: the page is pre-rendered without it.
  useEffect(() => setRecent(readRecent()), []);
  if (recent.length === 0) return null;
  return <CheckShelf id="recent-title" title="Recently checked" weapons={recent} />;
}
