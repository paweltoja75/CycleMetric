import type { Point } from './stats';
import { valueAt } from './stats';
import type { Cycle } from './cycleStats';

/**
 * Sugestie z odcinków i raportów 19–21.12.2026 (issues #215–#245). Każda funkcja dokłada się do istniejącej
 * karty: Historia i średnie, Porównywarka cykli, Płynność, Stopy i spready, Uwaga i apatia, Altcoiny.
 * Tylko darmowe dane, które aplikacja już pobiera (świece, FRED, Wikipedia, CoinGecko).
 */

const DAY = 86_400_000;
const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a: number[]): number => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };

/* ---------- Mnożnik 200W SMA: strefa okazji i strefa euforii (#215, #222, #232; Saylor, ITC 2026) ---------- */

/** Premia poniżej tej wartości (%) = „strefa ekstremalnej okazji” (Saylor: cena kilka % nad 200W SMA). */
export const FROTH_LOW = 5;
/** Mnożnik od tej wartości = „strefa euforii” (Saylor: 3× 200W SMA jako statystyczny opór cyklu). */
export const FROTH_HIGH = 3;

/** Starty epok halvingowych: maksimum mnożnika w każdej epoce = szczyt euforii tego cyklu. */
const EPOCHS = [Date.UTC(2012, 10, 28), Date.UTC(2016, 6, 9), Date.UTC(2020, 4, 11), Date.UTC(2024, 3, 20)];

export interface Froth {
  mult: number;
  zone: 'okazja' | 'euforia' | 'środek';
  /** szczyt mnożnika w każdej epoce: [rok szczytu, mnożnik] */
  peaks: Array<[number, number]>;
}

/** Strefa mnożnika z serii premii (premium200w().series, w %). */
export function froth200w(premium: Point[]): Froth | null {
  if (!premium.length) return null;
  const p = premium[premium.length - 1][1];
  const mult = 1 + p / 100;
  const peaks: Array<[number, number]> = [];
  EPOCHS.forEach((a, i) => {
    const b = EPOCHS[i + 1] ?? Infinity;
    let best: Point | null = null;
    for (const x of premium) if (x[0] >= a && x[0] < b && (!best || x[1] > best[1])) best = x;
    if (best) peaks.push([new Date(best[0]).getUTCFullYear(), 1 + best[1] / 100]);
  });
  return { mult, zone: p < FROTH_LOW ? 'okazja' : mult >= FROTH_HIGH ? 'euforia' : 'środek', peaks };
}

/* ---------- Średnia ścieżka cykli i pas ±1σ (#233, #219, Dane do pozyskania) ---------- */

export interface PathBand { mean: Point[]; lo: Point[]; hi: Point[]; n: number }

/**
 * Średnia geometryczna kilku ścieżek [dzień, mnożnik] dzień po dniu i pas ±1σ (w logarytmach).
 * Dzień liczymy tylko, gdy ma go co najmniej `minN` ścieżek.
 */
export function pathBand(paths: Point[][], minN = 2): PathBand | null {
  const ok = paths.filter((p) => p.length > 5);
  if (ok.length < minN) return null;
  const maps = ok.map((p) => new Map(p.map(([d, v]) => [Math.round(d), v])));
  const maxD = Math.max(...ok.map((p) => p[p.length - 1][0]));
  const m: Point[] = [], lo: Point[] = [], hi: Point[] = [];
  const last: Array<number | null> = maps.map(() => null);
  for (let d = 0; d <= maxD; d++) {
    const logs: number[] = [];
    maps.forEach((mp, i) => {
      const v = mp.get(d);
      if (v != null) last[i] = v;
      const end = ok[i][ok[i].length - 1][0];
      if (last[i] != null && d <= end) logs.push(Math.log(last[i]!));
    });
    if (logs.length < minN) continue;
    const mu = mean(logs), s = sd(logs);
    m.push([d, Math.exp(mu)]); lo.push([d, Math.exp(mu - s)]); hi.push([d, Math.exp(mu + s)]);
  }
  return m.length ? { mean: m, lo, hi, n: ok.length } : null;
}

export interface CycleRoi { label: string; peak: number | null; bottom: number | null; peakDays: number | null; bottomDays: number | null }

/**
 * Zwrot szczyt → szczyt i dno → dno między kolejnymi cyklami (#219). Dno cyklu = dno przed halvingiem.
 * `avg3` to średnia geometryczna z ostatnich 3 zamkniętych par i jej rozrzut (±1σ w logarytmach).
 */
export function cycleRoi(cycles: Cycle[], now = Date.now()): { rows: CycleRoi[]; peakAvg3: [number, number, number] | null; bottomAvg3: [number, number, number] | null } {
  const rows: CycleRoi[] = [];
  for (let i = 1; i < cycles.length; i++) {
    const a = cycles[i - 1], b = cycles[i];
    // szczyt uznajemy, gdy jest zamknięty cykl albo od szczytu minął rok bez nowego maksimum
    const peakOk = a.top && b.top && (b.complete || now - b.top.t > 365 * DAY);
    rows.push({
      label: `${a.label} → ${b.label}`,
      peak: peakOk ? b.top!.p / a.top!.p : null,
      peakDays: peakOk ? Math.round((b.top!.t - a.top!.t) / DAY) : null,
      bottom: a.bottomBefore && b.bottomBefore ? b.bottomBefore.p / a.bottomBefore.p : null,
      bottomDays: a.bottomBefore && b.bottomBefore ? Math.round((b.bottomBefore.t - a.bottomBefore.t) / DAY) : null,
    });
  }
  const avg = (xs: number[]): [number, number, number] | null => {
    const l = xs.slice(-3).map(Math.log);
    if (l.length < 2) return null;
    const mu = mean(l), s = sd(l);
    return [Math.exp(mu), Math.exp(mu - s), Math.exp(mu + s)];
  };
  return {
    rows,
    peakAvg3: avg(rows.map((r) => r.peak).filter((v): v is number => v != null)),
    bottomAvg3: avg(rows.map((r) => r.bottom).filter((v): v is number => v != null)),
  };
}

/* ---------- Analogia QT: 2018–2019 a 2022–2025 (#220, #231, „Post-cycle digestion”) ---------- */

export const QT_PERIODS: Array<{ label: string; start: number; end: number; color: string }> = [
  { label: 'QT 2017–2019', start: Date.UTC(2017, 9, 1), end: Date.UTC(2019, 7, 1), color: '#94a3b8' },
  { label: 'QT 2022–2025', start: Date.UTC(2022, 5, 1), end: Date.UTC(2025, 11, 1), color: '#f59e0b' },
];

/** Ścieżka serii od startu okresu: [dzień, wartość / wartość w dniu startu], do `afterEnd` dni po końcu QT. */
export function pathFrom(s: Point[], start: number, end: number, afterEnd = 365): Point[] {
  const i0 = s.findIndex((p) => p[0] >= start);
  if (i0 < 0 || s[i0][0] - start > 10 * DAY) return [];
  const base = s[i0][1];
  const out: Point[] = [];
  for (let i = i0; i < s.length && s[i][0] <= end + afterEnd * DAY; i++) out.push([Math.round((s[i][0] - start) / DAY), s[i][1] / base]);
  return out;
}

export interface QtCompare { label: string; days: number; btc: number | null; net: number | null; maxDd: number | null }

/** Wynik BTC i płynności netto w każdym okresie QT (do końca okresu) oraz najgłębsze obsunięcie BTC w tym czasie. */
export function qtCompare(btc: Point[], net: Point[]): QtCompare[] {
  return QT_PERIODS.map((q) => {
    const b = pathFrom(btc, q.start, q.end, 0), n = pathFrom(net, q.start, q.end, 0);
    let peak = 0, dd = 0;
    for (const [, v] of b) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
    return { label: q.label, days: Math.round((q.end - q.start) / DAY), btc: b.length ? b[b.length - 1][1] : null, net: n.length ? n[n.length - 1][1] : null, maxDd: b.length ? dd * 100 : null };
  });
}

/* ---------- Szczyt apatyczny czy mania (#241.6; Cowen „Bitcoin Market Cycles”) ---------- */

export interface PeakMood { year: number; t: number; social: number; kind: 'apatia' | 'mania' | 'umiarkowanie' }

/** Ryzyko społeczne (0–1) w miesiącu szczytu każdego cyklu. Szczyt 2025 vs 2017 i 2021. */
export function peakMoods(social: Point[], cycles: Cycle[]): PeakMood[] {
  const out: PeakMood[] = [];
  for (const c of cycles) {
    if (!c.top) continue;
    const v = valueAt(social, c.top.t + 15 * DAY);
    if (v == null || social[0][0] > c.top.t) continue;
    out.push({ year: new Date(c.top.t).getUTCFullYear(), t: c.top.t, social: v, kind: v < 0.35 ? 'apatia' : v >= 0.7 ? 'mania' : 'umiarkowanie' });
  }
  return out;
}

/* ---------- ETH na tle BTC (#239.7, #239.8, #242.4, #244.1, #243.8) ---------- */

export interface EthStats {
  vol30: number | null;
  btcVol30: number | null;
  ddAth: number;
  athT: number;
  daysFromAth: number;
  ratio: number | null;
  ratioSma200w: number | null;
  ratioAth: number | null;
  ratioLow4y: number | null;
  phase: string;
}

/** Zmienność 30 dni (roczna, %), z dziennych zamknięć. */
export function vol30(closes: Point[]): number | null {
  if (closes.length < 31) return null;
  const r: number[] = [];
  for (let i = closes.length - 30; i < closes.length; i++) r.push(Math.log(closes[i][1] / closes[i - 1][1]));
  const m = mean(r);
  return Math.sqrt(r.reduce((s, v) => s + (v - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(365) * 100;
}

/** Iloraz dwóch serii w tych samych dniach (UTC) albo tygodniach (poniedziałek–niedziela). */
function ratioByDay(a: Point[], b: Point[], week = false): Point[] {
  const key = (t: number) => (week ? Math.floor((Math.floor(t / DAY) + 3) / 7) : Math.floor(t / DAY));
  const bm = new Map(b.map(([t, v]) => [key(t), v]));
  const out: Point[] = [];
  for (const [t, v] of a) { const x = bm.get(key(t)); if (x) out.push([t, v / x]); }
  return out;
}

/**
 * ETH: zmienność, obsunięcie od szczytu, ETH/BTC i jego poziomy, faza cyklu ETH.
 * Dzienne świece (do zmienności) mają ok. 1000 dni, więc szczyt i 200W SMA pary liczymy z tygodniowych, gdy są.
 */
export function ethStats(ethD: Point[], btcD: Point[], ethW: Point[] = [], btcW: Point[] = [], now = Date.now()): EthStats | null {
  if (ethD.length < 60) return null;
  const hist = ethW.length > ethD.length / 7 ? [...ethW, ...ethD] : ethD;
  let ath = hist[0];
  for (const p of hist) if (p[1] > ath[1]) ath = p;
  const last = ethD[ethD.length - 1];
  const rD = ratioByDay(ethD, btcD);
  const rW = ratioByDay(ethW, btcW, true);
  const r = rD.length ? rD[rD.length - 1][1] : null;
  const s200 = rW.length >= 200 ? mean(rW.slice(-200).map((p) => p[1])) : null;
  const all = rW.length ? [...rW, ...rD] : rD;
  const rAth = all.length ? Math.max(...all.map((p) => p[1])) : null;
  const r4 = all.filter((p) => p[0] >= now - 4 * 365 * DAY && p[0] < now - 30 * DAY);
  const ddAth = (last[1] / ath[1] - 1) * 100;
  const days = Math.round((now - ath[0]) / DAY);
  const phase = ddAth > -15 ? 'blisko szczytu: faza euforii albo dystrybucji' : ddAth > -50 ? 'korekta po szczycie: obsunięcie mniejsze niż w bessach' : days < 500 ? 'bessa ETH: głębokie obsunięcie po szczycie' : 'długa bessa: w historii ETH tu budowało dno (2018–2019, 2022)';
  return {
    vol30: vol30(ethD), btcVol30: vol30(btcD), ddAth, athT: ath[0], daysFromAth: days,
    ratio: r, ratioSma200w: s200, ratioAth: rAth, ratioLow4y: r4.length ? Math.min(...r4.map((p) => p[1])) : null, phase,
  };
}

/* ---------- Dolar DXY przy oporze 106–107 (#240.1, #241.4; „DXY Faces Resistance”) ---------- */

export const DXY_RESIST: [number, number] = [106, 107];

/** Stan DXY względem strefy oporu: pod, w strefie (±0,5 pkt), nad. */
export function dxyState(dxy: Point[]): { now: number; ch3m: number | null; zone: 'pod' | 'opór' | 'nad' } | null {
  if (!dxy.length) return null;
  const now = dxy[dxy.length - 1][1];
  const a = valueAt(dxy, dxy[dxy.length - 1][0] - 91 * DAY);
  const zone = now >= DXY_RESIST[0] - 0.5 && now <= DXY_RESIST[1] + 0.5 ? 'opór' : now > DXY_RESIST[1] ? 'nad' : 'pod';
  return { now, ch3m: a ? (now / a - 1) * 100 : null, zone };
}

/* ---------- Koszt alternatywy: BTC a bon 1-letni (#226, #242.7, #244.3; Ecoinometrics) ---------- */

/** Zwrot BTC z 12 mies. minus rentowność 1Y, dzień po dniu (próbka tygodniowa). Ujemne = obligacje wygrywają. */
export function opportunitySeries(btc: Point[], y1: Point[]): Point[] {
  const out: Point[] = [];
  let next = 0;
  for (const [t, v] of btc) {
    if (t < next) continue;
    const a = valueAt(btc, t - 365 * DAY), y = valueAt(y1, t);
    if (a == null || y == null || t - 365 * DAY < btc[0][0]) continue;
    out.push([t, (v / a - 1) * 100 - y]);
    next = t + 7 * DAY;
  }
  // ostatni dzień zawsze, żeby „teraz” było dzisiejsze, a nie sprzed tygodnia
  const l = btc[btc.length - 1];
  if (l && out.length && out[out.length - 1][0] !== l[0]) {
    const a = valueAt(btc, l[0] - 365 * DAY), y = valueAt(y1, l[0]);
    if (a != null && y != null) out.push([l[0], (l[1] / a - 1) * 100 - y]);
  }
  return out;
}

/* ---------- ETF: przepływy tygodniowe (#225, #242.1) ---------- */

/** Sumy przepływów w tygodniach (poniedziałek–niedziela, UTC). Punkt = poniedziałek tygodnia. */
export function weeklySums(daily: Point[]): Point[] {
  const m = new Map<number, number>();
  for (const [t, v] of daily) {
    const d = new Date(t);
    const wd = (d.getUTCDay() + 6) % 7;
    const k = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - wd * DAY;
    m.set(k, (m.get(k) ?? 0) + v);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

/* ---------- SMA 150 dni: reżim Nasdaq i BTC (#239.2, #240.8, #244.2) ---------- */

/** Odległość ostatniej wartości od SMA z `n` punktów (sesji) i ile punktów z rzędu po tej samej stronie. */
export function smaState(pts: Point[], n = 150): { dist: number; streak: number } | null {
  if (pts.length < n + 1) return null;
  let sum = 0;
  const sma: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    sum += pts[i][1];
    if (i >= n) sum -= pts[i - n][1];
    sma.push(i >= n - 1 ? sum / n : NaN);
  }
  const last = pts.length - 1;
  const above = pts[last][1] >= sma[last];
  let streak = 0;
  for (let i = last; i >= n - 1 && (pts[i][1] >= sma[i]) === above; i--) streak++;
  return { dist: (pts[last][1] / sma[last] - 1) * 100, streak: above ? streak : -streak };
}

/* ---------- Inwestycje w sprzęt IT względem PKB (#227, #239.1, #240.2: CapEx AI) ---------- */

/** Udział inwestycji w sprzęt IT w PKB (%), kwartalnie. */
export function capexShare(it: Point[], gdp: Point[]): Point[] {
  const g = new Map(gdp.map(([t, v]) => [t, v]));
  return it.filter(([t]) => g.has(t)).map(([t, v]) => [t, (v / g.get(t)!) * 100] as Point);
}
