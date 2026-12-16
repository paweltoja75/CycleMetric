import { describe, expect, it } from 'vitest';
import { isNewer, parseRelease } from '../src/core/updateCheck';

describe('sprawdzanie aktualizacji', () => {
  it('porównuje wersje liczbowo', () => {
    expect(isNewer('1.0.53', '1.0.52')).toBe(true);
    expect(isNewer('1.0.100', '1.0.99')).toBe(true);
    expect(isNewer('1.0.52', '1.0.52')).toBe(false);
    expect(isNewer('1.0.51', '1.0.52')).toBe(false);
    expect(isNewer('1.0.60', 'lokalna')).toBe(false);
  });
  it('czyta numer wersji z opisu wydania', () => {
    const u = parseRelease({ body: 'Wersja 1.0.52 z commita 555e657. Instaluje się…', assets: [{ name: 'x.apk', updated_at: '2026-12-16T10:31:29Z' }] });
    expect(u?.latest).toBe('1.0.52');
    expect(u?.publishedAt).toBe('2026-12-16T10:31:29Z');
    expect(parseRelease({ body: 'bez numeru' })).toBeNull();
  });
});
