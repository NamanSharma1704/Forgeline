'use client';

import { useEffect, useRef } from 'react';

/** How far the flowers go with the mouse, measured from four captures of the game's Inventory screen. */
const FOLLOW = 0.037;

/**
 * The game's living background: flowers that follow the mouse a little, and dust that always rises. It is
 * drawn twice, in step: once behind everything, and once in front of what scrolls but masked to the bars
 * that stay put (game.css), so weapons pass under those bars while the picture runs on unbroken.
 */
export function Backdrop() {
  const back = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const x = (event.clientX - innerWidth / 2) * FOLLOW;
      const y = (event.clientY - innerHeight / 2) * FOLLOW;
      for (const flowers of [back.current, front.current]) {
        if (flowers) flowers.style.translate = `${x}px ${y}px`;
      }
    };
    window.addEventListener('pointermove', follow, { passive: true });
    return () => window.removeEventListener('pointermove', follow);
  }, []);

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        <div ref={back} className="backdrop__flowers" />
        <div className="backdrop__dust" />
      </div>
      <div className="backdrop backdrop--front" aria-hidden="true">
        <div ref={front} className="backdrop__flowers" />
        <div className="backdrop__dust" />
      </div>
    </>
  );
}
