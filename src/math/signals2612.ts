/**
 * Obliczenia do sugestii z 24–26.12.2026 (#288, #294, #306, #314): dno przed Bożym Narodzeniem w latach midterm,
 * okno świąteczne altcoinów, przepływy z 30 dni, baza CME, nieruchomości Azji na tle Japonii, dźwignia skarbca Strategy.
 */
import type { Point } from './stats';
import type { ChristmasWindowSeries } from './christmasWindow';

const DAY = 86_400_000;
const YEAR = 365.25 * DAY;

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

export interface LostDecadeOptions {
  now?: number;
  price?: number;
  cpi?: Point[];
  m2?: Point[];
  fedAssets?: Point[];
}

export interface LostDecadeResult {
  /** Szczyt sprzed ok. 6 lat: [czas ms, cena] */
  peak6y: Point | null;
  /** Ile lat minęło od tamtego szczytu */
  yearsAgo: number | null;
  /** Bieżąca cena użyta do kalkulacji */
  price: number;
  /** Nominalna stopa zwrotu od szczytu (%) */
  nominalReturnPct: number | null;
  /** Stopa zwrotu skorygowana o inflację CPI (%) */
  realCpiReturnPct: number | null;
  /** Stopa zwrotu po uwzględnieniu wzrostu podaży M2 (%) */
  realM2ReturnPct: number | null;
  /** Roczna zmiana bilansu Fed (%) */
  fedAssets1yPct: number | null;
  /** Wynik ryzyka utraconej dekady w skali 0–100 */
  score: number;
  /** Kategoria reżimu: 'niskie' | 'umiarkowane' | 'wysokie' */
  status: 'niskie' | 'umiarkowane' | 'wysokie';
  /** Krótkie podsumowanie */
  summary: string;
}

function valAtOrBefore(pts: Point[] | undefined, t: number): number | null {
  if (!pts || !pts.length) return null;
  let lo = 0, hi = pts.length - 1, best = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (pts[m][0] <= t) {
      best = m;
      lo = m + 1;
    } else {
      hi = m - 1;
    }
  }
  return best >= 0 ? pts[best][1] : null;
}

/**
 * Moduł wykrywania reżimu 'Utraconej Dekady' (Cowen, 27.12.2026):
 * bada odległość od szczytu cyklu sprzed ok. 5–7 lat (nominalnie i realnie po CPI/M2)
 * oraz bieżącą dynamikę bilansu i płynności Fed (WALCL).
 */
export function lostDecadeRegime(closes: Point[], opts: LostDecadeOptions = {}): LostDecadeResult {
  const nowT = opts.now ?? (closes.length ? closes[closes.length - 1][0] : Date.now());
  const price = opts.price ?? (closes.length ? closes[closes.length - 1][1] : NaN);

  // Szukamy szczytu cyklu sprzed ok. 4–8 lat (okno obejmujące poprzedni cykl ~6 lat temu)
  const minT = nowT - 8 * YEAR;
  const maxT = nowT - 4 * YEAR;
  let peak: Point | null = null;
  for (const p of closes) {
    if (p[0] >= minT && p[0] <= maxT) {
      if (!peak || p[1] > peak[1]) peak = p;
    }
  }

  if (!peak || !(peak[1] > 0) || !Number.isFinite(price) || !(price > 0)) {
    return {
      peak6y: null,
      yearsAgo: null,
      price: Number.isFinite(price) ? price : 0,
      nominalReturnPct: null,
      realCpiReturnPct: null,
      realM2ReturnPct: null,
      fedAssets1yPct: null,
      score: 0,
      status: 'niskie',
      summary: 'Za mało historii (wymagane min. 5 lat danych BTC).',
    };
  }

  const yearsAgo = (nowT - peak[0]) / YEAR;
  const nominalRatio = price / peak[1];
  const nominalReturnPct = (nominalRatio - 1) * 100;

  let realCpiReturnPct: number | null = null;
  if (opts.cpi && opts.cpi.length) {
    const cpiPeak = valAtOrBefore(opts.cpi, peak[0]);
    const cpiNow = valAtOrBefore(opts.cpi, nowT);
    if (cpiPeak != null && cpiNow != null && cpiPeak > 0 && cpiNow > 0) {
      realCpiReturnPct = (nominalRatio / (cpiNow / cpiPeak) - 1) * 100;
    }
  }

  let realM2ReturnPct: number | null = null;
  if (opts.m2 && opts.m2.length) {
    const m2Peak = valAtOrBefore(opts.m2, peak[0]);
    const m2Now = valAtOrBefore(opts.m2, nowT);
    if (m2Peak != null && m2Now != null && m2Peak > 0 && m2Now > 0) {
      realM2ReturnPct = (nominalRatio / (m2Now / m2Peak) - 1) * 100;
    }
  }

  let fedAssets1yPct: number | null = null;
  if (opts.fedAssets && opts.fedAssets.length) {
    const fedNow = valAtOrBefore(opts.fedAssets, nowT);
    const fed1y = valAtOrBefore(opts.fedAssets, nowT - 365.25 * DAY);
    if (fedNow != null && fed1y != null && fed1y > 0) {
      fedAssets1yPct = (fedNow / fed1y - 1) * 100;
    }
  }

  const nomScore = Math.max(0, Math.min(50, 50 * (1 - (nominalRatio - 0.8) / (3.0 - 0.8))));
  let totalWeight = 50;
  let rawScore = nomScore;

  if (realCpiReturnPct != null) {
    const cpiScore = Math.max(0, Math.min(25, 25 * (1 - (realCpiReturnPct - (-10)) / 60)));
    totalWeight += 25;
    rawScore += cpiScore;
  }

  if (realM2ReturnPct != null) {
    const m2Score = Math.max(0, Math.min(15, 15 * (1 - (realM2ReturnPct - (-10)) / 40)));
    totalWeight += 15;
    rawScore += m2Score;
  }

  if (fedAssets1yPct != null) {
    const fedScore = Math.max(0, Math.min(15, 15 * (1 - (fedAssets1yPct - (-5)) / 10)));
    totalWeight += 15;
    rawScore += fedScore;
  }

  const score = Math.round((rawScore / totalWeight) * 100);
  const status: 'niskie' | 'umiarkowane' | 'wysokie' = score >= 60 ? 'wysokie' : score >= 35 ? 'umiarkowane' : 'niskie';

  let summary = '';
  if (score >= 60) {
    summary = 'Wysokie ryzyko stagnacji wieloletniej: słaby realny zwrot od szczytu sprzed lat przy presji płynności Fed.';
  } else if (score >= 35) {
    summary = 'Umiarkowane spowolnienie: realny zwrot jest dodatni, ale dynamika cyklu ulega kompresji.';
  } else {
    summary = 'Niskie ryzyko: stopa zwrotu i płynność wyraźnie przewyższają poziomy sprzed 6 lat.';
  }

  return {
    peak6y: peak,
    yearsAgo,
    price,
    nominalReturnPct,
    realCpiReturnPct,
    realM2ReturnPct,
    fedAssets1yPct,
    score,
    status,
    summary,
  };
}
