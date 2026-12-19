/**
 * Agregat rynku (prośba Saz, 19.12.2026): jedna liczba 0–1, która łączy wszystko, co aplikacja już liczy.
 * Sześć filarów, każdy już istnieje jako osobna karta, tu tylko je uśredniamy:
 *   cena BTC (model ryzyka), on-chain, nastroje, płynność (przypływ), stres i recesja, cykl 4-letni.
 * 0 = wszystko mówi „tanio i luźno”, 1 = wszystko rozgrzane i ciasne. Równe wagi, brakujący filar
 * pomijamy, potrzeba co najmniej trzech. Bez zaglądania w przyszłość: każdy punkt historii liczy się
 * tylko z danych znanych tego dnia (percentyle do dnia t, cykl tylko z wcześniejszych cykli).
 */
import { clamp01 } from './compass';
import { valueAt, type Point } from './stats';

const DAY = 86_400_000;

export type PillarId = 'price' | 'chain' | 'mood' | 'liq' | 'stress' | 'cycle';
export interface PillarDef { id: PillarId; name: string; color: string; note: string; group: 'boat' | 'tide' }

export const PILLARS: PillarDef[] = [
  { id: 'price', name: 'Cena BTC (model ryzyka)', color: '#f59e0b', group: 'boat', note: 'Ryzyko ceny z wybranego modelu: czas, średnia i zmienność.' },
  { id: 'chain', name: 'On-chain', color: '#a78bfa', group: 'boat', note: 'MVRV Z, MVRV, NUPL, Puell i koszt krótkich holderów.' },
  { id: 'mood', name: 'Nastroje', color: '#f472b6', group: 'boat', note: 'Fear & Greed i uwaga tłumu (Wikipedia, obrót).' },
  { id: 'liq', name: 'Płynność (przypływ)', color: '#38bdf8', group: 'tide', note: 'Dolar, płynność netto i globalna, spread HY, rentowności 10Y, S&P 500 vs 200W.' },
  { id: 'stress', name: 'Stres i recesja', color: '#ef4444', group: 'tide', note: 'NFCI, stres St. Louis Fed, spready, Sahm, krzywa 10Y–3M, kredyt, inflacja oczekiwana, dług, Fed vs neutralna.' },
  { id: 'cycle', name: 'Cykl 4-letni', color: '#22c55e', group: 'tide', note: 'Jakie ryzyko miał BTC w tym samym dniu po halvingu w poprzednich cyklach.' },
];

/** Początki cykli: genesis i halvingi (UTC). */
export const CYCLE_ANCHORS = [Date.UTC(2009, 0, 3), Date.UTC(2012, 10, 28), Date.UTC(2016, 6, 9), Date.UTC(2020, 4, 11), Date.UTC(2024, 3, 20)];

/** Średnia serii w oknie [a, b] albo null. */
function meanIn(s: Point[], a: number, b: number): number | null {
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m][0] < a) lo = m + 1; else hi = m; }
  let sum = 0, n = 0;
  for (let i = lo; i < s.length && s[i][0] <= b; i++) { sum += s[i][1]; n++; }
  return n ? sum / n : null;
}

/**
 * Ryzyko cyklu w dniu t: średnie ryzyko ceny w tym samym dniu cyklu (±15 dni) we wszystkich
 * WCZEŚNIEJSZYCH cyklach. Dla dzisiejszego dnia to „co zwykle działo się o tej porze cyklu”.
 */
export function cycleRiskAt(risk: Point[], t: number, anchors = CYCLE_ANCHORS): number | null {
  if (!risk.length) return null;
  let k = -1;
  for (let i = 0; i < anchors.length; i++) if (anchors[i] <= t) k = i;
  if (k < 1) return null;
  const d = t - anchors[k];
  const vals: number[] = [];
  for (let j = 0; j < k; j++) {
    const c = anchors[j] + d;
    if (c >= anchors[j + 1]) continue; // poprzedni cykl był krótszy niż obecny dzień
    const v = meanIn(risk, c - 15 * DAY, Math.min(c + 15 * DAY, t));
    if (v != null) vals.push(v);
  }
  return vals.length ? clamp01(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
}

export function cycleRiskSeries(risk: Point[], grid: number[], anchors = CYCLE_ANCHORS): Point[] {
  const out: Point[] = [];
  for (const t of grid) { const v = cycleRiskAt(risk, t, anchors); if (v != null) out.push([t, v]); }
  return out;
}

/** Nastroje w czasie: średnia z F&G/100 (dziennie) i ryzyka społecznego (miesięcznie, 0–1). */
export function moodSeries(fng: Point[], social: Point[], grid: number[]): Point[] {
  const out: Point[] = [];
  const f0 = fng[0]?.[0] ?? Infinity, s0 = social[0]?.[0] ?? Infinity;
  const fl = fng.at(-1)?.[0] ?? -Infinity, sl = social.at(-1)?.[0] ?? -Infinity;
  for (const t of grid) {
    const v: number[] = [];
    if (t >= f0 && t - fl < 10 * DAY) { const x = valueAt(fng, t); if (x != null) v.push(clamp01(x / 100)); }
    if (t >= s0 && t - sl < 62 * DAY) { const x = valueAt(social, t); if (x != null) v.push(clamp01(x)); }
    if (v.length) out.push([t, v.reduce((a, b) => a + b, 0) / v.length]);
  }
  return out;
}

/** Seria próbkowana na siatce (ostatnia znana wartość), żeby percentyle w czasie liczyły się szybko. */
export function sampleOn(s: Point[], grid: number[], maxGap = 120 * DAY): Point[] {
  const out: Point[] = [];
  if (!s.length) return out;
  for (const t of grid) {
    if (t < s[0][0]) continue;
    let lo = 0, hi = s.length - 1, a = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m][0] <= t) { a = m; lo = m + 1; } else hi = m - 1; }
    if (a >= 0 && t - s[a][0] <= maxGap) out.push([t, s[a][1]]);
  }
  return out;
}

/**
 * Percentyl w czasie bez zaglądania w przyszłość: w każdym punkcie miejsce wartości wśród
 * wszystkich wcześniejszych punktów tej serii (0–1). `badHigh=false` odwraca skalę.
 * `minN` = ile punktów historii potrzeba, zanim zaczniemy oceniać.
 */
export function expandingPercentile(s: Point[], badHigh: boolean, minN = 26): Point[] {
  const out: Point[] = [];
  const sorted: number[] = [];
  for (const [t, v] of s) {
    // wstaw do posortowanej listy
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
    sorted.splice(lo, 0, v);
    if (sorted.length < minN) continue;
    const p = lo / (sorted.length - 1);
    out.push([t, badHigh ? p : 1 - p]);
  }
  return out;
}

/** Średnia kilku serii 0–1 na siatce (np. składników stresu); punkt, gdy jest co najmniej `min` składników. */
export function meanOn(series: Point[][], grid: number[], min = 2, maxGap = 120 * DAY): Point[] {
  const out: Point[] = [];
  for (const t of grid) {
    let sum = 0, n = 0;
    for (const s of series) {
      if (!s.length || t < s[0][0]) continue;
      const i = lastIdx(s, t);
      if (i < 0 || t - s[i][0] > maxGap) continue;
      sum += s[i][1]; n++;
    }
    if (n >= min) out.push([t, sum / n]);
  }
  return out;
}

function lastIdx(s: Point[], t: number): number {
  let lo = 0, hi = s.length - 1, a = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m][0] <= t) { a = m; lo = m + 1; } else hi = m - 1; }
  return a;
}

/** Siatka czasu: co `stepDays` od `from` do `to` (plus sam koniec). */
export function timeGrid(from: number, to: number, stepDays = 7): number[] {
  const g: number[] = [];
  const start = Math.floor(from / DAY) * DAY;
  for (let t = start; t < to; t += stepDays * DAY) g.push(t);
  if (!g.length || to - g[g.length - 1] > DAY / 2) g.push(to);
  return g;
}

export type PillarSeries = Partial<Record<PillarId, Point[]>>;

/** Agregat w czasie: równa średnia dostępnych filarów (co najmniej `min`). */
export function aggregateSeries(p: PillarSeries, grid: number[], min = 3): Point[] {
  const list = PILLARS.map((d) => p[d.id] ?? []).filter((s) => s.length);
  return meanOn(list, grid, min, 120 * DAY);
}

export type PillarNow = Partial<Record<PillarId, number | null>>;

/** Agregat teraz z bieżących odczytów filarów. */
export function aggregateNow(now: PillarNow, min = 3): { total: number | null; n: number } {
  const v = PILLARS.map((d) => now[d.id]).filter((x): x is number => x != null && Number.isFinite(x));
  return { total: v.length >= min ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length };
}

/** Krótki werdykt słowami (bez prognozy ceny). */
export function aggregateVerdict(v: number | null): { title: string; text: string; cls: string } | null {
  if (v == null) return null;
  if (v < 0.25) return { title: 'Prawie wszystko mówi: tanio i luźno', text: 'Większość filarów jest nisko. Historycznie takie okresy były dobre do spokojnego kupowania, ale dno potrafi trwać miesiącami.', cls: 'ok' };
  if (v < 0.42) return { title: 'Raczej sprzyja', text: 'Przeważają sygnały chłodne. Rynek nie jest przegrzany, plan DCA ma przewagę.', cls: 'ok' };
  if (v < 0.58) return { title: 'Środek: sygnały mieszane', text: 'Część filarów sprzyja, część przeszkadza. Warto patrzeć, który filar się przesuwa.', cls: 'wa' };
  if (v < 0.75) return { title: 'Robi się gorąco', text: 'Przeważają sygnały ciepłe albo ciasne. Mniej kupować, pilnować planu realizacji zysków.', cls: 'wa' };
  return { title: 'Prawie wszystko rozgrzane', text: 'Większość filarów jest wysoko. Historycznie takie okresy były blisko szczytów albo przed zacieśnieniem.', cls: 'er' };
}

/** Który filar najbardziej ciągnie w górę i w dół względem reszty. */
export function pillarExtremes(now: PillarNow): { hot: PillarDef | null; cold: PillarDef | null } {
  const have = PILLARS.filter((d) => now[d.id] != null);
  if (have.length < 2) return { hot: null, cold: null };
  const by = [...have].sort((a, b) => (now[a.id] as number) - (now[b.id] as number));
  return { cold: by[0], hot: by[by.length - 1] };
}

/** Krótka nazwa filaru (bez dopisku w nawiasie), np. „Płynność”. */
export const pillarShort = (d: PillarDef): string => d.name.replace(/\s*\(.*\)$/, '');

/**
 * Zgodność filarów: średnia ukrywa rozjazd, a rozjazd to często najcenniejsza informacja
 * (np. „łódka tania, przypływ ciasny”). Rozrzut = najwyższy − najniższy filar.
 */
export function pillarAgreement(now: PillarNow, wide = 0.4): { spread: number; split: boolean; cold: PillarDef; hot: PillarDef } | null {
  const { hot, cold } = pillarExtremes(now);
  if (!hot || !cold) return null;
  const spread = (now[hot.id] as number) - (now[cold.id] as number);
  return { spread, split: spread >= wide, cold, hot };
}

/**
 * Linia agregatu na Pulpicie (Saz, 19.12.2026): „bliżej kryzysu czy dalej od kryzysu”.
 * Te same sześć filarów, ale ułożone w jedną oś koniunktury: 0 = kryzys (tanio, strach, ciasna
 * płynność, wysoki stres), 1 = dodruk i pompowanie (drogo, chciwość, luźna płynność, spokój).
 * Płynność i stres liczą się odwrotnie niż w ryzyku, bo ciasno i nerwowo = bliżej kryzysu.
 */
export const PULSE_FLIP: ReadonlySet<PillarId> = new Set<PillarId>(['liq', 'stress']);

const flip = (id: PillarId, v: number): number => (PULSE_FLIP.has(id) ? 1 - v : v);

/** Filary przeliczone na oś kryzys (0) – pompowanie (1). */
export function pulseParts(now: PillarNow): PillarNow {
  const out: PillarNow = {};
  for (const d of PILLARS) { const v = now[d.id]; out[d.id] = v == null || !Number.isFinite(v) ? null : flip(d.id, v); }
  return out;
}

export function pulseNow(now: PillarNow, min = 3): { total: number | null; n: number } {
  return aggregateNow(pulseParts(now), min);
}

export function pulseSeries(p: PillarSeries, grid: number[], min = 3): Point[] {
  const q: PillarSeries = {};
  for (const d of PILLARS) { const s = p[d.id]; if (s) q[d.id] = s.map(([t, v]) => [t, flip(d.id, v)] as Point); }
  return aggregateSeries(q, grid, min);
}

/** Strefy linii: dół czerwony (kryzys), góra zielona (pompowanie). */
export const PULSE_ZONES: Array<{ to: number; name: string; color: string }> = [
  { to: 0.3, name: 'Blisko kryzysu', color: '#ef4444' },
  { to: 0.45, name: 'Słabnie', color: '#f59e0b' },
  { to: 0.55, name: 'Środek', color: '#94a3b8' },
  { to: 0.7, name: 'Ożywienie', color: '#84cc16' },
  { to: 1.01, name: 'Pompowanie', color: '#22c55e' },
];

export const pulseZone = (v: number): { name: string; color: string } => PULSE_ZONES.find((z) => v < z.to) ?? PULSE_ZONES[PULSE_ZONES.length - 1];

/** Kierunek w ostatnich dniach: góra / dół / bok (próg 0,03 na 30 dni). */
export function pulseTrend(now: number | null, before: number | null, eps = 0.03): 'up' | 'down' | 'flat' | null {
  if (now == null || before == null) return null;
  const d = now - before;
  return d > eps ? 'up' : d < -eps ? 'down' : 'flat';
}

/** Który filar najmocniej pchnął linię w górę i który w dół (zmiana na osi kryzys–pompowanie). */
export function pulseMovers(now: PillarNow, before: PillarNow): { up: PillarDef | null; down: PillarDef | null } {
  const a = pulseParts(now), b = pulseParts(before);
  let up: PillarDef | null = null, down: PillarDef | null = null, du = 0.02, dd = -0.02;
  for (const d of PILLARS) {
    const x = a[d.id], y = b[d.id];
    if (x == null || y == null) continue;
    if (x - y > du) { du = x - y; up = d; }
    if (x - y < dd) { dd = x - y; down = d; }
  }
  return { up, down };
}

/** Jedno zdanie, które uczy: gdzie jesteśmy i co to historycznie znaczyło (bez prognozy ceny). */
export function pulseLesson(v: number | null): string {
  if (v == null) return 'Czekam na co najmniej trzy filary.';
  if (v < 0.3) return 'Tak wyglądał rynek w kryzysach i na dnach (2015, 2018, 2022): strach, tanio, ciasno. Dla cierpliwych to był czas spokojnego kupowania.';
  if (v < 0.45) return 'Rynek chłodnieje: ceny i nastroje słabną albo płynność się zacieśnia. Warto patrzeć, czy linia dalej schodzi ku czerwieni.';
  if (v < 0.55) return 'Ani kryzys, ani hossa. Kierunek linii mówi teraz więcej niż jej poziom.';
  if (v < 0.7) return 'Rynek się rozgrzewa: płynność pomaga, ceny i nastroje rosną. Tak zwykle wygląda środek hossy.';
  return 'Tak wyglądały szczyty dodruku i euforii (2013, 2017, 2021). Im wyżej, tym bliżej końca imprezy, a nie początku.';
}
