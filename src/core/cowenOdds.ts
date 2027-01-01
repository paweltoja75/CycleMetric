/**
 * Szanse scenariuszy Benjamina Cowena z automatu (docs/cowen/prognozy.json, liczy je scripts/cowen/szanse.py).
 * Aplikacja niczego tu nie przelicza: pokazuje gotowy wynik i to, skąd się wziął.
 */
import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';

export const ODDS_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/cowen/prognozy.json';
export const ODDS_DOC = 'https://github.com/paweltoja75/CycleMetric/blob/main/docs/cowen/PROGNOZY.md';
const KEY = 'cm_cowodds_v1';
const TTL = 3 * 3600_000;

type Num = number | null;
export type EpisodeKind = 'glowna_teza' | 'aktualizacja' | 'spekulacja' | 'druga_strona' | 'rozliczenie' | 'edukacja';
export interface OddsScenario { k: string; n: string; p: number; bylo: Num; odc: number; ost: string; tak: number; nie: number; cytat: string; strona: 'tak' | 'nie'; vid: string; tytul: string; czas: string; linia: Array<[string, Num]> }
export interface OddsForecast {
  co: string; a: string; typ: string; prog: number; od: string; do: string; pub: string; slowa: number; liczba: boolean; cytat: string; czas: string; vid: string; tytul: string; strona2: boolean;
  /** otwarte: szansa dziś (razem), ze słów Cowena i z samego rynku */
  p?: number; cowen?: number; rynek: Num; razy?: number;
  /** rozliczone: 1 = spełniła się */
  wynik?: 0 | 1; kiedy?: string;
}
export interface OddsGroup { n: string; ile: number; mowil: Num; trafione: Num; rynek: Num }
export interface Odds {
  dzien: string; odcinki: number; od: string; prognozy: number;
  nastroj: { tygodnie: Num; cykl: Num; bylo: { tygodnie: Num; cykl: Num }; linia: Array<[string, Num, Num]> };
  scenariusze: OddsScenario[]; otwarte: OddsForecast[]; rozliczone: OddsForecast[];
  ocena: { n: number; wszystkie: number; trafione: Num; mowil: Num; waga: number; brier: { slowa: Num; kal: Num; rynek: Num; razem: Num }; grupy: OddsGroup[]; tytul: OddsGroup[]; aktywa: OddsGroup[] };
  wzorce: Array<{ k: string; n: string; tak: number[]; nie: number[]; p: number }>;
  analogie: Array<{ rok: number; udzial: number }>;
  zmieni: Array<{ vid: string; tytul: string; data: string; co: string }>;
  lekcje: Array<{ vid: string; tytul: string; data: string; co: string; wynik: 'trafione' | 'czesciowo' | 'chybione' | 'czeka'; lekcja: string }>;
  typy: Record<string, { typ: EpisodeKind; dlaczego: string; pewnosc: Num }>;
}

/** Feed w całości albo wcale: bez podstawowych pól karta poczeka na następny. */
export function parseOdds(j: unknown): Odds | null {
  const o = j as Partial<Odds> | null;
  const ok = o && typeof o.dzien === 'string' && o.nastroj && Array.isArray(o.nastroj.linia) && o.ocena?.brier && Array.isArray(o.ocena.grupy)
    && (['scenariusze', 'otwarte', 'rozliczone', 'wzorce', 'analogie', 'zmieni', 'lekcje'] as const).every((k) => Array.isArray(o[k]));
  return ok ? { ...(o as Odds), typy: o.typy ?? {} } : null;
}

let mem: { at: number; odds: Odds } | null = null;
export function cachedOdds(): Odds | null {
  if (!mem) try { const c = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; odds: unknown } | null; const odds = parseOdds(c?.odds); if (c && odds) mem = { at: c.at, odds }; } catch { /* uszkodzony zapis */ }
  return mem?.odds ?? null;
}

export async function loadOdds(): Promise<Odds | null> {
  const c = cachedOdds();
  if (c && mem && Date.now() - mem.at < TTL) return c;
  try {
    const odds = parseOdds(await fetchWithTimeout(ODDS_URL + '?t=' + Math.floor(Date.now() / TTL), 12000).then((x) => x.json()));
    if (!odds) return c;
    mem = { at: Date.now(), odds };
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* pełna pamięć: zostaje w tej sesji */ }
    return odds;
  } catch { return c; }
}

/** Skala -100…100 słowami. */
export function moodWord(v: number): string {
  return v <= -50 ? 'mocno bessa' : v <= -15 ? 'raczej bessa' : v < 15 ? 'pół na pół' : v < 50 ? 'raczej hossa' : 'mocno hossa';
}

/** Jedno zdanie do Memo dnia i dla JARVISA. */
export function oddsLine(o = cachedOdds()): string | null {
  if (!o) return null;
  const m = o.nastroj, top = o.scenariusze[0];
  const parts = [m.tygodnie == null ? '' : `najbliższe tygodnie ${moodWord(m.tygodnie)}`, m.cykl == null ? '' : `cały cykl ${moodWord(m.cykl)}`].filter(Boolean);
  return parts.length || top ? `Cowen: ${[...parts, top ? `${top.n}: ${Math.round(top.p * 100)}%` : ''].filter(Boolean).join('; ')}.` : null;
}

/** Nastrój w czasie, jako serie dla wykresów i JARVISA. */
export function moodSeries(which: 'tygodnie' | 'cykl', o = cachedOdds()): Point[] {
  return (o?.nastroj.linia ?? []).map((r) => [Date.parse(r[0] + 'T00:00:00Z'), r[which === 'tygodnie' ? 1 : 2]] as [number, Num]).filter((x): x is Point => x[1] != null);
}
