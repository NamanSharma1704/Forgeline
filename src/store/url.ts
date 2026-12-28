/** The address as state: pure helpers for useUrlParams. */

/** `query` with these changes made. null or '' removes a key, so defaults stay out of the address. */
export function changeQuery(query: string, changes: Readonly<Record<string, string | null>>): string {
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return params.toString();
}

/** A value from the address if it is one we know: addresses can be mistyped or out of date. */
export function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}
