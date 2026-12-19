import { describe, expect, it } from 'vitest';
import { parseCbbi, parseCbbiParts, parseWooCvdd } from '../src/core/chainExtra';
import { bottomWatch, topWatch } from '../src/math/compass';
import { cvddBands } from '../src/math/cvddBands';

describe('CVDD Willy Woo i CBBI', () => {
  it('czyta CVDD z pliku woocharts (x w ms, y w USD), pomija śmieci', () => {
    const pts = parseWooCvdd({ cvdd: { x: [1700000000000, 1600000000000, 'x'], y: [40000, 30000, 5] }, top_: { x: [], y: [] } });
    expect(pts).toEqual([[1600000000000, 30000], [1700000000000, 40000]]);
    expect(parseWooCvdd({})).toEqual([]);
  });

  it('czyta CBBI (sekundy → ms, 0–1 → 0–100) i ostatnie składniki', () => {
    const j = { Confidence: { '1700086400': 0.5, '1700000000': 0.42 }, PiCycle: { '1700000000': 0.9 }, MVRV: { '1700000000': 0.31 } };
    expect(parseCbbi(j)).toEqual([[1700000000000, 42], [1700086400000, 50]]);
    const parts = parseCbbiParts(j);
    expect(parts.PiCycle).toBeCloseTo(90);
    expect(parts.MVRV).toBeCloseTo(31);
    expect(parts.RHODL).toBeUndefined();
  });

  it('listy dna i szczytu używają CVDD i CBBI', () => {
    const now = Date.UTC(2026, 11, 19);
    const b = bottomWatch({ now, price: 50000, cvdd: 45000, cbbi: 12 });
    expect(b.items.find((x) => x.label.startsWith('Cena blisko CVDD'))?.ok).toBe(true);
    expect(b.items.find((x) => x.label.startsWith('CBBI poniżej'))?.ok).toBe(true);
    const t = topWatch({ now, price: 120000, cbbi: 91, cbbiHot: 'Pi Cycle Top 98' });
    const row = t.items.find((x) => x.label.startsWith('CBBI powyżej'))!;
    expect(row.ok).toBe(true);
    expect(row.detail).toContain('Pi Cycle Top 98');
    expect(bottomWatch({ now }).items.find((x) => x.label.startsWith('CBBI'))?.ok).toBeNull();
  });

  it('pasma CVDD: domyślnie dane Woo, bez nich przybliżenie z realized cap', () => {
    const t0 = Date.UTC(2020, 0, 1);
    const b = [0, 1].map((k) => ({ t: t0 + k * 86400000, o: 1, h: 1, l: 1, c: 1, v: 0 }));
    const p = { slope: 100, intercept: 100, shift: 120, theme: 0, glow: 0, source: 0 };
    const woo = cvddBands(b, p, { woo: [{ t: t0, v: 5000 }], rcap: [{ t: t0, v: 22_000_000 * 3000 }] });
    expect(woo.lines.find((l) => l.name === 'CVDD')?.vals[0]).toBe(5000);
    const approx = cvddBands(b, p, { rcap: [{ t: t0, v: 22_000_000 * 3000 }] });
    expect(approx.lines.find((l) => l.name === 'CVDD')?.vals[0]).toBe(3000);
    const forced = cvddBands(b, { ...p, source: 2 }, { woo: [{ t: t0, v: 5000 }], rcap: [{ t: t0, v: 22_000_000 * 3000 }] });
    expect(forced.lines.find((l) => l.name === 'CVDD')?.vals[0]).toBe(3000);
  });
});
