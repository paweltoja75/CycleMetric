/**
 * Sieć powiązań (Saz, 27.12.2026): szuka, co z czym się rusza i co rusza się wcześniej, a potem sprawdza,
 * czy to nie przypadek i czy nadal działa. Czyste funkcje, bez DOM.
 *
 * Zasady uczciwości:
 * - porównujemy ZMIANY (4 albo 13 tygodni), nie poziomy: dwie rosnące linie zawsze „korelują”,
 * - dane miesięczne liczą się od dnia publikacji, nie od okresu, którego dotyczą,
 * - zmiany nakładają się na siebie, więc liczymy efektywną liczbę obserwacji (Bartlett), a nie liczbę tygodni,
 * - karę za szukanie najlepszego przesunięcia daje poprawka Šidáka, a za setki par Benjamini–Hochberg,
 * - skrajne zmiany przycinamy, żeby jeden wstrząs (marzec 2020) nie udawał reguły,
 * - powiązanie musi mieć ten sam znak w obu połowach historii,
 * - związek jest czasowy: osobno liczymy, czy trzyma się w ostatnich latach i od kiedy (Saz: „każdy model jest błędny”).
 * Korelacja nie jest przyczyną.
 */
import type { Point } from './stats';

const DAY = 86_400_000;
export const WEEK = 7 * DAY;
export const MAX_LAG = 26;

export interface LinkNode {
  id: string;
  name: string;
  /** krótki podpis na rysunku sieci */
  short: string;
  group: string;
  pts: Point[];
  /** log = zmiana procentowa (ceny), diff = różnica (stopy, wskaźniki) */
  mode: 'log' | 'diff';
  /** ile dni po dacie w serii dane są naprawdę znane */
  lag: number;
  /** dane miesięczne: porównujemy zmiany 13-tygodniowe */
  slow?: boolean;
  /** serie liczone z tych samych składników: takiej pary nie sprawdzamy, bo związek wynika z definicji */
  kin: string[];
}

export type LinkState = 'holds' | 'fades' | 'broken' | 'flipped';
export interface Link {
  a: string;
  b: string;
  /** korelacja zmian z całej wspólnej historii, przy najlepszym przesunięciu */
  r: number;
  /** o ile tygodni `a` wyprzedza `b` (0 = ruszają się razem) */
  lead: number;
  /** tygodnie, na których liczymy zmianę (4 albo 13) */
  h: number;
  weeks: number;
  from: number;
  /** szansa na fałszywy alarm po wszystkich poprawkach (0–1) */
  q: number;
  /** strong: q < 5%, weak: q < 20%, fresh: widać dopiero w ostatnich 3 latach */
  level: 'strong' | 'weak' | 'fresh';
  /** korelacja z ostatnich 2 lat (dane wolne: 3 lat) */
  now: number;
  state: LinkState;
  /** od kiedy trwa obecny stan (null = od początku pomiaru) */
  since: number | null;
}

/** Wartości na siatce tygodniowej: ostatni odczyt znany danego dnia, nie starszy niż `gap`. NaN = brak. */
export function onGrid(n: Pick<LinkNode, 'pts' | 'lag' | 'slow'>, grid: number[]): number[] {
  const gap = (n.slow ? 75 : 14) * DAY, lag = n.lag * DAY;
  let j = -1;
  return grid.map((t) => {
    while (j + 1 < n.pts.length && n.pts[j + 1][0] + lag <= t) j++;
    return j >= 0 && t - n.pts[j][0] - lag <= gap ? n.pts[j][1] : NaN;
  });
}

export function changes(v: number[], h: number, mode: 'log' | 'diff'): number[] {
  return v.map((x, i) => {
    const p = v[i - h];
    if (i < h || !Number.isFinite(x) || !Number.isFinite(p)) return NaN;
    return mode === 'diff' ? x - p : x > 0 && p > 0 ? Math.log(x / p) : NaN;
  });
}

/** Przycina skrajne zmiany do ±2,5 odchylenia (z mediany), żeby jeden wstrząs, np. marzec 2020, nie tworzył powiązań na całą historię. */
export function tame(d: number[]): number[] {
  const med = (x: number[]): number => { const s = [...x].sort((p, q) => p - q); return s[s.length >> 1] ?? 0; };
  const v = d.filter(Number.isFinite);
  const m = med(v), sd = 1.4826 * med(v.map((x) => Math.abs(x - m)));
  return sd > 0 ? d.map((x) => Math.max(m - 2.5 * sd, Math.min(m + 2.5 * sd, x))) : d;
}

/** Korelacja dx[t − lag] z dy[t] na indeksach [from, to). Ujemny lag: y wyprzedza x. */
export function corrAt(dx: number[], dy: number[], lag: number, from = 0, to = dy.length): { r: number; n: number } {
  let n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
  for (let t = Math.max(from, from + lag); t < Math.min(to, to + lag); t++) {
    const x = dx[t - lag], y = dy[t];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
  }
  const vx = xx - (sx * sx) / n, vy = yy - (sy * sy) / n;
  return { r: n > 3 && vx > 1e-12 && vy > 1e-12 ? (xy - (sx * sy) / n) / Math.sqrt(vx * vy) : 0, n };
}

/** Autokorelacje 1…K jednej serii. */
const autoCorr = (d: number[], K: number, from = 0): number[] => Array.from({ length: K }, (_, k) => corrAt(d, d, k + 1, from).r);

/** Ile naprawdę niezależnych obserwacji kryje się w n nakładających się zmianach (Bartlett). */
export function effectiveN(n: number, ax: number[], ay: number[]): number {
  let s = 1;
  for (let k = 0; k < ax.length; k++) s += 2 * Math.max(0, 1 - (k + 1) / n) * ax[k] * ay[k];
  return Math.min(n, n / Math.max(1, s));
}

/** Dwustronne p dla korelacji (przekształcenie Fishera, rozkład normalny). */
export function corrP(r: number, n: number): number {
  if (n <= 4) return 1;
  const z = Math.abs(Math.atanh(Math.max(-0.999, Math.min(0.999, r)))) * Math.sqrt(n - 3) / Math.SQRT2;
  // erfc, przybliżenie z Numerical Recipes
  const t = 1 / (1 + 0.5 * z);
  return t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
}

/** Poprawka Benjaminiego–Hochberga: p → q (oczekiwany udział fałszywych alarmów). */
export function bhQ(p: number[]): number[] {
  const o = p.map((v, i) => [v, i] as const).sort((x, y) => y[0] - x[0]);
  const q = new Array<number>(p.length);
  let min = 1;
  o.forEach(([v, i], k) => { min = Math.min(min, (v * p.length) / (p.length - k)); q[i] = min; });
  return q;
}

/** Stan związku: `now` to bieżąca korelacja, `r` ta z całej historii. */
export function linkState(now: number, r: number): LinkState {
  const v = now * Math.sign(r), a = Math.abs(r);
  if (v >= 0.5 * a) return 'holds';
  if (v >= 0.2 * a) return 'fades';
  return v <= -Math.max(0.15, 0.5 * a) ? 'flipped' : 'broken';
}

const winOf = (h: number): number => (h > 4 ? 156 : 104);

/** Krocząca korelacja pary przy ustalonym przesunięciu (okno 2 albo 3 lat), co 4 tygodnie, ostatni punkt = teraz. */
export function rollingLink(dx: number[], dy: number[], lead: number, h: number, grid: number[]): Point[] {
  const w = winOf(h), out: Point[] = [];
  for (let e = dy.length; e - w >= 0; e -= 4) {
    const c = corrAt(dx, dy, lead, e - w - lead, e);
    if (c.n >= w * 0.8) out.push([grid[e - 1], c.r]);
  }
  return out.reverse();
}

/** Od kiedy związek jest po tej samej stronie progu „trzyma się”. */
function sinceOf(roll: Point[], r: number): number | null {
  const ok = (v: number): boolean => linkState(v, r) === 'holds';
  const cur = ok(roll[roll.length - 1][1]);
  for (let i = roll.length - 1; i >= 0; i--) if (ok(roll[i][1]) !== cur) return roll[i + 1][0];
  return null;
}

export interface Network { links: Link[]; tested: number; grid: number[]; ch: Map<string, { c4: number[]; c13: number[] }> }

const MIN_WEEKS = 150;
/** Słabszych związków nie pokazujemy: tłumaczyłyby mniej niż ok. 4% ruchu. */
const MIN_R = 0.2;

export function buildNetwork(nodes: LinkNode[], now = Date.now(), from = Date.UTC(2011, 7, 21)): Network {
  const grid: number[] = [];
  for (let t = now - Math.floor((now - from) / WEEK) * WEEK; t <= now; t += WEEK) grid.push(t);
  const ch = new Map(nodes.map((n) => { const v = onGrid(n, grid); return [n.id, { c4: tame(changes(v, 4, n.mode)), c13: tame(changes(v, 13, n.mode)) }] as const; }));
  const ac = new Map<string, number[]>();
  const acOf = (id: string, h: number): number[] => {
    const k = id + h;
    if (!ac.has(k)) { const c = ch.get(id)!; ac.set(k, autoCorr(h === 4 ? c.c4 : c.c13, 40)); }
    return ac.get(k)!;
  };
  interface Cand { a: LinkNode; b: LinkNode; h: number; r: number; lag: number; n: number; p: number; stable: boolean; dx: number[]; dy: number[]; first: number; r3: number; p3: number }
  const cands: Cand[] = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j];
    if (a.kin.some((k) => b.kin.includes(k))) continue;
    const h = a.slow || b.slow ? 13 : 4;
    const key = h === 4 ? 'c4' : 'c13';
    const dx = ch.get(a.id)![key], dy = ch.get(b.id)![key];
    const zero = corrAt(dx, dy, 0);
    if (zero.n < MIN_WEEKS) continue;
    let best = { r: zero.r, lag: 0, n: zero.n };
    for (let l = -MAX_LAG; l <= MAX_LAG; l++) {
      const c = corrAt(dx, dy, l);
      // przesunięcie musi być wyraźnie lepsze niż jego brak, inaczej to tylko szum wokół „razem”
      if (Math.abs(l) >= 2 && c.n >= MIN_WEEKS && Math.abs(c.r) > Math.max(Math.abs(best.r), Math.abs(zero.r) + 0.05)) best = { ...c, lag: l };
    }
    const axx = acOf(a.id, h), ayy = acOf(b.id, h);
    const p1 = corrP(best.r, effectiveN(best.n, axx, ayy));
    const first = dx.findIndex((x, k) => Number.isFinite(x) && Number.isFinite(dy[k]));
    const mid = Math.round((first + dy.length) / 2);
    const r1 = corrAt(dx, dy, best.lag, first, mid).r, r2 = corrAt(dx, dy, best.lag, mid).r;
    const c3 = corrAt(dx, dy, 0, dy.length - 156);
    cands.push({
      a, b, h, ...best, dx, dy, first,
      p: 1 - Math.pow(1 - p1, 1 + (2 * MAX_LAG) / h),
      // najlepszy wynik na samym skraju szukanego zakresu to zwykle ślad wolnego trendu, nie wyprzedzenie
      stable: Math.abs(best.lag) < MAX_LAG && Math.abs(best.r) >= MIN_R && Math.sign(r1) === Math.sign(best.r) && Math.sign(r2) === Math.sign(best.r) && Math.min(Math.abs(r1), Math.abs(r2)) >= 0.3 * Math.abs(best.r),
      r3: c3.r, p3: c3.n >= 130 ? corrP(c3.r, effectiveN(c3.n, axx, ayy)) : 1,
    });
  }
  const q = bhQ(cands.map((c) => c.p)), q3 = bhQ(cands.map((c) => c.p3));
  const links: Link[] = [];
  cands.forEach((c, i) => {
    const long = q[i] < 0.2 && c.stable;
    if (!long && q3[i] >= 0.05) return;
    const lag = long ? c.lag : 0, r = long ? c.r : c.r3;
    const [a, b, dx, dy] = lag < 0 ? [c.b, c.a, c.dy, c.dx] : [c.a, c.b, c.dx, c.dy];
    const lead = Math.abs(lag);
    const roll = rollingLink(dx, dy, lead, c.h, grid);
    if (!roll.length) return;
    const cur = roll[roll.length - 1][1];
    const state = linkState(cur, r);
    // „nowe” ma sens tylko, gdy nadal trwa
    if (!long && state !== 'holds') return;
    links.push({
      a: a.id, b: b.id, r, lead, h: c.h, weeks: c.n, from: grid[Math.max(0, c.first)],
      q: long ? q[i] : q3[i], level: !long ? 'fresh' : q[i] < 0.05 ? 'strong' : 'weak', now: cur, state, since: sinceOf(roll, r),
    });
  });
  return { links: links.sort((x, y) => importance(y) - importance(x)), tested: cands.length, grid, ch };
}

/** Ważność dziś: siła z ostatnich lat razy pewność. Zerwane spadają na koniec, ale nie znikają. */
export function importance(l: Link): number {
  const v = Math.max(0, l.now * Math.sign(l.r));
  return v * (l.level === 'strong' ? 1 : l.level === 'weak' ? 0.6 : 0.5) + 0.001 * Math.abs(l.r);
}
export const alive = (l: Link): boolean => l.state === 'holds' || l.state === 'fades';

/** Hierarchia: suma ważności żywych powiązań każdego naczynia. */
export function hierarchy(links: Link[]): Array<{ id: string; score: number; n: number }> {
  const m = new Map<string, { score: number; n: number }>();
  for (const l of links) if (alive(l)) for (const id of [l.a, l.b]) {
    const x = m.get(id) ?? { score: 0, n: 0 };
    x.score += importance(l); x.n++;
    m.set(id, x);
  }
  return [...m].map(([id, x]) => ({ id, ...x })).sort((x, y) => y.score - x.score);
}

/** Ta sama para osobno w słabym, średnim i napompowanym świecie (tercyle linii Agregatu rynku). */
export function byRegime(net: Network, l: Link, world: Point[]): Array<{ r: number; n: number } | null> {
  const w = onGrid({ pts: world, lag: 0 }, net.grid);
  const known = w.filter(Number.isFinite).sort((x, y) => x - y);
  if (known.length < 150) return [null, null, null];
  const lo = known[Math.floor(known.length / 3)], hi = known[Math.floor((known.length * 2) / 3)];
  const key = l.h === 4 ? 'c4' : 'c13';
  const dx = net.ch.get(l.a)![key], dy = net.ch.get(l.b)![key];
  return [0, 1, 2].map((k) => {
    const y = dy.map((v, i) => (Number.isFinite(w[i]) && (w[i] < lo ? 0 : w[i] < hi ? 1 : 2) === k ? v : NaN));
    const c = corrAt(dx, y, l.lead);
    return c.n >= 40 ? c : null;
  });
}

// ------------------------------------------------------------------ synteza dla BTC

export interface Pull { id: string; link: Link; /** ostatnia zmiana czynnika w jego odchyleniach standardowych */ z: number; /** + pomaga BTC, − ciąży */ push: number }

/** Co dziś pcha BTC: tylko żywe powiązania, w których BTC rusza się razem albo później. */
export function pulls(net: Network, target = 'BTC'): Pull[] {
  const out: Pull[] = [];
  for (const l of net.links) {
    if (!alive(l) || (l.b !== target && !(l.a === target && l.lead === 0))) continue;
    const id = l.a === target ? l.b : l.a;
    const c = net.ch.get(id)![l.h === 4 ? 'c4' : 'c13'];
    const v = c.filter(Number.isFinite);
    const x = c[c.length - 1];
    if (!Number.isFinite(x) || v.length < 100) continue;
    const m = v.reduce((s, k) => s + k, 0) / v.length;
    const sd = Math.sqrt(v.reduce((s, k) => s + (k - m) ** 2, 0) / v.length);
    const z = Math.max(-3, Math.min(3, (x - m) / (sd || 1)));
    out.push({ id, link: l, z, push: z * Math.sign(l.r) * importance(l) });
  }
  return out.sort((p, q) => Math.abs(q.push) - Math.abs(p.push));
}

// ------------------------------------------------------------------ narracja kontra dane

export type MoodState = 'boom-ok' | 'boom-empty' | 'fear-ok' | 'fear-empty' | 'mid';
export interface HardPart { id: string; good: boolean }

/**
 * Twarde dane: czy zmiana z 13 tygodni sprzyja ryzyku. Kierunki są ustalone z góry z ekonomii
 * (np. słabszy dolar i niższe spready pomagają), a nie dobrane do przeszłych cen BTC.
 */
export const HARD: Array<[id: string, up: boolean]> = [
  ['GLIQ', true], ['M2', true], ['POLICY', true], ['DXY', false], ['REAL', false], ['BAA', false], ['NFCI', false],
  ['PMI', true], ['ICSA', false], ['STABLE', true], ['EXBAL', false], ['ETF', true],
];
export function hardAt(net: Pick<Network, 'ch'>, i: number): HardPart[] {
  const out: HardPart[] = [];
  for (const [id, up] of HARD) {
    const v = net.ch.get(id)?.c13[i];
    if (v != null && Number.isFinite(v)) out.push({ id, good: up ? v > 0 : v < 0 });
  }
  return out;
}
/** Udział sprzyjających danych (0–1); null, gdy danych jest za mało. */
export const hardShare = (p: HardPart[]): number | null => (p.length < 6 ? null : p.filter((x) => x.good).length / p.length);

export function moodState(mood: number, hard: number): MoodState {
  if (mood >= 65) return hard >= 0.5 ? 'boom-ok' : 'boom-empty';
  if (mood <= 35) return hard >= 0.5 ? 'fear-empty' : 'fear-ok';
  return 'mid';
}
export interface MoodStat { state: MoodState; weeks: number; episodes: number; med: number | null; up: number | null }

/** Co robił BTC przez 13 tygodni po każdym z układów nastroju i danych. Epizod = nowy po 8 tygodniach przerwy. */
export function moodHistory(net: Network, fng: Point[], closes: Point[]): { stats: MoodStat[]; base: number | null; rows: Array<{ t: number; mood: number; hard: number; state: MoodState }> } {
  const price = onGrid({ pts: closes, lag: 0 }, net.grid);
  const mood = net.grid.map((t) => { const w = fng.filter(([x]) => x > t - 28 * DAY && x <= t); return w.length >= 20 ? w.reduce((s, p) => s + p[1], 0) / w.length : NaN; });
  const rows: Array<{ t: number; mood: number; hard: number; state: MoodState }> = [];
  const fwd = (i: number): number | null => { const v = price[i + 13] / price[i] - 1; return Number.isFinite(v) ? v * 100 : null; };
  const got = new Map<MoodState, { f: number[]; weeks: number; ep: number; last: number }>();
  const all: number[] = [];
  net.grid.forEach((t, i) => {
    const h = hardShare(hardAt(net, i));
    if (!Number.isFinite(mood[i]) || h == null) return;
    const state = moodState(mood[i], h);
    rows.push({ t, mood: mood[i], hard: h, state });
    const g = got.get(state) ?? { f: [], weeks: 0, ep: 0, last: -99 };
    if (i - g.last > 8) g.ep++;
    g.last = i; g.weeks++;
    const f = fwd(i);
    if (f != null) { g.f.push(f); all.push(f); }
    got.set(state, g);
  });
  const med = (x: number[]): number | null => { const s = [...x].sort((p, q) => p - q); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
  const stats = (['boom-ok', 'boom-empty', 'fear-empty', 'fear-ok', 'mid'] as MoodState[]).filter((s) => got.has(s)).map((s) => {
    const g = got.get(s)!;
    return { state: s, weeks: g.weeks, episodes: g.ep, med: med(g.f), up: g.f.length ? g.f.filter((v) => v > 0).length / g.f.length : null };
  });
  return { stats, base: med(all), rows };
}
