/**
 * Wskaźniki z sugestii zaakceptowanych na przełomie 2026/2027 (#319, #325–#340). Same obliczenia, bez DOM i sieci.
 * Zasada jak wszędzie: brak danych = null albo pusta lista, nigdy zmyślona liczba.
 */
import { median } from './signals2612';
import { pctOver, ratioSeries, valueAt, type Point } from './stats';

const DAY = 86_400_000;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const last = (p: Point[]): Point | null => (p.length ? p[p.length - 1] : null);
const ym = (t: number): [number, number] => { const d = new Date(t); return [d.getUTCFullYear(), d.getUTCMonth()]; };

// ------------------------------------------------ odchylenia standardowe proporcji

/** Ile odchyleń standardowych ostatnie wartości są od średniej z `win` ostatnich notowań (łącznie z bieżącym). */
export function zSeries(p: Point[], win = 250): Point[] {
  const out: Point[] = [];
  let s = 0, q = 0;
  for (let i = 0; i < p.length; i++) {
    s += p[i][1]; q += p[i][1] ** 2;
    if (i >= win) { s -= p[i - win][1]; q -= p[i - win][1] ** 2; }
    if (i < win - 1) continue;
    const m = s / win, sd = Math.sqrt(Math.max(0, q / win - m * m));
    if (sd > m * 1e-9) out.push([p[i][0], (p[i][1] - m) / sd]);
  }
  return out;
}

/** Średnia krocząca i pasy ±1σ, ±2σ liczone w logarytmach (proporcje cen rosną wielokrotnie, więc zwykłe σ by kłamało). */
export function logBands(p: Point[], win: number): { mid: Point[]; lo1: Point[]; hi1: Point[]; lo2: Point[]; hi2: Point[]; z: number } | null {
  if (p.length < win + 1) return null;
  const o = { mid: [] as Point[], lo1: [] as Point[], hi1: [] as Point[], lo2: [] as Point[], hi2: [] as Point[], z: 0 };
  for (let i = win - 1; i < p.length; i++) {
    const x = p.slice(i - win + 1, i + 1).map((v) => Math.log(v[1]));
    const m = x.reduce((a, b) => a + b, 0) / win, sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / win), t = p[i][0];
    o.mid.push([t, Math.exp(m)]);
    o.lo1.push([t, Math.exp(m - sd)]); o.hi1.push([t, Math.exp(m + sd)]);
    o.lo2.push([t, Math.exp(m - 2 * sd)]); o.hi2.push([t, Math.exp(m + 2 * sd)]);
    o.z = sd > 1e-9 ? (x[win - 1] - m) / sd : 0;
  }
  return o;
}

// ------------------------------------------------ kredyt: banki i kredyt prywatny (#326.3, #340)

export const LOAN_SECTORS: Array<[string, string]> = [
  ['DRTSCILM', 'Duże i średnie firmy'], ['DRTSCIS', 'Małe firmy'], ['DRTSCLCC', 'Karty kredytowe'], ['STDSAUTO', 'Kredyty na auta'],
];
export interface Breadth { rows: Array<{ id: string; name: string; now: number; prev: number | null; at: number }>; tight: number }
/** W ilu sektorach więcej banków zaostrza kredyt, niż go łagodzi (ankieta SLOOS, raz na kwartał). Próg 5 pp, żeby pominąć szum. */
export function loanBreadth(get: (id: string) => Point[] | undefined, min = 5): Breadth | null {
  const rows = LOAN_SECTORS.flatMap(([id, name]) => {
    const p = get(id) ?? [], l = last(p);
    return l ? [{ id, name, now: l[1], prev: p.length > 1 ? p[p.length - 2][1] : null, at: l[0] }] : [];
  });
  return rows.length ? { rows, tight: rows.filter((r) => r.now >= min).length } : null;
}

export interface CreditPart { id: string; name: string; z: number; ch3m: number | null; ratio: Point[]; score: number }
/** Napięcie 0–1 z odchylenia w dół: 0σ i wyżej = 0, −3σ = 1. */
export const strainScore = (z: number): number => clamp01(-z / 3);
/** Siła pożyczek lewarowanych, spółek BDC i banków względem szerokiego punktu odniesienia. */
export function creditStrain(pairs: Array<{ id: string; name: string; a: Point[]; b: Point[] }>): { parts: CreditPart[]; score: number } | null {
  const parts = pairs.flatMap((p) => {
    const ratio = ratioSeries(p.a, p.b), z = last(zSeries(ratio, 250));
    return z ? [{ id: p.id, name: p.name, z: z[1], ch3m: pctOver(ratio, 91), ratio, score: strainScore(z[1]) }] : [];
  });
  return parts.length ? { parts, score: parts.reduce((a, x) => a + x.score, 0) / parts.length } : null;
}

// ------------------------------------------------ gospodarstwa domowe (#326.2, #327.2, #334.6)

/** Zmiana w punktach wobec odczytu sprzed roku (dla serii, które same są procentami). */
export function yoyDiff(p: Point[]): Point[] {
  return p.flatMap(([t, v]) => { const d = new Date(t), a = p.find(([x]) => x === Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate())); return a ? [[t, v - a[1]] as Point] : []; });
}

/** Wzrost realny IV kw. do IV kw. według roku kadencji (1 = po wyborach … 3 = przedwyborczy, 4 = wyborczy). Tylko pełne lata. */
export function growthByTerm(q: Point[]): { year: number; term: number; g: number }[] {
  const q4 = new Map(q.filter(([t]) => ym(t)[1] === 9).map(([t, v]) => [ym(t)[0], v]));
  return [...q4].flatMap(([y, v]) => { const a = q4.get(y - 1); return a ? [{ year: y, term: (((y - 1) % 4) + 4) % 4 + 1, g: (v / a - 1) * 100 }] : []; });
}

// ------------------------------------------------ realna stopa Fed (#334.2)

/** Realna stopa Fed (środek przedziału − bazowa PCE r/r) i realna neutralna (neutralna FOMC − cel 2%). */
export function realRateGap(fedMid: number | null, corePceYoy: number | null, neutral: number | null): { real: number; neutral: number; gap: number } | null {
  if (fedMid == null || corePceYoy == null || neutral == null) return null;
  const real = fedMid - corePceYoy, n = neutral - 2;
  return { real, neutral: n, gap: real - n };
}

// ------------------------------------------------ po każdej podwyżce (#329.1, #331.7, #335.6)

export interface HikePath { t: number; from: number; to: number; pts: Point[]; term: number; month: number; unsure: boolean | null; steep: number | null }
/**
 * Ścieżka BTC po KAŻDEJ podwyżce stóp. FRED zapisuje nową stopę od dnia po decyzji, więc dzień 0 to zamknięcie dnia poprzedniego,
 * czyli dnia decyzji. `unsure`: niepewność polityki monetarnej wyższa niż mediana z wcześniejszych miesięcy.
 * `steep`: zmiana krzywej 10Y−2Y w 30 dniach przed decyzją.
 */
export function hikePaths(rate: Point[], closes: Point[], epu: Point[] = [], curve: Point[] = [], days = 90): HikePath[] {
  const out: HikePath[] = [];
  for (let i = 1; i < rate.length; i++) {
    if (rate[i][1] - rate[i - 1][1] < 0.05) continue;
    const t = rate[i][0] - DAY, i0 = closes.findIndex((p) => p[0] >= t - DAY / 2);
    if (i0 < 0 || closes[i0][0] - t > 2 * DAY) continue;
    const base = closes[i0][1], pts: Point[] = [];
    for (let k = i0; k < closes.length; k++) { const d = Math.round((closes[k][0] - closes[i0][0]) / DAY); if (d > days) break; pts.push([d, closes[k][1] / base]); }
    const [y, m] = ym(t), known = epu.filter((p) => p[0] < Date.UTC(y, m - 1, 1)), e = last(known), md = median(known.map((p) => p[1]));
    const c1 = valueAt(curve, t), c0 = valueAt(curve, t - 30 * DAY);
    out.push({ t, from: rate[i - 1][1], to: rate[i][1], pts, term: (((y - 1) % 4) + 4) % 4 + 1, month: m, unsure: e && md != null && known.length >= 24 ? e[1] > md : null, steep: c1 == null || c0 == null ? null : c1 - c0 });
  }
  return out;
}
/** Mediana ścieżek dzień po dniu; dzień liczy się od `min` ścieżek. */
export function medianPath(paths: Point[][], days = 90, min = 3): Point[] {
  const maps = paths.map((p) => new Map(p)), out: Point[] = [];
  for (let d = 0; d <= days; d++) { const v = maps.map((m) => m.get(d)).filter((x): x is number => x != null); if (v.length >= min) out.push([d, median(v)!]); }
  return out;
}

// ------------------------------------------------ podatki (#319.1, #335.5)

export interface TaxRow { year: number; price: number; share: number; dec: number | null; jan: number | null; term: number }
/**
 * Presja podatkowa: jaka część dni od stycznia do listopada miała cenę wyższą niż 1 grudnia, czyli ilu tegorocznych
 * kupujących jest na stracie. Grudzień i styczeń tylko wtedy, gdy miesiąc się skończył.
 */
export function taxPressure(closes: Point[], now = Date.now()): TaxRow[] {
  const at = (t: number): number | null => { const v = valueAt(closes, t); const p = closes.find((x) => x[0] >= t - 2 * DAY && x[0] <= t); return p ? v : null; };
  const out: TaxRow[] = [];
  if (!closes.length) return out;
  for (let y = ym(closes[0][0])[0]; y <= ym(now)[0]; y++) {
    const d1 = Date.UTC(y, 11, 1);
    if (d1 > now) break;
    const price = at(d1), ytd = closes.filter(([t]) => t >= Date.UTC(y, 0, 1) && t < d1);
    if (price == null || ytd.length < 300) continue;
    const d31 = now >= Date.UTC(y + 1, 0, 1) ? at(Date.UTC(y, 11, 31)) : null, j31 = now >= Date.UTC(y + 1, 1, 1) ? at(Date.UTC(y + 1, 0, 31)) : null;
    out.push({ year: y, price, share: (ytd.filter((p) => p[1] > price).length / ytd.length) * 100, dec: d31 ? (d31 / price - 1) * 100 : null, jan: d31 && j31 ? (j31 / d31 - 1) * 100 : null, term: (((y - 1) % 4) + 4) % 4 + 1 });
  }
  return out;
}

/** Kwartalne zaliczki podatkowe w USA: 15 I, 15 IV, 15 VI, 15 IX, a w weekend następny poniedziałek (reguła IRS, bez świąt). */
export function usTaxDates(from: number, n = 4): number[] {
  const out: number[] = [];
  for (let y = ym(from)[0]; out.length < n; y++) for (const m of [0, 3, 5, 8]) {
    const w = new Date(Date.UTC(y, m, 15)).getUTCDay(), t = Date.UTC(y, m, 15 + (w === 6 ? 2 : w === 0 ? 1 : 0));
    if (t >= from - DAY && out.length < n) out.push(t);
  }
  return out;
}
/** Zmiana BTC w 14 dni przed i 14 dni po każdym z ostatnich `n` terminów z danego miesiąca (mediany). */
export function aroundDates(closes: Point[], dates: number[], d = 14): { before: number | null; after: number | null; n: number } {
  const b: number[] = [], a: number[] = [], end = last(closes)?.[0] ?? 0;
  for (const t of dates) {
    const p0 = valueAt(closes, t - d * DAY), p = valueAt(closes, t), p1 = t + d * DAY <= end ? valueAt(closes, t + d * DAY) : null;
    if (!p0 || !p || !p1) continue;
    b.push((p / p0 - 1) * 100); a.push((p1 / p - 1) * 100);
  }
  return { before: median(b), after: median(a), n: b.length };
}

// ------------------------------------------------ utracona dekada (#325.1, #325.6)

/** Ceny po odjęciu inflacji, w dzisiejszych pieniądzach. */
export function realSeries(p: Point[], cpi: Point[]): Point[] {
  const now = last(cpi)?.[1];
  return now ? p.flatMap(([t, v]) => { const c = valueAt(cpi, t); return c ? [[t, (v * now) / c] as Point] : []; }) : [];
}
export interface FlatYears { years: number; since: number; priceThen: number; peakT: number; offPeak: number }
/** Od ilu lat cena (realna) stoi w miejscu: pierwszy dzień, w którym była już tak wysoka jak dziś. */
export function flatYears(real: Point[]): FlatYears | null {
  const l = last(real);
  if (!l || real.length < 400) return null;
  const f = real.find((p) => p[1] >= l[1])!, pk = real.reduce((a, p) => (p[1] > a[1] ? p : a), real[0]);
  return { years: (l[0] - f[0]) / (365.25 * DAY), since: f[0], priceThen: f[1], peakT: pk[0], offPeak: (l[1] / pk[1] - 1) * 100 };
}
/** Zmiana realna po `n` latach od dnia `t0` (null, gdy tyle jeszcze nie minęło). */
export function afterYears(real: Point[], t0: number, n: number): number | null {
  const a = valueAt(real, t0), t = t0 + n * 365.25 * DAY, l = last(real);
  const b = l && l[0] >= t ? valueAt(real, t) : null;
  return a && b ? (b / a - 1) * 100 : null;
}

// ------------------------------------------------ ETF (#319.3, #325.7, #333.2, #335.3, #339)

/** Średni przepływ w każdym miesiącu kalendarzowym, tylko z pełnych miesięcy. `daily`: dzienne przepływy. */
export function monthAverages(daily: Point[], now = Date.now()): Array<{ m: number; avg: number; n: number }> {
  if (!daily.length) return [];
  const sums = new Map<string, number>(), [fy, fm] = ym(daily[0][0]), [ny, nm] = ym(now), firstFull = new Date(daily[0][0]).getUTCDate() <= 4;
  for (const [t, v] of daily) { const [y, m] = ym(t); if ((y === ny && m === nm) || (!firstFull && y === fy && m === fm)) continue; sums.set(`${y}-${m}`, (sums.get(`${y}-${m}`) ?? 0) + v); }
  return Array.from({ length: 12 }, (_, m) => { const v = [...sums].filter(([k]) => +k.split('-')[1] === m).map((x) => x[1]); return { m, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, n: v.length }; }).filter((x) => x.n);
}
export function yearSums(daily: Point[]): Array<{ y: number; sum: number }> {
  const s = new Map<number, number>();
  for (const [t, v] of daily) s.set(ym(t)[0], (s.get(ym(t)[0]) ?? 0) + v);
  return [...s].map(([y, sum]) => ({ y, sum }));
}
export interface HolidayRow { year: number; pre2: number | null; gap: number | null; gapDays: number; stable: number | null; done: boolean }
/** Święta rok po roku: dwie ostatnie sesje przed 25 XII oraz okno 27 XII – 5 I razem ze zmianą podaży stablecoinów (mld USD). */
export function holidayRows(daily: Point[], stables: Point[], now = Date.now()): HolidayRow[] {
  if (!daily.length) return [];
  const out: HolidayRow[] = [];
  for (let y = ym(daily[0][0])[0]; y <= ym(now)[0]; y++) {
    const pre = daily.filter(([t]) => t >= Date.UTC(y, 11, 15) && t < Date.UTC(y, 11, 25)).slice(-2);
    const a = Date.UTC(y, 11, 27), b = Date.UTC(y + 1, 0, 6), win = daily.filter(([t]) => t >= a && t < b);
    if (!pre.length && !win.length) continue;
    const done = now >= b, s0 = valueAt(stables, a), s1 = valueAt(stables, Math.min(now, b - DAY));
    out.push({ year: y, pre2: pre.length === 2 && now >= Date.UTC(y, 11, 25) ? pre[0][1] + pre[1][1] : null, gap: win.length ? win.reduce((x, p) => x + p[1], 0) : null, gapDays: win.length, stable: s0 != null && s1 != null && now > a + DAY ? s1 - s0 : null, done });
  }
  return out;
}
/** Próg dużego odpływu: 5% najgorszych okien 5 sesji w całej historii. Skaluje się z rynkiem, w przeciwieństwie do stałej liczby BTC. */
export function outflowAlarm(daily: Point[], n = 5): { now: number; limit: number; hit: boolean; last: number | null } | null {
  if (daily.length < 100) return null;
  const s: Point[] = [];
  for (let i = n - 1; i < daily.length; i++) s.push([daily[i][0], daily.slice(i - n + 1, i + 1).reduce((a, p) => a + p[1], 0)]);
  const limit = [...s].map((p) => p[1]).sort((a, b) => a - b)[Math.floor(s.length * 0.05)], now = s[s.length - 1][1];
  return { now, limit, hit: now <= limit && now < 0, last: [...s].reverse().find((p) => p[1] <= limit && p[1] < 0)?.[0] ?? null };
}

// ------------------------------------------------ kopacze (#333.1, #339)

export interface DiffState { now: number; lastCh: number; lastAt: number; yoy: number | null; drops: Point[] }
/** Trudność wydobycia: ostatnia korekta, zmiana roczna i korekty w dół o co najmniej 5%. Punkty = kolejne korekty. */
export function difficultyState(d: Point[], drop = -5): DiffState | null {
  if (d.length < 3) return null;
  const ch = d.slice(1).map(([t, v], i) => [t, (v / d[i][1] - 1) * 100] as Point), l = ch[ch.length - 1];
  return { now: d[d.length - 1][1], lastCh: l[1], lastAt: l[0], yoy: d[0][0] <= d[d.length - 1][0] - 360 * DAY ? pctOver(d, 365) : null, drops: ch.filter((p) => p[1] <= drop) };
}

// ------------------------------------------------ alty (#329.4, #331.2, #332.1)

/** Linia zwyżek i zniżek: codziennie liczba monet w górę minus liczba w dół, dodawane do siebie. Start = 0. */
export function advanceDecline(coins: Point[][], span = 365, minCoins = 10): Point[] {
  const dayOf = (t: number): number => Math.floor(t / DAY), maps = coins.map((c) => new Map(c.map(([t, v]) => [dayOf(t), v]))), days = new Set<number>();
  for (const m of maps) for (const k of m.keys()) days.add(k);
  const out: Point[] = [];
  let sum = 0;
  for (const d of [...days].sort((a, b) => a - b).slice(-span)) {
    let n = 0, net = 0;
    for (const m of maps) { const a = m.get(d - 1), b = m.get(d); if (!a || !b) continue; n++; net += Math.sign(b - a); }
    if (n >= minCoins) out.push([d * DAY, (sum += net)]);
  }
  return out;
}

// ------------------------------------------------ kapitulacja z apatii (#329.3)

export interface Apathy { items: Array<{ label: string; ok: boolean | null; value: string }>; met: number; known: number }
/** Ciche dno: nikt nie patrzy, nikt nie handluje, ale też nikt nie panikuje. Brak danych = null, nie liczy się. */
export function apathyGauge(i: { social: number | null; fng: number | null; volPct: number | null }): Apathy {
  const f = (v: number | null, d: number): string => (v == null ? '—' : v.toFixed(d).replace('.', ','));
  const items = [
    { label: 'Ryzyko społeczne poniżej 0,10', ok: i.social == null ? null : i.social < 0.1, value: f(i.social, 2) },
    { label: 'Obrót w dolnych 20% roku', ok: i.volPct == null ? null : i.volPct <= 20, value: i.volPct == null ? '—' : f(i.volPct, 0) + '%' },
    { label: 'Strach i chciwość 25–55, bez paniki', ok: i.fng == null ? null : i.fng >= 25 && i.fng <= 55, value: f(i.fng, 0) },
  ];
  return { items, met: items.filter((x) => x.ok).length, known: items.filter((x) => x.ok != null).length };
}
/** Miejsce średniego obrotu z 7 dni wśród takich średnich z roku (0–100, nisko = cisza). */
export function volumeRank(vol: Point[], win = 7, span = 365): number | null {
  if (vol.length < 120) return null;
  const a: number[] = [];
  for (let i = Math.max(win - 1, vol.length - span); i < vol.length; i++) a.push(vol.slice(i - win + 1, i + 1).reduce((s, p) => s + p[1], 0) / win);
  const l = a[a.length - 1];
  return (a.filter((x) => x < l).length / Math.max(1, a.length - 1)) * 100;
}

// ------------------------------------------------ spot czy dźwignia (#333.5, #334.3, #334.4)

/** Świeca z obrotem w USD: [czas, obrót, obrót kupujących po cenie rynkowej]. */
export type FlowBar = [number, number, number];
/** Udział kontraktów w całym obrocie (spot + kontrakty), %, średnia `n` dni. */
export function perpShare(spot: FlowBar[], perp: FlowBar[], n = 7): Point[] {
  const m = new Map(spot.map((x) => [x[0], x[1]])), d = perp.filter((x) => (m.get(x[0]) ?? 0) > 0).map((x) => [x[0], x[1], m.get(x[0])!]), out: Point[] = [];
  for (let i = n - 1; i < d.length; i++) { const w = d.slice(i - n + 1, i + 1), p = w.reduce((a, x) => a + x[1], 0), s = w.reduce((a, x) => a + x[2], 0); out.push([d[i][0], (p / (p + s)) * 100]); }
  return out;
}
/** CVD: skumulowana różnica między zakupami i sprzedażą po cenie rynkowej, mld USD od początku serii. */
export function cvd(b: FlowBar[]): Point[] { let s = 0; return b.map(([t, v, buy]) => [t, (s += (2 * buy - v) / 1e9)]); }
export interface Depth { pct: number; bid: number; ask: number; imb: number }
/** Zlecenia czekające w arkuszu w paśmie ±`pct`% od ceny (mln USD). Gdy arkusz sięga bliżej, pasmo się zawęża. */
export function bookDepth(bids: Array<[number, number]>, asks: Array<[number, number]>, pct = 2): Depth | null {
  if (!bids.length || !asks.length) return null;
  const mid = (bids[0][0] + asks[0][0]) / 2;
  const reach = Math.min((1 - bids[bids.length - 1][0] / mid) * 100, (asks[asks.length - 1][0] / mid - 1) * 100), p = Math.min(pct, reach);
  const sum = (a: Array<[number, number]>): number => a.filter(([x]) => Math.abs(x / mid - 1) * 100 <= p + 1e-9).reduce((s, [x, q]) => s + x * q, 0) / 1e6;
  const bid = sum(bids), ask = sum(asks);
  return p > 0 && bid + ask > 0 ? { pct: p, bid, ask, imb: ((bid - ask) / (bid + ask)) * 100 } : null;
}

// ------------------------------------------------ CFTC (#330.3)

export interface CotRow { t: number; oi: number; am: number; lev: number }
/** Kontrakty CME na BTC (5 BTC każdy): netto zarządzający aktywami i fundusze lewarowane, w BTC. */
export function parseCot(j: unknown): CotRow[] {
  const n = (x: unknown): number => Number(x);
  return (Array.isArray(j) ? (j as Array<Record<string, unknown>>) : []).map((r) => ({
    t: Date.parse(String(r.report_date_as_yyyy_mm_dd).slice(0, 10) + 'T00:00:00Z'), oi: n(r.open_interest_all) * 5,
    am: (n(r.asset_mgr_positions_long) - n(r.asset_mgr_positions_short)) * 5, lev: (n(r.lev_money_positions_long) - n(r.lev_money_positions_short)) * 5,
  })).filter((r) => [r.t, r.oi, r.am, r.lev].every(Number.isFinite)).sort((a, b) => a.t - b.t);
}

// ------------------------------------------------ lato (#335.4)

export interface SummerRow { year: number; vol: number; volRest: number; turn: number; done: boolean }
/** Lato (VI–VIII) na tle reszty roku: zmienność dzienna i obrót (reszta roku = 100%). `bars`: [czas, zamknięcie, obrót USD]. */
export function summerRows(bars: Array<[number, number, number]>, now = Date.now()): SummerRow[] {
  const by = new Map<number, { s: number[]; r: number[]; vs: number[]; vr: number[] }>();
  for (let i = 1; i < bars.length; i++) {
    const [y, m] = ym(bars[i][0]), e = by.get(y) ?? { s: [], r: [], vs: [], vr: [] }, x = Math.log(bars[i][1] / bars[i - 1][1]);
    if (!Number.isFinite(x)) continue;
    if (m >= 5 && m <= 7) { e.s.push(x); e.vs.push(bars[i][2]); } else { e.r.push(x); e.vr.push(bars[i][2]); }
    by.set(y, e);
  }
  const sd = (a: number[]): number => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) * Math.sqrt(365) * 100; };
  const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
  return [...by].filter(([, e]) => e.s.length >= 88 && e.r.length >= 90).map(([year, e]) => ({ year, vol: sd(e.s), volRest: sd(e.r), turn: (avg(e.vs) / avg(e.vr)) * 100, done: now >= Date.UTC(year + 1, 0, 1) }));
}
