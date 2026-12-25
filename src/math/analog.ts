import { HALVINGS } from './cycleStats';
import { valueAt, type Point } from './stats';

/**
 * „Dziś przypomina…” (prośba Saz, 21.12.2026): szukamy w historii BTC okresów, które wyglądały jak
 * ostatnie miesiące. Porównujemy kształt ceny (ostatnie `win` dni, logarytmicznie), obsunięcie od
 * szczytu, ryzyko ceny i miejsce w cyklu halvingowym. Każdy kandydat jest liczony tylko z danych do
 * swojej daty, więc nie zagląda w przyszłość. To, co działo się po analogii, pokazujemy jako jedną
 * z możliwych dróg, nie prognozę.
 */

const DAY = 86_400_000;

export interface Analog {
  /** data odpowiadająca „dziś” w przeszłości */
  t: number;
  /** podobieństwo 0–100 */
  sim: number;
  /** korelacja kształtu ceny (−1…1) */
  corr: number;
  /** zmiana ceny w oknie: wtedy i teraz (%) */
  chgThen: number;
  /** obsunięcie od szczytu wtedy (%) */
  ddThen: number;
  /** ryzyko ceny wtedy (gdy jest seria ryzyka) */
  riskThen: number | null;
  /** dni od halvingu wtedy */
  halvThen: number | null;
  /** zwroty po 30/90/180/365 dniach (%) albo null, gdy tyle nie minęło */
  after: { d30: number | null; d90: number | null; d180: number | null; d365: number | null };
  /** ścieżka: [dzień względem daty, zmiana od tej daty %], od −back do +ahead */
  path: Point[];
}

export interface AnalogResult {
  now: number;
  win: number;
  chgNow: number;
  ddNow: number;
  riskNow: number | null;
  halvNow: number | null;
  /** ścieżka teraz: [dzień, zmiana od dziś %] od −back do 0 */
  path: Point[];
  list: Analog[];
}

export interface MacroContext {
  /** ile razy Fed obniżył i podniósł stopę w ostatnim roku */
  cuts: number | null;
  hikes: number | null;
  /** zmiana bilansu Fed w rok (%): ujemna to QT */
  balance: number | null;
  /** dominacja BTC (%) */
  dom: number | null;
}

/** Tło makro w dniu t: ruchy stopy Fed (górna granica, DFEDTARU), bilans (WALCL) i dominacja BTC. Null, gdy dane nie sięgają roku wstecz. */
export function macroContext(t: number, rate: Point[], walcl: Point[], dom: Point[]): MacroContext {
  const from = t - 365 * DAY;
  const pelne = (p: Point[]): boolean => p.length > 1 && p[0][0] <= from && p[p.length - 1][0] >= t - 45 * DAY;
  let cuts: number | null = null, hikes: number | null = null;
  if (pelne(rate)) {
    cuts = hikes = 0;
    for (let i = 1; i < rate.length; i++) {
      if (rate[i][0] <= from || rate[i][0] > t) continue;
      const d = rate[i][1] - rate[i - 1][1];
      if (d < -1e-6) cuts++;
      else if (d > 1e-6) hikes++;
    }
  }
  const b0 = valueAt(walcl, from), b1 = valueAt(walcl, t);
  const okDom = dom.length > 0 && dom[dom.length - 1][0] >= t - 45 * DAY;
  return { cuts, hikes, balance: pelne(walcl) && b0 && b1 ? (b1 / b0 - 1) * 100 : null, dom: okDom ? valueAt(dom, t) : null };
}

export interface AnalogOpts {
  /** długość porównywanego kształtu (dni) */
  win?: number;
  /** ile dni przed datą pokazać na wykresie */
  back?: number;
  /** ile dni po dacie analogii pokazać */
  ahead?: number;
  /** ile analogii zwrócić */
  k?: number;
  /** najkrótszy odstęp między dwiema analogiami (dni), żeby nie dostać 3× tego samego okresu */
  minGap?: number;
  /** analogia nie może leżeć bliżej dziś niż tyle dni */
  excludeRecent?: number;
  /** krok przeszukiwania (dni) */
  step?: number;
  from?: number;
}

const halvDays = (t: number): number | null => {
  const h = [...HALVINGS].reverse().find((x) => x.t <= t);
  return h ? Math.round((t - h.t) / DAY) : null;
};

/** Dzienna siatka zamknięć (ostatnia wartość danego dnia, luki wypełnione poprzednią). */
function grid(closes: Point[]): { t0: number; v: number[] } {
  const t0 = Math.floor(closes[0][0] / DAY) * DAY;
  const n = Math.floor((closes[closes.length - 1][0] - t0) / DAY) + 1;
  const v = new Array<number>(n).fill(NaN);
  for (const [t, c] of closes) if (c > 0) v[Math.floor((t - t0) / DAY)] = c;
  for (let i = 1; i < n; i++) if (Number.isNaN(v[i])) v[i] = v[i - 1];
  return { t0, v };
}

const corrOf = (a: number[], b: number[]): number => {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sab = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; sa += x * x; sb += y * y; }
  return sa > 0 && sb > 0 ? sab / Math.sqrt(sa * sb) : 0;
};

/**
 * Najbliższe historyczne analogie dzisiejszego rynku.
 * `risk` (opcjonalnie): seria ryzyka ceny 0–1, liczona do każdej daty (jak w aplikacji).
 */
export function findAnalogs(closes: Point[], risk: Point[] = [], o: AnalogOpts = {}): AnalogResult | null {
  const win = o.win ?? 120, back = o.back ?? 180, ahead = o.ahead ?? 365, k = o.k ?? 3;
  const minGap = o.minGap ?? 240, excl = o.excludeRecent ?? 365, step = o.step ?? 3;
  const pts = closes.filter((p) => p[1] > 0);
  if (pts.length < 2 * 365) return null;
  const { t0, v } = grid(pts);
  const n = v.length, iNow = n - 1;
  if (iNow < win + 365) return null;
  const lv = v.map(Math.log);
  // szczyt do dnia i (bez przyszłości)
  const ath = new Array<number>(n);
  for (let i = 0, m = 0; i < n; i++) { m = Math.max(m, v[i]); ath[i] = m; }
  const riskAt = (i: number): number | null => {
    if (!risk.length) return null;
    const t = t0 + i * DAY;
    let lo = 0, hi = risk.length - 1;
    if (risk[0][0] > t) return null;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (risk[m][0] <= t) lo = m; else hi = m - 1; }
    return t - risk[lo][0] <= 10 * DAY ? risk[lo][1] : null;
  };
  // kształt co 3 dni, żeby było szybko i bez szumu dziennego
  const shape = (i: number): number[] => { const s: number[] = []; for (let j = i - win; j <= i; j += 3) s.push(lv[j]); return s; };
  const sNow = shape(iNow);
  const chg = (i: number) => (v[i] / v[i - win] - 1) * 100;
  const dd = (i: number) => (v[i] / ath[i] - 1) * 100;
  const tNow = t0 + iNow * DAY;
  const cNow = chg(iNow), dNow = dd(iNow), rNow = riskAt(iNow), hNow = halvDays(tNow);
  const iFrom = Math.max(win, o.from != null ? Math.ceil((o.from - t0) / DAY) : 0);
  const cands: Array<{ i: number; d: number; corr: number }> = [];
  for (let i = iFrom; i <= iNow - excl; i += step) {
    const corr = corrOf(sNow, shape(i));
    // odległość: kształt (największa waga), skala ruchu, obsunięcie, ryzyko, faza cyklu
    const dShape = (1 - corr) / 2;
    const dChg = Math.min(1, Math.abs(Math.log1p(chg(i) / 100) - Math.log1p(cNow / 100)) / 0.7);
    const dDd = Math.min(1, Math.abs(dd(i) - dNow) / 60);
    const ri = riskAt(i);
    const dRisk = rNow != null && ri != null ? Math.min(1, Math.abs(ri - rNow) / 0.5) : null;
    const hi = halvDays(t0 + i * DAY);
    const dHalv = hNow != null && hi != null ? Math.min(1, Math.abs(hi - hNow) / 500) : null;
    const parts: Array<[number, number | null]> = [[0.4, dShape], [0.15, dChg], [0.15, dDd], [0.15, dRisk], [0.15, dHalv]];
    let s = 0, w = 0;
    for (const [wt, d] of parts) if (d != null) { s += wt * d; w += wt; }
    cands.push({ i, d: s / w, corr });
  }
  cands.sort((a, b) => a.d - b.d);
  const picked: typeof cands = [];
  for (const c of cands) {
    if (picked.length >= k) break;
    if (picked.every((p) => Math.abs(p.i - c.i) >= minGap)) picked.push(c);
  }
  const pathAt = (i: number, a: number, b: number): Point[] => {
    const out: Point[] = [];
    for (let d = -a; d <= b; d++) { const j = i + d; if (j >= 0 && j < n) out.push([d, (v[j] / v[i] - 1) * 100]); }
    return out;
  };
  const fwd = (i: number, d: number) => (i + d < n ? (v[i + d] / v[i] - 1) * 100 : null);
  return {
    now: tNow, win, chgNow: cNow, ddNow: dNow, riskNow: rNow, halvNow: hNow, path: pathAt(iNow, back, 0),
    list: picked.map((c) => ({
      t: t0 + c.i * DAY, sim: Math.round((1 - c.d) * 100), corr: c.corr, chgThen: chg(c.i), ddThen: dd(c.i),
      riskThen: riskAt(c.i), halvThen: halvDays(t0 + c.i * DAY),
      after: { d30: fwd(c.i, 30), d90: fwd(c.i, 90), d180: fwd(c.i, 180), d365: fwd(c.i, 365) },
      path: pathAt(c.i, back, ahead),
    })),
  };
}
