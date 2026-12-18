/**
 * Narzędzia z sugestii odcinka Cowena „Bitcoin: The Bottoming Process” (17.12.2026, zgłoszenia #9–#13):
 * strefa dna on-chain (< 0,10), DCA ważone ryzykiem, ryzyko łączne 50/30/20 w czasie
 * i zakupy w IV kwartale roku midterm. Czysta matematyka, bez DOM.
 */
import { valueAt, type Point } from './stats';

const DAY = 86_400_000;

/** Próg „strefy dna” ryzyka on-chain, o którym mówi Cowen. */
export const BOTTOM_LINE = 0.1;

/** Dni, w których seria ryzyka była poniżej progu (do kropek na wykresie). */
export function bottomSignals(series: Point[], line = BOTTOM_LINE): Point[] {
  return series.filter(([, v]) => v < line);
}

/** Wejście pod próg z histerezą 0,02: true przy przejściu w dół, false przy wyjściu nad próg + 0,02, null bez zmiany. */
export function bottomChange(prevIn: boolean | null, risk: number, line = BOTTOM_LINE): { inZone: boolean; enter: boolean } | null {
  const inZone = prevIn ? risk < line + 0.02 : risk < line;
  if (prevIn == null) return { inZone, enter: false };
  if (inZone === prevIn) return null;
  return { inZone, enter: inZone };
}

/** Poziomy ryzyka co `step` (domyślnie 0,05) od step do 1 − step. */
export function riskSteps(step = 0.05): number[] {
  const out: number[] = [];
  for (let i = 1; Math.round(i * step * 100) < 100; i++) out.push(Math.round(i * step * 100) / 100);
  return out;
}

/* ---------- DCA ważone ryzykiem ---------- */

export interface RiskTier { below: number; mult: number }
/** Domyślne progi z odcinka: poniżej 0,3 / 0,25 / 0,20 większe transze. Powyżej `stopAbove` nie kupujemy. */
export const DEFAULT_TIERS: RiskTier[] = [
  { below: 0.2, mult: 3 },
  { below: 0.25, mult: 2 },
  { below: 0.3, mult: 1.5 },
];

export function riskMult(r: number, tiers: RiskTier[] = DEFAULT_TIERS, stopAbove = 0.7): number {
  if (r >= stopAbove) return 0;
  for (const t of [...tiers].sort((a, b) => a.below - b.below)) if (r < t.below) return t.mult;
  return 1;
}

export interface DcaRun { invested: number; btc: number; buys: number; avg: number; value: number; roi: number }
export interface DcaBacktest { flat: DcaRun; weighted: DcaRun; from: number; to: number }

const run = (invested: number, btc: number, buys: number, last: number): DcaRun => ({
  invested, btc, buys, avg: btc > 0 ? invested / btc : 0, value: btc * last, roi: invested > 0 ? (btc * last / invested - 1) * 100 : 0,
});

/**
 * Porównanie: stała kwota co `everyDays` dni vs kwota × mnożnik z ryzyka danego dnia.
 * Ryzyko bierzemy z serii (ostatni znany odczyt), cenę z zamknięć dziennych.
 */
export function backtestRiskDca(risk: Point[], closes: Point[], from: number, base: number, everyDays = 7, tiers: RiskTier[] = DEFAULT_TIERS, stopAbove = 0.7, to = Infinity): DcaBacktest | null {
  const c = closes.filter(([t]) => t >= from && t <= to);
  if (c.length < 2 || !risk.length) return null;
  let fi = 0, fb = 0, wi = 0, wb = 0, fn = 0, wn = 0, next = c[0][0];
  for (const [t, p] of c) {
    if (t < next) continue;
    next = t + everyDays * DAY - DAY / 2;
    fi += base; fb += base / p; fn++;
    const r = valueAt(risk, t);
    if (r == null) continue;
    const m = riskMult(r, tiers, stopAbove);
    if (m > 0) { wi += base * m; wb += (base * m) / p; wn++; }
  }
  const last = c[c.length - 1][1];
  return { flat: run(fi, fb, fn, last), weighted: run(wi, wb, wn, last), from: c[0][0], to: c[c.length - 1][0] };
}

/* ---------- Ryzyko łączne 50/30/20 w czasie ---------- */

export interface SumWeights { price: number; chain: number; social: number }
export const SUM_WEIGHTS: SumWeights = { price: 0.5, chain: 0.3, social: 0.2 };

/** Średnia ważona dostępnych składników (brakujące pomijamy i przeskalowujemy wagi). Potrzeba ceny i co najmniej jednego innego. */
export function weightedSummary(price: number | null, chain: number | null, social: number | null, w: SumWeights = SUM_WEIGHTS): number | null {
  const parts: Array<[number | null, number]> = [[price, w.price], [chain, w.chain], [social, w.social]];
  const ok = parts.filter(([v, ww]) => v != null && ww > 0) as Array<[number, number]>;
  if (ok.length < 2) return null;
  const ws = ok.reduce((a, [, ww]) => a + ww, 0);
  return ok.reduce((a, [v, ww]) => a + v * ww, 0) / ws;
}

/**
 * Historia ryzyka łącznego: dzień po dniu z serii ceny (0–1), on-chain (0–1) i nastrojów.
 * Nastroje = średnia z F&G (0–100) i, gdy jest, miesięcznego ryzyka społecznego (0–1, `social`).
 * Dla bieżącego, niepełnego miesiąca bierzemy ostatni pełny miesiąc.
 */
export function summaryHistory(price: Point[], chain: Point[], fng: Point[], w: SumWeights = SUM_WEIGHTS, social: Point[] = []): Point[] {
  const day = (t: number) => Math.floor(t / DAY);
  const mon = (t: number) => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  const cm = new Map(chain.map(([t, v]) => [day(t), v]));
  const fm = new Map(fng.map(([t, v]) => [day(t), v / 100]));
  const sm = new Map(social.map(([t, v]) => [mon(t), v]));
  const lastSoc = social.length ? mon(social[social.length - 1][0]) : -1;
  const start = Math.min(chain[0]?.[0] ?? Infinity, fng[0]?.[0] ?? Infinity);
  const out: Point[] = [];
  for (const [t, v] of price) {
    if (t < start) continue;
    const f = fm.get(day(t)) ?? null;
    const m = mon(t);
    const so = sm.get(m) ?? (m === lastSoc + 1 ? sm.get(lastSoc) ?? null : null);
    const mood = f != null && so != null ? (f + so) / 2 : f ?? so;
    const s = weightedSummary(v, cm.get(day(t)) ?? null, mood, w);
    if (s != null) out.push([t, s]);
  }
  return out;
}

/* ---------- Zakupy w IV kwartale roku midterm ---------- */

export const isMidtermYear = (y: number): boolean => y % 4 === 2;

export interface MidtermRow {
  year: number;
  /** średnia cena zakupów (codziennie ta sama kwota) w oknie */
  avg: number;
  days: number;
  /** zwrot % po 1 i 2 latach od końca okna (null = jeszcze nie minęło) */
  r1: number | null;
  r2: number | null;
  /** najwyższa cena w ciągu 3 lat po oknie, jako zwrot % */
  peak: number | null;
  /** najniższa cena w roku po oknie, jako zmiana % (jak głęboko było jeszcze pod kreską) */
  low: number | null;
  /** zwrot % do dziś */
  now: number;
  complete: boolean;
}

/** `months` = numery miesięcy 0–11 okna zakupów (domyślnie IV kwartał: paź–gru). */
export function midtermAccumulator(closes: Point[], months: number[] = [9, 10, 11], now = Date.now()): MidtermRow[] {
  if (!closes.length) return [];
  const last = closes[closes.length - 1];
  const years = new Set<number>();
  for (const [t] of closes) { const y = new Date(t).getUTCFullYear(); if (isMidtermYear(y)) years.add(y); }
  const out: MidtermRow[] = [];
  for (const y of [...years].sort()) {
    const inWin = closes.filter(([t]) => { const d = new Date(t); return d.getUTCFullYear() === y && months.includes(d.getUTCMonth()); });
    if (inWin.length < 10) continue;
    const avg = inWin.length / inWin.reduce((a, [, p]) => a + 1 / p, 0);
    const end = Date.UTC(y, Math.max(...months) + 1, 1);
    const at = (dt: number): number | null => (dt <= last[0] ? valueAt(closes, dt) : null);
    const pct = (p: number | null) => (p == null ? null : (p / avg - 1) * 100);
    const after = closes.filter(([t]) => t >= end && t < end + 3 * 365 * DAY);
    const yr = closes.filter(([t]) => t >= end && t < end + 365 * DAY);
    out.push({
      year: y, avg, days: inWin.length,
      r1: pct(at(end + 365 * DAY)), r2: pct(at(end + 730 * DAY)),
      peak: after.length ? pct(Math.max(...after.map(([, p]) => p))) : null,
      low: yr.length ? pct(Math.min(...yr.map(([, p]) => p))) : null,
      now: (last[1] / avg - 1) * 100,
      complete: now >= end,
    });
  }
  return out;
}
