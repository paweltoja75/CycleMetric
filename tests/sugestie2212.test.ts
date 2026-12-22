import { describe, expect, it } from 'vitest';
import * as S from '../src/math/signals2212';
import { parseBips } from '../src/core/protocolData';
import { parseSofrPrice, sofrContracts } from '../src/core/sofrFutures';
import { parseCmcVolume } from '../src/core/aggVolume';
import { cashFrom } from '../src/features/macro/goldView';
import { buildAlerts } from '../src/features/start/alertsView';
import { bottomWatch } from '../src/math/compass';
import { INDICATORS } from '../src/math/indicators';
import { yahooSpan } from '../src/core/equityData';
import { packPts, unpackPts } from '../src/core/packPts';
import { parseYield, weeklyYield } from '../src/core/stableYield';
import { parseTimeseries, sumTech } from '../src/core/bigTechCapex';
import { CRYPTO_REGS, regDays, regsSoon } from '../src/data/cryptoRegs';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2020, 0, 1);
const pts = (v: number[], t0 = T0): Point[] => v.map((x, i) => [t0 + i * DAY, x] as Point);

describe('filtr trendu (#252)', () => {
  const up = Array.from({ length: 60 }, (_, i) => 100 + i), down = Array.from({ length: 60 }, (_, i) => 160 - i * 2);
  const c = pts([...up, ...down]);
  const lvl = pts(Array(120).fill(120));
  it('ucieka przed spadkiem i ma mniejsze obsunięcie', () => {
    const r = S.trendFilter(c, lvl)!;
    expect(r.filter.maxDd).toBeGreaterThan(r.hold.maxDd);
    expect(r.filter.ret).toBeGreaterThan(r.hold.ret);
    expect(r.inMarket).toBe(false);
  });
  it('podatek i prowizja obniżają wynik', () => {
    expect(S.trendFilter(c, lvl)!.filter.ret).toBeLessThan(S.trendFilter(c, lvl, { fee: 0, tax: 0 })!.filter.ret);
  });
  it('decyzja z dnia t działa dopiero od następnego zamknięcia (bez zaglądania w przyszłość)', () => {
    // jednodniowy skok nad poziom: kupno dopiero po nim, więc sam skok nie daje zysku
    const r = S.trendFilter(pts([100, 100, 200, 100, 100, 100]), pts(Array(6).fill(150)), { fee: 0, tax: 0 });
    if (r) expect(r.filter.ret).toBeLessThanOrEqual(0);
  });
});

describe('50% zniesienia i DCA (#253)', () => {
  it('próg to środek między szczytem a dołkiem po nim', () => {
    const h = S.halfRetrace(pts([...Array(30).fill(50), 200, 150, 100, 120]))!;
    expect(h.level).toBe(150);
    expect(h.above).toBe(false);
  });
  it('czekające wpłaty wchodzą razem, suma wpłat ta sama', () => {
    const p = pts(Array.from({ length: 70 }, () => 100));
    const a = S.dcaRule('a', p, T0, 100, () => true)!, b = S.dcaRule('b', p, T0, 100, (_t, i) => i > 40)!;
    expect(b.invested).toBe(a.invested);
    expect(b.buys).toBeLessThan(a.buys);
    expect(b.value).toBeCloseTo(a.value, 6);
  });
  it('rzadsze notowania nie zmieniają sumy wpłat', () => {
    const p = pts(Array(365).fill(100));
    const a = S.dcaRule('a', p, T0, 100, () => true)!, b = S.dcaRule('b', p.filter((_, i) => i % 9 === 0), T0, 100, () => true)!;
    expect(Math.abs(a.invested - b.invested)).toBeLessThanOrEqual(100);
  });
});

describe('reżim ryzyka (#248.6, #248.9, #249.7)', () => {
  it('progi poziomów', () => {
    expect([S.regimeLevel(0.2), S.regimeLevel(0.5), S.regimeLevel(0.7)]).toEqual(['niski', 'średni', 'wysoki']);
  });
  it('kompresja poniżej 1, gdy rynek się uspokaja', () => {
    let v = 100;
    const c = pts(Array.from({ length: 200 }, (_, i) => (v *= 1 + (i % 2 ? 1 : -1) * (i < 165 ? 0.04 : 0.005))));
    expect(S.volCompression(c).at(-1)![1]).toBeLessThan(0.6);
  });
});

describe('cena realizowana i ETF (#249.5, #250, #257)', () => {
  it('liczy dni pod ceną realizowaną w miesiącu', () => {
    const c = pts([...Array(10).fill(90), ...Array(21).fill(110)]);
    expect(S.monthlyDaysBelow(c, pts(Array(31).fill(100)))[0][1]).toBe(10);
  });
  it('nastrój ETF to udział napływów', () => {
    expect(S.etfSentiment(pts(Array.from({ length: 20 }, (_, i) => (i % 2 ? 100 : -100))), 14).at(-1)![1]).toBeCloseTo(50);
    expect(S.etfSentiment(pts(Array(20).fill(5)), 14).at(-1)![1]).toBe(100);
  });
  it('sumuje miesiące', () => {
    expect(S.monthlySums(pts(Array(60).fill(1))).map((p) => p[1])).toEqual([31, 29]);
  });
});

describe('historia rynków (#251, #252.1)', () => {
  it('bez najlepszych dni wynik niższy, bez najgorszych wyższy', () => {
    const x = S.extremeDays(pts(Array.from({ length: 100 }, (_, i) => 100 + i + (i % 7) * 3)), 5)!;
    expect(x.noBest).toBeLessThan(x.all);
    expect(x.noWorst).toBeGreaterThan(x.all);
  });
  it('czas powrotu do szczytu i trwające obsunięcie', () => {
    const e = S.athRecoveries(pts([100, 40, 60, 110, 50]), 40);
    expect(e).toHaveLength(2);
    expect(e[0].back).toBe(T0 + 3 * DAY);
    expect(e[1].back).toBeNull();
  });
  it('epizody rekordowego strachu', () => {
    const f = pts([20, 5, 4, 20, ...Array(60).fill(30), 3]);
    expect(S.fearEpisodes(f, pts(Array(400).fill(100))).length).toBe(2);
  });
});

describe('okno 14–21 dni (#256.2)', () => {
  const W = 7 * DAY;
  const wk = Array.from({ length: 25 }, (_, i) => [T0 + i * W, 100, 101, 90, i === 22 ? 91 : 100.5, i === 22 ? 400 : 100] as [number, number, number, number, number, number]);
  const end = T0 + 23 * W;
  it('fazy licznika', () => {
    expect(S.volumeFlush(wk, end + 5 * DAY)!.phase).toBe('przed');
    expect(S.volumeFlush(wk, end + 14 * DAY)!.phase).toBe('okno');
    expect(S.volumeFlush(wk, end + 30 * DAY)!.phase).toBe('po');
  });
  it('trwającego tygodnia nie liczy', () => {
    expect(S.volumeFlush(wk.slice(0, 23), end - DAY)).toBeNull();
  });
});

describe('stopy: kontrakty SOFR (#248.2, #256.6)', () => {
  it('symbole kwartalne w kolejności', () => {
    expect(sofrContracts(Date.UTC(2026, 11, 22), 5).map((c) => c.sym)).toEqual(['SR3H27.CME', 'SR3M27.CME', 'SR3U27.CME', 'SR3Z27.CME', 'SR3H28.CME']);
  });
  it('odrzuca ceny spoza zakresu', () => {
    const j = (p: number) => ({ chart: { result: [{ meta: { regularMarketPrice: p } }] } });
    expect(parseSofrPrice(j(96.25))).toBe(96.25);
    expect(parseSofrPrice(j(12))).toBeNull();
    expect(parseSofrPrice({ chart: { result: null } })).toBeNull();
  });
  it('długa historia Yahoo idzie przez daty, nie range=max', () => {
    expect(yahooSpan('AAPL', 1_800_000_000_000)).toBe('period1=0&period2=1800000000');
    expect(yahooSpan('SPY')).toBe('range=10y');
  });
  it('rozpoznaje kształt krzywej', () => {
    const c = (r: number[]) => r.map((rate, i) => ({ label: `k${i}`, t: i, rate }));
    expect(S.sofrShape(c([3.6, 3.9, 3.8, 3.5]))!.shape).toContain('garb');
    expect(S.sofrShape(c([4, 3.8, 3.6, 3.4]))!.shape).toBe('opadająca');
    expect(S.sofrShape(c([4, 4.01, 4.02]))!.shape).toBe('płaska');
  });
});

describe('źródła i podpięcia', () => {
  it('czyta status BIP z listy i nie zgaduje brakujących', () => {
    const t = '{|\n|-\n| [[bip-0360.mediawiki|360]]\n| Consensus (soft fork)\n| Pay-to-Merkle-Root\n| A, B\n| Specification\n| Draft\n|}';
    expect(parseBips(t).find((b) => b.n === 360)?.status).toBe('Draft');
    expect(parseBips('').length).toBe(0);
  });
  it('wolumen CoinMarketCap', () => {
    expect(parseCmcVolume({ data: { quotes: [{ timeOpen: '2026-12-01T00:00:00.000Z', quote: { volume: 5 } }, { timeOpen: 'x', quote: { volume: 1 } }] } })).toEqual([[Date.UTC(2026, 11, 1), 5]]);
  });
  it('gotówka z bonów rośnie o stopę', () => {
    expect(cashFrom([[T0, 4], [T0 + 365 * DAY, 4]], T0, T0 + 365 * DAY)).toBeCloseTo(4, 5);
  });
  it('alert 5Y–2Y tylko świeży i pod zerem', () => {
    expect(buildAlerts({ mid: { now: -0.05, days: 10 } })[0].text).toContain('5Y–2Y');
    expect(buildAlerts({ mid: { now: -0.05, days: 300 } })).toHaveLength(0);
  });
  it('S&P przy 200W SMA jest warunkiem Obserwacji dna', () => {
    const it2 = (v: number | null) => bottomWatch({ now: Date.now(), spx200w: v }).items.find((x) => x.label.startsWith('S&P 500'))!.ok;
    expect([it2(3), it2(40), it2(null)]).toEqual([true, false, null]);
  });
  it('Podłoga ceny rysuje stałą strefę z parametrów', () => {
    const d = INDICATORS.find((x) => x.id === 'floor')!;
    const o = d.compute([{ t: 0, o: 1, h: 1, l: 1, c: 1, v: 1 }], { lo: 40000, hi: 42500 });
    expect(o.lines.map((l) => l.vals[0])).toEqual([42500, 40000]);
  });
});

describe('zwarty zapis serii w pamięci telefonu', () => {
  it('odtwarza punkty i jest co najmniej 2× krótszy', () => {
    const p = pts(Array.from({ length: 500 }, (_, i) => 4 + (i % 50) / 100));
    expect(unpackPts(packPts(p))).toEqual(p);
    expect(JSON.stringify(packPts(p)).length * 2).toBeLessThan(JSON.stringify(p).length);
  });
  it('godziny sesji (Yahoo) i stary format też działają', () => {
    const p: Point[] = [[T0 + 52_200_000, 1.5], [T0 + DAY + 52_200_000, 2]];
    expect(unpackPts(packPts(p))).toEqual(p);
    expect(unpackPts(p)).toBe(p);
    expect(unpackPts(null)).toEqual([]);
  });
});

describe('pakiety #262 i #263', () => {
  const q = (v: number[]): Point[] => v.map((x, i) => [Date.UTC(1990 + Math.floor(i / 4), (i % 4) * 3, 1), x] as Point);
  it('percentyl patrzy tylko w przeszłość', () => {
    const p = pts([...Array(20).keys()].map((x) => x + 1).concat([100, 0]));
    expect(S.pastPercentile(p).map((x) => x[1])).toEqual([100, 0]);
  });
  it('indeks długu AI rośnie, gdy rosną oba składniki; bez danych = null', () => {
    const n = 40, up = q(Array.from({ length: n }, (_, i) => 100 + i * i)), gdp = q(Array(n).fill(10_000));
    const r = S.aiDebtIndex(up, up.map(([t, v]) => [t, v * 1000] as Point), gdp)!;
    expect(r.idx.at(-1)![1]).toBe(100);
    expect(r.itShare).toBeCloseTo((100 + 39 * 39) / 100, 5);
    expect(S.aiDebtIndex([], up, gdp)).toBeNull();
  });
  it('napięcie surowcowe łączy metale i niepewność handlową', () => {
    const m = pts(Array.from({ length: 60 }, (_, i) => 100 * 1.001 ** (i * i)));
    expect(S.mineralTension([m, m], pts(Array.from({ length: 60 }, (_, i) => i)))!.score).toBe(100);
    expect(S.mineralTension([m], [])).toBeNull();
  });
  it('bon a stablecoin: premia i próg ryzyka', () => {
    const r = S.billVsStable(1000, 4, 5);
    expect([r.bill, r.stable, r.premium]).toEqual([40, 50, 1]);
    expect(1000 * (1 - r.breakEven / 100) * 1.05).toBeCloseTo(1040, 6);
    expect(S.billVsStable(1000, 5, 4).breakEven).toBe(0);
  });
  it('czyta stawki z DefiLlama i uśrednia tygodniami', () => {
    const y = parseYield({ data: [{ timestamp: '2026-12-01T23:01:00.000Z', apyBase: 4, apy: 5 }, { timestamp: 'x', apyBase: 1 }, { timestamp: '2026-12-02T23:01:00.000Z', apyBase: null, apy: 3 }] });
    expect(y).toEqual([[Date.UTC(2026, 11, 1), 4], [Date.UTC(2026, 11, 2), 3]]);
    expect(weeklyYield(pts([9, 1, 2, 3, 4, 5, 6, 7]))).toEqual([[T0 + 7 * DAY, 4]]);
  });
  it('CapEx i dług Big Tech: suma tylko z lat, które podały wszystkie spółki', () => {
    const j = (y: string, c: number): unknown => ({ timeseries: { result: [{ annualCapitalExpenditure: [null, { asOfDate: `${y}-12-31`, reportedValue: { raw: -c * 1e9 } }] }, { trailingCapitalExpenditure: [{ asOfDate: '2026-09-30', reportedValue: { raw: -9e9 } }] }, { annualIssuanceOfDebt: [{ asOfDate: `${y}-12-31`, reportedValue: { raw: 2e9 } }] }] } });
    expect(sumTech([parseTimeseries(j('2025', 5)), parseTimeseries(j('2025', 6))])).toEqual([{ y: '2025', capex: 11, debt: 4 }, { y: 'ttm', capex: 18, debt: 0 }]);
    expect(sumTech([parseTimeseries(j('2025', 5)), parseTimeseries(j('2024', 6))]).map((r) => r.y)).toEqual(['ttm']);
  });
  it('terminy regulacji: odliczanie i okno do Memo', () => {
    const now = Date.UTC(2026, 11, 22, 12);
    expect(regDays(CRYPTO_REGS[0], now)).toBe(27);
    expect(regsSoon(30, now).map((r) => r.date)).toEqual(['2027-01-18']);
    expect(CRYPTO_REGS.map((r) => r.date)).toEqual([...CRYPTO_REGS.map((r) => r.date)].sort());
  });
});
