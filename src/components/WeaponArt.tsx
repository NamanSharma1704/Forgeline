'use client';

import { useEffect, useRef, useState } from 'react';
import type { Slot } from '@/data/types';
import { Icon } from './Icon';

/**
 * A weapon picture, served from Forgeline's own hosting (spec 5.11).
 *
 * The pictures already come in three WebP sizes, so a plain <img> with fixed dimensions is lighter
 * than Next's image optimiser and cannot shift the layout. Every picture carries the
 * weapon's name as alt text, as the spec requires.
 *
 * If the file is missing or fails, the slot's silhouette takes its place; the 512 px one tries the
 * 256 px file first, which offline may be the only one saved. An image can fail before
 * React attaches its error handler, so the effect also checks for an already-broken image.
 */

export type ArtSize = 'thumb' | 'large' | 'full';

/**
 * Display size in CSS pixels until the stylesheet says otherwise. Lists take the 96 px file; tiles,
 * whose art fills them, take the 256 px one; the weapon frame takes that or the 512 px one, whichever
 * the screen needs.
 */
const PX: Record<ArtSize, number> = { thumb: 44, large: 224, full: 224 };

export interface ArtWeapon {
  readonly name: string;
  readonly slot: Slot;
  /** img/<slug>.webp, 256 px */
  readonly image: string;
  /** img/thumb/<slug>.webp, 96 px */
  readonly thumb: string;
}

export function WeaponArt({
  weapon,
  size = 'thumb',
  priority = false,
  decorative = false,
}: {
  weapon: ArtWeapon;
  size?: ArtSize;
  priority?: boolean;
  /** Beside the weapon's name already (a tile's nameplate): no alt text, so it is not read twice. */
  decorative?: boolean;
}) {
  const [failed, setFailed] = useState<'full' | 'all' | null>(null);
  const ref = useRef<HTMLImageElement>(null);
  const px = PX[size];
  const full = size === 'full' && !failed;

  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(size === 'full' ? 'full' : 'all');
  }, [size]);

  if (failed === 'all') {
    return (
      <span
        className={`weapon-art weapon-art--${size} weapon-art--fallback`}
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : weapon.name}
        aria-hidden={decorative ? true : undefined}
      >
        <Icon name={weapon.slot} className="silhouette" />
      </span>
    );
  }

  return (
    <img
      ref={ref}
      className={`weapon-art weapon-art--${size}`}
      src={`/${size === 'thumb' ? weapon.thumb : weapon.image}`}
      srcSet={full ? `/${weapon.image} 256w, /${weapon.image.replace('img/', 'img/full/')} 512w` : undefined}
      sizes={full ? '(min-width: 1080px) 512px, 224px' : undefined}
      alt={decorative ? '' : weapon.name}
      width={px}
      height={px}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      onError={() => setFailed(full ? 'full' : 'all')}
    />
  );
}
