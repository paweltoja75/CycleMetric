/**
 * BRIEF: notatki i tezy inwestycyjne. Format zapisu zgodny wstecz z tablicą
 * [tytuł, data, treść, kategoria, przypięta, migawka, meta] w localStorage `cm_notes`.
 */
export interface Snap { r: string; d: string; p: string; s?: number | string; pr?: number; rk?: number; g?: number }
export interface NoteMeta {
  id: string;
  t: number;
  tags: string[];
  pair: string;
  arch?: boolean;
  kind?: 'note' | 'thesis';
  review?: number;
  verdict?: 'hit' | 'partial' | 'miss';
  vnote?: string;
  vt?: number;
  /** teza eksperta śledzona w BRIEF-ie: id filmu/artykułu i autor */
  src?: string;
  who?: string;
  /** co musiałoby się stać, żeby teza przestała obowiązywać (sugestia #333.6) */
  alt?: string;
}
export type NoteRow = [string, string, string, string, number, Snap | null | undefined, NoteMeta?];

export const VERDICTS: Record<NonNullable<NoteMeta['verdict']>, string> = { hit: 'trafiona', partial: 'częściowo', miss: 'chybiona' };

/** Uzupełnia meta starym wpisom (bez zmiany treści). */
export function ensureMeta(n: NoteRow, i: number, now = Date.now()): NoteMeta {
  if (n[6] && n[6].id) return n[6];
  const m: NoteMeta = { id: `n${now.toString(36)}${i}`, t: now - i * 1000, tags: [], pair: 'BTC/USD', kind: 'note' };
  n[6] = m;
  return m;
}

export function parseTags(s: string): string[] {
  return [...new Set(s.split(/[,#\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
}

export interface NoteFilter { view: 'all' | 'thesis' | 'due' | 'arch'; tag?: string; pair?: string }

export function isDue(m: NoteMeta, now = Date.now()): boolean {
  return m.kind === 'thesis' && !m.verdict && m.review != null && m.review <= now;
}

export function filterNotes(rows: NoteRow[], f: NoteFilter, now = Date.now()): NoteRow[] {
  return rows.filter((n) => {
    const m = n[6]!;
    if (f.view === 'arch') { if (!m.arch) return false; } else if (m.arch) return false;
    if (f.view === 'thesis' && m.kind !== 'thesis') return false;
    if (f.view === 'due' && !isDue(m, now)) return false;
    if (f.tag && !m.tags.includes(f.tag)) return false;
    if (f.pair && m.pair !== f.pair) return false;
    return true;
  });
}

/** Skuteczność ocenionych tez: trafiona = 1, częściowo = 0,5. */
export function hitRate(rows: NoteRow[]): { n: number; rate: number | null } {
  const v = rows.map((r) => r[6]?.verdict).filter(Boolean) as Array<NonNullable<NoteMeta['verdict']>>;
  if (!v.length) return { n: 0, rate: null };
  return { n: v.length, rate: v.reduce((a, x) => a + (x === 'hit' ? 1 : x === 'partial' ? 0.5 : 0), 0) / v.length };
}

export interface Scenario { name: string; prob: number; trigger: string }
export interface ScenarioSet { t: number; price: number | null; items: Scenario[] }

export function normalizeProbs(items: Scenario[]): Scenario[] {
  const sum = items.reduce((a, x) => a + Math.max(0, x.prob), 0);
  if (!(sum > 0)) return items;
  return items.map((x) => ({ ...x, prob: Math.round((Math.max(0, x.prob) / sum) * 100) }));
}
