/**
 * Dodatkowe serie BGeometrics (bitcoin-data.com, bez klucza): Terminal Price, Coin Days Destroyed, realizowana strata,
 * wiek monet i BTC w dużych portfelach. Darmowy limit to 10 zapytań na godzinę i 15 na dobę, a dziewięć zjadają serie
 * z onchainData.ts. Dlatego: najwyżej `PER_DAY` dodatkowych na dobę, każda seria co 2 dni, nigdy w godzinie głównego pobrania.
 */
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';
import { cachedOnchain, parseOnchain } from './onchainData';
import { packPts, unpackPts, type Packed } from './packPts';

export const EXTRA = ['terminal-price', 'realized-loss', 'cdd', 'hodl-waves-supply', 'coins-addr-10K-BTC', 'coins-addr-10K-1K-BTC', 'coins-addr-1K-100-BTC'] as const;
export type ExtraId = (typeof EXTRA)[number];
const KEY = 'cm_oc_extra_v1';
const DAY = 86_400_000;
const PER_DAY = 5;
interface Store { s: Partial<Record<ExtraId, { at: number; p: Packed }>>; asked: number[] }

/**
 * Fale HODL: suma pól z monetami starszymi niż 10 lat w % całej podaży z tego samego wiersza.
 * Nazwy pól rozpoznajemy po „10y” (np. age_10y, over_10y, 10y+), bez przedziałów kończących się na 10 latach (7y_10y).
 */
export function parseOld(raw: unknown): Point[] {
  const out: Point[] = [];
  for (const r of (Array.isArray(raw) ? raw : []) as Array<Record<string, unknown>>) {
    const t = r.unixTs != null ? Number(r.unixTs) * 1000 : Date.parse(String(r.d) + 'T00:00:00Z');
    let all = 0, old = 0, found = false;
    for (const [k, v] of Object.entries(r)) {
      if (k === 'd' || k === 'unixTs' || v == null || !Number.isFinite(Number(v))) continue;
      all += Number(v);
      if (/10y/i.test(k) && !/\d+y?[_-]?(to)?[_-]?10y/i.test(k)) { old += Number(v); found = true; }
    }
    if (found && all > 0 && Number.isFinite(t)) out.push([t, (old / all) * 100]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

function read(): Store {
  try { return (JSON.parse(localStorage.getItem(KEY) || 'null') as Store | null) ?? { s: {}, asked: [] }; } catch { return { s: {}, asked: [] }; }
}
export const extraSeries = (id: ExtraId): Point[] => unpackPts(read().s[id]?.p);

let busy: Promise<boolean> | null = null;
/** Dociąga najstarsze serie w ramach limitu. `true`, gdy przyszło coś nowego. */
export function loadExtra(first: ExtraId[] = []): Promise<boolean> {
  busy ??= (async () => {
    const main = cachedOnchain()?.fetchedAt ?? 0;
    if (!main || Date.now() - main < 3600_000) return false;
    const st = read();
    st.asked = st.asked.filter((t) => Date.now() - t < DAY);
    const due = [...EXTRA].filter((id) => Date.now() - (st.s[id]?.at ?? 0) > 2 * DAY)
      .sort((a, b) => Number(first.includes(b)) - Number(first.includes(a)) || (st.s[a]?.at ?? 0) - (st.s[b]?.at ?? 0));
    let got = false;
    for (const id of due.slice(0, Math.max(0, PER_DAY - st.asked.length))) {
      st.asked.push(Date.now());
      try {
        const j = await (await fetchWithTimeout(`https://bitcoin-data.com/v1/${id}`, 15000)).json();
        const p = id === 'hodl-waves-supply' ? parseOld(j) : parseOnchain(j);
        if (p.length) { st.s[id] = { at: Date.now(), p: packPts(p.map(([t, v]) => [t, +v.toPrecision(5)] as Point)) }; got = true; }
      } catch { /* limit albo brak sieci: spróbujemy przy następnym otwarciu */ }
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* brak miejsca */ }
    }
    return got;
  })().finally(() => { busy = null; });
  return busy;
}
