/**
 * Obliczenia do sugestii z 24–26.12.2026 (#288, #294, #306, #314): dno przed Bożym Narodzeniem w latach midterm,
 * okno świąteczne altcoinów, przepływy z 30 dni, baza CME, nieruchomości Azji na tle Japonii, dźwignia skarbca Strategy.
 */
import type { Point } from './stats';
import type { ChristmasWindowSeries } from './christmasWindow';

const DAY = 86_400_000;

/** Mediana; przy parzystej liczbie wartości średnia z dwóch środkowych. */
export function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export interface MidtermBottom {
  year: number;
  /** Najniższe zamknięcie między szczytem sprzed Świąt a rokiem po nich. */
  bottomT: number;
  /** Dni od 25 grudnia (ujemne = dno było przed Świętami). */
  offset: number;
  before: boolean;
  /** Jaka część spadku od szczytu do dna była już za rynkiem 25 grudnia (0–100%). */
  donePct: number;
  /** O ile procent niżej niż 25 grudnia wypadło najniższe zamknięcie w kolejnym roku (0 = nigdy niżej). */
  furtherPct: number;
  /** Rok po Świętach już minął, więc dno jest ostateczne. */
  complete: boolean;
}

/** Dna bess lat midterm względem 25 grudnia (#314.2). Lata bez ceny z 25 grudnia pomijamy. */
export function midtermBottoms(closes: Point[]): MidtermBottom[] {
  if (!closes.length) return [];
  const end = closes[closes.length - 1][0], out: MidtermBottom[] = [];
  const y0 = new Date(closes[0][0]).getUTCFullYear(), y1 = new Date(end).getUTCFullYear();
  for (let y = y0; y <= y1; y++) {
    if (y % 4 !== 2) continue;
    const xmas = Date.UTC(y, 11, 25);
    const base = closes.filter(([t]) => t <= xmas + DAY - 1 && t > xmas - 4 * DAY).at(-1);
    const prior = closes.filter(([t]) => t <= xmas && t > xmas - 730 * DAY);
    if (!base || end < xmas || prior.length < 200) continue;
    const top = prior.reduce((a, p) => (p[1] > a[1] ? p : a));
    const span = closes.filter(([t]) => t >= top[0] && t <= xmas + 365 * DAY);
    const bot = span.reduce((a, p) => (p[1] < a[1] ? p : a));
    const after = span.filter(([t]) => t > base[0]);
    const low = after.length ? Math.min(...after.map((p) => p[1])) : base[1];
    const offset = Math.round((Math.floor(bot[0] / DAY) * DAY - xmas) / DAY);
    out.push({
      year: y, bottomT: bot[0], offset, before: offset <= 0,
      donePct: top[1] > bot[1] ? ((top[1] - base[1]) / (top[1] - bot[1])) * 100 : 0,
      furtherPct: Math.min(0, (low / base[1] - 1) * 100),
      complete: end >= xmas + 365 * DAY,
    });
  }
  return out;
}

/** Ile zakończonych lat midterm miało dno przed Świętami. */
export function bottomOdds(rows: MidtermBottom[]): { hit: number; n: number; donePct: number | null; furtherPct: number | null } {
  const c = rows.filter((r) => r.complete);
  return { hit: c.filter((r) => r.before).length, n: c.length, donePct: median(c.map((r) => r.donePct)), furtherPct: median(c.map((r) => r.furtherPct)) };
}

/** Indeks świąteczny altcoinów (#314.1): mediana ścieżek monet z tego samego roku; dzień liczy się od `min` monet. */
export function altWindow(coins: ChristmasWindowSeries[][], min = 3): ChristmasWindowSeries[] {
  const by = new Map<number, { isMidterm: boolean; days: Map<number, number[]> }>();
  for (const c of coins) for (const s of c) {
    let y = by.get(s.year);
    if (!y) by.set(s.year, (y = { isMidterm: s.isMidterm, days: new Map() }));
    for (const [d, v] of s.pts) { const l = y.days.get(d); if (l) l.push(v); else y.days.set(d, [v]); }
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0])
    .map(([year, y]) => ({ year, isMidterm: y.isMidterm, pts: [...y.days.entries()].filter(([, v]) => v.length >= min).sort((a, b) => a[0] - b[0]).map(([d, v]) => [d, median(v)!] as [number, number]) }))
    .filter((s) => s.pts.length > 5);
}

/** Suma kroczących `days` dni kalendarzowych; zaczyna się, gdy okno jest pełne (#288). */
export function rollingDays(pts: Point[], days: number): Point[] {
  const out: Point[] = [];
  let i = 0, sum = 0;
  for (const [t, v] of pts) {
    sum += v;
    while (pts[i][0] <= t - days * DAY) sum -= pts[i++][1];
    if (t - pts[0][0] >= (days - 1) * DAY) out.push([t, sum]);
  }
  return out;
}

/** Wygaśnięcie najbliższego miesięcznego kontraktu CME: ostatni piątek miesiąca, 16:00 UTC (święta przesuwają je o dzień). */
export function cmeExpiry(t: number): number {
  const d = new Date(t);
  for (let k = 0; ; k++) {
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k + 1, 0, 16));
    last.setUTCDate(last.getUTCDate() - ((last.getUTCDay() + 2) % 7));
    if (last.getTime() > t) return last.getTime();
  }
}

/**
 * Baza CME w % rocznie: kontrakt względem ceny spot z tej samej godziny, mediana godzin dnia, potem mediana 5 dni.
 * Ostatnie 5 dni przed wygaśnięciem pomijamy, bo mała różnica podzielona przez parę dni daje przypadkowe wartości.
 */
export function cmeBasis(fut: Point[], spot: Point[]): Point[] {
  const s = new Map(spot.map(([t, v]) => [Math.floor(t / 3600_000), v]));
  const days = new Map<number, number[]>();
  for (const [t, f] of fut) {
    const p = s.get(Math.floor(t / 3600_000));
    const left = (cmeExpiry(t) - t) / DAY;
    if (!p || left < 5) continue;
    const day = Math.floor(t / DAY) * DAY, l = days.get(day) ?? [];
    l.push((f / p - 1) * 100 * (365 / left));
    days.set(day, l);
  }
  const daily = [...days.entries()].sort((a, b) => a[0] - b[0]).filter(([, v]) => v.length >= 3).map(([t, v]) => [t, median(v)!] as Point);
  return daily.map(([t], i) => [t, median(daily.slice(Math.max(0, i - 4), i + 1).map((p) => p[1]))!]);
}

export interface PeakPath { peakT: number; years: number; now: number; at: (y: number) => number | null }
/** Spadek od szczytu (w %) po zadanej liczbie lat: do porównania Chin (szczyt 2021) z Japonią (szczyt 1991). */
export function sincePeak(pts: Point[]): PeakPath | null {
  if (pts.length < 8) return null;
  const top = pts.reduce((a, p) => (p[1] > a[1] ? p : a)), last = pts[pts.length - 1], Y = 365.25 * DAY;
  return {
    peakT: top[0], years: (last[0] - top[0]) / Y, now: (last[1] / top[1] - 1) * 100,
    at: (y) => {
      const t = top[0] + y * Y;
      const hit = pts.find((p) => Math.abs(p[0] - t) <= 50 * DAY);
      return hit ? (hit[1] / top[1] - 1) * 100 : null;
    },
  };
}

/** Ile punktów PKB inwestycji przypada na punkt wzrostu (ICOR, średnie z `n` lat). Im więcej, tym mniej wydajny kapitał (#306.4). */
export function icor(share: Point[], gdp: Point[], n = 5): { year: number; share: number; growth: number; icor: number | null } | null {
  const g = new Map(gdp.map(([t, v]) => [new Date(t).getUTCFullYear(), v]));
  const s = share.filter(([t]) => g.has(new Date(t).getUTCFullYear())).slice(-n);
  if (s.length < n) return null;
  const year = new Date(s[n - 1][0]).getUTCFullYear(), a = g.get(year - n), b = g.get(year);
  if (!a || !b) return null;
  const inv = (s.reduce((x, p) => x + p[1], 0) / n) * 100, growth = (Math.pow(b / a, 1 / n) - 1) * 100;
  return { year, share: inv, growth, icor: growth > 0.2 ? inv / growth : null };
}

export interface TreasuryBalance { debt: number; preferred: number; cash: number; interest: number; dividends: number; asOf: string }
/** Dźwignia skarbca (#294.1): zobowiązania do wartości BTC, cena BTC, przy której się równają, i na ile miesięcy starczy gotówki. */
export function treasuryLeverage(b: TreasuryBalance, btc: number, price: number): { claims: number; ratio: number; floor: number; runway: number | null } | null {
  if (!(btc > 0) || !(price > 0) || !(b.debt + b.preferred > 0)) return null;
  const claims = b.debt + b.preferred, cost = b.interest + b.dividends;
  return { claims, ratio: (claims / (btc * price)) * 100, floor: claims / btc, runway: cost > 0 && b.cash >= 0 ? (b.cash / cost) * 12 : null };
}

export interface TaxPressureRow {
  year: number;
  dec1Price: number;
  taxPressurePct: number;
  decReturn: number | null;
  janReturn: number | null;
}

/** Oblicza presję podatkową z 1 grudnia (% dni w roku z ceną wyższą niż 1 XII) oraz zwroty BTC w grudniu i styczniu. */
export function calculateTaxPressure(closes: Point[]): TaxPressureRow[] {
  if (!closes || closes.length === 0) return [];
  const yearsMap = new Map<number, Point[]>();
  for (const p of closes) {
    const y = new Date(p[0]).getUTCFullYear();
    let arr = yearsMap.get(y);
    if (!arr) {
      arr = [];
      yearsMap.set(y, arr);
    }
    arr.push(p);
  }

  const result: TaxPressureRow[] = [];
  const sortedYears = Array.from(yearsMap.keys()).sort((a, b) => a - b);

  for (const y of sortedYears) {
    const yearPts = yearsMap.get(y)!;
    const dec1Pts = yearPts.filter((p) => {
      const d = new Date(p[0]);
      return d.getUTCMonth() === 11 && d.getUTCDate() === 1;
    });
    const dec1Point = dec1Pts.length > 0 ? dec1Pts[0] : yearPts.find((p) => {
      const d = new Date(p[0]);
      return d.getUTCMonth() === 11 && d.getUTCDate() <= 5;
    });

    if (!dec1Point) continue;

    const dec1T = dec1Point[0];
    const dec1Price = dec1Point[1];
    const YtdPts = yearPts.filter((p) => p[0] <= dec1T);
    if (YtdPts.length < 30) continue;

    const higherDays = YtdPts.filter((p) => p[1] > dec1Price).length;
    const taxPressurePct = (higherDays / YtdPts.length) * 100;

    const decPts = yearPts.filter((p) => new Date(p[0]).getUTCMonth() === 11);
    const dec31Point = decPts.length > 0 ? decPts[decPts.length - 1] : null;

    let decReturn: number | null = null;
    if (dec31Point && dec31Point[0] > dec1T) {
      decReturn = ((dec31Point[1] - dec1Price) / dec1Price) * 100;
    }

    const nextYearPts = yearsMap.get(y + 1);
    let janReturn: number | null = null;
    if (nextYearPts && dec31Point) {
      const janPts = nextYearPts.filter((p) => new Date(p[0]).getUTCMonth() === 0);
      if (janPts.length > 0) {
        const jan31Point = janPts[janPts.length - 1];
        janReturn = ((jan31Point[1] - dec31Point[1]) / dec31Point[1]) * 100;
      }
    }

    result.push({
      year: y,
      dec1Price,
      taxPressurePct,
      decReturn,
      janReturn,
    });
  }

  return result;
}
