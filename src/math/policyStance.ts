/**
 * Licznik polityki pieniężnej Fed: jastrząb (0) – gołąb (100). Pomysł Saz, 23.12.2026.
 *
 * Liczy tylko z oficjalnych danych, które Fed bierze pod uwagę: ostatnie ruchy stóp, inflacja, praca, płace,
 * wydatki, PKB, oraz z tego, czego spodziewa się rynek obligacji.
 * Każdy składnik daje nacisk od −1 (gołębi: luzowanie) do +1 (jastrzębi: zacieśnianie). Średnia ważona
 * trafia na skalę 0–100 jak w indeksie strachu i chciwości: po lewej jastrząb, po prawej gołąb.
 * Historia używa tylko danych opublikowanych do danego dnia (terminy z kalendarza albo typowe opóźnienie),
 * ale w ich dzisiejszej, zrewidowanej wersji. Bez DOM.
 */
import type { EventKind } from '../data/macroSchedule';
import { valueAt, yoy, type Point } from './stats';

const DAY = 86_400_000;

export type Get = (id: string) => Point[] | undefined;
/** Kiedy opublikowano dane za okres zaczynający się w `ref` (null = nie wiadomo, bierzemy typowe opóźnienie). */
export type PubDate = (kind: EventKind, ref: number) => number | null;

/** Dane z kalendarza oraz dwa odczyty rynku: 2-latki względem stopy Fed i oczekiwana inflacja. */
export type PartKind = EventKind | 'mkt' | 'bei';
export interface StancePart { kind: PartKind; name: string; weight: number; push: number | null }
export interface Stance { score: number; n: number; parts: StancePart[] }

export const STANCE_WEIGHTS: Array<[PartKind, string, number]> = [
  ['fomc', 'Ruchy stóp Fed (6 mies.)', 20],
  ['pce', 'Inflacja PCE bazowa', 15],
  ['ccpi', 'Inflacja CPI bazowa', 12],
  ['unrate', 'Stopa bezrobocia', 10],
  ['nfp', 'Zatrudnienie NFP', 8],
  ['mkt', 'Rynek: 2-latki a stopa Fed', 8],
  ['wages', 'Płace godzinowe', 5],
  ['cpi', 'Inflacja CPI', 3],
  ['ppi', 'Ceny producentów PPI', 3],
  ['gdp', 'PKB', 3],
  ['retail', 'Sprzedaż detaliczna', 3],
  ['eci', 'Koszty pracy ECI', 3],
  ['claims', 'Wnioski o zasiłek', 3],
  ['jolts', 'Wolne etaty JOLTS', 2],
  ['bei', 'Rynek: oczekiwana inflacja', 2],
];
/** Licznik pokazujemy dopiero, gdy znane składniki ważą co najmniej tyle (ze 100). */
const MIN_WEIGHT = 60;

const clamp = (x: number): number => Math.max(-1, Math.min(1, x));
const addMonths = (t: number, n: number): number => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1); };

/** Typowy termin publikacji: ile miesięcy od początku okresu i który dzień miesiąca. */
const LAG: Record<EventKind, [months: number, day: number]> = {
  fomc: [0, 0], cpi: [1, 13], nfp: [1, 6], ppi: [1, 14], pce: [1, 29], jolts: [2, 5], gdp: [3, 29],
  ccpi: [1, 13], unrate: [1, 6], wages: [1, 6], retail: [1, 16], eci: [3, 30], claims: [0, 0],
};
export function typicalPub(kind: EventKind, ref: number): number {
  if (kind === 'claims') return ref + 5.5 * DAY; // tydzień kończy się w sobotę, dane są w czwartek
  const [m, d] = LAG[kind];
  return addMonths(ref, m) + (d - 1) * DAY;
}

/** Tylko punkty znane w chwili `t`. */
function known(s: Point[] | undefined, kind: EventKind, t: number, pub: PubDate): Point[] {
  if (!s?.length) return [];
  let n = s.length;
  while (n > 0 && (pub(kind, s[n - 1][0]) ?? typicalPub(kind, s[n - 1][0])) > t) n--;
  return s.slice(Math.max(0, n - 30), n);
}

/** Wartość sprzed `m` miesięcy względem ostatniego punktu. */
const back = (s: Point[], m: number): number | null => {
  const t = addMonths(s[s.length - 1][0], -m);
  return s.find(([x]) => x === t)?.[1] ?? null;
};

/** Połowa: jak daleko od celu Fed; połowa: kierunek z 3 miesięcy. */
function inflationPush(idx: Point[], target: number, span: number, move: number): number | null {
  const y = yoy(idx);
  if (!y.length) return null;
  const last = y[y.length - 1][1];
  const b = back(y, 3);
  const level = clamp((last - target) / span);
  return b == null ? level : (level + clamp((last - b) / move)) / 2;
}

export function pushOf(kind: PartKind, get: Get, t: number, pub: PubDate = () => null): number | null {
  if (kind === 'mkt') {
    // 2-latki nad stopą Fed = rynek spodziewa się podwyżek, pod = obniżek
    const a = valueAt(get('DGS2') ?? [], t), b = valueAt(get('DFF') ?? [], t);
    return a == null || b == null ? null : clamp((a - b) / 0.75);
  }
  if (kind === 'bei') {
    const v = valueAt(get('T10YIE') ?? [], t);
    return v == null ? null : clamp((v - 2.3) / 0.5);
  }
  const k = (id: string): Point[] => known(get(id), kind, t, pub);
  switch (kind) {
    case 'fomc': {
      const s = get('DFEDTARU');
      if (!s?.length) return null;
      const a = valueAt(s, t), b = valueAt(s, t - 182 * DAY);
      return a == null || b == null ? null : clamp((a - b) / 0.75);
    }
    case 'pce': return inflationPush(k('PCEPILFE'), 2, 1.5, 0.4);
    // CPI bazowa zwykle biegnie ok. 0,3 pp nad PCE, więc cel 2% PCE to ok. 2,3% CPI
    case 'ccpi': return inflationPush(k('CPILFESL'), 2.3, 1.5, 0.4);
    case 'cpi': return inflationPush(k('CPIAUCSL'), 2.3, 2, 0.8);
    // płace rosnące ok. 3,5% rocznie są zgodne z inflacją 2% (przy wydajności ok. 1,5%)
    case 'wages': return inflationPush(k('CES0500000003'), 3.5, 1.5, 0.5);
    case 'eci': return inflationPush(k('ECIALLCIV'), 3.5, 1.5, 0.5);
    case 'ppi': return inflationPush(k('PPIFIS'), 2, 3, 1.2);
    case 'unrate': {
      const u = k('UNRATE');
      const b = u.length ? back(u, 3) : null;
      return b == null ? null : clamp(-(u[u.length - 1][1] - b) / 0.4);
    }
    case 'nfp': {
      // średnio ok. 75 tys. miejsc pracy miesięcznie wystarcza, żeby bezrobocie stało w miejscu
      const p = k('PAYEMS');
      const b = p.length ? back(p, 3) : null;
      return b == null ? null : clamp(((p[p.length - 1][1] - b) / 3 - 75) / 150);
    }
    case 'claims': {
      // średnia 4 tygodni względem średniej sprzed kwartału
      const s = k('ICSA');
      if (s.length < 17) return null;
      const avg = (x: Point[]): number => x.reduce((a, p) => a + p[1], 0) / x.length;
      return clamp(-(avg(s.slice(-4)) / avg(s.slice(-17, -13)) - 1) / 0.12);
    }
    case 'retail': {
      // 3 miesiące; ok. 1% na kwartał to zwykłe tempo
      const s = k('RSAFS');
      const b = s.length ? back(s, 3) : null;
      return b ? clamp(((s[s.length - 1][1] / b - 1) * 100 - 1) / 1.5) : null;
    }
    case 'jolts': {
      const s = k('JTSJOL');
      const b = s.length ? back(s, 3) : null;
      return b ? clamp((s[s.length - 1][1] / b - 1) / 0.08) : null;
    }
    case 'gdp': {
      const s = k('A191RL1Q225SBEA');
      return s.length ? clamp((s[s.length - 1][1] - 2) / 2.5) : null;
    }
  }
}

export function stanceAt(get: Get, t: number, pub?: PubDate): Stance | null {
  const parts = STANCE_WEIGHTS.map(([kind, name, weight]) => ({ kind, name, weight, push: pushOf(kind, get, t, pub) }));
  const on = parts.filter((p) => p.push != null);
  const w = on.reduce((a, p) => a + p.weight, 0);
  if (w < MIN_WEIGHT) return null;
  const push = on.reduce((a, p) => a + p.weight * p.push!, 0) / w;
  return { score: Math.round(50 - 50 * push), n: on.length, parts };
}

export interface StanceZone { name: string; color: string }
/** 0 jastrząb … 100 gołąb. Kolory jak na rysunku Saz: czerwony = zacieśnianie, zielony = luzowanie. */
export function stanceZone(score: number): StanceZone {
  if (score < 20) return { name: 'Mocno jastrzębia', color: '#ef4444' };
  if (score < 40) return { name: 'Jastrzębia', color: '#f97316' };
  if (score <= 60) return { name: 'Neutralna', color: '#eab308' };
  if (score <= 80) return { name: 'Gołębia', color: '#84cc16' };
  return { name: 'Mocno gołębia', color: '#22c55e' };
}

/** Wpływ jednej publikacji: −1 gołębi … +1 jastrzębi. Krok ujemny: wzrost jest gołębi (bezrobocie, zasiłki). Prognoza (jeśli jest) waży więcej niż poprzedni odczyt. */
const STEP: Record<EventKind, number> = { fomc: 0.25, cpi: 0.3, pce: 0.3, ppi: 0.6, nfp: 100, jolts: 0.4, gdp: 1.5, ccpi: 0.3, wages: 0.4, retail: 0.6, eci: 0.3, unrate: -0.2, claims: -25 };
export function releasePush(kind: EventKind, actual: number, prev: number | null, forecast: number | null): number | null {
  // decyzja Fed: liczy się sam ruch stóp, nie zaskoczenie
  if (kind === 'fomc') return prev == null ? null : clamp((actual - prev) / STEP.fomc);
  const c = prev == null ? null : clamp((actual - prev) / STEP[kind]);
  const s = forecast == null ? null : clamp((actual - forecast) / STEP[kind]);
  if (c == null && s == null) return null;
  return s == null ? c : c == null ? s : 0.65 * s + 0.35 * c;
}

export function pushLabel(p: number): { text: string; cls: 'ok' | 'er' | ''; } {
  if (p >= 0.5) return { text: 'jastrzębie', cls: 'er' };
  if (p >= 0.12) return { text: 'lekko jastrzębie', cls: 'er' };
  if (p > -0.12) return { text: 'bez zmian', cls: '' };
  if (p > -0.5) return { text: 'lekko gołębie', cls: 'ok' };
  return { text: 'gołębie', cls: 'ok' };
}
