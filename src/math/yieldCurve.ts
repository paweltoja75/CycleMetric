import { valueAt, type Point } from './stats';

/**
 * Krzywa rentowności obligacji USA: kształt krzywej, jej reżim (steepener / flattener),
 * licznik odwrócenia 10Y–3M i prawdopodobieństwo recesji z modelu NY Fed.
 * Wszystko z darmowych serii FRED (DGS1MO … DGS30, T10Y3M).
 */

const DAY = 86_400_000;

export interface Tenor { id: string; label: string; months: number }

/** Terminy rysowane na krzywej (od bonu 1-mies. do obligacji 30-letniej). */
export const TENORS: Tenor[] = [
  { id: 'DGS1MO', label: '1M', months: 1 },
  { id: 'DGS3MO', label: '3M', months: 3 },
  { id: 'DGS6MO', label: '6M', months: 6 },
  { id: 'DGS1', label: '1Y', months: 12 },
  { id: 'DGS2', label: '2Y', months: 24 },
  { id: 'DGS5', label: '5Y', months: 60 },
  { id: 'DGS10', label: '10Y', months: 120 },
  { id: 'DGS30', label: '30Y', months: 360 },
];

/** Krzywa w dniu t: rentowność każdego terminu (ostatni odczyt nie starszy niż 10 dni, inaczej null). */
export function curveAt(get: (id: string) => Point[] | undefined, t: number): Array<number | null> {
  return TENORS.map((x) => {
    const s = get(x.id) ?? [];
    let lo = 0, hi = s.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m][0] <= t) { k = m; lo = m + 1; } else hi = m - 1; }
    return k >= 0 && t - s[k][0] <= 10 * DAY ? s[k][1] : null;
  });
}

export type RegimeId = 'bull-steep' | 'bear-steep' | 'bull-flat' | 'bear-flat' | 'up' | 'down' | 'calm';

export interface Regime {
  id: RegimeId;
  name: string;
  /** co się dzieje */
  text: string;
  /** co to historycznie znaczyło dla BTC i aktywów ryzykownych */
  btc: string;
  tone: 'ok' | 'wa' | 'er' | '';
  /** zmiana 2Y i 10Y w pp w oknie */
  d2: number;
  d10: number;
}

export const REGIMES: Record<RegimeId, Omit<Regime, 'id' | 'd2' | 'd10'>> = {
  'bull-steep': {
    name: 'Bull steepener', tone: 'wa',
    text: 'Krótkie stopy spadają szybciej niż długie: rynek wycenia cięcia Fed.',
    btc: 'Często tuż przed recesją albo na jej początku. Najpierw bywa nerwowo, potem tania gotówka pomaga aktywom ryzykownym.',
  },
  'bear-steep': {
    name: 'Bear steepener', tone: 'er',
    text: 'Długie stopy rosną szybciej niż krótkie: rynek boi się długu i inflacji.',
    btc: 'Najtrudniejszy układ dla BTC i akcji wzrostowych: rośnie „grawitacja” obligacji.',
  },
  'bull-flat': {
    name: 'Bull flattener', tone: '',
    text: 'Długie stopy spadają szybciej: kapitał ucieka do bezpiecznych obligacji.',
    btc: 'Rynek gra spowolnienie. Niższa 10Y z czasem pomaga, ale strach zwykle najpierw ciąży ryzyku.',
  },
  'bear-flat': {
    name: 'Bear flattener', tone: 'wa',
    text: 'Krótkie stopy rosną szybciej: Fed zaciska albo rynek wycenia podwyżki.',
    btc: 'Zacieśnianie: płynność maleje, aktywa ryzykowne mają wiatr w oczy.',
  },
  up: {
    name: 'Równoległy wzrost', tone: 'wa',
    text: 'Cała krzywa idzie w górę o podobną wartość.',
    btc: 'Droższy pieniądz na wszystkich terminach. Zwykle ciąży BTC.',
  },
  down: {
    name: 'Równoległy spadek', tone: 'ok',
    text: 'Cała krzywa idzie w dół o podobną wartość.',
    btc: 'Tańszy pieniądz na wszystkich terminach. Zwykle sprzyja BTC.',
  },
  calm: {
    name: 'Spokój', tone: 'ok',
    text: 'Krzywa prawie się nie zmieniła.',
    btc: 'Obligacje nie wysyłają dziś mocnego sygnału.',
  },
};

/**
 * Reżim krzywej z 3-mies. zmian 2Y i 10Y (metoda z desków obligacji).
 * Zmiana nachylenia = Δ10Y − Δ2Y, zmiana poziomu = średnia z obu.
 * „bull” = poziom spada (ceny obligacji rosną), „bear” = poziom rośnie.
 */
export function curveRegime(y2: Point[], y10: Point[], days = 91, now?: number): Regime | null {
  if (!y2.length || !y10.length) return null;
  const t = now ?? Math.min(y2[y2.length - 1][0], y10[y10.length - 1][0]);
  const a2 = valueAt(y2, t), a10 = valueAt(y10, t), b2 = valueAt(y2, t - days * DAY), b10 = valueAt(y10, t - days * DAY);
  if (a2 == null || a10 == null || b2 == null || b10 == null) return null;
  const d2 = a2 - b2, d10 = a10 - b10;
  const slope = d10 - d2, level = (d10 + d2) / 2;
  let id: RegimeId;
  if (Math.abs(slope) < 0.1) id = Math.abs(level) < 0.15 ? 'calm' : level > 0 ? 'up' : 'down';
  else if (slope > 0) id = level < 0 ? 'bull-steep' : 'bear-steep';
  else id = level < 0 ? 'bull-flat' : 'bear-flat';
  return { id, ...REGIMES[id], d2, d10 };
}

export interface Inversion {
  /** ostatni odczyt spreadu (pp) */
  now: number;
  /** spread teraz poniżej zera */
  inverted: boolean;
  /** początek obecnego odwrócenia (gdy trwa) */
  since: number | null;
  /** data powrotu nad zero po odwróceniu dłuższym niż 180 dni (krótkie epizody pomijamy) (gdy już nie trwa) */
  uninvertedAt: number | null;
  /** ile dni trwało ostatnie zakończone odwrócenie */
  lastLength: number | null;
}

/**
 * Licznik odwrócenia krzywej. Krótkie zanurzenia pod zero (do 10 dni nad kreską w środku) łączymy
 * w jedno odwrócenie. Historycznie recesja przychodziła zwykle po powrocie nad zero, nie w trakcie.
 */
export function inversionClock(spread: Point[]): Inversion | null {
  if (!spread.length) return null;
  const runs: Array<[number, number]> = [];
  let start: number | null = null, lastNeg = 0;
  for (const [t, v] of spread) {
    if (v < 0) {
      if (start == null || t - lastNeg > 10 * DAY) {
        if (start != null) runs.push([start, lastNeg]);
        start = t;
      }
      lastNeg = t;
    }
  }
  const nowT = spread[spread.length - 1][0];
  const now = spread[spread.length - 1][1];
  if (start != null) {
    if (now < 0 || nowT - lastNeg <= 10 * DAY) return { now, inverted: now < 0, since: start, uninvertedAt: null, lastLength: runs.length ? Math.round((runs[runs.length - 1][1] - runs[runs.length - 1][0]) / DAY) : null };
    runs.push([start, lastNeg]);
  }
  const long = [...runs].reverse().find(([a, b]) => b - a > 180 * DAY);
  const after = long ? spread.find(([t, v]) => t > long[1] && v >= 0) : undefined;
  return { now, inverted: false, since: null, uninvertedAt: after ? after[0] : null, lastLength: long ? Math.round((long[1] - long[0]) / DAY) : null };
}

/** Dystrybuanta rozkładu normalnego (przybliżenie Abramowitza–Steguna 26.2.17, błąd < 7,5e-8). */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp(-x * x / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

/**
 * Prawdopodobieństwo recesji w USA za 12 miesięcy z modelu NY Fed (Estrella i Mishkin, 1996):
 * P = Φ(−0,5333 − 0,6330 × spread), gdzie spread to miesięczna średnia 10Y − 3M w pp.
 */
export const recessionProb = (spread: number): number => normCdf(-0.5333 - 0.633 * spread);

/** Historia prawdopodobieństwa: dla każdego miesiąca średnia spreadu z tego miesiąca. */
export function recessionProbSeries(spread: Point[]): Point[] {
  const out: Point[] = [];
  let key = '', sum = 0, n = 0, lastT = 0;
  const flush = () => { if (n) out.push([lastT, recessionProb(sum / n)]); };
  for (const [t, v] of spread) {
    const d = new Date(t);
    const k = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    if (k !== key) { flush(); key = k; sum = 0; n = 0; }
    sum += v; n++; lastT = t;
  }
  flush();
  return out;
}

/** Bieżące prawdopodobieństwo: średnia spreadu z ostatnich 30 dni. */
export function recessionProbNow(spread: Point[]): number | null {
  if (!spread.length) return null;
  const t = spread[spread.length - 1][0] - 30 * DAY;
  const w = spread.filter(([x]) => x > t);
  return w.length ? recessionProb(w.reduce((a, p) => a + p[1], 0) / w.length) : null;
}

/**
 * Jedno zdanie o obligacjach do Memo dnia i „Rano w 30 s”.
 */
export function bondSentence(get: (id: string) => Point[] | undefined): string | null {
  const r = curveRegime(get('DGS2') ?? [], get('DGS10') ?? []);
  const inv = inversionClock(get('T10Y3M') ?? []);
  const p = recessionProbNow(get('T10Y3M') ?? []);
  if (!r && p == null) return null;
  const parts: string[] = [];
  if (r) parts.push(`krzywa: ${r.name.toLowerCase()} (2Y ${r.d2 >= 0 ? '+' : ''}${r.d2.toFixed(2).replace('.', ',')}, 10Y ${r.d10 >= 0 ? '+' : ''}${r.d10.toFixed(2).replace('.', ',')} pp w 3 mies.)`);
  if (inv?.inverted) parts.push('10Y–3M odwrócona');
  else if (inv?.uninvertedAt && Date.now() - inv.uninvertedAt < 548 * DAY) parts.push(`10Y–3M wróciła nad zero ${Math.round((Date.now() - inv.uninvertedAt) / DAY)} dni temu`);
  if (p != null) parts.push(`recesja w 12 mies. wg NY Fed ${Math.round(p * 100)}%`);
  const s = parts.join(', ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}
