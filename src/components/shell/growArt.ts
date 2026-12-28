/**
 * Opening a weapon from its tile grows the tile's picture into the weapon page (immersion plan 5.8).
 * The browser pairs the two pictures by name: the weapon page's has it in the stylesheet, and the
 * tile's gets it here, just before the page changes. A name may be on one element only, so any
 * other picture gives it up first.
 */
export function growArt(tile: Element | null | undefined) {
  for (const art of document.querySelectorAll<HTMLElement>('.weapon-art[style], .codex-frame .weapon-art')) {
    art.style.viewTransitionName = 'none';
  }
  const art = tile?.querySelector<HTMLElement>('.weapon-art');
  if (art) art.style.viewTransitionName = 'weapon-art';
}

/** After a click has opened a weapon in this tab: from the link's own picture, or the inspect panel's. */
export function growArtOnClick(event: MouseEvent) {
  const link = event.target instanceof Element ? event.target.closest('a[href^="/w/"]') : null;
  // The router has claimed the click, so it is not on its way to a new tab. A grid's tiles do their own.
  if (!link || !event.defaultPrevented || link.getAttribute('role') === 'option') return;
  const source = link.querySelector('.weapon-art') ? link : link.closest('.inspect')?.querySelector('.tile');
  if (source) growArt(source);
}
