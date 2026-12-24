import type { Point } from './stats';

/**
 * Metryki cyklu z sugestii 19.12.2026 (Saylor, Cowen „Dangerous Pattern”, „Fed Just Hiked”).
 * Wszystko liczone z darmowych danych, które aplikacja już ma: świece BTC, FRED, alternative.me.
 */

const DAY = 86_400_000;
const YEAR = 365.25 * DAY;

/* ---------- Premia do 200W SMA (#200, #206, #207) ---------- */

export interface Premium200w {
  /** [czas, premia w % nad 200W SMA] dla każdego tygodnia z pełnym oknem */
  series: Point[];
  /** bieżąca premia w % */
  now: number | null;
  /** jaka część historii (0–1) miała premię WYŻSZĄ niż dziś („91% historii powyżej”, Saylor) */
  shareAbove: number | null;
}

/** Premia ceny nad 200-tygodniową średnią i jej miejsce w historii. `weekly` = [czas, zamknięcie tygodnia]. */
export function premium200w(weekly: Point[], n = 200): Premium200w {
  const series: Point[] = [];
  let sum = 0;
  for (let i = 0; i < weekly.length; i++) {
    sum += weekly[i][1];
    if (i >= n) sum -= weekly[i - n][1];
    if (i >= n - 1) series.push([weekly[i][0], (weekly[i][1] / (sum / n) - 1) * 100]);
  }
  if (!series.length) return { series, now: null, shareAbove: null };
  const now = series[series.length - 1][1];
  const hist = series.slice(0, -1);
  const shareAbove = hist.length ? hist.filter((p) => p[1] > now).length / hist.length : null;
  return { series, now, shareAbove };
}

/** Percentyl premii w czasie (0–1), liczony tylko z danych do danego tygodnia: bez zaglądania w przyszłość. */
export function premiumPercentileSeries(prem: Point[], minHist = 52): Point[] {
  const out: Point[] = [];
  const sorted: number[] = [];
  for (let i = 0; i < prem.length; i++) {
    const v = prem[i][1];
    if (sorted.length >= minHist) {
      let lo = 0, hi = sorted.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
      out.push([prem[i][0], lo / sorted.length]);
    }
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
    sorted.splice(lo, 0, v);
  }
  return out;
}

/* ---------- Zwrot roczny w kroczącym oknie (#205, #208, #204) ---------- */

/** Średnioroczne tempo wzrostu (CAGR, %) między wartością sprzed `years` lat a ostatnią. */
export function cagr(pts: Point[], years: number, now?: number): number | null {
  if (pts.length < 2) return null;
  const end = now == null ? pts[pts.length - 1] : atOrBefore(pts, now);
  if (!end) return null;
  const start = atOrBefore(pts, end[0] - years * YEAR);
  if (!start || start[1] <= 0 || end[0] - start[0] < years * YEAR * 0.97) return null;
  return (Math.pow(end[1] / start[1], 1 / years) - 1) * 100;
}

function atOrBefore(pts: Point[], t: number): Point | null {
  let lo = 0, hi = pts.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (pts[m][0] <= t) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans < 0 ? null : pts[ans];
}

/** Kroczący CAGR w oknie `years` lat, próbkowany co `stepDays` dni. Wynik w % rocznie. */
export function rollingCagr(pts: Point[], years = 4, stepDays = 7): Point[] {
  if (pts.length < 2) return [];
  const out: Point[] = [];
  const first = pts[0][0] + years * YEAR;
  let j = 0;
  let nextT = first;
  for (let i = 0; i < pts.length; i++) {
    const [t, v] = pts[i];
    if (t < nextT && i !== pts.length - 1) continue;
    if (t < first) continue;
    nextT = t + stepDays * DAY;
    const target = t - years * YEAR;
    while (j + 1 < pts.length && pts[j + 1][0] <= target) j++;
    if (pts[j][0] > target || pts[j][1] <= 0 || target - pts[j][0] > 40 * DAY) continue;
    out.push([t, (Math.pow(v / pts[j][1], 1 / years) - 1) * 100]);
  }
  return out;
}

export interface ArrSummary { now: number | null; min: number | null; minAt: number | null; shareAbove: number | null }

/** Bieżący, najniższy i odsetek okien powyżej progu (np. 2,4% rocznie). */
export function arrSummary(roll: Point[], hurdle: number): ArrSummary {
  if (!roll.length) return { now: null, min: null, minAt: null, shareAbove: null };
  let min = roll[0];
  for (const p of roll) if (p[1] < min[1]) min = p;
  return { now: roll[roll.length - 1][1], min: min[1], minAt: min[0], shareAbove: roll.filter((p) => p[1] > hurdle).length / roll.length };
}

/* ---------- Krzyż śmierci a dno (#182, #191) ---------- */

export interface CrossEpisode {
  /** dzień krzyża śmierci (SMA50 spada pod SMA200) */
  at: number;
  /** najniższe zamknięcie od 90 dni przed krzyżem do krzyża złotego (albo dziś) */
  low: Point;
  /** dni od krzyża do dołka (ujemne = dołek przed krzyżem) */
  lagDays: number;
  /** spadek dołka od najwyższego zamknięcia przed krzyżem, w % (ujemny) */
  depth: number;
  /** bessa = dołek ponad 50% pod szczytem; inaczej korekta w hossie */
  regime: 'bessa' | 'korekta';
  /** krzyż złoty, który zakończył epizod (null = trwa) */
  end: number | null;
}

function smaSeries(v: number[], n: number): Array<number | null> {
  const out: Array<number | null> = new Array(v.length).fill(null);
  let s = 0;
  for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}

/** Wszystkie krzyże śmierci SMA50/SMA200 na dziennych zamknięciach, z położeniem dołka względem krzyża. */
export function deathCrosses(closes: Point[], minGapDays = 30): CrossEpisode[] {
  const v = closes.map((p) => p[1]);
  const s50 = smaSeries(v, 50), s200 = smaSeries(v, 200);
  const crosses: Array<{ i: number; kind: 'death' | 'golden' }> = [];
  let prev: number | null = null;
  for (let i = 0; i < v.length; i++) {
    if (s50[i] == null || s200[i] == null) continue;
    const sign = s50[i]! < s200[i]! ? -1 : 1;
    if (prev != null && sign !== prev) {
      const kind = sign < 0 ? 'death' : 'golden';
      const last = crosses[crosses.length - 1];
      // krótkie przeskoki tam i z powrotem (szum) łączymy w jeden epizod
      if (last && closes[i][0] - closes[last.i][0] < minGapDays * DAY) crosses.pop();
      else crosses.push({ i, kind });
    }
    prev = sign;
  }
  const out: CrossEpisode[] = [];
  for (let k = 0; k < crosses.length; k++) {
    const c = crosses[k];
    if (c.kind !== 'death') continue;
    const endIdx = crosses.slice(k + 1).find((x) => x.kind === 'golden')?.i ?? null;
    const from = Math.max(0, c.i - 90), to = endIdx ?? v.length - 1;
    let lo = from;
    for (let i = from; i <= to; i++) if (v[i] < v[lo]) lo = i;
    let top = 0;
    for (let i = 0; i <= c.i; i++) if (v[i] > top) top = v[i];
    const depth = (v[lo] / top - 1) * 100;
    out.push({ at: closes[c.i][0], low: closes[lo], lagDays: Math.round((closes[lo][0] - closes[c.i][0]) / DAY), depth, regime: depth <= -50 ? 'bessa' : 'korekta', end: endIdx == null ? null : closes[endIdx][0] });
  }
  return out;
}

/** Czy SMA50 jest teraz pod SMA200 i od ilu dni. */
export function crossState(closes: Point[]): { death: boolean; since: number | null } | null {
  const ep = deathCrosses(closes);
  if (closes.length < 200) return null;
  const last = ep[ep.length - 1];
  const now = closes[closes.length - 1][0];
  if (last && last.end == null) return { death: true, since: Math.round((now - last.at) / DAY) };
  return { death: false, since: null };
}

/* ---------- Dni jednocyfrowego strachu (#190) ---------- */

/** Liczba dni z indeksem F&G poniżej `below` w przedziale [from, to]. */
export function daysBelow(fng: Point[], below: number, from: number, to: number): number {
  return fng.filter(([t, v]) => t >= from && t <= to && v < below).length;
}

/* ---------- Szczyt 2Y a pierwsza obniżka Fed (#202, #212) ---------- */

/**
 * Historia: szczyt rentowności 2Y → pierwsza obniżka Fed → dno BTC (FRED DGS2 i decyzje FOMC).
 * Daty miesięczne, zaokrąglone; dno BTC tylko dla cykli, w których BTC już istniał.
 */
export const TWO_Y_PEAKS: Array<{ peak: string; cut: string; btcLow?: string }> = [
  { peak: '2000-05', cut: '2001-01' },
  { peak: '2006-06', cut: '2007-09' },
  { peak: '2018-11', cut: '2019-07', btcLow: '2018-12' },
  { peak: '2023-10', cut: '2024-09', btcLow: '2022-11' },
];

const monthT = (ym: string): number => Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15);

/** Ile miesięcy od szczytu 2Y do pierwszej obniżki w każdym z historycznych cykli. */
export function peakToCutMonths(): number[] {
  return TWO_Y_PEAKS.map((p) => Math.round((monthT(p.cut) - monthT(p.peak)) / (30.44 * DAY)));
}

export interface TwoYearPeak {
  /** najwyższa rentowność 2Y w ostatnich `lookbackDays` dniach */
  peak: Point;
  /** dni od szczytu */
  daysSince: number;
  /** ile pp poniżej szczytu jest dziś 2Y */
  offPeak: number;
  /** czy Fed obniżył stopę po szczycie */
  cutSince: boolean;
  /** szczyt uznany: starszy niż 60 dni i 2Y co najmniej 0,25 pp niżej */
  confirmed: boolean;
  /** okno pierwszej obniżki z historii [od, do] (czas), gdy szczyt potwierdzony i obniżki jeszcze nie było */
  cutWindow: [number, number] | null;
}

/** Szczyt 2Y z ostatnich 2 lat i czy historycznie zbliża się pierwsza obniżka (Cowen: BTC dołkował przed nią). */
export function twoYearPeak(y2: Point[], fedUpper: Point[], lookbackDays = 730): TwoYearPeak | null {
  if (y2.length < 30) return null;
  const now = y2[y2.length - 1][0];
  const win = y2.filter(([t]) => t >= now - lookbackDays * DAY);
  let peak = win[0];
  for (const p of win) if (p[1] > peak[1]) peak = p;
  const daysSince = Math.round((now - peak[0]) / DAY);
  const offPeak = peak[1] - y2[y2.length - 1][1];
  const atPeak = atOrBefore(fedUpper, peak[0])?.[1];
  const fedNow = fedUpper.length ? fedUpper[fedUpper.length - 1][1] : null;
  const cutSince = atPeak != null && fedNow != null && fedNow < atPeak - 0.01;
  const confirmed = daysSince > 60 && offPeak >= 0.25;
  const m = peakToCutMonths();
  const cutWindow = confirmed && !cutSince ? [peak[0] + Math.min(...m) * 30.44 * DAY, peak[0] + Math.max(...m) * 30.44 * DAY] as [number, number] : null;
  return { peak, daysSince, offPeak, cutSince, confirmed, cutWindow };
}

/* ---------- Zamknięcia względem ceny realizowanej (#197, #166) ---------- */

/** Ile dziennych zamknięć z rzędu po tej samej stronie poziomu (dodatnie = nad) i ile z ostatnich `n` było nad nim. */
export function closesVsLevel(closes: Point[], level: Point[], n = 14): { streak: number; aboveOfN: number; n: number } | null {
  if (!closes.length || !level.length) return null;
  let j = 0;
  const side: number[] = [];
  for (const [t, c] of closes) {
    if (t < level[0][0]) continue;
    while (j + 1 < level.length && level[j + 1][0] <= t) j++;
    side.push(c >= level[j][1] ? 1 : -1);
  }
  if (!side.length) return null;
  const s0 = side[side.length - 1];
  let k = 0;
  for (let i = side.length - 1; i >= 0 && side[i] === s0; i--) k++;
  const tail = side.slice(-n);
  return { streak: s0 * k, aboveOfN: tail.filter((x) => x > 0).length, n: tail.length };
}

/** Indeks kapitulacji: cena realizowana / cena rynkowa. ≥ 1 = kapitulacja (cena pod kosztem), 0,9–1 = ostrzeżenie. */
export function capitulationIndex(realized: number, price: number): { v: number; zone: 'kapitulacja' | 'ostrzeżenie' | 'spokój' } {
  const v = realized / price;
  return { v, zone: v >= 1 ? 'kapitulacja' : v >= 0.9 ? 'ostrzeżenie' : 'spokój' };
}

/* ---------- Zmienność hashrate (#162: darmowy zamiennik CryptoQuant z mempool.space) ---------- */

/** Odchylenie standardowe dziennych zmian log hashrate w kroczącym oknie `n` dni, w %. */
export function hashVolSeries(pts: Point[], n = 30): Point[] {
  const ch: Point[] = [];
  for (let i = 1; i < pts.length; i++) if (pts[i][1] > 0 && pts[i - 1][1] > 0) ch.push([pts[i][0], Math.log(pts[i][1] / pts[i - 1][1])]);
  const out: Point[] = [];
  for (let i = n - 1; i < ch.length; i++) {
    let m = 0;
    for (let j = i - n + 1; j <= i; j++) m += ch[j][1];
    m /= n;
    let v = 0;
    for (let j = i - n + 1; j <= i; j++) v += (ch[j][1] - m) ** 2;
    out.push([ch[i][0], Math.sqrt(v / (n - 1)) * 100]);
  }
  return out;
}

/* ---------- Półprzewodniki jako lider cyklu (#183, #188, #196) ---------- */

export interface LeaderState {
  /** obsunięcie od najwyższego zamknięcia z 52 tygodni, % (ujemne) */
  drawdown: number;
  /** zmiana relacji do S&P 500 w 3 miesiące, % (null bez S&P) */
  relSpx3m: number | null;
  /** SMA50 pod SMA200 */
  deathCross: boolean;
}

/** Stan lidera rynku (np. SOXX): obsunięcie, siła względem S&P 500 i krzyż śmierci. */
export function leaderState(px: Point[], spx: Point[]): LeaderState | null {
  if (px.length < 200) return null;
  const now = px[px.length - 1];
  let hi = 0;
  for (const [t, v] of px) if (t >= now[0] - 365 * DAY && v > hi) hi = v;
  const avg = (n: number): number => px.slice(-n).reduce((a, p) => a + p[1], 0) / n;
  let relSpx3m: number | null = null;
  const s0 = atOrBefore(spx, now[0]), s1 = atOrBefore(spx, now[0] - 91 * DAY), p1 = atOrBefore(px, now[0] - 91 * DAY);
  if (s0 && s1 && p1 && now[0] - s0[0] < 10 * DAY) relSpx3m = ((now[1] / s0[1]) / (p1[1] / s1[1]) - 1) * 100;
  return { drawdown: (now[1] / hi - 1) * 100, relSpx3m, deathCross: avg(50) < avg(200) };
}

/* ---------- Zwrot i Sharpe (#193) ---------- */

/** Średnioroczny zwrot (CAGR, %) i wskaźnik Sharpe'a (zwrot ponad `rf`% / roczna zmienność dziennych zmian) za `years` lat. */
export function returnSharpe(pts: Point[], years: number, rf = 0): { cagr: number; vol: number; sharpe: number } | null {
  if (pts.length < 30) return null;
  const end = pts[pts.length - 1][0];
  const win = pts.filter(([t]) => t >= end - years * YEAR);
  if (win.length < 30 || end - win[0][0] < years * YEAR * 0.97) return null;
  const r: number[] = [];
  for (let i = 1; i < win.length; i++) r.push(Math.log(win[i][1] / win[i - 1][1]));
  const m = r.reduce((a, x) => a + x, 0) / r.length;
  const sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1));
  const perYear = r.length / years;
  const vol = sd * Math.sqrt(perYear) * 100;
  const g = (Math.pow(win[win.length - 1][1] / win[0][1], 1 / years) - 1) * 100;
  return { cagr: g, vol, sharpe: vol > 0 ? (g - rf) / vol : 0 };
}

/* ---------- Prawo Metcalfe'a (#151) ---------- */

export interface MetcalfeRow { t: number; aa: number; mcap: number; supply: number }
export interface MetcalfeFit { a: number; b: number; sd: number; fair: number; low: number; high: number; z: number; at: number }

/**
 * Wartość sieci z aktywnych adresów: log(kapitalizacja) = a + b·log(adresy, średnia 30 dni), dopasowane metodą
 * najmniejszych kwadratów na całej historii. Pasmo = ±1 odchylenie reszt. Klasyczny Metcalfe zakłada b = 2;
 * dopasowanie zwykle daje mniej (sieć rośnie wolniej niż kwadrat liczby użytkowników).
 */
export function metcalfeFit(rows: MetcalfeRow[]): MetcalfeFit | null {
  const r = rows.filter((x) => x.aa > 0 && x.mcap > 0 && x.supply > 0).sort((p, q) => p.t - q.t);
  if (r.length < 100) return null;
  const xs: number[] = [], ys: number[] = [];
  // średnia z ostatnich 30 dni po czasie (działa i na danych dziennych, i na odchudzonych tygodniowych)
  let acc = 0, j = 0;
  for (let i = 0; i < r.length; i++) {
    acc += r[i].aa;
    while (r[j].t <= r[i].t - 30 * DAY) { acc -= r[j].aa; j++; }
    if (r[i].t - r[0].t >= 30 * DAY) { xs.push(Math.log(acc / (i - j + 1))); ys.push(Math.log(r[i].mcap)); }
  }
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const b = sxy / sxx, a = my - b * mx;
  let ss = 0;
  for (let i = 0; i < n; i++) ss += (ys[i] - a - b * xs[i]) ** 2;
  const sd = Math.sqrt(ss / (n - 2));
  const last = r[r.length - 1];
  const fit = a + b * xs[n - 1];
  return { a, b, sd, fair: Math.exp(fit) / last.supply, low: Math.exp(fit - sd) / last.supply, high: Math.exp(fit + sd) / last.supply, z: (ys[n - 1] - fit) / sd, at: last.t };
}

/* ---------- Kalkulatory planu (#201, #192, #184, #150) ---------- */

/** Rama Saylora: pieniądz do 4 mies., kredyt 4 mies.–4 lata, kapitał (BTC) ponad 4 lata. */
export function horizonPick(months: number): 'pieniądz' | 'kredyt' | 'kapitał' {
  return months < 4 ? 'pieniądz' : months <= 48 ? 'kredyt' : 'kapitał';
}

/** Ile miesięcy wytrzymasz bez sprzedaży BTC: poduszka / (koszty − dochód pasywny). Infinity, gdy dochód pokrywa koszty. */
export function cashflowBuffer(cushion: number, monthlyCost: number, passive: number): number {
  const gap = monthlyCost - passive;
  return gap <= 0 ? Infinity : cushion / gap;
}

/** Trzy koszyki Yusko: płynność, „stay-rich”, „get-rich” (środki przedziałów 10–15 / 70–80 / 10–15%). */
export function threeBuckets(total: number, liq = 0.125, get = 0.125): { liquidity: number; stayRich: number; getRich: number } {
  return { liquidity: total * liq, getRich: total * get, stayRich: total * (1 - liq - get) };
}

export interface DecemberRow {
  year: number;
  avg: number;
  r1: number | null;
  r2: number | null;
  r3: number | null;
  r4: number | null;
}

/** Macierz stóp zwrotu zakupu w grudniu w horyzontach 1, 2, 3 i 4 lat. */
export function decemberReturns(closes: Point[]): DecemberRow[] {
  const byYear = new Map<number, number[]>();
  for (const [t, p] of closes) {
    const d = new Date(t);
    if (d.getUTCMonth() === 11) {
      const y = d.getUTCFullYear();
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y)!.push(p);
    }
  }
  const years = Array.from(byYear.keys()).sort((a, b) => a - b);
  const decAvgs = new Map<number, number>();
  for (const y of years) {
    const arr = byYear.get(y)!;
    decAvgs.set(y, arr.reduce((s, v) => s + v, 0) / arr.length);
  }
  return years.map((y) => {
    const avg = decAvgs.get(y)!;
    const r1 = decAvgs.get(y + 1) != null ? (decAvgs.get(y + 1)! / avg - 1) * 100 : null;
    const r2 = decAvgs.get(y + 2) != null ? (decAvgs.get(y + 2)! / avg - 1) * 100 : null;
    const r3 = decAvgs.get(y + 3) != null ? (decAvgs.get(y + 3)! / avg - 1) * 100 : null;
    const r4 = decAvgs.get(y + 4) != null ? (decAvgs.get(y + 4)! / avg - 1) * 100 : null;
    return { year: y, avg, r1, r2, r3, r4 };
  });
}
