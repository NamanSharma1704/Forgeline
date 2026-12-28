/**
 * The four screens a player moves between (design plan 4.3), always one click away: the segment
 * tabs under the title. Routes keep their old paths; the planner is
 * labelled Foundry, as in the game.
 */
export const SEGMENTS: readonly { href: string; label: string }[] = [
  { href: '/arsenal/', label: 'Arsenal' },
  { href: '/sweep/', label: 'Sweep' },
  { href: '/plan/', label: 'Foundry' },
  { href: '/ingredients/', label: 'Ingredients' },
];

/** "/plan" and "/plan/" alike. */
const normalisePath = (path: string | null | undefined) => {
  const here = path || '/';
  return here.endsWith('/') ? here : `${here}/`;
};

export const isCurrent = (path: string, href: string) => normalisePath(path).startsWith(href);
