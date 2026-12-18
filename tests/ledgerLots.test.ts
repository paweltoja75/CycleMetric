import { describe, expect, it } from 'vitest';
import { addBuyToHolding, lotSplit, openLots, portfolioHistory, valueBand, type LedgerEntry } from '../src/math/ledger';

const E = (d: string, side: 'buy' | 'sell', q: number, p: number, a = 'BTC', fee = 0): LedgerEntry => ({ id: d + side + q, d, a, side, q, p, fee });

describe('openLots', () => {
  it('każde kupno to osobna partia, sprzedaż zdejmuje najstarsze (FIFO)', () => {
    const lots = openLots([E('2024-01-01', 'buy', 1, 40000), E('2024-06-01', 'buy', 1, 70000), E('2024-07-01', 'sell', 1.5, 60000)]);
    expect(lots).toHaveLength(1);
    expect(lots[0].p).toBe(70000);
    expect(lots[0].q).toBeCloseTo(0.5);
  });
  it('opłata rozkłada się na cenę za sztukę, inne aktywa nie są ruszane', () => {
    const lots = openLots([E('2024-01-01', 'buy', 2, 100, 'ETH', 10), E('2024-02-01', 'sell', 1, 50000)]);
    expect(lots[0].p).toBe(105);
    expect(lots[0].q).toBe(2);
  });
});

describe('lotSplit', () => {
  it('dzieli wartość na partie w zysku i pod kreską', () => {
    const lots = openLots([E('2024-01-01', 'buy', 1, 40000), E('2024-06-01', 'buy', 1, 100000)]);
    const s = lotSplit(lots, () => 80000);
    expect(s.upCount).toBe(1);
    expect(s.downCount).toBe(1);
    expect(s.upPnl).toBe(40000);
    expect(s.downPnl).toBe(-20000);
    expect(s.upShare).toBe(50);
  });
  it('brak wyceny to null, nie zero', () => {
    expect(lotSplit(openLots([E('2024-01-01', 'buy', 1, 1, 'XYZ')]), () => null).upShare).toBeNull();
  });
});

describe('addBuyToHolding', () => {
  it('liczy średnią ważoną', () => {
    expect(addBuyToHolding({ a: 1, c: 40000 }, 1, 60000)).toEqual({ a: 2, c: 50000 });
  });
  it('pusta pozycja bierze cenę zakupu', () => {
    expect(addBuyToHolding({ a: 0 }, 0.5, 90000)).toEqual({ a: 0.5, c: 90000 });
  });
  it('bez znanej starej ceny nie zgaduje średniej', () => {
    expect(addBuyToHolding({ a: 1 }, 1, 90000)).toEqual({ a: 2 });
  });
});

describe('portfolioHistory', () => {
  const D = 86_400_000;
  const day = (n: number) => new Date(n * D).toISOString().slice(0, 10);
  it('sumuje aktywa dzień po dniu i przenosi cenę do przodu', () => {
    const es = [E(day(0), 'buy', 1, 100), E(day(1), 'buy', 2, 10, 'ETH')];
    const h = portfolioHistory(es, { BTC: [[0, 100], [D, 110], [2 * D, 120]], ETH: [[D, 10]] }, 2 * D + 5);
    expect(h).toHaveLength(3);
    expect(h[0]).toEqual([0, 100, 100]);
    expect(h[1]).toEqual([D, 130, 120]);
    expect(h[2]).toEqual([2 * D, 140, 120]);
  });
  it('sprzedaż zmniejsza ilość i kapitał po średnim koszcie', () => {
    const h = portfolioHistory([E(day(0), 'buy', 2, 100), E(day(1), 'sell', 1, 150)], { BTC: [[0, 100], [D, 150]] }, D);
    expect(h[1]).toEqual([D, 150, 100]);
  });
});

describe('valueBand', () => {
  it('średnia krocząca i pas', () => {
    const pts: Array<[number, number]> = Array.from({ length: 10 }, (_, i) => [i, i % 2 ? 12 : 8]);
    const b = valueBand(pts, 4);
    expect(b.mid).toHaveLength(7);
    expect(b.mid[6][1]).toBe(10);
    expect(b.hi[6][1]).toBe(12);
    expect(b.lo[6][1]).toBe(8);
  });
});
