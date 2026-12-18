/**
 * Publiczne wyniki bota CycleMetric (tylko do odczytu).
 * Bot żyje w osobnym repozytorium i niczego w aplikacji nie zmienia ani nie sugeruje (Saz, 18.12.2026).
 * Aplikacja tylko pobiera jego opublikowane pliki JSON i pokazuje, jak sobie radzi.
 * Format jak w cyclemetric-bot/reports/panel: każdy plik to { rows, meta }.
 */
import { fetchWithTimeout } from './dataClient';

/** Adres bazowy publicznych danych bota. Pusty = bot jeszcze nie publikuje (ustawiony, gdy powstanie publiczne repo). */
export const BOT_DATA_BASE = '';

export type BotDecisionType = 'kupno' | 'dopłata z rezerwy' | 'czekaj' | 'sprzedaż zysku' | 'sprzedaż ze stratą' | 'weto danych' | string;

export interface BotDecision {
  zrodlo: string; data: string; cena: number; ryzyko: number | null; faza: string | null;
  typ: BotDecisionType; akcja: string; zasady: string; uzasadnienie: string; wartosc: number; wplaty: number;
}
export interface BotCandle { data: string; otwarcie: number; max: number; min: number; zamkniecie: number }
export interface BotRank { miejsce: number; strategia: string; btc: number; na_tle_dca_proc: number; wplaty: number; wartosc: number; transakcje: number; koszty: number }
export interface BotArena { bot: string; transakcje: number; wplaty: number; wartosc: number; zysk: number; zysk_bez_kosztow: number; koszty: number; spadek_proc: number }
export interface BotCheck { kontrola: string; stan: string; wartosc: number; opis: string }
export interface BotMeta { label: string; value: string }

export interface BotBundle {
  decisions: BotDecision[];
  candles: BotCandle[];
  ranking: BotRank[];
  rankingMeta: BotMeta[];
  arena: BotArena[];
  checks: BotCheck[];
  fetchedAt: number;
}

const KEY = 'cm_bot_v1';
const TTL = 3 * 3600_000;

interface Table<T> { rows: T[]; meta?: BotMeta[] }

async function table<T>(base: string, name: string): Promise<Table<T>> {
  const r = await fetchWithTimeout(base.replace(/\/?$/, '/') + name, 12000);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const j = (await r.json()) as Table<T>;
  if (!Array.isArray(j.rows)) throw new Error(`${name}: brak rows`);
  return j;
}

export function cachedBot(): BotBundle | null {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as BotBundle) : null; } catch { return null; }
}

/** Pobiera wszystkie pliki bota. Bez adresu bazowego zwraca null (bot jeszcze nie publikuje). */
export async function loadBot(base = BOT_DATA_BASE, force = false): Promise<BotBundle | null> {
  if (!base) return null;
  const c = cachedBot();
  if (c && !force && Date.now() - c.fetchedAt < TTL) return c;
  const [d, s, t, a, k] = await Promise.all([
    table<BotDecision>(base, 'decyzje.json'), table<BotCandle>(base, 'swiece.json'), table<BotRank>(base, 'turniej.json'),
    table<BotArena>(base, 'arena.json').catch(() => ({ rows: [] as BotArena[] })), table<BotCheck>(base, 'kontrola.json').catch(() => ({ rows: [] as BotCheck[] })),
  ]);
  const out: BotBundle = { decisions: d.rows, candles: s.rows, ranking: t.rows, rankingMeta: t.meta ?? [], arena: a.rows, checks: k.rows, fetchedAt: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca: pokażemy bez cache */ }
  return out;
}

/** Wygląd każdego typu decyzji: kolor kropki i etykieta legendy. */
export const BOT_TYPES: Array<{ typ: string; label: string; color: string }> = [
  { typ: 'kupno', label: 'kupno', color: '#22c55e' },
  { typ: 'dopłata z rezerwy', label: 'dopłata z rezerwy', color: '#86efac' },
  { typ: 'sprzedaż zysku', label: 'sprzedaż z zyskiem', color: '#38bdf8' },
  { typ: 'sprzedaż ze stratą', label: 'sprzedaż ze stratą', color: '#ef4444' },
  { typ: 'czekaj', label: 'czeka / trzyma', color: '#94a3b8' },
  { typ: 'weto danych', label: 'weto danych', color: '#a78bfa' },
];

export const typeColor = (typ: string): string => BOT_TYPES.find((x) => x.typ === typ)?.color ?? '#f59e0b';

/** Źródła decyzji w kolejności przycisków: symulacja głównego bota, bot swingowy, prawdziwe dni „na sucho”. */
export const BOT_SOURCES: Array<[string, string]> = [['symulacja', 'Nasz bot'], ['swing', 'Bot swingowy'], ['na sucho', 'Na sucho']];

/** Data RRRR-MM-DD na znacznik czasu (UTC). */
export const dayT = (d: string): number => Date.parse(d + 'T00:00:00Z');

export interface BotSummary { last: BotDecision | null; counts: Record<string, number>; value: number | null; paid: number | null; gainPct: number | null }

/** Podsumowanie jednego źródła: ostatnia decyzja, liczba decyzji wg typu, wartość i wpłaty na koniec. */
export function botSummary(dec: BotDecision[], zrodlo: string): BotSummary {
  const rows = dec.filter((d) => d.zrodlo === zrodlo).sort((a, b) => dayT(a.data) - dayT(b.data));
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.typ] = (counts[r.typ] ?? 0) + 1;
  const last = rows.at(-1) ?? null;
  const value = last?.wartosc ?? null, paid = last?.wplaty ?? null;
  return { last, counts, value, paid, gainPct: value != null && paid ? (value / paid - 1) * 100 : null };
}
