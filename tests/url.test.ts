import { describe, expect, it } from 'vitest';
import { changeQuery, oneOf } from '../src/store/url';

describe('filters in the address', () => {
  it('sets, replaces and removes keys, and keeps the rest', () => {
    expect(changeQuery('', { slot: 'melee' })).toBe('slot=melee');
    expect(changeQuery('?slot=melee&view=list', { slot: 'primary' })).toBe('slot=primary&view=list');
    expect(changeQuery('slot=melee&q=bo&view=list', { slot: null, q: '' })).toBe('view=list');
  });

  it('writes one form of the same query, so a round trip through the address is no change', () => {
    const query = changeQuery('', { q: 'mk1 & "bo"' });
    expect(changeQuery(`?${query}`, {})).toBe(query);
    expect(changeQuery('?q=mk1%20bo', {})).toBe('q=mk1+bo');
  });

  it('falls back when the address holds a value it does not know', () => {
    const views = ['grid', 'list'] as const;
    expect(oneOf('list', views, 'grid')).toBe('list');
    expect(oneOf('toString', views, 'grid')).toBe('grid');
    expect(oneOf(null, views, 'grid')).toBe('grid');
  });
});
