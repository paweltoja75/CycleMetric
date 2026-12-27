/** Zbiera serie z aplikacji i liczy sieć powiązań raz na zmianę danych (dla karty Korelacje i Memo dnia). */
import { cachedExBal, cachedStables, loadExBal, loadStables } from '../../core/chainExtra';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { cachedInterestMonthly, loadInterestMonthly } from '../../core/interestData';
import { getData } from '../../core/store';
import { linkNodes } from '../../math/linkNodes';
import { buildNetwork, hardAt, hardShare, moodHistory, moodState, pulls, type HardPart, type LinkNode, type MoodState, type MoodStat, type Network, type Pull } from '../../math/links';
import type { Point } from '../../math/stats';
import { loadFng } from '../sentiment/fngView';
import { pubDates } from './events';

export interface Mood { value: number; hard: number | null; parts: HardPart[]; state: MoodState | null; stats: MoodStat[]; base: number | null; rows: Array<{ t: number; mood: number; hard: number; state: MoodState }> }
export interface LinksNow { net: Network; nodes: LinkNode[]; pulls: Pull[]; tilt: Tilt; mood: Mood | null; parts: HardPart[] }
export type Tilt = 'plus' | 'minus' | 'mixed' | 'none';

let fng: Point[] = [];
let memo: { key: string; v: LinksNow } | null = null;
const KEY = 'cm_links_v1';

const etfPts = (): Point[] => getData().onchain?.series['etf-btc-total'] ?? [];

/** Bilans sił: najpierw średnia w grupie (Nasdaq, VIX i spready mówią o tym samym), potem suma grup. */
export function tiltOf(p: Pull[], group: (id: string) => string): Tilt {
  const g = new Map<string, number[]>();
  for (const x of p) if (Math.abs(x.z) >= 0.5) { const k = group(x.id); g.set(k, [...(g.get(k) ?? []), x.push]); }
  if (!g.size) return 'none';
  const s = [...g.values()].reduce((a, v) => a + v.reduce((q, w) => q + w, 0) / v.length, 0);
  return s > 0.15 ? 'plus' : s < -0.15 ? 'minus' : 'mixed';
}

export function linksNow(): LinksNow | null {
  const D = getData(), M = D.macro ?? {};
  if (D.closes.length < 400 || Object.keys(M).length < 20) return null;
  const gold = cachedEquity('GLD'), st = cachedStables()?.pts ?? [], ex = cachedExBal()?.pts ?? [], att = cachedInterestMonthly()?.pts ?? [];
  const key = [D.closes.length, D.closes.at(-1)?.[0], M.NASDAQCOM?.fetchedAt, M.VIXCLS?.fetchedAt, M.M2SL?.fetchedAt, Object.keys(M).length, gold.length, st.length, ex.length, att.length, etfPts().length, fng.length].join('|');
  if (memo?.key === key) return memo.v;
  // bieżący miesiąc Wikipedii jest niepełny, więc go pomijamy
  const month = new Date(); const cut = Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1);
  const nodes = linkNodes({ macro: (id) => M[id]?.pts, btc: D.closes, gold, stables: st, exBal: ex, etf: etfPts(), attention: att.filter(([t]) => t < cut), pub: pubDates() });
  const net = buildNetwork(nodes);
  const p = pulls(net);
  // Nasdaq liczymy razem ze strachem: to jedna siła, apetyt na ryzyko
  const group = (id: string): string => { const g = nodes.find((n) => n.id === id)?.group ?? id; return g === 'rynki' && id === 'NDQ' ? 'strach' : g; };
  const parts = hardAt(net, net.grid.length - 1);
  let mood: Mood | null = null;
  if (fng.length >= 60) {
    const h = moodHistory(net, fng, D.closes);
    const w = fng.filter(([t]) => t > Date.now() - 28 * 86_400_000);
    if (w.length >= 20) {
      const value = w.reduce((s, x) => s + x[1], 0) / w.length, hard = hardShare(parts);
      mood = { value, hard, parts, state: hard == null ? null : moodState(value, hard), ...h };
    }
  }
  const v: LinksNow = { net, nodes, pulls: p, tilt: tiltOf(p, group), mood, parts };
  memo = { key, v };
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), line: summaryLine(v) })); } catch { /* brak miejsca */ }
  return v;
}

let asked = 0;
/** Dociąga serie, których Start nie pobiera. Najwyżej raz na 30 minut. */
export async function loadLinkData(): Promise<void> {
  if (Date.now() - asked < 30 * 60_000) return;
  asked = Date.now();
  await Promise.allSettled([loadEquity('GLD'), loadStables(), loadExBal(), loadInterestMonthly(), loadFng().then((f) => { fng = f.pts; })]);
}

export const MOOD_TXT: Record<MoodState, [title: string, text: string]> = {
  'boom-ok': ['Euforia, dane ją potwierdzają', 'Ludzie są chciwi, a większość twardych danych też sprzyja. Dobry czas ma pokrycie, ale chciwość i tak podnosi ryzyko.'],
  'boom-empty': ['Euforia bez pokrycia w danych', 'Ludzie są chciwi, ale większość twardych danych nie sprzyja. To raczej narracja, która sama się napędza.'],
  'fear-empty': ['Strach większy niż w danych', 'Ludzie się boją, choć większość twardych danych sprzyja. Nastrój jest gorszy niż rzeczywistość.'],
  'fear-ok': ['Strach, dane go potwierdzają', 'Ludzie się boją i większość twardych danych też nie sprzyja. Strach ma podstawy.'],
  mid: ['Nastrój bez skrajności', 'Ani euforia, ani panika. Tu narracja mówi mało, ważniejsze są same dane.'],
};
export const TILT_TXT: Record<Tilt, string> = {
  plus: 'Ostatnie tygodnie: działające powiązania razem sprzyjają BTC.',
  minus: 'Ostatnie tygodnie: działające powiązania razem ciążą BTC.',
  mixed: 'Ostatnie tygodnie: działające powiązania ciągną BTC w różne strony.',
  none: 'Ostatnie tygodnie: żadne działające powiązanie nie pcha BTC wyraźnie.',
};

function summaryLine(v: LinksNow): string {
  const m = v.mood?.state ? `${MOOD_TXT[v.mood.state][0]}. ` : '';
  return m + TILT_TXT[v.tilt];
}

/** Zdanie do Memo dnia z ostatniego liczenia (nie starsze niż 3 dni). */
export function linksLine(): string | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; line: string } | null;
    return c && Date.now() - c.at < 3 * 86_400_000 ? c.line : null;
  } catch { return null; }
}
let busy = false;
/** Liczy sieć w tle, gdy zapis jest starszy niż 12 godzin. Wołane przy każdym odświeżeniu Memo, więc samo pilnuje, żeby nie robić tego dwa razy. */
export function refreshLinks(done: () => void): void {
  const D = getData();
  if (busy || D.closes.length < 400 || Object.keys(D.macro ?? {}).length < 20) return;
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number } | null; if (c && Date.now() - c.at < 12 * 3600_000) return; } catch { /* policz od nowa */ }
  busy = true;
  void loadLinkData().then(() => window.setTimeout(() => { if (linksNow()) done(); }, 1500));
}
