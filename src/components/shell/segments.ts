import type { IconName } from '../Icon';

/**
 * The four screens a player moves between (design plan 4.3), always one click away: the segment
 * tabs on wide screens, the bottom bar on phones. Routes keep their old paths; the planner is
 * labelled Foundry, as in the game.
 */
export const SEGMENTS: readonly { href: string; label: string; icon: IconName }[] = [
  { href: '/arsenal/', label: 'Arsenal', icon: 'slots' },
  { href: '/sweep/', label: 'Sweep', icon: 'sell' },
  { href: '/plan/', label: 'Foundry', icon: 'queue' },
  { href: '/ingredients/', label: 'Ingredients', icon: 'blueprint' },
];

/** "/plan" and "/plan/" alike. */
const normalisePath = (path: string | null | undefined) => {
  const here = path || '/';
  return here.endsWith('/') ? here : `${here}/`;
};

export const isCurrent = (path: string, href: string) => normalisePath(path).startsWith(href);
