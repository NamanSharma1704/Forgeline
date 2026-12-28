const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

/** "24 Nov 2026". In UTC, so every build machine writes the same day. */
export const day = (iso: string) => DAY.format(new Date(iso));
