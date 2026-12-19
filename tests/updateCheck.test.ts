import { describe, expect, it } from 'vitest';
import { isNewer, isUpdate, parseRelease, versionLabel } from '../src/core/updateCheck';

describe('sprawdzanie aktualizacji', () => {
  it('porównuje wersje liczbowo', () => {
    expect(isNewer('1.0.53', '1.0.52')).toBe(true);
    expect(isNewer('1.0.100', '1.0.99')).toBe(true);
    expect(isNewer('1.0.52', '1.0.52')).toBe(false);
    expect(isNewer('1.0.51', '1.0.52')).toBe(false);
    expect(isNewer('1.0.60', 'lokalna')).toBe(false);
    // stara numeracja 1.0.N (do buildu 92) musi widzieć nową jako nowszą
    expect(isNewer('1.27.1', '1.0.92')).toBe(true);
    expect(isNewer('1.28.10', '1.27.1')).toBe(true);
    expect(isNewer('1.28.10', '1.28.9')).toBe(true);
    expect(isNewer('1.28.0', '1.27.9')).toBe(true);
  });
  it('ta sama wersja z wyższym buildem to też aktualizacja', () => {
    expect(isUpdate({ latest: '1.27.1', build: 94 }, '1.27.1', 93)).toBe(true);
    expect(isUpdate({ latest: '1.27.1', build: 93 }, '1.27.1', 93)).toBe(false);
    expect(isUpdate({ latest: '1.28.0', build: 95 }, '1.27.1', 93)).toBe(true);
    expect(isUpdate({ latest: '1.28.0', build: 95 }, '1.27.1', null)).toBe(false);
    expect(versionLabel('1.27.1', 93)).toBe('1.27.1 (build 93)');
  });
  it('czyta numer wersji z opisu wydania', () => {
    const u = parseRelease({ body: 'Wersja 1.0.52 z commita 555e657. Instaluje się…', assets: [{ name: 'x.apk', updated_at: '2026-12-16T10:31:29Z' }] });
    expect(u?.latest).toBe('1.0.52');
    expect(u?.publishedAt).toBe('2026-12-16T10:31:29Z');
    expect(parseRelease({ body: 'bez numeru' })).toBeNull();
    const n = parseRelease({ body: 'Wersja 1.27.1 (build 93) z commita abc1234.' });
    expect(n?.latest).toBe('1.27.1');
    expect(n?.build).toBe(93);
  });
});
