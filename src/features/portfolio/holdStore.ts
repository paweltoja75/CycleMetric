/** Aktywa, cel i ustawienia kwot DCA z pamięci telefonu. Czytają je wyłącznie moduły ekranu „Kula Śnieżna” i kopia zapasowa. */
import { getData } from '../../core/store';
import { dcaSuggestion, type DcaSuggestion } from '../../math/dcaPlan';
import { LEDGER_EVENT } from './ledgerStore';

export type Hold = { t: string; a: number; c?: number };
export interface Goal { target: number; monthly: number; ret: number; infl: number }
export interface DcaCfg { base: number; sellBase: number; sellPct: number }

const DEF_GOAL: Goal = { target: 1_000_000, monthly: 250, ret: 15, infl: 3 };

function read<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
}
function write(k: string, v: unknown): void {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    window.__CM_TOAST__?.('Brak miejsca w pamięci telefonu');
  }
}
const pos = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d);

export const parseNum = (s: string): number => Number(String(s).replace(/\s/g, '').replace(',', '.')) || 0;
/** Notowania z powłoki (BTC, ETH, SOL…). */
export const pxAll = (): Record<string, number> => window.__CM_PX__?.() ?? {};

export function loadHold(): Hold[] {
  const v = read<Hold[]>('cm_hold', []);
  return Array.isArray(v) ? v.filter((h) => h && typeof h.t === 'string') : [];
}
/** Zapis aktywów. `silent`: bez przerysowania, gdy użytkownik właśnie pisze w polu. */
export function saveHold(list: Hold[], silent = false): void {
  write('cm_hold', list);
  if (!silent) window.dispatchEvent(new Event(LEDGER_EVENT));
}
export const loadGoal = (): Goal => ({ ...DEF_GOAL, ...read<Partial<Goal>>('cm_goal', {}) });
export const saveGoal = (g: Goal): void => write('cm_goal', g);

export const loadDca = (): DcaCfg => ({ base: pos(read('cm_base', 100), 100), sellBase: pos(read('cm_sb', 100), 100), sellPct: Math.max(0, Number(read('cm_sp', 0)) || 0) });
export function saveDca(c: Partial<DcaCfg>): void {
  if (c.base != null && c.base > 0) write('cm_base', c.base);
  if (c.sellBase != null && c.sellBase > 0) write('cm_sb', c.sellBase);
  if (c.sellPct != null) write('cm_sp', c.sellPct);
}

export const btcPrice = (): number | null => pxAll().BTC ?? getData().price ?? getData().closes.at(-1)?.[1] ?? null;

/** Sugestia Dynamic DCA na dziś razem z kwotą. Tylko dla ekranu Kuli; reszta aplikacji pokazuje sam mnożnik (dcaBand). */
export function todaySuggestion(): DcaSuggestion | null {
  const r = getData().risk, p = btcPrice();
  if (r == null || p == null) return null;
  const c = loadDca();
  return dcaSuggestion(r, p, { ...c, hold: loadHold().find((h) => h.t === 'BTC')?.a ?? 0 });
}

/** Wartość portfela w USD po cenach z powłoki. */
export function portfolioUsd(): { v: number; live: boolean } {
  const px = pxAll();
  return { v: loadHold().reduce((s, h) => s + (px[h.t] ? h.a * px[h.t] : 0), 0), live: getData().live };
}
