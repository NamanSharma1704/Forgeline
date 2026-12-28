/**
 * Forgeline's icon set, drawn here rather than borrowed from glyphs or emoji, so every icon sits on the
 * same 24 px grid and inherits `currentColor`. Lines of one weight, except the slots and the laurel, which
 * are solid as the game's are.
 */

const PATHS = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5.5 5.5" />
    </>
  ),
  // Verdicts. Each is paired with its word and colour, never shown alone.
  safe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.25 12.25l2.6 2.6 4.9-5.35" />
    </>
  ),
  check: (
    <>
      <path d="M12 3.75L21.25 19.5H2.75z" />
      <path d="M12 9.75v4.25" />
      <path d="M12 16.9v.2" />
    </>
  ),
  keep: (
    <>
      <path d="M12 3.25l7.25 3v5.6c0 4.3-3 7.6-7.25 8.9-4.25-1.3-7.25-4.6-7.25-8.9v-5.6z" />
      <path d="M9 11.75l2.25 2.25L15.25 10" />
    </>
  ),
  copy: (
    <>
      <path d="M9 9h10v10H9z" />
      <path d="M15 9V5H5v10h4" />
    </>
  ),
  done: <path d="M5 12.5l4.25 4.25L19 7" />,
  // Home page tools (design plan 3.4): a blueprint sheet, inventory slots, a Foundry queue.
  blueprint: (
    <>
      <path d="M5 4.5h11l3 3v12H5z" />
      <path d="M8.5 10h7M8.5 13.5h7M8.5 17h4" />
    </>
  ),
  slots: (
    <>
      <path d="M4.5 4.5h6.5v6.5H4.5zM13 4.5h6.5v6.5H13zM4.5 13h6.5v6.5H4.5z" />
      <path d="M13 13h6.5v6.5H13z" strokeDasharray="2 2" />
    </>
  ),
  queue: (
    <>
      <path d="M4.5 6h15M4.5 12h11M4.5 18h7" />
      <path d="M17.5 15.5l2.5 2.5-2.5 2.5" />
    </>
  ),
  // Leaves the site: opens another site in a new tab.
  external: <path d="M13.5 5.5h5v5M18.5 5.5l-7.5 7.5M16.5 13.5v5h-11v-11h5" />,
  // Foundry time.
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  // Incarnon: a cut crystal, for weapons that can take an Incarnon Genesis.
  incarnon: (
    <>
      <path d="M12 3.25l6.75 8.75L12 20.75 5.25 12z" />
      <path d="M5.25 12h13.5M12 3.25v17.5" />
    </>
  ),
  // Favourite: filled by CSS when the toggle is on.
  star: <path d="M12 3.6l2.6 5.28 5.83.85-4.22 4.11 1 5.8L12 16.9l-5.21 2.74 1-5.8-4.22-4.11 5.83-.85z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <path d="M12 7.9v.2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.75" />
      <path d="M12 3v1.75M12 19.25V21M3 12h1.75M19.25 12H21M5.6 5.6l1.25 1.25M17.15 17.15l1.25 1.25M5.6 18.4l1.25-1.25M17.15 6.85l1.25-1.25" />
    </>
  ),
  moon: <path d="M19.5 14.6A7.75 7.75 0 0 1 9.4 4.5a7.75 7.75 0 1 0 10.1 10.1z" />,
  'arrow-right': <path d="M4.5 12h14M13.5 7l5 5-5 5" />,
  'arrow-down': <path d="M12 4.5v14M7 13.5l5 5 5-5" />,
  'chevron-down': <path d="M7 10l5 5 5-5" />,
  // Slots, told apart by shape and never by colour. Drawn here after the game's own categories: an endless
  // loop, a rifle, a pistol, a scythe, a heavy gun, wings over a blade, and a robot's frame round a target.
  all: <path strokeWidth={2.5} strokeLinecap="butt" d="M9.8 8.7A4.55 4.55 0 1 0 9.6 15.5L14.4 8.5A4.55 4.55 0 1 1 14.2 15.3" />,
  primary: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M1.5 20.7L7.3 15L7.3 13.9L8.3 12.8L10.3 14.6L9.3 15.7L8.5 16.1L3.2 22.3ZM9 12.3L10 11.2L10.2 10.2L15.2 4.9L16.3 4.8L16.9 4.1L16.2 2L17.3 0.8L21.9 5.1L20.8 6.3L18.7 5.9L18 6.6L18 7.7L15.3 10.7L16 11.9L13.6 14.6L12.1 13.8L11.2 14.3ZM7.4 11.4L15.1 3.1L14.7 2.6L6.9 10.9ZM7.8 13L7.4 10.9L6.7 11.1L7.2 13.3ZM4.9 14.4L6.1 13L7.1 13.6L6.1 15ZM17 11.7L20.5 7.8L20.1 7.4L16.5 11.2ZM21.1 7.2L22.5 5.7L22.1 5.3L20.7 6.8ZM12.3 17L13.8 15.4L15.4 16.8L13.9 18.5ZM4.4 23.2L10.4 16.8L10 16.4L4 22.8Z" />,
  secondary: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M14.4 1.5L15.9 0.8L17.4 2.3L16.8 4.3L14 8.9L12.6 9.6L10 10.3L8.2 12.1L7.3 14.4L7.3 16.5L3.6 18.1L2.9 16.3L5.2 14.2L6.6 10.5L13 3.1ZM7.2 16.9L6.9 16.2L6.7 15.4L6.6 14.5L6.7 13.7L7 12.9L7.4 12.2L7.9 11.5L8.5 11L9.2 10.5L10 10.3L10.8 10.1L11.7 10.1L12.5 10.3L13.3 10.6L14 11L14.6 11.6L13.5 12.6L13.1 12.2L12.6 11.9L12.1 11.7L11.5 11.6L11 11.6L10.4 11.7L9.9 11.9L9.4 12.2L9 12.5L8.6 13L8.4 13.5L8.2 14L8.1 14.6L8.2 15.1L8.3 15.7L8.5 16.2ZM13.4 14.7L13.3 15.3L13 15.9L12.5 16.4L11.9 16.7L11.2 16.8L10.5 16.7L9.9 16.4L9.4 15.9L9.1 15.3L9 14.7L9.1 14L9.4 13.4L9.9 12.9L10.5 12.6L11.2 12.5L11.9 12.6L12.5 12.9L13 13.4L13.3 14ZM12.2 14.7L12.2 14.3L12 14L11.8 13.8L11.5 13.7L11.2 13.6L10.9 13.7L10.6 13.8L10.4 14L10.2 14.3L10.2 14.7L10.2 15L10.4 15.3L10.6 15.5L10.9 15.6L11.2 15.7L11.5 15.6L11.8 15.5L12 15.3L12.2 15ZM6.3 17.9L10.3 17.4L13.3 21.4L11.9 23.2L8.7 23L7.5 20.7ZM17.2 5.9L18.8 4.3L21.1 6.1L19.5 8.2ZM13.8 11.2L17.4 7.3L16.9 6.8L13.2 10.7ZM15.1 12.1L18.8 8.4L18.4 8L14.7 11.7Z" />,
  melee: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M3.1 16.7L2.7 15.8L2.3 14.8L2.1 13.8L1.9 12.8L1.9 11.7L1.9 10.7L2.1 9.7L2.3 8.7L2.7 7.7L3.1 6.7L3.6 5.9L4.2 5L4.9 4.3L5.7 3.6L6.5 2.9L7.4 2.4L8.4 2L9.3 1.6L10.3 1.3L11.4 1.2L12.4 1.1L13.4 1.2L14.4 1.3L15.5 1.6L16.4 1.9L17.4 2.3L18.3 2.9L19.1 3.5L19.9 4.2L20.6 4.9L21.2 5.8L21.7 6.6L22.2 7.6L22.5 8.5L22.8 9.5L23 10.6L23 11.6L23 12.6L22.9 13.7L22.6 14.7L22.3 15.6L21.8 16.6L21.3 17.5L20.7 18.3L20 19.1L19.3 19.8L18.5 20.4L17.6 21L16.7 19.1L17.2 18.5L17.6 17.8L18 17.1L18.3 16.4L18.5 15.6L18.7 14.8L18.8 14L18.8 13.2L18.7 12.4L18.6 11.6L18.4 10.8L18.1 10.1L17.7 9.4L17.3 8.7L16.8 8L16.2 7.5L15.6 6.9L14.9 6.5L14.2 6.1L13.5 5.7L12.7 5.5L12 5.3L11.2 5.2L10.4 5.1L9.6 5.2L8.8 5.3L8 5.5L7.2 5.8L6.5 6.1L5.8 6.5L5.2 7L4.6 7.6L4 8.2L3.5 8.8L3.1 9.5L2.8 10.2L2.5 11L2.3 11.7L2.1 12.5L2.1 13.3L2.1 14.2L2.2 14.9L2.4 15.7L2.6 16.5ZM1 0.8L2.1 1.7L4.3 5.3L3.5 5.7ZM5 7.4L11.4 16.3L12.3 15.6L5.9 6.7ZM13.2 18.7L16.6 23.2L17.5 22.5L14.1 18.1ZM11.2 17.1L13.4 15.5L14.6 17.1L12.3 18.7Z" />,
  'arch-gun': <path fill="currentColor" stroke="none" fillRule="evenodd" d="M12.4 1.8L20.5 9.6L21.5 8.6L13.4 0.8ZM14.2 4.4L17.9 8.1L16 8.3L11.6 12.8L9.8 13.3L8.2 12L8.8 10.4L13.4 6.3ZM13.7 13.3L16.8 11.2L20.2 14.3L16.3 14.3L13.7 16.9L10.1 15.4L10.1 14.1L12.7 14.1ZM7.5 13.6L9 14.3L8 15.9L6.1 16.7L4.8 19.3L3.3 19.8L2.5 18.5L4.1 15.1ZM9 16.2L9.3 19.6L6.9 21.9L3.3 23.2L3 22.3L5.6 20.6L5.4 18.8L6.7 17.2ZM10.3 16.2L14 17.7L14 21.1L10.3 21.1ZM11.4 17.5L12.1 17.9L12.1 20.3L11.4 20.3Z" />,
  'arch-melee': <path fill="currentColor" stroke="none" fillRule="evenodd" d="M8.3 3.9L9.5 5.6L6.6 16.1L3.5 17L2.8 15.1L6.6 5.1ZM1.6 9.9L2.8 11L2.5 14.4L1.6 13.2ZM9.7 2.7L10.3 0.8L11 3.2L10.7 6L9.7 5.1ZM9.7 7.6L8.5 11.2L9.1 11.4L10.3 7.8ZM17.4 5.1L21.2 15.1L20.5 17L17.4 16.1L14.5 5.6L15.7 3.9ZM22.4 13.2L21.5 14.4L21.2 11L22.4 9.9ZM14.3 5.1L13.3 6L13 3.2L13.7 0.8L14.3 2.7ZM13.7 7.8L14.9 11.4L15.5 11.2L14.3 7.6ZM11.5 6.8L12.5 6.8L12.2 17.5L11.8 17.5ZM1.4 22.7L4.3 18.9L15.5 18.9L15.5 22.7ZM16.4 18.2L20.7 18.2L22.6 19.6L22.6 22.2L20.7 23.2L16.4 23.2ZM4 20.8L5.2 19.9L14.7 19.9L14.7 20.6L5.4 20.7L4.5 21.8L3.3 21.8Z" />,
  companion: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M1.9 5.2L7 5.2L9 8.6L7.7 11L7.7 13.9L9 16.4L5.1 19.3L1.2 19.3L2.1 17.1L3.8 17.1L3.8 8.8L2.9 8.1L2.9 6.6ZM1.9 0.8L5.5 3.7L3.6 4.2L2.6 3.5ZM6.5 4.2L9.4 3.7L11.1 5.7L10.2 6.2L9 5.2L6.5 5.4ZM2.6 23.2L3.4 21L6.8 20L4.6 21.7ZM21.1 6.6L21.1 8.1L20.2 8.8L20.2 17.1L21.9 17.1L22.8 19.3L18.9 19.3L15 16.4L16.3 13.9L16.3 11L15 8.6L17 5.2L22.1 5.2ZM21.4 3.5L20.4 4.2L18.5 3.7L22.1 0.8ZM17.5 5.4L15 5.2L13.8 6.2L12.9 5.7L14.6 3.7L17.5 4.2ZM19.4 21.7L17.2 20L20.6 21L21.4 23.2ZM7.5 20.5L10.2 18.1L13.8 18.1L16.5 20.5L15.3 21.3L8.7 21.3ZM15.3 12.2L15.1 13.3L14.7 14.2L13.9 14.9L13 15.4L12 15.5L11 15.4L10.1 14.9L9.3 14.2L8.9 13.3L8.7 12.2L8.9 11.2L9.3 10.3L10.1 9.6L11 9.1L12 9L13 9.1L13.9 9.6L14.7 10.3L15.1 11.2ZM14.6 12.2L14.4 11.5L14.1 10.7L13.5 10.2L12.8 9.8L12 9.7L11.2 9.8L10.5 10.2L9.9 10.7L9.6 11.5L9.4 12.2L9.6 13L9.9 13.7L10.5 14.3L11.2 14.7L12 14.8L12.8 14.7L13.5 14.3L14.1 13.7L14.4 13ZM13.4 12.2L13.3 12.7L13.1 13.1L12.8 13.4L12.4 13.6L12 13.6L11.6 13.6L11.2 13.4L10.9 13.1L10.7 12.7L10.6 12.2L10.7 11.8L10.9 11.4L11.2 11.1L11.6 10.9L12 10.8L12.4 10.9L12.8 11.1L13.1 11.4L13.3 11.8ZM12.8 12.2L12.8 12L12.6 11.8L12.5 11.6L12.2 11.5L12 11.5L11.8 11.5L11.5 11.6L11.4 11.8L11.2 12L11.2 12.2L11.2 12.5L11.4 12.7L11.5 12.9L11.8 13L12 13L12.2 13L12.5 12.9L12.6 12.7L12.8 12.5ZM8.2 12.5L10.7 12.5L10.7 11.9L8.2 11.9ZM13.3 12.5L15.8 12.5L15.8 11.9L13.3 11.9Z" />,
  // Mastered: a laurel wreath of our own drawing.
  laurel: <path fill="currentColor" stroke="none" d="M10.3 20.6Q7.9 20.1 6.3 22.1Q8.7 22.6 10.3 20.6ZM10.3 20.6Q9.9 18.6 7.8 18Q8.3 20.1 10.3 20.6ZM6.9 19Q4.9 17.4 2.6 18.4Q4.6 20 6.9 19ZM6.9 19Q7.4 16.9 5.9 15.5Q5.4 17.6 6.9 19ZM4.6 15.9Q3.6 13.7 1.1 13.5Q2.1 15.8 4.6 15.9ZM4.6 15.9Q6 14.4 5.2 12.4Q3.9 14 4.6 15.9ZM3.9 12.2Q4 9.7 1.9 8.4Q1.8 10.9 3.9 12.2ZM3.9 12.2Q5.9 11.4 6.1 9.3Q4.1 10.1 3.9 12.2ZM5 8.5Q6.2 6.3 4.9 4.2Q3.6 6.4 5 8.5ZM5 8.5Q7.1 8.7 8.2 6.9Q6.1 6.7 5 8.5ZM7.6 5.7Q9.4 4.5 9.2 2.4Q7.4 3.6 7.6 5.7ZM7.6 5.7Q9.1 6.7 10.6 5.8Q9.1 4.8 7.6 5.7ZM13.7 20.6Q15.3 22.6 17.7 22.1Q16.1 20.1 13.7 20.6ZM13.7 20.6Q15.7 20.1 16.2 18Q14.1 18.6 13.7 20.6ZM17.1 19Q19.4 20 21.4 18.4Q19.1 17.4 17.1 19ZM17.1 19Q18.6 17.6 18.1 15.5Q16.6 16.9 17.1 19ZM19.4 15.9Q21.9 15.8 22.9 13.5Q20.4 13.7 19.4 15.9ZM19.4 15.9Q20.1 14 18.8 12.4Q18 14.4 19.4 15.9ZM20.1 12.2Q22.2 10.9 22.1 8.4Q20 9.7 20.1 12.2ZM20.1 12.2Q19.9 10.1 17.9 9.3Q18.1 11.4 20.1 12.2ZM19 8.5Q20.4 6.4 19.1 4.2Q17.8 6.3 19 8.5ZM19 8.5Q17.9 6.7 15.8 6.9Q16.9 8.7 19 8.5ZM16.4 5.7Q16.6 3.6 14.8 2.4Q14.6 4.5 16.4 5.7ZM16.4 5.7Q14.9 4.8 13.4 5.8Q14.9 6.7 16.4 5.7Z" />,
  // Nodes, markers and rule ends.
  diamond: <path d="M12 4.5l7.5 7.5-7.5 7.5L4.5 12z" />,
  // Credits: a stack of coins (a lettered coin reads as the copyright sign).
  credits: (
    <>
      <ellipse cx="12" cy="7.5" rx="6.5" ry="2.75" />
      <path d="M5.5 7.5V12c0 1.5 2.9 2.75 6.5 2.75s6.5-1.25 6.5-2.75V7.5M5.5 12v4.5c0 1.5 2.9 2.75 6.5 2.75s6.5-1.25 6.5-2.75V12" />
    </>
  ),
  sell: (
    <>
      <path d="M3.75 12.5V4.75h7.75l8.75 8.75-7.75 7.75z" />
      <circle cx="8.25" cy="9.25" r="1.25" />
    </>
  ),
  back: <path d="M10 6.5L4.5 12l5.5 5.5M4.75 12h14.75" />,
  // View switches: tiles, and rows.
  grid: <path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" />,
  list: <path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10M4.75 6.5h.5M4.75 12h.5M4.75 17.5h.5" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  minus: <path d="M6 12h12" />,
  plus: <path d="M12 6v12M6 12h12" />,
  download: <path d="M12 4.5v10.5M7.5 10.5l4.5 4.5 4.5-4.5M5 19.5h14" />,
  upload: <path d="M12 15V4.5M7.5 9l4.5-4.5L16.5 9M5 19.5h14" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  className,
  size = 24,
  label,
}: {
  name: IconName;
  className?: string;
  size?: number;
  /** Give a label only when the icon is the sole content of its control. */
  label?: string;
}) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
