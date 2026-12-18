import { describe, expect, it } from 'vitest';
import { combine, evalNode, parseFormula, resolveSymbol, symbolsOf, weeklyFromDaily } from '../src/core/synthetic';

const DAY = 86_400_000;

describe('wykresy syntetyczne', () => {
  it('parsuje wzory z TradingView', () => {
    const n = parseFormula('BTCUSD*NDX*WM2NS/(US10Y*DXY)');
    expect([...symbolsOf(n)].sort()).toEqual(['BTCUSD', 'DXY', 'NDX', 'US10Y', 'WM2NS']);
    const env: Record<string, number> = { BTCUSD: 2, NDX: 3, WM2NS: 4, US10Y: 2, DXY: 3 };
    expect(evalNode(n, (s) => env[s])).toBe(4);
    expect(evalNode(parseFormula('(TOTAL3-USDT)/BTC'), (s) => ({ TOTAL3: 10, USDT: 4, BTC: 2 })[s] as number)).toBe(3);
    expect(evalNode(parseFormula('-2^2+1000PEPEUSDT*0,5'), (s) => (s === '1000PEPEUSDT' ? 4 : 0))).toBe(-2);
    expect(() => parseFormula('BTC/(ETH')).toThrow();
    expect(() => parseFormula('BTC;rm')).toThrow();
  });

  it('mapuje symbole na darmowe źródła', () => {
    expect(resolveSymbol('XAUUSD')).toEqual({ kind: 'binance', symbol: 'PAXGUSDT' });
    expect(resolveSymbol('SPX')).toMatchObject({ kind: 'fred', id: 'SP500' });
    expect(resolveSymbol('USIRYY')).toMatchObject({ kind: 'fred', id: 'CPIAUCSL', yoy: true });
    expect(resolveSymbol('BINANCE:SOLUSDT')).toEqual({ kind: 'binance', symbol: 'SOLUSDT' });
    expect(resolveSymbol('ETHBTC')).toEqual({ kind: 'binance', symbol: 'ETHBTC' });
    expect(resolveSymbol('BTCUSD')).toEqual({ kind: 'btc' });
    expect(resolveSymbol('CRYPTOCAP:TOTAL3')).toEqual({ kind: 'global', id: 'TOTAL3' });
    expect(resolveSymbol('CRYPTOCAP:BTC.D')).toEqual({ kind: 'global', id: 'BTC.D' });
    expect(resolveSymbol('OTHERS').kind).toBe('none');
    expect(resolveSymbol('FRED:DGS5')).toEqual({ kind: 'fred', id: 'DGS5' });
  });

  it('łączy serie z przeniesieniem rzadszych wartości', () => {
    const mk = (days: number[], vals: number[]) => {
      const map = new Map<number, [number, number, number, number]>();
      days.forEach((d, i) => map.set(d * DAY, [vals[i], vals[i], vals[i], vals[i]]));
      return { map, days: days.map((d) => d * DAY) };
    };
    const rows = combine(parseFormula('A/B'), { A: mk([1, 2, 3, 4], [10, 20, 30, 40]), B: mk([2, 4], [2, 4]) });
    expect(rows.map((r) => r[4])).toEqual([10, 15, 10]);
    expect(weeklyFromDaily(rows).length).toBeGreaterThan(0);
  });
});
