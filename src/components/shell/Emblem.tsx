/**
 * The emblem: the same artwork as the app icons (scripts/make-icons.mjs), at three times the header's
 * size so it stays sharp. It has no words of its own; the link around it is named.
 */
export function Emblem({ size = 36 }: { size?: number }) {
  return <img className="wordmark__emblem" src="/icons/emblem.webp" width={size} height={size} alt="" />;
}
