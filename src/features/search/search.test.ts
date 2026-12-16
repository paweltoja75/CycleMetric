import { describe, it, expect } from 'vitest';
import { STATIC_INDEX, search } from './searchIndex';
import { snippet } from './liveIndex';

describe('wyszukiwarka', () => {
  it('krótkie słowo pasuje tylko do początku wyrazu', () => {
    const r = search('gra', STATIC_INDEX).map((e) => e.title);
    expect(r[0]).toContain('Decyzja w ciemno');
    expect(r.some((t) => t.includes('Kuznets'))).toBe(false);
  });
  it('znajduje DCA, baner i język', () => {
    expect(search('DCA', STATIC_INDEX)[0].title).toBe('Dynamic DCA');
    expect(search('baner', STATIC_INDEX)[0].title).toContain('Pasek alertów');
    expect(search('jezyk', STATIC_INDEX)[0].title).toBe('Język aplikacji');
  });
  it('wpisy z ekranu szukają w pełnej treści, ale ustępują ręcznym', () => {
    const live = [{ title: 'Kluczowe średnie', where: 'Start', kw: 'Mayer Multiple = cena / 200D SMA', nav: { page: 'start' as const }, live: true }];
    expect(search('mayer multiple', live)[0].title).toBe('Kluczowe średnie');
    expect(snippet('Mayer Multiple = cena / 200D SMA', 'multiple')).toContain('Multiple');
  });
});
