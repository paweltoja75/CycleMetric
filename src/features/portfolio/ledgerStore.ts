import type { LedgerEntry } from '../../math/ledger';

/** Wspólny zapis rejestru transakcji (Więcej → Rejestr i okno „Kula Śnieżna · aktywa”). */
export const LEDGER_KEY = 'cm_ledger_v1';
export const LEDGER_EVENT = 'cm-ledger';

export function loadLedger(): LedgerEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(LEDGER_KEY) ?? '[]') as LedgerEntry[];
    return Array.isArray(v) ? v.filter((e) => e && typeof e.a === 'string' && e.q > 0) : [];
  } catch {
    return [];
  }
}

export function saveLedger(list: LedgerEntry[]): void {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(list));
  } catch {
    window.__CM_TOAST__?.('Brak miejsca w pamięci telefonu');
  }
  window.dispatchEvent(new Event(LEDGER_EVENT));
}

export const newId = (): string => Math.random().toString(36).slice(2, 10);
