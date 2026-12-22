/**
 * Wydatki inwestycyjne i nowy dług pięciu największych budowniczych AI (sugestia #262.3), ze sprawozdań
 * przez publiczne dane Yahoo Finance (bez klucza). SEC EDGAR wymaga podania adresu e-mail w zapytaniu, więc go nie używamy.
 */
import { fetchWithTimeout } from './dataClient';

const KEY = 'cm_btcx_v1';
const TTL = 7 * 24 * 3600_000;
export const BIG_TECH = ['AMZN', 'MSFT', 'GOOGL', 'META', 'ORCL'] as const;
const TYPES = ['annualCapitalExpenditure', 'trailingCapitalExpenditure', 'annualIssuanceOfDebt', 'trailingIssuanceOfDebt', 'annualLongTermDebtIssuance', 'trailingLongTermDebtIssuance'];

/** Kwoty w mld USD. `y` = rok obrotowy (rok, w którym się kończy) albo 'ttm' = ostatnie 12 miesięcy. */
export interface TechFlows { capex: Record<string, number>; debt: Record<string, number> }

export function parseTimeseries(j: unknown): TechFlows {
  const rs = (j as { timeseries?: { result?: Array<Record<string, unknown>> } })?.timeseries?.result ?? [];
  const get = (type: string): Record<string, number> => {
    const rows = (rs.find((r) => Array.isArray(r[type]))?.[type] ?? []) as Array<{ asOfDate?: string; reportedValue?: { raw?: number } } | null>;
    const out: Record<string, number> = {};
    for (const x of rows) if (x?.asOfDate && x.reportedValue?.raw != null) out[type.startsWith('trailing') ? 'ttm' : x.asOfDate.slice(0, 4)] = Math.abs(x.reportedValue.raw) / 1e9;
    return out;
  };
  const debt = { ...get('annualLongTermDebtIssuance'), ...get('trailingLongTermDebtIssuance'), ...get('annualIssuanceOfDebt'), ...get('trailingIssuanceOfDebt') };
  return { capex: { ...get('annualCapitalExpenditure'), ...get('trailingCapitalExpenditure') }, debt };
}

/** Suma spółek; okres liczy się tylko wtedy, gdy CapEx podały wszystkie. Brak emisji w sprawozdaniu = 0. */
export function sumTech(fs: TechFlows[]): Array<{ y: string; capex: number; debt: number }> {
  if (!fs.length) return [];
  return Object.keys(fs[0].capex).filter((y) => fs.every((f) => f.capex[y] != null)).sort()
    .map((y) => ({ y, capex: fs.reduce((s, f) => s + f.capex[y], 0), debt: fs.reduce((s, f) => s + (f.debt[y] ?? 0), 0) }));
}

export interface BigTech { at: number; rows: Array<{ y: string; capex: number; debt: number }> }
export function cachedBigTech(): BigTech | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as BigTech | null; } catch { return null; }
}

let inflight: Promise<BigTech | null> | null = null;
export function loadBigTech(now = Date.now()): Promise<BigTech | null> {
  const c = cachedBigTech();
  if (c && now - c.at < TTL) return Promise.resolve(c);
  inflight ??= (async () => {
    try {
      const fs = await Promise.all(BIG_TECH.map(async (s) => parseTimeseries(await (await fetchWithTimeout(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${s}?symbol=${s}&type=${TYPES.join(',')}&period1=1483228800&period2=${Math.floor(now / 1000)}`, 12000)).json())));
      const rows = sumTech(fs);
      if (!rows.length) return c;
      const out = { at: now, rows };
      try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca */ }
      return out;
    } catch { return c; }
  })().finally(() => { inflight = null; });
  return inflight;
}
