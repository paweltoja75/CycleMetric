/**
 * Model ilustracyjny nakładających się cykli (hossa = +1, bessa = −1), przeniesiony
 * z symulacji „Fale cykli: hossy i bessy” z projektu CycleMetric By SAZ.
 * Fazy zakotwiczone w datach z literatury. Nie służy do prognoz.
 */

export type Turn = [number, number]; // [rok, +1 szczyt / −1 dołek]

export interface Wave { name: string; period: string; color: string; turns: Turn[] }

function periodic(P: number, anchor: number): Turn[] {
  const r: Turn[] = [];
  for (let k = -500; k <= 500; k++) {
    const t = anchor + (k * P) / 2;
    if (t > 1500 && t < 2300) r.push([t, Math.abs(k) % 2 ? -1 : 1]);
  }
  return r;
}

function fromList(L: number[], s: number): Turn[] {
  const r: Turn[] = [];
  const n = L.length;
  for (let i = 0; i < n; i++) {
    r.push([L[i], s]);
    if (i < n - 1) r.push([(L[i] + L[i + 1]) / 2, -s]);
  }
  r.unshift([L[0] - (L[1] - L[0]) / 2, -s]);
  r.push([L[n - 1] + (L[n - 1] - L[n - 2]) / 2, -s]);
  return r;
}

function bennerYears(): number[] {
  const B = [1953];
  for (let y = 1953, i = 0; y < 2200; i++) { y += [9, 10, 8][i % 3]; B.push(y); }
  for (let y = 1953, i = 0; y > 1700; i++) { y -= [8, 10, 9][i % 3]; B.unshift(y); }
  return B;
}

export const WAVES: Wave[] = [
  { name: 'Prezydencki USA', period: '4 lata', color: '#ef4444', turns: periodic(4, 2028.3) },
  { name: 'Wyborczy PL', period: '4 lata', color: '#f97316', turns: periodic(4, 2027.8) },
  { name: 'Kitchin', period: '3,3 roku', color: '#eab308', turns: periodic(3.33, 2022.8 + 1.665) },
  { name: 'Juglar', period: '9 lat', color: '#84cc16', turns: periodic(9, 2009.2 + 4.5) },
  { name: 'Benner', period: '8-9-10 lat', color: '#22c55e', turns: fromList(bennerYears(), 1) },
  { name: 'Nieruchomości', period: '18,6 roku', color: '#14b8a6', turns: periodic(18.6, 2007) },
  { name: 'Kondratiew', period: 'ok. 53 lat', color: '#3b82f6', turns: fromList([1765, 1815, 1873, 1920, 1973, 2026, 2078, 2130], 1) },
  { name: 'Cykl 92-letni', period: '92 lata', color: '#8b5cf6', turns: periodic(92, 1986) },
  { name: 'Hegemonia (Modelski)', period: 'ok. 100 lat', color: '#d946ef', turns: fromList([1609, 1713, 1815, 1945, 2065, 2165], 1) },
  { name: 'Saeculum (Strauss–Howe)', period: 'ok. 82 lata', color: '#ec4899', turns: fromList([1781, 1865, 1945, 2027, 2107], -1) },
];

/** Wartość fali w roku t: płynne (kosinusowe) przejście między punktami zwrotnymi. */
export function waveValue(turns: Turn[], t: number): number {
  const n = turns.length;
  if (t <= turns[0][0]) return turns[0][1];
  if (t >= turns[n - 1][0]) return turns[n - 1][1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (turns[m][0] <= t) lo = m; else hi = m; }
  const u = (t - turns[lo][0]) / (turns[hi][0] - turns[lo][0]);
  return turns[lo][1] + ((turns[hi][1] - turns[lo][1]) * (1 - Math.cos(Math.PI * u))) / 2;
}

export function average(waves: Wave[], t: number): number {
  if (!waves.length) return 0;
  return waves.reduce((s, w) => s + waveValue(w.turns, t), 0) / waves.length;
}

export function countIn(waves: Wave[], t: number, sign: 1 | -1): number {
  return waves.filter((w) => waveValue(w.turns, t) * sign > 0.3).length;
}

/** Najmocniejsze zbieżności (lokalne ekstrema średniej) po roku `from`. */
export function convergences(waves: Wave[], from: number, to = 2100): { highs: Array<[number, number]>; lows: Array<[number, number]> } {
  const highs: Array<[number, number]> = [], lows: Array<[number, number]> = [];
  for (let t = from + 0.1; t < to; t += 0.1) {
    const p = average(waves, t - 0.1), c = average(waves, t), n = average(waves, t + 0.1);
    if (c < p && c <= n) lows.push([t, c]);
    if (c > p && c >= n) highs.push([t, c]);
  }
  const top = (L: Array<[number, number]>, sg: number) => [...L].sort((a, b) => sg * (b[1] - a[1])).slice(0, 3).sort((a, b) => a[0] - b[0]);
  return { highs: top(highs, 1), lows: top(lows, -1) };
}

export const yearNow = (now = Date.now()): number => {
  const d = new Date(now);
  return d.getUTCFullYear() + (d.getUTCMonth() + d.getUTCDate() / 31) / 12;
};
