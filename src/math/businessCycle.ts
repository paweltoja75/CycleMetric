import { valueAt, yoy, type Point } from './stats';

const DAY = 86_400_000;

/**
 * Zegar cyklu koniunktury i kolejność dołków.
 * Wszystko liczone z publicznych serii FRED (UNRATE, ICSA, CPIAUCSL, T10Y2Y) i cen.
 * Metody są publiczne i proste: reguła Sahm (Claudia Sahm, 2019), trend wniosków o zasiłek,
 * stan krzywej rentowności i „zegar inwestycyjny” (wzrost vs inflacja, kierunek zmian).
 */

/** Średnia z ostatnich n punktów serii do indeksu i włącznie. */
function avgBack(s: Point[], i: number, n: number): number | null {
  if (i - n + 1 < 0) return null;
  let sum = 0;
  for (let k = i - n + 1; k <= i; k++) sum += s[k][1];
  return sum / n;
}

/**
 * Reguła Sahm: 3-miesięczna średnia bezrobocia minus minimum takiej średniej z poprzednich 12 miesięcy.
 * Odczyt ≥ 0,5 pp historycznie oznaczał, że recesja już trwa.
 */
export function sahmSeries(unrate: Point[]): Point[] {
  const ma: Point[] = [];
  for (let i = 0; i < unrate.length; i++) {
    const a = avgBack(unrate, i, 3);
    if (a != null) ma.push([unrate[i][0], a]);
  }
  const out: Point[] = [];
  for (let i = 12; i < ma.length; i++) {
    let mn = Infinity;
    for (let k = i - 12; k < i; k++) mn = Math.min(mn, ma[k][1]);
    out.push([ma[i][0], ma[i][1] - mn]);
  }
  return out;
}

export interface ClaimsSignal { avg4: number; low52: number; vsLow: number; trend: 'up' | 'down' | 'flat' }

/** Wnioski o zasiłek: średnia 4-tyg. względem minimum z roku i kierunek względem średniej 26-tyg. */
export function newHomeSalesSignal(hsn: Point[]): { now: number; yoy: number; fromPeak: number; peakYear: number } | null {
  if (hsn.length < 80) return null;
  const last = hsn[hsn.length - 1];
  const prev = hsn[hsn.length - 13];
  const win = hsn.filter(([t]) => t >= last[0] - 6 * 365 * 86_400_000);
  const peak = win.reduce((m, p) => (p[1] > m[1] ? p : m), win[0]);
  return { now: last[1], yoy: (last[1] / prev[1] - 1) * 100, fromPeak: (last[1] / peak[1] - 1) * 100, peakYear: new Date(peak[0]).getUTCFullYear() };
}

export function claimsSignal(icsa: Point[]): ClaimsSignal | null {
  if (icsa.length < 52) return null;
  const n = icsa.length - 1;
  const avg4 = avgBack(icsa, n, 4)!;
  const avg26 = avgBack(icsa, n, 26)!;
  let low52 = Infinity;
  for (let i = 3; i < icsa.length; i++) {
    if (icsa[i][0] < icsa[n][0] - 365 * DAY) continue;
    low52 = Math.min(low52, avgBack(icsa, i, 4)!);
  }
  const r = avg4 / avg26 - 1;
  return { avg4, low52, vsLow: (avg4 / low52 - 1) * 100, trend: r > 0.03 ? 'up' : r < -0.03 ? 'down' : 'flat' };
}

export interface CurveState { now: number; invertedDays: number; lastInverted: number | null; phase: 'inverted' | 'steepening' | 'normal' }

/**
 * Krzywa 10Y–2Y. Odwrócenie (poniżej zera) wyprzedzało recesje, ale samą recesję zwykle poprzedzało
 * „odwracanie odwrócenia”, czyli powrót nad zero po długim okresie pod kreską.
 */
export function curveState(curve: Point[], now = curve.length ? curve[curve.length - 1][0] : 0): CurveState | null {
  if (!curve.length) return null;
  const v = curve[curve.length - 1][1];
  let invertedDays = 0;
  let lastInverted: number | null = null;
  const from = now - 2 * 365 * DAY;
  const seen = new Set<number>();
  for (const [t, x] of curve) {
    if (x < 0) {
      lastInverted = t;
      if (t >= from) seen.add(Math.floor(t / DAY));
    }
  }
  invertedDays = seen.size;
  const phase = v < 0 ? 'inverted' : lastInverted != null && now - lastInverted < 548 * DAY ? 'steepening' : 'normal';
  return { now: v, invertedDays, lastInverted, phase };
}

export type Phase = 'recovery' | 'overheat' | 'stagflation' | 'reflation';

/**
 * `best`: co w tej fazie historycznie radziło sobie najlepiej, wg „Investment Clock” (Merrill Lynch, 2004,
 * dane USA 1973–2004) i podobnych modeli reżimów (np. GRID w 42 Macro). Średnie z dekad, nie reguła na każdy rok.
 */
export const PHASES: Record<Phase, { name: string; text: string; btc: string; best: string }> = {
  recovery: { name: 'Ożywienie', text: 'Gospodarka przyspiesza, inflacja słabnie.', btc: 'Historycznie najlepsza faza dla akcji i aktywów ryzykownych.', best: 'akcje (zwłaszcza wzrostowe i technologiczne), BTC; najsłabiej surowce' },
  overheat: { name: 'Przegrzanie', text: 'Gospodarka przyspiesza, inflacja rośnie.', btc: 'Banki centralne zaczynają hamować. Surowce silne, ryzyko rośnie.', best: 'surowce i energia, akcje cykliczne; najsłabiej obligacje' },
  stagflation: { name: 'Stagflacja', text: 'Gospodarka zwalnia, inflacja rośnie.', btc: 'Najtrudniejsza faza: Fed nie może łatwo pomóc. Gotówka i ostrożność.', best: 'gotówka i krótkie bony, złoto; najsłabiej akcje' },
  reflation: { name: 'Spowolnienie', text: 'Gospodarka zwalnia, inflacja słabnie.', btc: 'Fed zwykle tnie stopy. Obligacje silne, aktywa ryzykowne szukają dna.', best: 'długie obligacje, potem akcje defensywne; najsłabiej surowce' },
};

export interface ClockPoint { t: number; growth: number; infl: number; phase: Phase }

/**
 * Punkt na zegarze w chwili t.
 * Wzrost: spadek bezrobocia (3-mies. średnia vs 6 mies. wcześniej, w pp, odwrócony)
 *   plus spadek wniosków o zasiłek (13-tyg. średnia vs 26 tyg. wcześniej, w %/10)
 *   plus wzrost produkcji przemysłowej (3-mies. średnia vs 6 mies. wcześniej, w %/2), gdy jest.
 * Inflacja: zmiana CPI r/r względem odczytu sprzed 6 miesięcy (pp).
 */
export function clockAt(t: number, unrate: Point[], icsa: Point[], cpi: Point[], indpro: Point[] = []): ClockPoint | null {
  const ur = unrate.filter((p) => p[0] <= t);
  const ic = icsa.filter((p) => p[0] <= t);
  const cy = yoy(cpi.filter((p) => p[0] <= t));
  if (ur.length < 9 || cy.length < 7) return null;
  const u0 = avgBack(ur, ur.length - 1, 3)!;
  const u6 = avgBack(ur, ur.length - 7, 3);
  if (u6 == null) return null;
  let claims = 0;
  if (ic.length >= 40) {
    const c0 = avgBack(ic, ic.length - 1, 13)!;
    const c6 = avgBack(ic, ic.length - 27, 13);
    if (c6) claims = (c0 / c6 - 1) * 100;
  }
  // pomysł 18.12.2026: produkcja przemysłowa (INDPRO) jako trzecia miara wzrostu, 3-mies. średnia vs 6 mies. wcześniej, w %/2
  let prod = 0;
  const ip = indpro.filter((p) => p[0] <= t);
  if (ip.length >= 10) {
    const p0 = avgBack(ip, ip.length - 1, 3)!;
    const p6 = avgBack(ip, ip.length - 7, 3);
    if (p6) prod = (p0 / p6 - 1) * 100;
  }
  const growth = -(u0 - u6) * 2 - claims / 10 + prod / 2;
  const i0 = cy[cy.length - 1][1];
  const i6 = valueAt(cy, cy[cy.length - 1][0] - 182 * DAY);
  if (i6 == null) return null;
  const infl = i0 - i6;
  const phase: Phase = growth >= 0 ? (infl >= 0 ? 'overheat' : 'recovery') : infl >= 0 ? 'stagflation' : 'reflation';
  return { t, growth, infl, phase };
}

/** Ślad zegara: punkt na koniec każdego z ostatnich `months` miesięcy plus teraz. */
export function clockTrail(unrate: Point[], icsa: Point[], cpi: Point[], months = 12, now = Date.now(), indpro: Point[] = []): ClockPoint[] {
  const out: ClockPoint[] = [];
  for (let m = months; m >= 1; m--) {
    const d = new Date(now);
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - m + 1, 1) - 1;
    const p = clockAt(t, unrate, icsa, cpi, indpro);
    if (p) out.push(p);
  }
  const p = clockAt(now, unrate, icsa, cpi, indpro);
  if (p) out.push(p);
  return out;
}

export interface Turn { low: Point; daysSinceLow: number; offLow: number; fromHigh: number; turned: boolean }

export function tdspSignal(pts: Point[]): { now: number; yoy: number | null; at: number } | null {
  if (pts.length < 5) return null;
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 5];
  return { now: last[1], yoy: prev ? last[1] - prev[1] : null, at: last[0] };
}

/**
 * Czy aktywo „odbiło od dna”: minimum z ostatnich 2 lat jest starsze niż 60 dni,
 * a cena jest ponad 15% nad nim (albo dołek leży na początku okna, czyli aktywo rośnie od 2 lat). Używane do kolejności dołków (złoto → akcje → BTC).
 */
export function assetTurn(s: Point[], now = s.length ? s[s.length - 1][0] : 0): Turn | null {
  const w = s.filter((p) => p[0] >= now - 730 * DAY && p[0] <= now);
  if (w.length < 30) return null;
  let low = w[0], high = w[0];
  for (const p of w) {
    if (p[1] < low[1]) low = p;
    if (p[1] > high[1]) high = p;
  }
  const last = w[w.length - 1][1];
  const daysSinceLow = Math.floor((now - low[0]) / DAY);
  const offLow = (last / low[1] - 1) * 100;
  return { low, daysSinceLow, offLow, fromHigh: (last / high[1] - 1) * 100, turned: daysSinceLow > 60 && (offLow > 15 || low[0] - w[0][0] < 30 * DAY) };
}
