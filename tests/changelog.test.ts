import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHANGELOG, releaseKind } from '../src/data/changelog';

const parse = (v: string): number[] => v.split('.').map(Number);

describe('numeracja wersji w „Co nowego”', () => {
  it('każdy wpis ma numer MAJOR.MINOR.PATCH', () => {
    for (const r of CHANGELOG) expect(r.version, r.title).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('numery rosną o jeden krok: poprawka (x.y.z+1), nowości (x.y+1.0) albo duża zmiana (x+1.0.0)', () => {
    for (let i = 0; i < CHANGELOG.length - 1; i++) {
      const [M, m, p] = parse(CHANGELOG[i].version);
      const [M0, m0, p0] = parse(CHANGELOG[i + 1].version);
      const ok = (M === M0 && m === m0 && p === p0 + 1) || (M === M0 && m === m0 + 1 && p === 0) || (M === M0 + 1 && m === 0 && p === 0);
      expect(ok, `${CHANGELOG[i + 1].version} → ${CHANGELOG[i].version} (${CHANGELOG[i].title})`).toBe(true);
    }
  });

  it('rozpoznaje rodzaj wydania', () => {
    expect(releaseKind('1.27.1')).toBe('patch');
    expect(releaseKind('1.27.0')).toBe('minor');
    expect(releaseKind('2.0.0')).toBe('major');
  });

  it('package.json ma tę samą wersję co najnowszy wpis', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(pkg.version).toBe(CHANGELOG[0].version);
  });
});
