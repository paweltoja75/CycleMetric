import { getData } from '../../core/store';
import { cachedInterestMonthly, cachedWikiMonthly, loadWikiMonthly } from '../../core/interestData';
import { CAPIT_DAILY, findCapitulations, type CapitEvent } from '../../math/capitulation';
import { composite, logMinMax, monthlyUsdVolume } from '../../math/socialRisk';
import type { Point } from '../../math/stats';

/**
 * Wspólne sygnały tłumu dla wielu miejsc (Obserwacja dna/szczytu w Kompasie i na Starcie,
 * karta „Zainteresowanie publiczne”, szczegóły kapitulacji). Jedno źródło, żeby liczby się zgadzały.
 */
export const SPLIT = Date.UTC(2017, 7, 17);

const MONTH0 = (): number => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };

/** Ryzyko społeczne 0–1 (miesięcznie) i liczba dostępnych składników. */
export function socialSeries(wb?: Point[], wc?: Point[]): { s: Point[]; parts: number } {
  const m0 = MONTH0();
  const full = (x: Point[]) => x.filter((p) => p[0] < m0);
  const b = wb ?? cachedInterestMonthly()?.pts ?? [];
  const c = wc ?? cachedWikiMonthly('Cryptocurrency')?.pts ?? [];
  const parts = [logMinMax(full(b)), logMinMax(full(c)), logMinMax(monthlyUsdVolume(getData().daily, Date.UTC(2017, 8, 1)))].filter((p) => p.length);
  return { s: composite(parts), parts: parts.length };
}

let warmed = false;
let memo: { n: number; t: number; ev: CapitEvent[] } | null = null;
/** Kapitulacje na świecach dziennych (z pamięcią, bo liczy to kilka ekranów). */
export function dailyCapitulations(): CapitEvent[] {
  const k = getData().daily;
  const t = k.length ? k[k.length - 1][0] : 0;
  if (memo && memo.n === k.length && memo.t === t) return memo.ev;
  const ev = k.length > CAPIT_DAILY.win + 10 ? findCapitulations(k, { ...CAPIT_DAILY, splitAt: SPLIT }) : [];
  memo = { n: k.length, t, ev };
  return ev;
}

/** Wejście do Obserwacji dna/szczytu: dni od ostatniej kapitulacji i bieżące ryzyko społeczne. */
export function crowdInputs(now = Date.now()): { capitAgo: number | null; social: number | null } {
  const ev = dailyCapitulations();
  const last = ev[ev.length - 1];
  // ryzyko społeczne tylko z kompletem składników, żeby liczba zgadzała się z kartą w Sentymencie
  const haveWiki = !!cachedInterestMonthly()?.pts.length && !!cachedWikiMonthly('Cryptocurrency')?.pts.length;
  if (!haveWiki && !warmed) { warmed = true; void loadWikiMonthly('Bitcoin'); void loadWikiMonthly('Cryptocurrency'); }
  const { s, parts } = socialSeries();
  return { capitAgo: last ? Math.floor((now - last.t) / 86_400_000) : null, social: haveWiki && parts === 3 && s.length ? s[s.length - 1][1] : null };
}
