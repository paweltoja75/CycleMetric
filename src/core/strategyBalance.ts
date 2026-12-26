/**
 * Dług, akcje uprzywilejowane i gotówka Strategy (sugestia #294.1) ze sprawozdań kwartalnych, publiczne dane Yahoo Finance bez klucza.
 */
import type { TreasuryBalance } from '../math/signals2612';
import { fetchWithTimeout } from './dataClient';

const KEY = 'cm_mstrbal_v1';
const TTL = 7 * 86_400_000;
const T = {
  debt: ['quarterlyTotalDebt', 'quarterlyLongTermDebt'],
  preferred: ['quarterlyPreferredStockEquity', 'quarterlyPreferredStock'],
  cash: ['quarterlyCashCashEquivalentsAndShortTermInvestments', 'quarterlyCashAndCashEquivalents'],
  interest: ['quarterlyInterestExpense', 'quarterlyInterestExpenseNonOperating'],
  dividends: ['quarterlyPreferredStockDividends', 'quarterlyPreferredStockDividendPaid'],
} as const;

/** Najnowszy kwartał z długiem; koszty z tego kwartału × 4, bo nowe emisje szybko je zmieniają. Bez długu albo gotówki: null. */
export function parseBalance(j: unknown): TreasuryBalance | null {
  const rs = (j as { timeseries?: { result?: Array<Record<string, unknown>> } })?.timeseries?.result ?? [];
  const get = (names: readonly string[], date?: string): { d: string; v: number } | null => {
    for (const n of names) {
      const rows = ((rs.find((r) => Array.isArray(r[n]))?.[n] ?? []) as Array<{ asOfDate?: string; reportedValue?: { raw?: number } } | null>)
        .flatMap((x) => (x?.asOfDate && x.reportedValue?.raw != null ? [{ d: x.asOfDate, v: Math.abs(x.reportedValue.raw) }] : []))
        .filter((x) => !date || x.d === date).sort((a, b) => (a.d < b.d ? -1 : 1));
      if (rows.length) return rows[rows.length - 1];
    }
    return null;
  };
  const debt = get(T.debt);
  const cash = debt && get(T.cash, debt.d);
  if (!debt || !cash) return null;
  const q = (n: readonly string[]): number => get(n, debt.d)?.v ?? 0;
  return { debt: debt.v, cash: cash.v, preferred: q(T.preferred), interest: q(T.interest) * 4, dividends: q(T.dividends) * 4, asOf: debt.d };
}

interface Cached { at: number; b: TreasuryBalance }
export function cachedBalance(): Cached | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Cached | null; } catch { return null; }
}
export async function loadBalance(now = Date.now()): Promise<Cached | null> {
  const c = cachedBalance();
  if (c && now - c.at < TTL) return c;
  try {
    const types = Object.values(T).flat().join(',');
    const b = parseBalance(await (await fetchWithTimeout(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/MSTR?symbol=MSTR&type=${types}&period1=1672531200&period2=${Math.floor(now / 1000)}`, 12000)).json());
    if (!b) return c;
    const out = { at: now, b };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca */ }
    return out;
  } catch { return c; }
}
