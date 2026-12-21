import { valueAt, type Point } from './stats';

/**
 * Trafność sygnałów z Obserwacji dna i szczytu (prośba Saz, 21.12.2026): dla każdego warunku sprawdzamy
 * wstecz, kiedy był spełniony i co BTC zrobił potem. Bez zaglądania w przyszłość: warunek w danym tygodniu
 * liczymy tylko z danych do tego tygodnia (tak jak liczą go serie, które tu trafiają).
 */

const DAY = 86_400_000;

export type SignalKind = 'dno' | 'szczyt';

export interface SignalResult {
  key: string;
  label: string;
  kind: SignalKind;
  /** zamknięte epizody (minął rok od wejścia) */
  n: number;
  hits: number;
  /** trafność z „wygładzeniem” (hits + 1) / (n + 2), żeby 1 z 1 nie wygrywało z 7 z 8 */
  score: number;
  /** mediana zwrotu BTC po 90 i 365 dniach od pierwszego tygodnia epizodu (%) */
  med90: number | null;
  med365: number | null;
  /** mediana zwrotu po roku ze wszystkich tygodni historii (punkt odniesienia, %) */
  base365: number | null;
  /** daty wejść: [czas, zwrot po roku albo null, gdy rok jeszcze nie minął] */
  entries: Array<[number, number | null]>;
  /** od kiedy historia sygnału */
  from: number | null;
}

const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Zwrot ceny (%) po `days` dniach od `t` albo null, gdy tyle jeszcze nie minęło. */
export function fwdReturn(closes: Point[], t: number, days: number): number | null {
  const last = closes[closes.length - 1];
  if (!last || t + days * DAY > last[0] + DAY) return null;
  const a = valueAt(closes, t), b = valueAt(closes, t + days * DAY);
  return a && b ? (b / a - 1) * 100 : null;
}

/**
 * Epizody: kolejne tygodnie ze spełnionym warunkiem łączymy w jeden, a przerwa krótsza niż `gapDays`
 * nie zaczyna nowego. Wejście = pierwszy tydzień epizodu.
 */
export function episodes(fires: Array<[number, boolean | null]>, gapDays = 90): number[] {
  const out: number[] = [];
  let lastOn = -Infinity;
  for (const [t, on] of fires) {
    if (!on) continue;
    if (t - lastOn > gapDays * DAY) out.push(t);
    lastOn = t;
  }
  return out;
}

/** Wynik jednego sygnału. Dno trafione = BTC wyżej po roku; szczyt trafiony = BTC niżej po roku. */
export function backtest(key: string, label: string, kind: SignalKind, fires: Array<[number, boolean | null]>, closes: Point[], base365: number | null = null): SignalResult {
  const ent = episodes(fires);
  const entries: Array<[number, number | null]> = ent.map((t) => [t, fwdReturn(closes, t, 365)]);
  const done = entries.filter((e): e is [number, number] => e[1] != null);
  const hits = done.filter(([, r]) => (kind === 'dno' ? r > 0 : r < 0)).length;
  const r90 = ent.map((t) => fwdReturn(closes, t, 90)).filter((v): v is number => v != null);
  const known = fires.find(([, v]) => v != null);
  return {
    key, label, kind, n: done.length, hits, score: (hits + 1) / (done.length + 2),
    med90: median(r90), med365: median(done.map(([, r]) => r)), base365, entries, from: known ? known[0] : null,
  };
}

/** Mediana zwrotu po roku z każdego tygodnia historii od `from`. */
export function baseline(closes: Point[], weeks: number[], from = 0): number | null {
  return median(weeks.filter((t) => t >= from).map((t) => fwdReturn(closes, t, 365)).filter((v): v is number => v != null));
}

/**
 * Wartość serii w chwili `t`, ale tylko gdy ostatni punkt nie jest starszy niż `maxAgeDays`
 * (bez tego stary odczyt udawałby świeży, np. miesięczne dane w środku miesiąca są OK, sprzed roku nie).
 */
export function freshAt(s: Point[], t: number, maxAgeDays = 10): number | null {
  if (!s.length || s[0][0] > t) return null;
  let lo = 0, hi = s.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= t) lo = m; else hi = m - 1; }
  return t - s[lo][0] <= maxAgeDays * DAY ? s[lo][1] : null;
}

/** Ranking: najpierw sygnały z co najmniej 2 epizodami, według wygładzonej trafności, potem liczby epizodów. */
export function rank(rs: SignalResult[]): SignalResult[] {
  return [...rs].sort((a, b) => Number(b.n >= 2) - Number(a.n >= 2) || b.score - a.score || b.n - a.n);
}
