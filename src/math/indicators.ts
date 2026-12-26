/**
 * Biblioteka wskaźników Chart Lab. Własne implementacje publicznie znanych metod
 * (bez kopiowania zamkniętego kodu autorów). Każdy wskaźnik ma parametry edytowalne w ustawieniach.
 */

export interface IBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Vals = (number | null)[];

export interface IndLine {
  hidden?: boolean;
  name: string;
  color: string;
  vals: Vals;
  dash?: number[];
  width?: number;
}

export interface IndBand {
  upper: Vals;
  lower: Vals;
  color: string;
}

export interface IndBox {
  i0: number;
  i1: number;
  top: number;
  bot: number;
  color: string;
}

export interface IndOut {
  lines: IndLine[];
  bands?: IndBand[];
  boxes?: IndBox[];
  hist?: { vals: Vals; up: string; down: string };
  hlines?: Array<{ y: number; color: string }>;
  /** stały zakres panelu (oscylatory) */
  range?: [number, number];
  /** segmenty poziome (wsparcia/opory) */
  segs?: Array<{ i0: number; i1: number; y: number; color: string }>;
  /** kolor tła kolumny świecy */
  bg?: (string | null)[];
  /** nadpisany kolor świecy */
  barColors?: (string | null)[];
  /** etykiety na wykresie */
  labels?: Array<{ i: number; y: number; text: string; color: string; below?: boolean }>;
  /** pionowe linie z opisem */
  vlines?: Array<{ i: number; text: string; color: string }>;
}

export interface ParamDef {
  /** num (domyślnie), bool (przełącznik 0/1) albo select (lista opcji) */
  type?: 'num' | 'bool' | 'select';
  options?: Array<[number, string]>;
  key: string;
  label: string;
  def: number;
  min: number;
  max: number;
  step: number;
}

export interface IndicatorDef {
  /** wymagane dane zewnętrzne (np. 'cvdd') */
  needs?: string;
  id: string;
  name: string;
  /** overlay = na wykresie ceny, pane = osobny panel pod wykresem, profile = profil wolumenu */
  kind: 'overlay' | 'pane' | 'profile';
  color: string;
  params: ParamDef[];
  info: string;
  compute: (b: IBar[], p: Record<string, number>, ctx: IndCtx) => IndOut;
}

export interface IndCtx {
  /** długość świecy w dniach (dla wskaźników liczonych w dniach) */
  barDays: number;
  /** czas genezy dla regresji (BTC: 03.01.2009) */
  genesis: number | null;
  /** zewnętrzne serie danych (np. CVDD z Bitbo) */
  ext?: Record<string, Array<{ t: number; v: number }>>;
}

import { CVDD_THEMES, alignSeries, cvddBands } from './cvddBands';
import { powerLawRiskSeries } from './powerLaw';

const DAY = 86_400_000;

// ------------------------------------------------------------------ narzędzia

export function sma(v: number[], n: number): Vals {
  const out: Vals = [];
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    if (i >= n) s -= v[i - n];
    out.push(i >= n - 1 ? s / n : null);
  }
  return out;
}

export function ema(v: number[], n: number): Vals {
  const k = 2 / (n + 1);
  let e = v[0];
  return v.map((x, i) => {
    e = i === 0 ? x : x * k + e * (1 - k);
    return i >= n - 1 ? e : null;
  });
}

function emaN(v: Vals, n: number): Vals {
  const k = 2 / (n + 1);
  let e: number | null = null;
  let cnt = 0;
  return v.map((x) => {
    if (x == null) return null;
    e = e == null ? x : x * k + e * (1 - k);
    cnt++;
    return cnt >= n ? e : null;
  });
}

function stdev(v: number[], n: number): Vals {
  const m = sma(v, n);
  return v.map((_, i) => {
    if (i < n - 1 || m[i] == null) return null;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (v[j] - (m[i] as number)) ** 2;
    return Math.sqrt(s / n);
  });
}

export function rsi(c: number[], n: number): Vals {
  const out: Vals = [null];
  let up = 0;
  let dn = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    const u = Math.max(0, d);
    const w = Math.max(0, -d);
    if (i <= n) {
      up += u / n;
      dn += w / n;
      out.push(i === n ? (dn === 0 ? 100 : 100 - 100 / (1 + up / dn)) : null);
    } else {
      up = (up * (n - 1) + u) / n;
      dn = (dn * (n - 1) + w) / n;
      out.push(dn === 0 ? 100 : 100 - 100 / (1 + up / dn));
    }
  }
  return out;
}

function atr(b: IBar[], n: number): Vals {
  const tr = b.map((k, i) => (i === 0 ? k.h - k.l : Math.max(k.h - k.l, Math.abs(k.h - b[i - 1].c), Math.abs(k.l - b[i - 1].c))));
  return emaN(tr, n);
}

const bars = (days: number, ctx?: IndCtx): number => Math.max(2, Math.round(days / Math.max(ctx?.barDays ?? 1, 1e-9)));

/** Regresja ln(cena) = a + b·ln(x), x = dni od genezy (BTC) albo numer świecy. */
function logFit(b: IBar[], ctx: IndCtx): { fair: Vals; sd: number } {
  const xs = b.map((k, i) => (ctx.genesis ? Math.max(1, (k.t - ctx.genesis) / DAY) : i + 10));
  const lx = xs.map(Math.log);
  const ly = b.map((k) => Math.log(Math.max(k.c, 1e-12)));
  const n = b.length;
  const mx = lx.reduce((s, x) => s + x, 0) / n;
  const my = ly.reduce((s, y) => s + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (lx[i] - mx) * (ly[i] - my);
    sxx += (lx[i] - mx) ** 2;
  }
  const slope = sxx ? sxy / sxx : 0;
  const a = my - slope * mx;
  const res = ly.map((y, i) => y - (a + slope * lx[i]));
  const sd = Math.sqrt(res.reduce((s, r) => s + r * r, 0) / Math.max(1, n));
  return { fair: lx.map((x) => Math.exp(a + slope * x)), sd };
}

/** Indeks (ułamkowy) świecy dla czasu t; poza danymi ekstrapolacja krokiem ostatniej świecy. */
function idxAt(b: IBar[], t: number): number {
  const n = b.length;
  if (!n) return 0;
  const step = n > 1 ? b[n - 1].t - b[n - 2].t : DAY;
  if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / (step || DAY);
  if (t <= b[0].t) return (t - b[0].t) / (step || DAY);
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (b[m].t <= t) lo = m;
    else hi = m;
  }
  return lo + (t - b[lo].t) / (b[hi].t - b[lo].t || 1);
}

// Stałe modelu Cowena ze wskaźnika Saz (kwantyle 1/10/25/50/75/95/99%).
const COWEN_C = [2.837, 2.933, 3.004, 3.214, 3.562, 3.897, 4.028];
const COWEN_A = [2.578, 2.552, 2.554, 2.482, 2.283, 1.964, 1.904];
const COWEN_B1 = [-0.0241, -0.0241, -0.0241, -0.1126, -0.3259, -0.3259, -0.3259];
const COWEN_B2 = [-0.058, -0.026, -0.013, -0.113, -0.301, -0.429, -0.368];
const Q_NAMES = ['1%', '10%', '25%', '50%', '75%', '95%', '99%'];

/** Kwantyle modelu (posortowane rosnąco) dla czasu t. */
export function cowenQuantiles(t: number, anchor: number, mu: number, model: 1 | 2): number[] | null {
  const days = (t - anchor) / DAY;
  if (days <= 0) return null;
  const x = Math.log(days) - mu;
  const bb = model === 1 ? COWEN_B1 : COWEN_B2;
  return COWEN_C.map((c, k) => c + COWEN_A[k] * x + bb[k] * x * x)
    .sort((p, q) => p - q)
    .map((r) => Math.pow(10, r));
}

function sazCowen(b: IBar[], p: Record<string, number>): IndOut {
  const n = b.length;
  const out: IndOut = { lines: [], bands: [], labels: [], vlines: [] };
  if (n < 2) return out;
  const anchor = Date.UTC(p.year, p.month - 1, p.day);
  const model: 1 | 2 = p.model === 2 ? 2 : 1;
  const step = b[n - 1].t - b[n - 2].t || DAY;
  const extra = p.forecast > 0 ? Math.ceil((p.forecast * DAY) / step) : 0;
  const tAt = (i: number): number => (i < n ? b[i].t : b[n - 1].t + (i - n + 1) * step);
  const q: Vals[] = Q_NAMES.map(() => []);
  for (let i = 0; i < n + extra; i++) {
    const v = cowenQuantiles(tAt(i), anchor, p.mu, model);
    for (let k = 0; k < 7; k++) q[k].push(v ? v[k] : null);
  }
  const [q01, q10, q25, q50, q75, q95, q99] = q;
  const metcalfe = p.metcalfe === 1;
  if (model === 1) {
    const cols = ['rgba(59,130,246,.18)', 'rgba(34,197,94,.14)', 'rgba(132,204,22,.09)', 'rgba(250,204,21,.09)', 'rgba(249,115,22,.14)', 'rgba(239,68,68,.18)'];
    for (let k = 0; k < 6; k++) {
      if (metcalfe && k !== 1) continue;
      out.bands!.push({ lower: q[k], upper: q[k + 1], color: metcalfe ? 'rgba(20,184,166,.3)' : cols[k] });
    }
    const lc = ['rgba(59,130,246,.75)', 'rgba(34,197,94,.65)', 'rgba(132,204,22,.6)', 'rgba(148,163,184,.65)', 'rgba(250,204,21,.6)', 'rgba(249,115,22,.65)', 'rgba(239,68,68,.75)'];
    q.forEach((vals, k) => out.lines.push({ name: `Q ${Q_NAMES[k]}`, color: lc[k], vals, width: 1 }));
  } else {
    if (metcalfe) out.bands!.push({ lower: q10, upper: q25, color: 'rgba(20,184,166,.3)' });
    out.lines.push(
      { name: 'Q 99%', color: '#9f1239', vals: q99, width: 2 },
      { name: 'Q 95%', color: '#ef4444', vals: q95 },
      { name: 'Q 75%', color: '#f97316', vals: q75 },
      { name: 'Q 50%', color: '#14b8a6', vals: q50, width: 2 },
      { name: 'Q 25%', color: '#84cc16', vals: q25 },
      { name: 'Q 10%', color: '#22c55e', vals: q10 },
      { name: 'Q 1%', color: '#22c55e', vals: q01, width: 2 },
    );
    if (p.wicks === 1) {
      out.lines.push({ name: 'Knot COVID', color: 'rgba(59,130,246,.7)', vals: q01.map((v) => (v == null ? null : v * (1 - 0.174))), dash: [5, 4] });
      out.lines.push({ name: 'Knot FTX', color: 'rgba(168,85,247,.7)', vals: q01.map((v) => (v == null ? null : v * (1 - 0.0735))), dash: [5, 4] });
    }
  }
  const last = n - 1;
  const lc = b[last].c;
  const l25 = q25[last];
  const l10 = q10[last];
  const crossed = last > 0 && q25[last - 1] != null && b[last - 1].c <= (q25[last - 1] as number) && lc > (l25 ?? Infinity);
  if (metcalfe && l25 != null && l10 != null && lc <= l25 && lc >= l10 && !crossed) out.labels!.push({ i: last, y: l25, text: '🐳 METCALFE SMART MONEY ZONE', color: '#0d9488' });
  if (p.halvings === 1) {
    [['2012-11-28', '1. Halving'], ['2016-07-09', '2. Halving'], ['2020-05-11', '3. Halving'], ['2024-04-20', '4. Halving']].forEach(([d, txt]) => {
      const t = Date.parse(`${d}T00:00:00Z`);
      if (t >= b[0].t && t <= b[last].t) out.vlines!.push({ i: idxAt(b, t), text: `${txt} ${d.split('-').reverse().join('.')}`, color: 'rgba(148,163,184,.8)' });
    });
  }
  if (p.zones === 1) {
    out.bg = b.map((k, i) => (q95[i] != null && k.c >= (q95[i] as number) ? 'rgba(168,85,247,.15)' : null));
    for (let i = 1; i < n; i++) {
      const ban = q95[i] != null && b[i].c >= (q95[i] as number);
      const banPrev = q95[i - 1] != null && b[i - 1].c >= (q95[i - 1] as number);
      const acc = q10[i] != null && b[i].c <= (q10[i] as number);
      const accPrev = q10[i - 1] != null && b[i - 1].c <= (q10[i - 1] as number);
      if (ban && !banPrev) out.labels!.push({ i, y: b[i].h, text: '⚠️ BANANA ZONE', color: '#7e22ce' });
      if (acc && !accPrev) out.labels!.push({ i, y: b[i].l, text: '🚀 GENERATIONAL BUY', color: '#15803d', below: true });
    }
  }
  if (p.ribbon === 1) {
    const close: Vals = b.map((k) => k.c);
    const upU: Vals = [];
    const upL: Vals = [];
    const dnU: Vals = [];
    const dnL: Vals = [];
    for (let i = 0; i < n; i++) {
      const m = q50[i];
      const c = close[i] as number;
      const isUp = m != null && c > m;
      upU.push(m != null && isUp ? c : null);
      upL.push(m != null && isUp ? m : null);
      dnU.push(m != null && !isUp ? m : null);
      dnL.push(m != null && !isUp ? c : null);
    }
    out.bands!.push({ upper: upU, lower: upL, color: 'rgba(34,197,94,.15)' }, { upper: dnU, lower: dnL, color: 'rgba(239,68,68,.15)' });
  }
  if (p.traffic === 1) out.barColors = b.map((k, i) => (q75[i] == null || q25[i] == null ? null : k.c > (q75[i] as number) ? '#ef4444' : k.c < (q25[i] as number) ? '#22c55e' : '#94a3b8'));
  return out;
}

export function rma(v: number[], n: number): Vals {
  let r = 0;
  return v.map((x, i) => {
    if (i < n) {
      r += x / n;
      return i === n - 1 ? r : null;
    }
    r = (r * (n - 1) + x) / n;
    return r;
  });
}

export function wma(v: number[], n: number): Vals {
  const den = (n * (n + 1)) / 2;
  return v.map((_, i) => {
    if (i < n - 1) return null;
    let s = 0;
    for (let k = 0; k < n; k++) s += v[i - k] * (n - k);
    return s / den;
  });
}

export function vwma(v: number[], vol: number[], n: number): Vals {
  const pv = sma(v.map((x, i) => x * vol[i]), n);
  const vv = sma(vol, n);
  return pv.map((x, i) => (x == null || !vv[i] ? null : x / (vv[i] as number)));
}

const SRC_OPTS: Array<[number, string]> = [[0, 'Zamknięcie'], [1, 'Otwarcie'], [2, 'Maksimum'], [3, 'Minimum'], [4, 'HL2'], [5, 'HLC3'], [6, 'OHLC4']];
const srcOf = (b: IBar[], id: number): number[] =>
  b.map([(k: IBar) => k.c, (k: IBar) => k.o, (k: IBar) => k.h, (k: IBar) => k.l, (k: IBar) => (k.h + k.l) / 2, (k: IBar) => (k.h + k.l + k.c) / 3, (k: IBar) => (k.o + k.h + k.l + k.c) / 4][id] ?? ((k: IBar) => k.c));
const MA_TYPES: Array<[number, string]> = [[0, 'SMA'], [1, 'EMA'], [2, 'SMMA (RMA)'], [3, 'WMA'], [4, 'VWMA']];

function maRibbon(b: IBar[], p: Record<string, number>): IndOut {
  const cols = ['#f6c309', '#fb9800', '#fb6500', '#f60c0c'];
  const lines: IndLine[] = [1, 2, 3, 4].map((k, i) => {
    const src = srcOf(b, p[`src${k}`]);
    const n = Math.max(1, Math.round(p[`len${k}`]));
    const t = p[`type${k}`];
    const vals = t === 1 ? ema(src, n) : t === 2 ? rma(src, n) : t === 3 ? wma(src, n) : t === 4 ? vwma(src, b.map((x) => x.v), n) : sma(src, n);
    return { name: `MA #${k} ${MA_TYPES[t]?.[1] ?? 'SMA'} ${n}`, color: cols[i], vals, width: 1, hidden: !p[`show${k}`] };
  });
  return { lines };
}

function sazCycle(b: IBar[], p: Record<string, number>, ctx: IndCtx): IndOut {
  const src = srcOf(b, p.src);
  const lines: IndLine[] = [
    { name: `BMSB ${p.l20} SMA`, color: '#4caf50', vals: sma(src, p.l20), width: 1, hidden: !p.bmsb },
    { name: `BMSB ${p.l21} EMA`, color: '#2962ff', vals: ema(src, p.l21), width: 1, hidden: !p.bmsb },
  ];
  const ma: Array<[number, string, number]> = [
    [50, '#f23645', 2],
    [100, '#ff9800', 2],
    [200, '#ffffff', 3],
    [300, '#9c27b0', 2],
    [350, '#e040fb', 2],
    [400, '#089981', 2],
    [450, '#880e4f', 2],
  ];
  for (const [n, col, w] of ma) lines.push({ name: `${p[`l${n}`]} SMA`, color: col, vals: sma(src, p[`l${n}`]), width: w, hidden: !p[`s${n}`] });
  const out: IndOut = { lines };
  const rp = ctx.ext?.rprice;
  if (!rp?.length) {
    const last = b.length - 1;
    if (last >= 0) out.labels = [{ i: last, y: b[last].c, text: 'Realized price: ładowanie (tylko BTC/USD)…', color: '#475569' }];
    return out;
  }
  const valid = (i: number) => b[i].t > Date.UTC(2010, 8, 6);
  const r = alignSeries(b, rp).map((v, i) => (v != null && valid(i) ? v : null));
  const lrp = r.map((v) => (v == null ? null : (v * p.shift) / 100));
  const ext = lrp.map((v, i) => (v == null ? null : v * Math.pow(13, -5.7559e-13 * (p.slope / 100) * b[i].t + 1.515617795 * (p.intercept / 100))));
  const outline = p.outline === 1;
  lines.push(
    { name: 'LRP – kontur', color: '#000000', vals: lrp, width: 4, hidden: !(outline && p.lrp) },
    { name: 'LRP (przesunięta RP)', color: '#4920ff', vals: lrp, width: 2, hidden: !p.lrp },
    { name: 'Extension – kontur', color: '#000000', vals: ext, width: 4, hidden: !(outline && p.ext) },
    { name: 'Extension RP', color: '#c727e3', vals: ext, width: 2, hidden: !p.ext },
    { name: 'RP – kontur', color: '#000000', vals: r, width: 4, hidden: !(outline && p.rp) },
    { name: 'Realized Price', color: '#27e3c0', vals: r, width: 2, hidden: !p.rp },
  );
  out.bg = b.map((k, i) =>
    p.hlUp && ext[i] != null && k.h >= (ext[i] as number) ? 'rgba(136,14,79,.55)' : p.hlDn && lrp[i] != null && k.l <= (lrp[i] as number) ? 'rgba(45,255,52,.2)' : null,
  );
  return out;
}

/**
 * Nakładka poprzednich cykli („duchy”): ścieżka ceny z poprzedniego cyklu, liczona od jego dna
 * (albo halvingu) i przeniesiona na obecny cykl, startując od ceny obecnego dna/halvingu.
 * Tłumienie < 100% zmniejsza zwroty w skali log (malejące zwroty kolejnych cykli).
 */
const GHOST_ANCHORS: Record<number, number[]> = {
  0: [Date.UTC(2015, 0, 14), Date.UTC(2018, 11, 15), Date.UTC(2022, 10, 21)], // dna cykli (zamknięcie dnia)
  1: [Date.UTC(2016, 6, 9), Date.UTC(2020, 4, 11), Date.UTC(2024, 3, 20)], // halvingi 2016, 2020, 2024
};
export function ghostCycles(b: IBar[], p: Record<string, number>): IndOut {
  const n = b.length;
  const out: IndOut = { lines: [], vlines: [] };
  if (n < 50) return out;
  const [a1, a2, cur] = GHOST_ANCHORS[p.anchor === 1 ? 1 : 0];
  const step = b[n - 1].t - b[n - 2].t || DAY;
  const extra = Math.ceil((p.forecast * DAY) / step);
  const tAt = (i: number): number => (i < n ? b[i].t : b[n - 1].t + (i - n + 1) * step);
  const closeAt = (t: number): number | null => {
    let lo = 0, hi = n - 1, ans = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (b[m].t <= t) { ans = m; lo = m + 1; } else hi = m - 1;
    }
    return ans >= 0 && t - b[ans].t <= 8 * DAY ? b[ans].c : null;
  };
  const base = closeAt(cur);
  if (base == null) return out;
  const damp = p.damp / 100;
  const mk = (prev: number): Vals => {
    const p0 = closeAt(prev);
    const v: Vals = [];
    for (let i = 0; i < n + extra; i++) {
      const t = tAt(i);
      const tp = prev + (t - cur);
      const pp = t >= cur && tp <= b[n - 1].t ? closeAt(tp) : null;
      v.push(p0 && pp ? base * Math.pow(pp / p0, damp) : null);
    }
    return v;
  };
  const yr = (t: number): number => new Date(t).getUTCFullYear();
  if (p.c1) out.lines.push({ name: `Cykl od ${yr(a1)}`, color: '#a78bfa', vals: mk(a1), width: 1.5 });
  if (p.c2) out.lines.push({ name: `Cykl od ${yr(a2)}`, color: '#f59e0b', vals: mk(a2), width: 1.5 });
  const iCur = b.findIndex((k) => k.t >= cur);
  if (iCur >= 0) out.vlines!.push({ i: iCur, text: p.anchor === 1 ? 'halving 2024' : 'dno 2022', color: 'rgba(148,163,184,.7)' });
  return out;
}

const P = (key: string, label: string, def: number, min: number, max: number, step = 1): ParamDef => ({ key, label, def, min, max, step });
const B = (key: string, label: string, def: boolean): ParamDef => ({ key, label, def: def ? 1 : 0, min: 0, max: 1, step: 1, type: 'bool' });
const S = (key: string, label: string, def: number, options: Array<[number, string]>): ParamDef => ({
  key,
  label,
  def,
  min: Math.min(...options.map((o) => o[0])),
  max: Math.max(...options.map((o) => o[0])),
  step: 1,
  type: 'select',
  options,
});

// ------------------------------------------------------------------ katalog

export const INDICATORS: IndicatorDef[] = [
  {
    id: 'sma', name: 'Średnia SMA', kind: 'overlay', color: '#38bdf8', params: [P('len', 'Długość (świece)', 200, 2, 1000)],
    info: 'Prosta średnia z N zamknięć.',
    compute: (b, p) => ({ lines: [{ name: `SMA ${p.len}`, color: '', vals: sma(b.map((k) => k.c), p.len) }] }),
  },
  {
    id: 'ema', name: 'Średnia EMA', kind: 'overlay', color: '#f59e0b', params: [P('len', 'Długość (świece)', 21, 2, 1000)],
    info: 'Wykładnicza średnia, szybciej reaguje na ostatnie świece.',
    compute: (b, p) => ({ lines: [{ name: `EMA ${p.len}`, color: '', vals: ema(b.map((k) => k.c), p.len) }] }),
  },
  {
    id: 'zlema', name: 'Zero Lag EMA (trend)', kind: 'overlay', color: '#22d3ee', params: [P('len', 'Długość', 70, 5, 500)],
    info: 'EMA z korektą opóźnienia: EMA(2·cena − cena sprzed (N−1)/2 świec). Kolor linii wg kierunku.',
    compute: (b, p) => {
      const c = b.map((k) => k.c);
      const lag = Math.floor((p.len - 1) / 2);
      const src = c.map((x, i) => 2 * x - c[Math.max(0, i - lag)]);
      const z = ema(src, p.len);
      const up: Vals = z.map((v, i) => (v != null && i > 0 && z[i - 1] != null && v >= (z[i - 1] as number) ? v : null));
      const dn: Vals = z.map((v, i) => (v != null && i > 0 && z[i - 1] != null && v < (z[i - 1] as number) ? v : null));
      return { lines: [{ name: 'ZLEMA ↑', color: '#22c55e', vals: up, width: 2 }, { name: 'ZLEMA ↓', color: '#ef4444', vals: dn, width: 2 }] };
    },
  },
  {
    id: 'bb', name: 'Wstęgi Bollingera', kind: 'overlay', color: '#a78bfa', params: [P('len', 'Długość', 20, 5, 400), P('mult', 'Odchylenia', 2, 0.5, 5, 0.1)],
    info: 'Średnia ± N odchyleń standardowych. Zwężenie wstęg często poprzedza duży ruch.',
    compute: (b, p) => {
      const c = b.map((k) => k.c);
      const m = sma(c, p.len);
      const s = stdev(c, p.len);
      const up = m.map((v, i) => (v == null || s[i] == null ? null : v + p.mult * (s[i] as number)));
      const lo = m.map((v, i) => (v == null || s[i] == null ? null : v - p.mult * (s[i] as number)));
      return { lines: [{ name: 'BB śr.', color: '', vals: m, dash: [4, 3] }, { name: 'BB góra', color: '', vals: up }, { name: 'BB dół', color: '', vals: lo }], bands: [{ upper: up, lower: lo, color: 'rgba(167,139,250,.08)' }] };
    },
  },
  {
    id: 'fibbands', name: 'Pasma Fibonacciego', kind: 'overlay', color: '#facc15', params: [P('len', 'Długość', 200, 10, 600), P('atr', 'ATR (świece)', 200, 5, 600)],
    info: 'Średnia ± ATR × 1,618 / 2,618 / 4,236. Skrajne pasma to strefy przegrzania lub wyprzedania.',
    compute: (b, p) => {
      const m = sma(b.map((k) => k.c), p.len);
      const a = atr(b, p.atr);
      const lines: IndLine[] = [{ name: 'Fib śr.', color: '', vals: m, dash: [4, 3] }];
      for (const f of [1.618, 2.618, 4.236]) {
        lines.push({ name: `+${f}`, color: f === 4.236 ? '#ef4444' : '', vals: m.map((v, i) => (v == null || a[i] == null ? null : v + f * (a[i] as number))), width: 1 });
        lines.push({ name: `−${f}`, color: f === 4.236 ? '#22c55e' : '', vals: m.map((v, i) => (v == null || a[i] == null ? null : Math.max(1e-9, v - f * (a[i] as number)))), width: 1 });
      }
      return { lines };
    },
  },
  {
    id: 'logreg', name: 'Kanał regresji logarytmicznej', kind: 'overlay', color: '#38bdf8', params: [P('dev', 'Odchylenia', 2, 0.5, 4, 0.1)],
    info: 'Dopasowanie ln(cena) do ln(czasu od genezy BTC). Środek = wartość godziwa, pasma = ±N odchyleń. Z malejącymi zwrotami wyższe pasma są coraz rzadziej osiągane.',
    compute: (b, p, ctx) => {
      if (b.length < 30) return { lines: [] };
      const { fair, sd } = logFit(b, ctx);
      const f = (k: number) => fair.map((v) => (v == null ? null : v * Math.exp(k * sd)));
      return { lines: [{ name: 'Wartość godziwa', color: '', vals: fair, width: 2 }, { name: `+${p.dev}σ`, color: '#ef4444', vals: f(p.dev) }, { name: `+${p.dev / 2}σ`, color: '#f59e0b', vals: f(p.dev / 2), dash: [4, 3] }, { name: `−${p.dev / 2}σ`, color: '#22c55e', vals: f(-p.dev / 2), dash: [4, 3] }, { name: `−${p.dev}σ`, color: '#22c55e', vals: f(-p.dev) }] };
    },
  },
  {
    id: 'rainbow', name: 'Tęcza (Rainbow)', kind: 'overlay', color: '#ffffff', params: [P('width', 'Szerokość pasma (σ)', 0.5, 0.2, 1.5, 0.05)],
    info: 'Kolorowe pasma wokół regresji logarytmicznej: od niebieskiego (bardzo tanio) do czerwonego (bańka). Odpowiednik idei „Bitcoin Rainbow Chart”, liczony z dostępnej historii.',
    compute: (b, p, ctx) => {
      if (b.length < 30) return { lines: [] };
      const { fair, sd } = logFit(b, ctx);
      const cols = ['rgba(59,130,246,.22)', 'rgba(34,211,238,.2)', 'rgba(34,197,94,.2)', 'rgba(132,204,22,.2)', 'rgba(250,204,21,.2)', 'rgba(245,158,11,.22)', 'rgba(249,115,22,.22)', 'rgba(239,68,68,.24)', 'rgba(190,18,60,.26)'];
      const bands: IndBand[] = cols.map((color, i) => {
        const k0 = (i - 4.5) * p.width * sd;
        const k1 = (i - 3.5) * p.width * sd;
        return { lower: fair.map((v) => (v == null ? null : v * Math.exp(k0))), upper: fair.map((v) => (v == null ? null : v * Math.exp(k1))), color };
      });
      return { lines: [], bands };
    },
  },
  {
    id: 'ghost', name: 'Nakładka poprzednich cykli', kind: 'overlay', color: '#a78bfa',
    params: [
      S('anchor', 'Wyrównanie', 0, [[0, 'Od dna cyklu'], [1, 'Od halvingu']]),
      B('c1', 'Cykl 2015/2016', true),
      B('c2', 'Cykl 2018/2020', true),
      P('damp', 'Tłumienie zwrotów (%)', 100, 20, 150, 5),
      S('forecast', 'Przedłużenie w przyszłość', 365, [[0, 'Brak'], [180, '6 miesięcy'], [365, '12 miesięcy'], [730, '24 miesiące']]),
    ],
    info: 'Ścieżka ceny z poprzednich cykli, przeniesiona na obecny: od dna 2022 albo od halvingu 2024, w tej samej odległości w dniach. Tłumienie poniżej 100% zmniejsza zwroty, bo każdy cykl dawał mniej. To analogia, nie prognoza. Tylko BTC/USD, najlepiej 1D lub 1T.',
    compute: (b, p, ctx) => (ctx.genesis == null ? { lines: [] } : ghostCycles(b, p)),
  },
  {
    id: 'pi', name: 'Pi Cycle Top', kind: 'overlay', color: '#f472b6', params: [P('short', 'Krótka SMA (dni)', 111, 10, 400), P('long', 'Długa SMA (dni)', 350, 50, 1000), P('mult', 'Mnożnik długiej', 2, 1, 4, 0.1)],
    info: 'Gdy 111-dniowa SMA przecina od dołu 2× 350-dniową SMA, historycznie wypadały szczyty cykli BTC (2013, 2017, 2021). Najlepiej na interwale 1D.',
    compute: (b, p, ctx) => {
      const c = b.map((k) => k.c);
      const s = sma(c, bars(p.short, ctx));
      const l = sma(c, bars(p.long, ctx)).map((v) => (v == null ? null : v * p.mult));
      const boxes: IndBox[] = [];
      for (let i = 1; i < b.length; i++) {
        if (s[i] != null && l[i] != null && s[i - 1] != null && l[i - 1] != null && (s[i - 1] as number) < (l[i - 1] as number) && (s[i] as number) >= (l[i] as number)) boxes.push({ i0: i - 0.5, i1: i + 0.5, top: b[i].h * 1.15, bot: b[i].l * 0.85, color: 'rgba(244,114,182,.35)' });
      }
      return { lines: [{ name: `SMA ${p.short}D`, color: '#f472b6', vals: s }, { name: `${p.mult}× SMA ${p.long}D`, color: '#22c55e', vals: l }], boxes };
    },
  },
  {
    id: 'floor', name: 'Podłoga ceny (Floor Support)', kind: 'overlay', color: '#22c55e', params: [P('lo', 'Dół strefy (% SMA 200W lub USD)', 90, 1, 1000000, 1), P('hi', 'Góra strefy (% SMA 200W lub USD)', 105, 1, 1000000, 1)],
    info: 'Strefa wsparcia jako % 200-tygodniowej średniej (SMA 200W) lub własne kwoty USD (gdy wartość > 1000). Działa przy każdej cenie. Procenty potrzebują 200 tygodni historii na wykresie, najłatwiej na interwale tygodniowym.',
    compute: (b, p, ctx) => {
      const sma200w = sma(b.map((k) => k.c), bars(1400, ctx));
      const useAbs = p.lo > 1000 || p.hi > 1000;
      // bez pełnych 200 tygodni historii strefy nie ma: procent dzisiejszej ceny nie jest wsparciem
      const poziom = (v: number): Vals => sma200w.map((m) => (useAbs ? v : m == null ? null : m * (v / 100)));
      const lv = poziom(p.lo), hv = poziom(p.hi);
      const upper = lv.map((v, i) => (v == null || hv[i] == null ? null : Math.max(v, hv[i]!)));
      const lower = lv.map((v, i) => (v == null || hv[i] == null ? null : Math.min(v, hv[i]!)));
      return {
        lines: [
          { name: 'Podłoga: góra', color: '#22c55e', vals: upper, dash: [6, 4] },
          { name: 'Podłoga: dół', color: '#22c55e', vals: lower, width: 2 },
        ],
        bands: [{ upper, lower, color: 'rgba(34,197,94,.12)' }],
      };
    },
  },
  {
    id: 'fvg', name: 'Luki wartości (FVG)', kind: 'overlay', color: '#22c55e', params: [P('count', 'Ile ostatnich luk', 15, 1, 60), P('minPct', 'Min. wielkość %', 0.2, 0, 10, 0.05)],
    info: 'Fair Value Gap: luka między knotem świecy sprzed dwóch świec a bieżącą. Niezamknięte luki rozciągają się w prawo, często działają jak magnes dla ceny.',
    compute: (b, p) => {
      const boxes: IndBox[] = [];
      for (let i = 2; i < b.length; i++) {
        const a = b[i - 2];
        const k = b[i];
        if (k.l > a.h && (k.l / a.h - 1) * 100 >= p.minPct) boxes.push({ i0: i - 2, i1: b.length + 5, top: k.l, bot: a.h, color: 'rgba(34,197,94,.18)' });
        if (k.h < a.l && (a.l / k.h - 1) * 100 >= p.minPct) boxes.push({ i0: i - 2, i1: b.length + 5, top: a.l, bot: k.h, color: 'rgba(239,68,68,.18)' });
      }
      // luka zamknięta: cena wróciła do jej środka
      for (const x of boxes) {
        const mid = (x.top + x.bot) / 2;
        for (let j = Math.ceil(x.i0) + 3; j < b.length; j++) {
          if (b[j].l <= mid && b[j].h >= mid) {
            x.i1 = j;
            break;
          }
        }
      }
      return { lines: [], boxes: boxes.slice(-p.count) };
    },
  },
  {
    id: 'sr', name: 'Wsparcia i opory (pivoty)', kind: 'overlay', color: '#94a3b8', params: [P('len', 'Siła pivotu (świece)', 10, 2, 50), P('count', 'Ile poziomów', 8, 1, 30)],
    info: 'Poziomy z lokalnych szczytów i dołków (pivotów). Linia kończy się, gdy cena ją przebije zamknięciem.',
    compute: (b, p) => {
      const n = p.len;
      const segs: Array<{ i0: number; i1: number; y: number; color: string }> = [];
      for (let i = n; i < b.length - n; i++) {
        let hi = true;
        let lo = true;
        for (let j = i - n; j <= i + n; j++) {
          if (b[j].h > b[i].h) hi = false;
          if (b[j].l < b[i].l) lo = false;
        }
        if (hi || lo) {
          const y = hi ? b[i].h : b[i].l;
          let end = b.length + 5;
          for (let j = i + n; j < b.length; j++) {
            if ((hi && b[j].c > y) || (lo && b[j].c < y)) {
              end = j;
              break;
            }
          }
          segs.push({ i0: i, i1: end, y, color: hi ? 'rgba(239,68,68,.8)' : 'rgba(34,197,94,.8)' });
        }
      }
      return { lines: [], segs: segs.slice(-p.count) };
    },
  },
  {
    id: 'vp', name: 'Profil wolumenu (widoczny zakres)', kind: 'profile', color: '#64748b', params: [P('rows', 'Liczba poziomów', 30, 8, 80)],
    info: 'Rozkład wolumenu według ceny dla widocznej części wykresu. Najgrubszy poziom (POC) to cena z największym obrotem.',
    compute: () => ({ lines: [] }),
  },
  {
    id: 'sazcowen', name: 'Saz BTC Asymmetric Tail Curvature (Cowen)', kind: 'overlay', color: '#94a3b8',
    params: [
      S('model', 'Model', 1, [[1, 'Model 1: pasmowy (shared bands)'], [2, 'Model 2: statystyczny (individual lines)']]),
      B('wicks', 'Linie krachów knotów (tylko model 2)', true),
      P('year', 'Kotwica: rok', 2009, 2008, 2012),
      P('month', 'Kotwica: miesiąc', 1, 1, 12),
      P('day', 'Kotwica: dzień', 1, 1, 31),
      P('mu', 'Stała centrująca (Mu)', 7.9914, 5, 10, 0.0001),
      B('metcalfe', 'Prawo Metcalfe’a (smart money base)', true),
      B('halvings', 'Linie i informacje o halvingach', true),
      B('zones', 'Etykiety stref (Banana / Accumulation)', true),
      B('ribbon', 'Wstęga dynamiki trendu (bull/bear)', false),
      B('traffic', 'Sygnalizacja świetlna (kolory świec)', false),
      S('forecast', 'Przedłużenie linii w przyszłość', 0, [[0, 'Brak'], [180, '6 miesięcy (180 dni)'], [365, '12 miesięcy (365 dni)']]),
    ],
    info: 'Twój wskaźnik z TradingView. Kwantyle 1–99% modelu krzywizny ogona Benjamina Cowena: log10(cena) = c + a·x + b·x², x = ln(dni od kotwicy) − Mu. Model 1 dzieli wspólne krzywizny i rysuje pasma, model 2 ma osobne krzywizny dla każdej linii. Fiolet w tle = Banana Zone (cena ≥ Q95), 🚀 = cena ≤ Q10. Działa na każdym interwale, najlepiej BTC/USD 1D lub 1T.',
    compute: (b, p) => sazCowen(b, p),
  },
  {
    id: 'cvdd', name: 'CVDD Bands (AstralVision)', kind: 'overlay', color: '#ff0000', needs: 'cvdd',
    params: [
      P('slope', 'Nachylenie rozszerzenia górnego (%)', 100, 10, 300),
      P('intercept', 'Wyraz wolny rozszerzenia górnego (%)', 100, 10, 300),
      P('shift', 'Przesunięcie dolnego pasma (%)', 120, 50, 300),
      S('theme', 'Motyw', 0, CVDD_THEMES.map(([v, l]) => [v, l] as [number, string])),
      B('glow', 'Poświata linii', true),
      S('source', 'Źródło CVDD', 0, [[0, 'Willy Woo: gotowe CVDD (darmowe; zapas CoinMetrics)'], [2, 'CoinMetrics: realized cap / 22 mln (przybliżenie)'], [1, 'Bitbo: gotowe CVDD (klucz API)']]),
    ],
    info: 'CVDD z pasmami AstralVision (MPL-2.0). Historycznie dna cykli BTC wypadały przy linii CVDD, a szczyty przy górnym paśmie. Domyślnie: gotowe CVDD od jego autora, Willy’ego Woo (otwarty plik woocharts.com, darmowy, ten sam czyta indeks CBBI). Gdy jest niedostępne: przybliżenie z kodu, realized cap / 22 mln z darmowego CoinMetrics (bez odjęcia płatnego wolumenu Glassnode, więc linia jest nieco wyżej). Opcjonalnie: gotowe CVDD z Bitbo (klucz). Tło: czerwone, gdy max świecy ≥ górne pasmo, zielone, gdy min ≤ CVDD.',
    compute: (b, p, ctx) => cvddBands(b, p, ctx.ext),
  },
  {
    id: 'sazcycle', name: 'Saz Universal Cycle Overlay + Realized Price', kind: 'overlay', color: '#27e3c0', needs: 'onchain',
    params: [
      S('src', 'Źródło ceny', 0, SRC_OPTS),
      B('bmsb', 'Pokaż wstęgę BMSB', true),
      P('l20', 'BMSB: długość SMA', 20, 2, 500),
      P('l21', 'BMSB: długość EMA', 21, 2, 500),
      ...[50, 100, 200, 300, 350, 400, 450].flatMap((n) => [B(`s${n}`, `Pokaż ${n} SMA`, true), P(`l${n}`, `Długość ${n} SMA`, n, 2, 2000)]),
      P('slope', 'RP: nachylenie rozszerzenia górnego (%)', 100, 10, 300, 0.1),
      P('intercept', 'RP: wyraz wolny rozszerzenia górnego (%)', 100, 10, 300, 0.1),
      P('shift', 'RP: przesunięcie dolne LRP (%)', 80, 10, 200, 0.1),
      B('lrp', 'Pokaż LRP', true),
      B('ext', 'Pokaż Extension', true),
      B('rp', 'Pokaż RP', true),
      B('outline', 'Kontur (tło) linii RP', true),
      B('hlUp', 'Podświetlenie góry (max ≥ Extension)', true),
      B('hlDn', 'Podświetlenie dołu (min ≤ LRP)', true),
    ],
    info: 'Twój wskaźnik z TradingView: wstęga BMSB, SMA 50–450 w kolorach Cowena oraz realized price z pasmami (LRP = RP × przesunięcie, Extension = LRP × 13^(…)). Realized price = realized cap / podaż z darmowego CoinMetrics Community (od 2010), tylko dla BTC/USD. Kolory i grubości ustawisz w zakładce Styl.',
    compute: (b, p, ctx) => sazCycle(b, p, ctx),
  },
  {
    id: 'maribbon', name: 'Wstęga średnich (MA ribbon)', kind: 'overlay', color: '#f6c309',
    params: [1, 2, 3, 4].flatMap((k) => [
      B(`show${k}`, `MA #${k}`, true),
      S(`type${k}`, `MA #${k}: typ`, 0, MA_TYPES),
      S(`src${k}`, `MA #${k}: źródło`, 0, SRC_OPTS),
      P(`len${k}`, `MA #${k}: długość`, [20, 50, 100, 200][k - 1], 1, 2000),
    ]),
    info: 'Cztery średnie (SMA, EMA, SMMA/RMA, WMA, VWMA) w odcieniach od żółtego do czerwonego, jak „Moving average ribbon” z TradingView. Każda ma własny typ, źródło i długość.',
    compute: (b, p) => maRibbon(b, p),
  },
  // ---------------------------------------------------------------- panele
  {
    id: 'rsi', name: 'RSI', kind: 'pane', color: '#a78bfa', params: [P('len', 'Długość', 14, 2, 100), P('hi', 'Poziom wykupienia', 70, 50, 95), P('lo', 'Poziom wyprzedania', 30, 5, 50)],
    info: 'Siła względna 0–100. Powyżej poziomu wykupienia rynek jest rozgrzany, poniżej wyprzedania wychłodzony.',
    compute: (b, p) => ({ lines: [{ name: `RSI ${p.len}`, color: '', vals: rsi(b.map((k) => k.c), p.len), width: 1.6 }], range: [0, 100], hlines: [{ y: p.hi, color: 'rgba(239,68,68,.5)' }, { y: p.lo, color: 'rgba(34,197,94,.5)' }, { y: 50, color: 'rgba(148,163,184,.3)' }] }),
  },
  {
    id: 'macd', name: 'MACD', kind: 'pane', color: '#38bdf8', params: [P('fast', 'Szybka EMA', 12, 2, 100), P('slow', 'Wolna EMA', 26, 3, 200), P('sig', 'Sygnał', 9, 2, 50), B('log', 'Logarytmiczny (Log MACD)', false)],
    info: 'Różnica dwóch średnich wykładniczych i jej sygnał. Wersja logarytmiczna liczy MACD na ln(ceny) w % — porównywalna w całej historii BTC.',
    compute: (b, p) => {
      const c = b.map((k) => (p.log ? Math.log(k.c) * 100 : k.c));
      const f = ema(c, p.fast);
      const s = ema(c, p.slow);
      const m: Vals = f.map((v, i) => (v == null || s[i] == null ? null : v - (s[i] as number)));
      const sig = emaN(m, p.sig);
      const h: Vals = m.map((v, i) => (v == null || sig[i] == null ? null : v - (sig[i] as number)));
      return { lines: [{ name: p.log ? 'Log MACD' : 'MACD', color: '', vals: m, width: 1.6 }, { name: 'Sygnał', color: '#f59e0b', vals: sig }], hist: { vals: h, up: 'rgba(34,197,94,.6)', down: 'rgba(239,68,68,.6)' }, hlines: [{ y: 0, color: 'rgba(148,163,184,.4)' }] };
    },
  },
  {
    id: 'mfi', name: 'MFI (Money Flow Index)', kind: 'pane', color: '#22d3ee', params: [P('len', 'Długość', 14, 2, 100)],
    info: 'RSI ważony wolumenem. Pokazuje, czy za ruchem stoi napływ pieniędzy. Powyżej 80 przegrzanie, poniżej 20 wyprzedanie.',
    compute: (b, p) => {
      const tp = b.map((k) => (k.h + k.l + k.c) / 3);
      const out: Vals = b.map(() => null);
      for (let i = p.len; i < b.length; i++) {
        let pos = 0;
        let neg = 0;
        for (let j = i - p.len + 1; j <= i; j++) {
          const f = tp[j] * b[j].v;
          if (tp[j] > tp[j - 1]) pos += f;
          else if (tp[j] < tp[j - 1]) neg += f;
        }
        out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
      }
      return { lines: [{ name: `MFI ${p.len}`, color: '', vals: out, width: 1.6 }], range: [0, 100], hlines: [{ y: 80, color: 'rgba(239,68,68,.5)' }, { y: 20, color: 'rgba(34,197,94,.5)' }] };
    },
  },
  {
    id: 'logosc', name: 'Oscylator logarytmiczny BTC', kind: 'pane', color: '#f59e0b', params: [P('smooth', 'Wygładzenie (świece)', 1, 1, 50)],
    info: 'Odchylenie ln(ceny) od regresji logarytmicznej w jednostkach σ. +2 i więcej = historycznie bańki, −1 i mniej = dna cykli.',
    compute: (b, p, ctx) => {
      if (b.length < 30) return { lines: [] };
      const { fair, sd } = logFit(b, ctx);
      const z = b.map((k, i) => (fair[i] == null ? 0 : Math.log(k.c / (fair[i] as number)) / (sd || 1)));
      return { lines: [{ name: 'σ od regresji', color: '', vals: p.smooth > 1 ? sma(z, p.smooth) : z, width: 1.6 }], hlines: [{ y: 2, color: 'rgba(239,68,68,.6)' }, { y: 1, color: 'rgba(245,158,11,.4)' }, { y: 0, color: 'rgba(148,163,184,.4)' }, { y: -1, color: 'rgba(34,197,94,.6)' }] };
    },
  },
  {
    id: 'mayer', name: 'Mayer Multiple', kind: 'pane', color: '#e879f9', params: [P('days', 'Średnia (dni)', 200, 20, 1000), P('hi', 'Próg przegrzania', 2.4, 1.2, 5, 0.1)],
    info: 'Cena / 200-dniowa SMA. Poniżej 1 historycznie tanio, powyżej 2,4 przegrzanie.',
    compute: (b, p, ctx) => {
      const m = sma(b.map((k) => k.c), bars(p.days, ctx));
      return { lines: [{ name: 'Mayer', color: '', vals: m.map((v, i) => (v == null ? null : b[i].c / v)), width: 1.6 }], hlines: [{ y: 1, color: 'rgba(34,197,94,.6)' }, { y: p.hi, color: 'rgba(239,68,68,.6)' }] };
    },
  },
  {
    id: 'sma200wh', name: 'Mnożnik 200W SMA', kind: 'pane', color: '#fb923c', params: [P('weeks', 'Średnia (tygodnie)', 200, 20, 400)],
    info: 'Cena / 200-tygodniowa SMA (Froth Index). Do 1,05 strefa okazji (Saylor), 3 to opór euforii; szczyty starszych cykli były wyżej, każdy kolejny niżej.',
    compute: (b, p, ctx) => {
      const m = sma(b.map((k) => k.c), bars(p.weeks * 7, ctx));
      return { lines: [{ name: '× 200W', color: '', vals: m.map((v, i) => (v == null ? null : b[i].c / v)), width: 1.6 }], hlines: [{ y: 1, color: 'rgba(34,197,94,.6)' }, { y: 1.05, color: 'rgba(34,197,94,.35)' }, { y: 3, color: 'rgba(239,68,68,.6)' }] };
    },
  },
  {
    id: 'riskpl', name: 'Ryzyko 0–1 (model potęgowy)', kind: 'pane', color: '#38bdf8', needs: 'btc', params: [P('lo', 'Próg akumulacji', 0.2, 0, 0.5, 0.05), P('hi', 'Próg przegrzania', 0.8, 0.5, 1, 0.05)],
    info: 'To samo ryzyko co na Starcie i w Dynamic DCA: położenie ceny względem trendu potęgowego BTC (0 = najtaniej w historii, 1 = najdrożej). Tylko dla BTC/USD.',
    compute: (b, p, ctx) => {
      if (!ctx.genesis || !b.length) return { lines: [] };
      // Normalizacja z pełnej historii dziennej (jak na Starcie), a nie tylko z widocznych świec.
      const full = ctx.ext?.btc?.length ? ctx.ext.btc.map((x) => [x.t, x.v] as [number, number]) : b.map((k) => [k.t, k.c] as [number, number]);
      const lastT = full[full.length - 1][0];
      const pts = [...full, ...b.filter((k) => k.t > lastT).map((k) => [k.t, k.c] as [number, number])];
      const r = powerLawRiskSeries(pts);
      const ref = r.map(([t, v]) => ({ t, v }));
      const vals = alignSeries(b, ref);
      return {
        range: [0, 1],
        lines: [{ name: 'Ryzyko', color: '', vals, width: 1.8 }],
        hlines: [{ y: p.lo, color: 'rgba(34,197,94,.7)' }, { y: 0.5, color: 'rgba(148,163,184,.4)' }, { y: p.hi, color: 'rgba(239,68,68,.7)' }],
      };
    },
  },
  {
    id: 'cbbi', name: 'CBBI (indeks szczytu hossy)', kind: 'pane', color: '#f59e0b', needs: 'cbbi', params: [P('lo', 'Strefa dna', 15, 0, 40), P('hi', 'Strefa szczytu', 85, 60, 100)],
    info: 'ColinTalksCrypto Bitcoin Bull Run Index: średnia 9 wskaźników szczytu (Pi Cycle, RUPL, RHODL, Puell, 2-letnia średnia, Trolololo, MVRV Z, Reserve Risk, Woobull) w skali 0–100. Darmowy plik z pełną historią od twórców CBBI (colintalkscrypto.com). Niskie wartości wypadały w dnach cykli, wysokie przy szczytach. Wartość dzienna, tylko dla BTC/USD.',
    compute: (b, p, ctx) => {
      const c = ctx.ext?.cbbi;
      if (!c?.length) {
        const last = b.length - 1;
        return { lines: [], labels: last >= 0 ? [{ i: last, y: 50, text: 'CBBI: ładowanie danych…', color: '#475569' }] : [] };
      }
      const vals = alignSeries(b, c).map((v, i) => (v == null || b[i].t < c[0].t ? null : v));
      return { lines: [{ name: 'CBBI', color: '', vals, width: 1.6 }], range: [0, 100], hlines: [{ y: p.hi, color: 'rgba(239,68,68,.5)' }, { y: p.lo, color: 'rgba(34,197,94,.5)' }, { y: 50, color: 'rgba(148,163,184,.3)' }] };
    },
  },
  {
    id: 'mvrvr', name: 'MVRV (cena / cena realizowana)', kind: 'pane', color: '#a78bfa', needs: 'onchain', params: [P('lo', 'Strefa dna', 1, 0.5, 2, 0.05), P('hi', 'Strefa szczytu', 3.5, 2, 6, 0.1)],
    info: 'Cena podzielona przez cenę realizowaną (średni koszt monet) z darmowego CoinMetrics Community, od 2011 r. Poniżej 1 rynek jest na stracie (historyczne dna), powyżej 3,5 szczyty starszych cykli. Tylko dla BTC/USD.',
    compute: (b, p, ctx) => {
      const rp = ctx.ext?.rprice;
      if (!rp?.length) {
        const last = b.length - 1;
        return { lines: [], labels: last >= 0 ? [{ i: last, y: 1, text: 'MVRV: ładowanie danych on-chain…', color: '#475569' }] : [] };
      }
      const r = alignSeries(b, rp);
      return {
        lines: [{ name: 'MVRV', color: '', vals: r.map((v, i) => (v && v > 0 && b[i].t > Date.UTC(2011, 0, 1) ? b[i].c / v : null)), width: 1.8 }],
        hlines: [{ y: p.lo, color: 'rgba(34,197,94,.7)' }, { y: p.hi, color: 'rgba(239,68,68,.7)' }],
      };
    },
  },
  {
    id: 'stochrsi', name: 'Stochastyczny RSI', kind: 'pane', color: '#60a5fa', params: [P('len', 'RSI', 14, 2, 100), P('st', 'Stochastyk', 14, 2, 100), P('k', 'Wygładzenie K', 3, 1, 20), P('d', 'Wygładzenie D', 3, 1, 20)],
    info: 'Stochastyk liczony na RSI: szybciej sygnalizuje skrajności. 80/20 to typowe progi.',
    compute: (b, p) => {
      const r = rsi(b.map((k) => k.c), p.len);
      const st: number[] = r.map((v, i) => {
        if (v == null || i < p.st) return NaN;
        let lo = Infinity;
        let hi = -Infinity;
        for (let j = i - p.st + 1; j <= i; j++) {
          const x = r[j];
          if (x == null) continue;
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
        return hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50;
      });
      const fin = st.map((x) => (Number.isFinite(x) ? x : 0));
      const k = sma(fin, p.k).map((v, i) => (Number.isFinite(st[i]) ? v : null));
      const d = sma(k.map((v) => v ?? 0), p.d).map((v, i) => (k[i] == null ? null : v));
      return { lines: [{ name: 'K', color: '', vals: k, width: 1.6 }, { name: 'D', color: '#f59e0b', vals: d }], range: [0, 100], hlines: [{ y: 80, color: 'rgba(239,68,68,.5)' }, { y: 20, color: 'rgba(34,197,94,.5)' }] };
    },
  },
];

export const indicatorDef = (id: string): IndicatorDef | undefined => INDICATORS.find((d) => d.id === id);

export interface LineStyle {
  color?: string;
  width?: number;
  hidden?: boolean;
}

/** Grupy interwałów do zakładki „Widoczność” (jak w TradingView). */
export const VIS_GROUPS: Array<[string, string]> = [
  ['sec', 'Sekundy'],
  ['min', 'Minuty'],
  ['hour', 'Godziny'],
  ['day', 'Dni'],
  ['week', 'Tygodnie'],
  ['month', 'Miesiące'],
  ['range', 'Zakresy (range)'],
];

export function visGroup(tf: string): string {
  if (tf.startsWith('R')) return 'range';
  if (tf.endsWith('s')) return 'sec';
  if (tf.endsWith('m')) return 'min';
  if (tf.endsWith('h')) return 'hour';
  if (tf === '1D') return 'day';
  if (tf === '1W') return 'week';
  return 'month';
}

/** Elementy wskaźnika poza liniami, które można ukryć w zakładce „Styl”. */
export const EXTRAS: Array<[keyof IndOut, string]> = [
  ['bands', 'Wypełnienia i pasma'],
  ['boxes', 'Prostokąty (luki, sygnały)'],
  ['segs', 'Poziomy'],
  ['hist', 'Histogram'],
  ['hlines', 'Poziomy odniesienia'],
  ['bg', 'Kolor tła'],
  ['barColors', 'Kolory świec'],
  ['labels', 'Etykiety'],
  ['vlines', 'Linie pionowe'],
];

export interface ActiveIndicator {
  uid: string;
  id: string;
  params: Record<string, number>;
  color?: string;
  hidden?: boolean;
  /** styl linii według jej numeru */
  style?: Record<string, LineStyle>;
  /** ukryte elementy (klucze z EXTRAS) */
  off?: string[];
  /** grupy interwałów, na których wskaźnik jest ukryty */
  hideOn?: string[];
}

export function defaultParams(def: IndicatorDef): Record<string, number> {
  return Object.fromEntries(def.params.map((p) => [p.key, p.def]));
}

/** Liczy wskaźnik i uzupełnia puste kolory kolorem wskaźnika. */
export function runIndicator(a: ActiveIndicator, b: IBar[], ctx: IndCtx): IndOut | null {
  const def = indicatorDef(a.id);
  if (!def || !b.length) return null;
  const p = { ...defaultParams(def), ...a.params };
  try {
    const out = def.compute(b, p, ctx);
    const col = a.color ?? def.color;
    out.lines.forEach((l, i) => {
      if (!l.color) l.color = col;
      const st = a.style?.[String(i)];
      if (st?.color) l.color = st.color;
      if (st?.width) l.width = st.width;
      if (st?.hidden) l.hidden = true;
    });
    for (const k of a.off ?? []) delete (out as unknown as Record<string, unknown>)[k];
    return out;
  } catch {
    return null;
  }
}

/** Profil wolumenu dla świec [a, b]. */
export function volumeProfile(b: IBar[], a: number, z: number, rows: number): { lo: number; step: number; vol: number[]; poc: number } | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = Math.max(0, a); i <= Math.min(b.length - 1, z); i++) {
    lo = Math.min(lo, b[i].l);
    hi = Math.max(hi, b[i].h);
  }
  if (!Number.isFinite(lo) || hi <= lo) return null;
  const step = (hi - lo) / rows;
  const vol = new Array(rows).fill(0);
  for (let i = Math.max(0, a); i <= Math.min(b.length - 1, z); i++) {
    const k = b[i];
    const r0 = Math.max(0, Math.floor((k.l - lo) / step));
    const r1 = Math.min(rows - 1, Math.floor((k.h - lo) / step));
    const share = k.v / (r1 - r0 + 1);
    for (let r = r0; r <= r1; r++) vol[r] += share;
  }
  const poc = vol.indexOf(Math.max(...vol));
  return { lo, step, vol, poc };
}
