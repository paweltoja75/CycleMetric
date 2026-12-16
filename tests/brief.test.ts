import { describe, expect, it } from 'vitest';
import { ensureMeta, filterNotes, hitRate, isDue, normalizeProbs, parseTags, type NoteRow } from '../src/math/brief';

const now = Date.UTC(2026, 11, 15);
describe('brief', () => {
  it('meta, tags, filters', () => {
    const rows: NoteRow[] = [['A', 'x', 'b', 'DCA', 0, null], ['B', 'x', 'b', 'MAKRO', 0, null]];
    rows.forEach((r, i) => ensureMeta(r, i, now));
    expect(rows[0][6]!.pair).toBe('BTC/USD');
    rows[1][6]!.tags = parseTags('#Fed, cpi  fed');
    expect(rows[1][6]!.tags).toEqual(['fed', 'cpi']);
    rows[0][6]!.arch = true;
    expect(filterNotes(rows, { view: 'all' })).toHaveLength(1);
    expect(filterNotes(rows, { view: 'arch' })).toHaveLength(1);
    expect(filterNotes(rows, { view: 'all', tag: 'cpi' })[0][0]).toBe('B');
    rows[1][6]!.kind = 'thesis';
    rows[1][6]!.review = now - 1;
    expect(isDue(rows[1][6]!, now)).toBe(true);
    expect(filterNotes(rows, { view: 'due' }, now)).toHaveLength(1);
    rows[1][6]!.verdict = 'partial';
    expect(hitRate(rows)).toEqual({ n: 1, rate: 0.5 });
  });
  it('normalizes scenario probabilities', () => {
    expect(normalizeProbs([{ name: 'a', prob: 3, trigger: '' }, { name: 'b', prob: 1, trigger: '' }]).map((x) => x.prob)).toEqual([75, 25]);
  });
});

import { changes } from '../src/features/start/memoView';
describe('memo changes', () => {
  it('lists only meaningful changes', () => {
    const a = { price: 100, risk: 0.3, sum: 0.3, liq: 0.5, fng: 40, z: 1 };
    expect(changes(a, null)).toEqual([]);
    expect(changes(a, { ...a, price: 99 })).toEqual([]);
    const c = changes({ ...a, price: 110, risk: 0.36, fng: 55 }, a);
    expect(c).toHaveLength(3);
    expect(c[0]).toContain('+10,0%');
  });
});

import { parseBinanceCsv } from '../src/math/ledger';
describe('import CSV Binance', () => {
  it('format Pair/Executed', () => {
    const r = parseBinanceCsv('Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n2024-03-01 10:00:00,BTCUSDT,BUY,62000,0.00100000BTC,62.00USDT,0.000001BTC\n2024-03-02 10:00:00,ETHBTC,BUY,0.05,1ETH,0.05BTC,0.001ETH\n2024-03-03 11:00:00,BTCFDUSD,SELL,"63,000",0.002BTC,126FDUSD,0.12FDUSD');
    expect(r.entries.length).toBe(2);
    expect(r.skipped).toBe(1);
    expect(r.entries[0]).toMatchObject({ d: '2024-03-01', a: 'BTC', side: 'buy', q: 0.001, p: 62000 });
    expect(r.entries[0].fee).toBeCloseTo(0.062);
    expect(r.entries[1]).toMatchObject({ a: 'BTC', side: 'sell', p: 63000, fee: 0.12 });
  });
  it('format Market/Type', () => {
    const r = parseBinanceCsv('Date(UTC),Market,Type,Price,Amount,Total,Fee,Fee Coin\n2023-01-05 08:00:00,SOLUSDT,BUY,11.5,10,115,0.115,USDT');
    expect(r.entries[0]).toMatchObject({ a: 'SOL', q: 10, p: 11.5, fee: 0.115 });
  });
  it('nieznany plik', () => expect(parseBinanceCsv('a,b\n1,2').entries).toEqual([]));
});

import { change, hiLo, monthRange } from '../src/math/monthly';
describe('raport miesięczny', () => {
  const now = Date.UTC(2026, 11, 16, 12);
  it('zakresy miesięcy', () => {
    const r0 = monthRange(0, now), r1 = monthRange(1, now);
    expect(r0.label).toBe('grudzień 2026');
    expect(r0.partial).toBe(true);
    expect(r1.label).toBe('listopad 2026');
    expect(r1.partial).toBe(false);
    expect(new Date(r1.from + 1).getUTCMonth()).toBe(10);
  });
  it('zmiana i ekstrema', () => {
    const s: [number, number][] = [[Date.UTC(2026, 9, 31), 100], [Date.UTC(2026, 10, 10), 130], [Date.UTC(2026, 10, 30), 110]];
    const r = monthRange(1, now);
    expect(change(s, r).pct).toBeCloseTo(10);
    expect(hiLo(s, r)).toEqual({ hi: 130, lo: 110 });
  });
});

import { CHANGELOG } from '../src/data/changelog';
describe('co nowego', () => {
  it('ma wpisy z datą i punktami', () => {
    expect(CHANGELOG.length).toBeGreaterThan(0);
    for (const r of CHANGELOG) expect(r.items.length && r.date && r.title).toBeTruthy();
  });
});
