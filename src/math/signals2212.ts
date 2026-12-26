import { STRESS, derived, percentileLast, stressScore } from './macroStress';
import { valueAt, type Point } from './stats';

/**
 * Sugestie z odcinków i raportów 21–22.12.2026 (issues #248–#258). Każda funkcja dokłada się do istniejącej karty:
 * Koszt nabycia holderów, DCA, Wykres ryzyka, MVRV, ETF, Strach i chciwość, Korelacje, Kolejność dołków, Stopy, Stres.
 */

const DAY = 86_400_000;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Średnia krocząca z `n` punktów (od punktu n−1). */
export function smaSeries(p: Point[], n: number): Point[] {
  const out: Point[] = [];
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    s += p[i][1];
    if (i >= n) s -= p[i - n][1];
    if (i >= n - 1) out.push([p[i][0], s / n]);
  }
  return out;
}

/* ---------- Filtr trendu: koszt STH albo SMA 100 dni kontra kup i trzymaj (#252.2–#252.6) ---------- */

export interface TrendRun { equity: Point[]; ret: number; maxDd: number; trades: number }
export interface TrendCompare { from: number; to: number; hold: TrendRun; filter: TrendRun; inMarket: boolean }

const maxDrawdown = (eq: Point[]): number => {
  let peak = 0, dd = 0;
  for (const [, v] of eq) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  return dd * 100;
};

/**
 * Reguła: w BTC, gdy wczorajsze zamknięcie było nad poziomem, w gotówce, gdy pod nim. Decyzja zapada na zamknięciu,
 * a transakcja na zamknięciu następnego dnia, więc nie zagląda w przyszłość. Prowizja od każdej transakcji,
 * podatek od zysku przy każdej zyskownej sprzedaży (strat nie odliczamy). Start = 1 dla obu strategii.
 */
export function trendFilter(closes: Point[], level: Point[], o: { fee?: number; tax?: number; from?: number } = {}): TrendCompare | null {
  const fee = o.fee ?? 0.001, tax = o.tax ?? 0.2;
  const first = Math.max(level[0]?.[0] ?? Infinity, o.from ?? 0);
  const c = closes.filter(([t]) => t >= first);
  if (c.length < 60) return null;
  let cash = 1, btc = 0, cost = 0, trades = 0;
  const eq: Point[] = [], hold: Point[] = [];
  let want: boolean | null = null;
  for (const [t, p] of c) {
    if (want === true && !btc) { cost = cash; btc = (cash * (1 - fee)) / p; cash = 0; trades++; }
    else if (want === false && btc) {
      const got = btc * p * (1 - fee);
      cash = got - Math.max(0, got - cost) * tax;
      btc = 0; trades++;
    }
    eq.push([t, cash + btc * p]);
    hold.push([t, p / c[0][1]]);
    const l = valueAt(level, t);
    if (l != null) want = p > l;
  }
  const run = (e: Point[], n: number): TrendRun => ({ equity: e, ret: (e[e.length - 1][1] / e[0][1] - 1) * 100, maxDd: maxDrawdown(e), trades: n });
  return { from: c[0][0], to: c[c.length - 1][0], hold: run(hold, 1), filter: run(eq, trades), inMarket: want === true };
}

/** Najgłębsze obsunięcie ceny (od szczytu z danych) wtedy, gdy była nad i gdy była pod poziomem, w %. */
export function drawdownByRegime(closes: Point[], level: Point[]): { above: number; below: number } | null {
  if (!level.length) return null;
  let peak = 0, above = 0, below = 0, n = 0;
  for (const [t, p] of closes) {
    if (t < level[0][0]) continue;
    peak = Math.max(peak, p);
    const l = valueAt(level, t), dd = (p / peak - 1) * 100;
    if (l == null) continue;
    n++;
    if (p > l) above = Math.min(above, dd); else below = Math.min(below, dd);
  }
  return n > 60 ? { above, below } : null;
}

/* ---------- DCA: inne sposoby na te same wpłaty (#252.3, #253.1) ---------- */

export interface DcaAlt { name: string; invested: number; value: number; roi: number; worst: number; buys: number }

/** Próg 50% zniesienia: połowa drogi między szczytem a najniższym zamknięciem po nim. */
export function halfRetrace(closes: Point[]): { ath: Point; low: Point; level: number; price: number; above: boolean } | null {
  if (closes.length < 30) return null;
  let ath = closes[0], low = closes[0];
  for (const p of closes) { if (p[1] >= ath[1]) { ath = p; low = p; } else if (p[1] < low[1]) low = p; }
  const price = closes[closes.length - 1][1];
  const level = (ath[1] + low[1]) / 2;
  return { ath, low, level, price, above: price >= level };
}

/**
 * Ta sama wpłata co `every` dni; `rule(t, i)` mówi, czy dziś wolno kupować. Gdy nie wolno, pieniądze czekają
 * i wchodzą całe przy pierwszym dozwolonym zakupie. `worst` = najgorszy wynik portfela (z gotówką) względem wpłat w %.
 */
export function dcaRule(name: string, prices: Point[], from: number, base: number, rule: (t: number, i: number) => boolean, every = 7, fee = 0): DcaAlt | null {
  let inv = 0, cash = 0, units = 0, next = 0, worst = 0, buys = 0, last = 0;
  for (let i = 0; i < prices.length; i++) {
    const [t, p] = prices[i];
    if (t < from) continue;
    // stały kalendarz wpłat: gdy sesji brakuje (giełda, rzadsze dane), zaległa wpłata wchodzi na najbliższej
    if (!next) next = t;
    if (t >= next - DAY / 2) {
      while (t >= next - DAY / 2) { inv += base; cash += base; next += every * DAY; }
      if (rule(t, i)) { units += (cash * (1 - fee)) / p; cash = 0; buys++; }
    }
    last = cash + units * p;
    if (inv > base * 8) worst = Math.min(worst, (last / inv - 1) * 100);
  }
  return inv > 0 ? { name, invested: inv, value: last, roi: (last / inv - 1) * 100, worst, buys } : null;
}

/** Dla każdego dnia: czy cena jest nad 50% zniesienia fali od dotychczasowego szczytu (tylko dane znane tego dnia). */
export function aboveHalf(closes: Point[]): boolean[] {
  let ath = 0, low = 0;
  return closes.map(([, p]) => {
    if (p >= ath) { ath = p; low = p; } else low = Math.min(low, p);
    return p >= (ath + low) / 2;
  });
}

/* ---------- Kompresja zmienności i reżim ryzyka (#248.5, #248.6, #248.9, #249.7) ---------- */

/** Zmienność roczna (%) z `n` dziennych zwrotów, dzień po dniu. */
export function volSeries(closes: Point[], n: number): Point[] {
  const out: Point[] = [];
  let s = 0, s2 = 0;
  const r: number[] = [0];
  for (let i = 1; i < closes.length; i++) {
    r.push(Math.log(closes[i][1] / closes[i - 1][1]));
    s += r[i]; s2 += r[i] * r[i];
    if (i > n) { s -= r[i - n]; s2 -= r[i - n] * r[i - n]; }
    if (i >= n) out.push([closes[i][0], Math.sqrt(Math.max(0, (s2 - (s * s) / n) / (n - 1)) * 365) * 100]);
  }
  return out;
}

/** Kompresja zmienności: zmienność 30 dni / 90 dni. Poniżej 1 = rynek się uspokaja, powyżej = rozkręca. */
export function volCompression(closes: Point[]): Point[] {
  const a = volSeries(closes, 30), b = new Map(volSeries(closes, 90));
  return a.filter(([t]) => (b.get(t) ?? 0) > 0).map(([t, v]) => [t, v / b.get(t)!] as Point);
}

export type RegimeLevel = 'niski' | 'średni' | 'wysoki';
export const REGIME_LEVELS: RegimeLevel[] = ['niski', 'średni', 'wysoki'];
export const REGIME_COLORS: Record<RegimeLevel, string> = { niski: '#22c55e', średni: '#eab308', wysoki: '#ef4444' };
export const regimeLevel = (s: number): RegimeLevel => (s < 1 / 3 ? 'niski' : s < 0.6 ? 'średni' : 'wysoki');

/**
 * Reżim ryzyka 0–1: 50% ryzyko ceny, 35% luka do ceny realizowanej (0,8× = 0, 3,5× = 1, skala log),
 * 15% kompresja zmienności (0,6 = 0, 1,4 = 1). Dni bez któregoś składnika pomijamy, żeby historia była jednorodna.
 */
export function regimeSeries(risk: Point[], closes: Point[], realized: Point[], comp: Point[] = volCompression(closes)): Point[] {
  const out: Point[] = [];
  if (!realized.length || !comp.length) return out;
  const cm = new Map(comp.map(([t, v]) => [Math.floor(t / DAY), v]));
  const pm = new Map(closes.map(([t, v]) => [Math.floor(t / DAY), v]));
  const a = Math.log(0.8), b = Math.log(3.5);
  const lastR = realized[realized.length - 1][0];
  for (const [t, r] of risk) {
    const d = Math.floor(t / DAY), c = cm.get(d), p = pm.get(d), rp = t - lastR > 10 * DAY ? null : valueAt(realized, t);
    if (c == null || p == null || !rp) continue;
    out.push([t, 0.5 * clamp01(r) + 0.35 * clamp01((Math.log(p / rp) - a) / (b - a)) + 0.15 * clamp01((c - 0.6) / 0.8)]);
  }
  return out;
}

export interface RegimeOdds { level: RegimeLevel; share: number; n: number; up90: number | null; up365: number | null; med365: number | null }

/** Co BTC robił po każdym reżimie: próbka co 7 dni, odsetek wzrostów po 90 i 365 dniach oraz mediana po roku. */
export function regimeOdds(reg: Point[], closes: Point[]): RegimeOdds[] {
  const end = closes.length ? closes[closes.length - 1][0] : 0;
  const w: Point[] = [];
  let next = -Infinity;
  for (const p of reg) if (p[0] >= next) { w.push(p); next = p[0] + 6.5 * DAY; }
  return REGIME_LEVELS.map((level) => {
    const in_ = w.filter(([, s]) => regimeLevel(s) === level);
    const ret = (d: number): number[] => in_.filter(([t]) => t + d * DAY <= end).map(([t]) => (valueAt(closes, t + d * DAY)! / valueAt(closes, t)! - 1) * 100);
    const r90 = ret(90), r365 = ret(365);
    const up = (a: number[]): number | null => (a.length >= 10 ? (a.filter((x) => x > 0).length / a.length) * 100 : null);
    return { level, share: w.length ? (in_.length / w.length) * 100 : 0, n: in_.length, up90: up(r90), up365: up(r365), med365: r365.length >= 10 ? median(r365) : null };
  });
}

/* ---------- Cena realizowana: dni pod nią w miesiącach i w bessach (#250.3, #249.5) ---------- */

/** Liczba dni w miesiącu z zamknięciem pod ceną realizowaną. Punkt = pierwszy dzień miesiąca (UTC). */
export function monthlyDaysBelow(closes: Point[], realized: Point[]): Point[] {
  if (!realized.length) return [];
  const m = new Map<number, number>();
  for (const [t, p] of closes) {
    if (t < realized[0][0]) continue;
    const r = valueAt(realized, t);
    if (r == null) continue;
    const d = new Date(t), k = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    m.set(k, (m.get(k) ?? 0) + (p < r ? 1 : 0));
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

export interface BelowBear { year: number; days: number; months: number; deepest: number; current: boolean }

/** Bessy: ile dni i miesięcy pod ceną realizowaną od szczytu cyklu do następnego szczytu i jak głęboko. */
export function belowByBear(closes: Point[], realized: Point[], tops: number[]): BelowBear[] {
  if (!realized.length) return [];
  return tops.map((a, i) => {
    const b = tops[i + 1] ?? Infinity;
    let days = 0, deepest = 0;
    const months = new Set<string>();
    for (const [t, p] of closes) {
      if (t < a || t >= b) continue;
      const r = valueAt(realized, t);
      if (r == null || p >= r) continue;
      days++;
      deepest = Math.min(deepest, (p / r - 1) * 100);
      const d = new Date(t);
      months.add(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    }
    return { year: new Date(a).getUTCFullYear(), days, months: months.size, deepest, current: b === Infinity };
  });
}

/* ---------- ETF: miesiące, rekordowy odpływ i zmiana nastroju (#250.2, #256.8, #257.1) ---------- */

export interface MonthAvgFlow { month: number; name: string; avg: number; count: number }

/** Średnie miesięczne netto przepływów ETF dla każdego miesiąca roku (0=Styczeń, 11=Grudzień). */
export function monthAvgFlows(daily: Point[]): MonthAvgFlow[] {
  const mSums = monthlySums(daily);
  if (!mSums.length) return [];
  const groups: number[][] = Array.from({ length: 12 }, () => []);
  const names = ['Sty', 'Lut', 'Mar', 'Kwi', 'Maj', 'Cze', 'Lip', 'Sie', 'Wrze', 'Paź', 'Lis', 'Gru'];
  for (const [t, v] of mSums) {
    const m = new Date(t).getUTCMonth();
    groups[m].push(v);
  }
  return groups.map((arr, i) => ({
    month: i,
    name: names[i],
    avg: arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0,
    count: arr.length,
  }));
}

/** Sumy miesięczne. Punkt = pierwszy dzień miesiąca (UTC). */
export function monthlySums(daily: Point[]): Point[] {
  const m = new Map<number, number>();
  for (const [t, v] of daily) { const d = new Date(t), k = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); m.set(k, (m.get(k) ?? 0) + v); }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

/** Przepływy BTC przeliczone na USD ceną z dnia przepływu. */
export const flowsUsd = (flow: Point[], closes: Point[]): Point[] =>
  flow.map(([t, v]) => [t, v * (valueAt(closes, t) ?? 0)] as Point);

/** Udział napływów w ruchu ETF z ostatnich `n` dni: 100 = same napływy, 0 = same odpływy, 50 = równowaga. */
export function etfSentiment(flow: Point[], n = 14): Point[] {
  const out: Point[] = [];
  let j = 0;
  for (let i = 0; i < flow.length; i++) {
    while (flow[j][0] <= flow[i][0] - n * DAY) j++;
    let up = 0, all = 0;
    for (let k = j; k <= i; k++) { all += Math.abs(flow[k][1]); if (flow[k][1] > 0) up += flow[k][1]; }
    if (all > 0 && i - j >= 4) out.push([flow[i][0], (up / all) * 100]);
  }
  return out;
}

/* ---------- Fear & Greed ≤ 5: każdy epizod z wynikiem po 90 i 180 dniach (#251.3, #251.5) ---------- */

export interface FearEpisode { t: number; value: number; days: number; r90: number | null; r180: number | null }

/** Epizody odczytów ≤ `lvl` (przerwa do 30 dni = ten sam epizod), liczone od pierwszego dnia epizodu. */
export function fearEpisodes(f: Point[], closes: Point[], lvl = 5): FearEpisode[] {
  const end = closes.length ? closes[closes.length - 1][0] : 0;
  const out: FearEpisode[] = [];
  let prev = -Infinity;
  for (const [t, v] of f) {
    if (v > lvl) continue;
    const l = out[out.length - 1];
    if (l && t - prev <= 30 * DAY) { l.days++; l.value = Math.min(l.value, v); }
    else {
      const p0 = valueAt(closes, t);
      const r = (d: number): number | null => { const x = t + d * DAY <= end ? valueAt(closes, t + d * DAY) : null; return p0 && x ? (x / p0 - 1) * 100 : null; };
      out.push({ t, value: v, days: 1, r90: r(90), r180: r(180) });
    }
    prev = t;
  }
  return out;
}

/* ---------- Najlepsze i najgorsze dni (#252.1) ---------- */

export interface ExtremeDays { all: number; noBest: number; noWorst: number; noBoth: number; worst: Point[]; best: Point[] }

/** Mnożnik kapitału: cały okres, bez N najlepszych sesji, bez N najgorszych i bez obu grup. */
export function extremeDays(closes: Point[], n: number): ExtremeDays | null {
  if (closes.length < n * 4 + 2) return null;
  const r: Point[] = [];
  for (let i = 1; i < closes.length; i++) r.push([closes[i][0], closes[i][1] / closes[i - 1][1]]);
  const s = [...r].sort((a, b) => a[1] - b[1]);
  const worst = s.slice(0, n), best = s.slice(-n).reverse();
  const mul = (a: Point[]): number => a.reduce((x, p) => x * p[1], 1);
  const all = mul(r), b = mul(best), w = mul(worst);
  return { all, noBest: all / b, noWorst: all / w, noBoth: all / b / w, worst, best };
}

/* ---------- Powrót do szczytu i zachwianie równowagi ceny i czasu (#251.1, #251.6) ---------- */

export interface AthEpisode { peak: Point; low: Point; back: number | null; depth: number; years: number }

/** Obsunięcia głębsze niż `min`% i czas do nowego szczytu (null = jeszcze nie wrócił). */
export function athRecoveries(p: Point[], min = 40): AthEpisode[] {
  const out: AthEpisode[] = [];
  if (!p.length) return out;
  let peak = p[0], low = p[0];
  const add = (back: number | null, end: number) => {
    const depth = (low[1] / peak[1] - 1) * 100;
    if (depth <= -min) out.push({ peak, low, back, depth, years: (end - peak[0]) / (365.25 * DAY) });
  };
  for (const x of p) {
    if (x[1] >= peak[1]) { add(x[0], x[0]); peak = x; low = x; } else if (x[1] < low[1]) low = x;
  }
  add(null, p[p.length - 1][0]);
  return out;
}

export interface Overbalance { price: number; time: number; nowDd: number; nowDays: number; maxDd: number; maxDays: number; state: 'oba' | 'cena' | 'czas' | 'brak' }

/**
 * Zachwianie równowagi (overbalance, W. D. Gann): bieżąca korekta porównana z największą wcześniejszą korektą
 * w tej samej fali wzrostowej (od dołka do szczytu z ostatnich 4 lat). Powyżej 1 = głębsza albo dłuższa niż każda
 * poprzednia, czyli trend zmienił charakter.
 */
export function overbalance(p: Point[], years = 4): Overbalance | null {
  if (p.length < 100) return null;
  const now = p[p.length - 1];
  const w = p.filter(([t]) => t >= now[0] - years * 365.25 * DAY);
  let hi = 0;
  w.forEach((x, i) => { if (x[1] >= w[hi][1]) hi = i; });
  let lo = 0;
  for (let i = 0; i <= hi; i++) if (w[i][1] < w[lo][1]) lo = i;
  let peak = w[lo], low = w[lo], maxDd = 0, maxDays = 0;
  for (let i = lo; i <= hi; i++) {
    if (w[i][1] >= peak[1]) {
      const dd = 1 - low[1] / peak[1];
      if (dd >= 0.03) { maxDd = Math.max(maxDd, dd); maxDays = Math.max(maxDays, (w[i][0] - peak[0]) / DAY); }
      peak = w[i]; low = w[i];
    } else if (w[i][1] < low[1]) low = w[i];
  }
  if (!maxDd || !maxDays) return null;
  const nowDd = 1 - Math.min(...w.slice(hi).map((x) => x[1])) / w[hi][1], nowDays = (now[0] - w[hi][0]) / DAY;
  const price = nowDd / maxDd, time = nowDays / maxDays;
  return { price, time, nowDd: nowDd * 100, nowDays: Math.round(nowDays), maxDd: maxDd * 100, maxDays: Math.round(maxDays), state: price > 1 && time > 1 ? 'oba' : price > 1 ? 'cena' : time > 1 ? 'czas' : 'brak' };
}

/* ---------- Wolumen ≥ 3× średniej z 20 tygodni i okno dna 14–21 dni (#256.2, #256.7) ---------- */

export const FLUSH_WINDOW: [number, number] = [14, 21];
export interface VolumeFlush { t: number; ratio: number; days: number; phase: 'przed' | 'okno' | 'po' }

/**
 * Ostatni spadkowy tydzień z wolumenem co najmniej `k`× średniej z 20 poprzednich tygodni i licznik dni od jego
 * zamknięcia. Trwającego tygodnia nie liczymy. `splitAt`: zmiana giełdy, przed nią tła nie bierzemy.
 */
export function volumeFlush(weekly: Array<[number, number, number, number, number, number]>, now: number, k = 3, n = 20, splitAt = 0): VolumeFlush | null {
  const w = weekly.filter((x) => x[0] >= splitAt && x[0] + 7 * DAY <= now);
  for (let i = w.length - 1; i >= n; i--) {
    const avg = w.slice(i - n, i).reduce((a, x) => a + x[5], 0) / n;
    if (!(avg > 0) || w[i][4] >= w[i][1] || w[i][5] < k * avg) continue;
    const end = w[i][0] + 7 * DAY, days = Math.floor((now - end) / DAY);
    return { t: w[i][0], ratio: w[i][5] / avg, days, phase: days < FLUSH_WINDOW[0] ? 'przed' : days <= FLUSH_WINDOW[1] ? 'okno' : 'po' };
  }
  return null;
}

/** Ostatni pełny tydzień wolumenu dziennego (np. wszystkich giełd) do średniej z 20 poprzednich tygodni. */
export function weekVolumeRatio(daily: Point[], n = 20): { ratio: number; last: number } | null {
  if (daily.length < 7 * (n + 1)) return null;
  const sum = (a: number, b?: number): number => daily.slice(a, b).reduce((s, p) => s + p[1], 0);
  const last = sum(-7), avg = sum(-7 * (n + 1), -7) / n;
  return avg > 0 ? { ratio: last / avg, last } : null;
}

/* ---------- S&P 500 względem 200-tygodniowej średniej (#256.1, #256.3, #256.7) ---------- */

/** Odległość od średniej z 1000 sesji (ok. 200 tygodni), w %. */
export function dist200w(p: Point[]): Point[] {
  const s = smaSeries(p, 1000);
  return s.map(([t, v], i) => [t, (p[i + 999][1] / v - 1) * 100] as Point);
}

/* ---------- Kontrakty SOFR: oczekiwana ścieżka stóp (#248.2, #248.8, #249.2, #256.6) ---------- */

export interface CurvePoint { label: string; t: number; rate: number }
export interface SofrShape { peak: CurvePoint; low: CurvePoint; inverted: Array<[string, string]>; shape: string; text: string }

/** Kształt krzywej terminowej: gdzie szczyt i dołek, które sąsiednie kwartały są odwrócone (dalszy niżej o ≥ 2 pb). */
export function sofrShape(c: CurvePoint[]): SofrShape | null {
  if (c.length < 3) return null;
  let hi = 0, lo = 0;
  c.forEach((x, i) => { if (x.rate > c[hi].rate) hi = i; if (x.rate < c[lo].rate) lo = i; });
  const inverted: Array<[string, string]> = [];
  for (let i = 1; i < c.length; i++) if (c[i].rate <= c[i - 1].rate - 0.02) inverted.push([c[i - 1].label, c[i].label]);
  const n = c.length - 1, first = c[0].rate, end = c[n].rate;
  const span = c[hi].rate - c[lo].rate;
  const [shape, text] = span < 0.1 ? ['płaska', 'Rynek nie wycenia większych zmian stóp.']
    : hi > 0 && hi < n && c[hi].rate - Math.max(first, end) >= 0.05 ? ['garb („frown”)', `Rynek widzi najpierw wyższe stopy, a po ${c[hi].label} obniżki: typowy obraz tuż przed zwrotem Fed.`]
    : lo > 0 && lo < n && Math.min(first, end) - c[lo].rate >= 0.05 ? ['niecka', `Rynek wycenia cięcia do ${c[lo].label}, a potem znów wyższe stopy.`]
    : end < first ? ['opadająca', 'Rynek wycenia obniżki stóp.'] : ['rosnąca', 'Rynek wycenia podwyżki albo dłużej wysokie stopy.'];
  return { peak: c[hi], low: c[lo], inverted, shape, text };
}

/* ---------- Mapa cieplna stresu i lepkość rynku pieniężnego (#258.2, #258.4) ---------- */

type Get = (id: string) => Point[] | undefined;

export interface HeatRow { id: string; name: string; cells: Array<number | null> }

/** Oceny 0–1 wskaźników stresu na koniec każdego z ostatnich `months` miesięcy (percentyl z danych znanych do tego dnia). */
export function stressHeat(get: Get, months = 12, now = Date.now()): { ends: number[]; rows: HeatRow[] } {
  const d = new Date(now);
  const ends = Array.from({ length: months }, (_, i) => (i === months - 1 ? now : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (months - 2 - i), 1) - 1));
  const rows = STRESS.map((s) => {
    const pts = derived(s.id, get) ?? [];
    return { id: s.id, name: s.name, cells: ends.map((e) => stressScore(s, pts.filter(([t]) => t <= e))) };
  }).filter((r) => r.cells.some((c) => c != null));
  return { ends, rows };
}

export interface ViscosityPart { name: string; value: number; score: number }

/** Różnica serii w tych samych dniach, w punktach bazowych. */
function spreadBp(a: Point[] = [], b: Point[] = []): Point[] {
  return a.map(([t, v]) => { const x = valueAt(b, t); return x == null ? null : ([t, (v - x) * 100] as Point); }).filter((p): p is Point => p != null);
}

/**
 * Lepkość rynku pieniężnego 0–1 (własny, jawny odpowiednik indeksu z Eurodollar University): jak ciężko płynie gotówka
 * między bankami. Średnia percentyli z 3 lat: SOFR ponad stopą od rezerw, najdroższe repo ponad typowym
 * i krótki dług banków ponad bonem 3M.
 */
export function viscosity(get: Get, now = Date.now()): { score: number; parts: ViscosityPart[] } | null {
  const defs: Array<[string, Point[]]> = [
    ['SOFR minus stopa od rezerw (IORB)', spreadBp(get('SOFR'), get('IORB'))],
    ['Najdroższe 1% repo minus SOFR', spreadBp(get('SOFR99'), get('SOFR'))],
    ['Krótki dług banków 3M minus bon 3M', spreadBp(get('DCPF3M'), get('DGS3MO'))],
  ];
  const parts: ViscosityPart[] = [];
  for (const [name, s] of defs) {
    const w = s.filter(([t]) => t >= now - 3 * 365 * DAY);
    if (w.length < 60) continue;
    // średnia z 5 sesji, bo koniec miesiąca i kwartału zawsze daje jednodniowy skok repo
    const m = smaSeries(w, 5), score = percentileLast(m);
    if (score != null) parts.push({ name, value: m[m.length - 1][1], score });
  }
  return parts.length >= 2 ? { score: parts.reduce((a, p) => a + p.score, 0) / parts.length, parts } : null;
}

/* ---------- Pakiety #262 i #263: dług AI, napięcie surowcowe, bon a stablecoin, klucze publiczne ---------- */

/** Percentyl każdego punktu liczony tylko z przeszłości (0–100), od `min` obserwacji. */
export function pastPercentile(p: Point[], min = 20): Point[] {
  const out: Point[] = [];
  for (let i = min; i < p.length; i++) {
    let below = 0;
    for (let k = 0; k < i; k++) if (p[k][1] < p[i][1]) below++;
    out.push([p[i][0], (below / i) * 100]);
  }
  return out;
}

/**
 * Indeks presji długu AI 0–100 (#262.1): średnia percentyli (1) inwestycji w sprzęt IT do PKB
 * i (2) nowych obligacji firm netto do PKB (średnia 4 kwartałów, stopa roczna, mln USD).
 */
export function aiDebtIndex(it: Point[], bonds: Point[], gdp: Point[]): { idx: Point[]; itShare: number; bondShare: number; at: number } | null {
  const g = new Map(gdp);
  const a = it.filter(([t]) => g.has(t)).map(([t, v]) => [t, (v / g.get(t)!) * 100] as Point);
  const b = bonds.slice(3).map(([t], i) => [t, bonds.slice(i, i + 4).reduce((s, x) => s + x[1], 0) / 4 / 1000] as Point)
    .filter(([t]) => g.has(t)).map(([t, v]) => [t, (v / g.get(t)!) * 100] as Point);
  const pb = new Map(pastPercentile(b));
  const idx = pastPercentile(a).filter(([t]) => pb.has(t)).map(([t, v]) => [t, (v + pb.get(t)!) / 2] as Point);
  if (!idx.length) return null;
  const t = idx[idx.length - 1][0];
  return { idx, itShare: a.find((x) => x[0] === t)![1], bondShare: b.find((x) => x[0] === t)![1], at: t };
}

/** Napięcie surowcowo-handlowe 0–100 (#262.2): percentyl zmiany r/r koszyka metali i percentyl niepewności handlowej. */
export function mineralTension(metals: Point[][], trade: Point[]): { score: number; metals: number; metalsYoy: number; trade: number; at: number } | null {
  const yo = metals.filter((m) => m.length > 32).map((m) => new Map(m.slice(12).map(([t, v], i) => [t, (v / m[i][1] - 1) * 100] as Point)));
  if (yo.length < 2 || trade.length < 21) return null;
  const basket = [...yo[0].keys()].filter((t) => yo.every((y) => y.has(t))).map((t) => [t, yo.reduce((s, y) => s + y.get(t)!, 0) / yo.length] as Point);
  const m = pastPercentile(basket).at(-1), e = pastPercentile(trade).at(-1);
  if (!m || !e) return null;
  return { score: (m[1] + e[1]) / 2, metals: m[1], metalsYoy: basket.at(-1)![1], trade: e[1], at: Math.min(m[0], e[0]) };
}

/** Bon skarbowy a stablecoin (#263.1): odsetki po roku i jaką roczną szansę utraty całości pokrywa premia. */
export function billVsStable(amount: number, bill: number, stable: number): { bill: number; stable: number; premium: number; breakEven: number } {
  // oczekiwany wynik równy, gdy (1 − p)(1 + s) = 1 + b
  const breakEven = Math.max(0, 1 - (1 + bill / 100) / (1 + stable / 100)) * 100;
  return { bill: (amount * bill) / 100, stable: (amount * stable) / 100, premium: stable - bill, breakEven };
}
