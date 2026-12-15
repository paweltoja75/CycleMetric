/**
 * Rejestr transakcji Kuli Śnieżnej (realne wpisy, nie symulacja).
 * Koszt liczony metodą średniego kosztu: sprzedaż zmniejsza ilość i koszt proporcjonalnie,
 * a różnica między ceną sprzedaży a średnim kosztem to zysk zrealizowany.
 */
export interface LedgerEntry {
  id: string;
  /** data RRRR-MM-DD */
  d: string;
  a: string;
  side: 'buy' | 'sell';
  q: number;
  /** cena jednostkowa w USD */
  p: number;
  /** opłata w USD */
  fee?: number;
  note?: string;
}

export interface AssetSummary {
  a: string;
  qty: number;
  cost: number;
  avg: number | null;
  invested: number;
  realized: number;
  buys: number;
  sells: number;
  first: string;
}

export function summarize(entries: LedgerEntry[]): AssetSummary[] {
  const by = new Map<string, AssetSummary>();
  const sorted = [...entries].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  for (const e of sorted) {
    if (!(e.q > 0) || !(e.p >= 0)) continue;
    const s = by.get(e.a) ?? { a: e.a, qty: 0, cost: 0, avg: null, invested: 0, realized: 0, buys: 0, sells: 0, first: e.d };
    const fee = e.fee ?? 0;
    if (e.side === 'buy') {
      s.qty += e.q;
      s.cost += e.q * e.p + fee;
      s.invested += e.q * e.p + fee;
      s.buys++;
    } else {
      const q = Math.min(e.q, s.qty);
      const avg = s.qty > 0 ? s.cost / s.qty : 0;
      s.realized += q * e.p - q * avg - fee;
      s.cost -= q * avg;
      s.qty -= q;
      s.sells++;
    }
    s.avg = s.qty > 1e-12 ? s.cost / s.qty : null;
    by.set(e.a, s);
  }
  return [...by.values()];
}

/** Wartość pozycji w czasie dla jednego aktywa: [czas, wartość rynkowa, wpłacony koszt]. */
export function valueHistory(entries: LedgerEntry[], asset: string, closes: Array<[number, number]>): Array<[number, number, number]> {
  const es = entries.filter((e) => e.a === asset).sort((x, y) => (x.d < y.d ? -1 : 1));
  if (!es.length) return [];
  const start = Date.parse(es[0].d + 'T00:00:00Z');
  const out: Array<[number, number, number]> = [];
  let i = 0;
  let qty = 0;
  let cost = 0;
  for (const [t, c] of closes) {
    if (t < start) continue;
    while (i < es.length && Date.parse(es[i].d + 'T00:00:00Z') <= t) {
      const e = es[i++];
      if (e.side === 'buy') {
        qty += e.q;
        cost += e.q * e.p + (e.fee ?? 0);
      } else {
        const q = Math.min(e.q, qty);
        cost -= qty > 0 ? (cost / qty) * q : 0;
        qty -= q;
      }
    }
    out.push([t, qty * c, cost]);
  }
  return out;
}

export function toCsv(entries: LedgerEntry[]): string {
  const head = 'data;aktywo;typ;ilosc;cena_usd;oplata_usd;notatka';
  const q = (s: string) => '"' + s.replace(/"/g, '""') + '"';
  return [head, ...entries.map((e) => [e.d, e.a, e.side === 'buy' ? 'kupno' : 'sprzedaz', String(e.q).replace('.', ','), String(e.p).replace('.', ','), String(e.fee ?? 0).replace('.', ','), q(e.note ?? '')].join(';'))].join('\n');
}
