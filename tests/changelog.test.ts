import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHANGELOG, changesLabel } from '../src/data/changelog';

const parse = (v: string): number[] => v.split('.').map(Number);

describe('numeracja wersji w „Co nowego”', () => {
  it('każdy wpis ma numer MAJOR.NOWOŚCI.POPRAWKI i rodzaj zmian', () => {
    for (const r of CHANGELOG) {
      expect(r.version, r.title).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.changes.length, r.title).toBeGreaterThan(0);
    }
    expect(CHANGELOG[CHANGELOG.length - 1].version).toBe('1.0.0');
  });

  it('nowości podnoszą środkową liczbę o 1, poprawki ostatnią o 1, oba rodzaje obie', () => {
    for (let i = 0; i < CHANGELOG.length - 1; i++) {
      const r = CHANGELOG[i];
      const [M, m, p] = parse(r.version);
      const [M0, m0, p0] = parse(CHANGELOG[i + 1].version);
      const msg = `${CHANGELOG[i + 1].version} → ${r.version} (${r.title})`;
      if (M !== M0) {
        // przełomowa wersja (za zgodą Saz): nowy MAJOR, liczniki od zera
        expect([M, m, p], msg).toEqual([M0 + 1, 0, 0]);
        continue;
      }
      expect(m - m0, msg).toBe(r.changes.includes('new') ? 1 : 0);
      expect(p - p0, msg).toBe(r.changes.includes('fix') ? 1 : 0);
    }
  });

  it('podpisuje rodzaj wydania', () => {
    expect(changesLabel(['new'])).toBe('nowości');
    expect(changesLabel(['fix'])).toBe('poprawki');
    expect(changesLabel(['new', 'fix'])).toBe('nowości i poprawki');
  });

  it('package.json ma tę samą wersję co najnowszy wpis', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(pkg.version).toBe(CHANGELOG[0].version);
  });
});
