import { describe, expect, it } from 'vitest';
import { findAnalogs } from '../src/math/analog';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const t0 = Date.UTC(2012, 0, 1);
// powtarzalny 4-letni „cykl”: wzrost, szczyt, spadek, z lekkim szumem
const cyc = (i: number) => Math.exp(Math.sin((i / 1461) * 2 * Math.PI) * 1.2 + i / 1500 + Math.sin(i / 17) * 0.03);
const closes: Point[] = Array.from({ length: 1461 * 3 + 200 }, (_, i) => [t0 + i * DAY, 100 * cyc(i)]);

describe('Dziś przypomina…', () => {
  it('znajduje ten sam punkt poprzednich cykli i nie zagląda w ostatni rok', () => {
    const r = findAnalogs(closes, [], { from: t0 })!;
    expect(r.list.length).toBe(3);
    const now = closes[closes.length - 1][0];
    for (const a of r.list) expect(now - a.t).toBeGreaterThanOrEqual(365 * DAY);
    // najlepsza analogia to dokładnie 1 lub 2 cykle wstecz (±15 dni)
    const off = ((now - r.list[0].t) / DAY) % 1461;
    expect(Math.min(off, 1461 - off)).toBeLessThan(15);
    expect(r.list[0].sim).toBeGreaterThan(80);
    expect(r.list[0].corr).toBeGreaterThan(0.95);
  });

  it('ścieżki: teraz kończy się w dniu 0 na 0%, analogia sięga po dniu 0', () => {
    const r = findAnalogs(closes, [], { from: t0 })!;
    expect(r.path.at(-1)).toEqual([0, 0]);
    expect(r.path[0][0]).toBe(-180);
    const a = r.list[0];
    expect(a.path.find((p) => p[0] === 0)![1]).toBe(0);
    expect(a.path.at(-1)![0]).toBe(365);
    expect(a.after.d365).not.toBeNull();
  });

  it('analogie dzieli minimalny odstęp', () => {
    const r = findAnalogs(closes, [], { from: t0, minGap: 240 })!;
    const ts = r.list.map((a) => a.t).sort((x, y) => x - y);
    for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThanOrEqual(240 * DAY);
  });

  it('za krótka historia daje null', () => {
    expect(findAnalogs(closes.slice(0, 400))).toBeNull();
  });
});
