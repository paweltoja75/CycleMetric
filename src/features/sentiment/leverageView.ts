import { onLevUpdate } from '../notify/notifyView';
import { fetchWithTimeout } from '../../core/dataClient';
import { fundingToAnnualPct, leverageTension } from '../../math/leverage';
import type { Point } from '../../math/stats';
import { book, dexFunding, flow } from '../../core/extraFeeds';
import { flowHtml } from './flowHtml';
import { MultiChart } from '../../ui/chart/multiChart';
import { esc, fx, sgn } from '../ui';

/**
 * Dźwignia na rynku terminowym BTC (Binance Futures, publiczne dane bez klucza):
 * stopa finansowania, otwarte pozycje i stosunek kont long/short.
 */

const F = 'https://fapi.binance.com';
const KEY = 'cm_lev_v1';
const TTL = 15 * 60 * 1000;

interface LevData {
  at: number;
  funding: Point[]; // % rocznie
  oi: Point[]; // mld USD
  ls: Point[]; // stosunek kont long/short
  /** Zapas, gdy Binance nie odpowiada (sugestia #305.1): samo finansowanie i bieżące pozycje. */
  src?: 'Deribit';
}

async function fetchLev(): Promise<LevData> {
  const [fr, oi, ls] = await Promise.all([
    fetchWithTimeout(`${F}/fapi/v1/fundingRate?symbol=BTCUSDT&limit=270`).then((r) => r.json() as Promise<Array<{ fundingTime: number; fundingRate: string }>>),
    fetchWithTimeout(`${F}/futures/data/openInterestHist?symbol=BTCUSDT&period=1d&limit=30`).then((r) => r.json() as Promise<Array<{ timestamp: number; sumOpenInterestValue: string }>>),
    fetchWithTimeout(`${F}/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=1d&limit=30`).then((r) => r.json() as Promise<Array<{ timestamp: number; longShortRatio: string }>>),
  ]);
  return {
    at: Date.now(),
    funding: fr.map((x) => [Number(x.fundingTime), fundingToAnnualPct(Number(x.fundingRate))] as Point),
    oi: oi.map((x) => [Number(x.timestamp), Number(x.sumOpenInterestValue) / 1e9] as Point),
    ls: ls.map((x) => [Number(x.timestamp), Number(x.longShortRatio)] as Point),
  };
}

/** Zapas dla kont long/short (sugestia #328.1): OKX, najnowsze na początku listy. */
export function parseOkxLs(j: unknown): Point[] {
  const d = (j as { data?: unknown[][] })?.data;
  return (Array.isArray(d) ? d : []).map((x) => [Number(x[0]), Number(x[1])] as Point).filter((p) => p[0] > 0 && p[1] > 0).sort((a, b) => a[0] - b[0]).slice(-30);
}
const fetchOkxLs = (): Promise<Point[]> => fetchWithTimeout('https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=BTC&period=1D').then((r) => r.json()).then(parseOkxLs).catch(() => []);

const DR = 'https://www.deribit.com/api/v2/public';
/** Deribit podaje stawkę 8-godzinną co godzinę; bierzemy co ósmą, żeby odpowiadała rytmowi Binance. */
export function parseDeribitFunding(j: unknown): Point[] {
  const a = (j as { result?: Array<{ timestamp?: number; interest_8h?: number }> })?.result;
  return (Array.isArray(a) ? a : []).filter((x) => Number.isFinite(x.timestamp) && Number.isFinite(x.interest_8h))
    .sort((x, y) => x.timestamp! - y.timestamp!).filter((_, i, l) => (l.length - 1 - i) % 8 === 0)
    .map((x) => [x.timestamp!, fundingToAnnualPct(x.interest_8h!)] as Point);
}
async function fetchDeribit(): Promise<LevData> {
  const now = Date.now(), W = 30 * 86_400_000;
  const lsP = fetchOkxLs();
  const [f1, f2, b] = await Promise.all([
    ...[2, 1].map((k) => fetchWithTimeout(`${DR}/get_funding_rate_history?instrument_name=BTC-PERPETUAL&start_timestamp=${now - k * W}&end_timestamp=${now - (k - 1) * W}`).then((r) => r.json() as Promise<unknown>)),
    fetchWithTimeout(`${DR}/get_book_summary_by_instrument?instrument_name=BTC-PERPETUAL`).then((r) => r.json() as Promise<unknown>).catch(() => null),
  ]);
  const funding = [...parseDeribitFunding(f1), ...parseDeribitFunding(f2)];
  if (funding.length < 21) throw new Error('Deribit: za mało danych');
  const oi = Number((b as { result?: Array<{ open_interest?: number }> } | null)?.result?.[0]?.open_interest); // w USD
  return { at: now, src: 'Deribit', funding, oi: oi > 0 ? [[now, oi / 1e9]] : [], ls: await lsP };
}

export function cached(): LevData | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LevData) : null;
  } catch {
    return null;
  }
}

const avg = (s: Point[], n: number): number | null => {
  const t = s.slice(-n);
  return t.length ? t.reduce((a, p) => a + p[1], 0) / t.length : null;
};

/** Napięcie dźwigni z danych rynku terminowego (te same wejścia co karta). */
export function levScore(d: LevData): ReturnType<typeof leverageTension> & { f7: number | null; oiNow: number | null; oiCh: number | null; lsNow: number | null } {
  const f7 = avg(d.funding, 21);
  const oiNow = d.oi.length ? d.oi[d.oi.length - 1][1] : null;
  const oi0 = d.oi.length ? d.oi[0][1] : null;
  const oiCh = oiNow && oi0 && d.oi.length > 1 ? (oiNow / oi0 - 1) * 100 : null;
  const lsNow = d.ls.length ? d.ls[d.ls.length - 1][1] : null;
  return { ...leverageTension({ fundingAnnualPct: f7, oiChange30dPct: oiCh, longShortRatio: lsNow }), f7, oiNow, oiCh, lsNow };
}

/** Napięcie dźwigni 0–100 z pamięci (bez pobierania), gdy dane mają najwyżej 3 dni. Do ryzyka łącznego. */
export function levNow(now = Date.now()): number | null {
  const c = cached();
  return c && now - c.at < 3 * 86_400_000 ? levScore(c).score : null;
}

export async function loadLev(): Promise<{ d: LevData; stale: boolean }> {
  const c = cached();
  if (c && Date.now() - c.at < TTL) return { d: c, stale: false };
  try {
    const d = await fetchLev();
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* brak miejsca */
    }
    void onLevUpdate(levScore(d).score);
    return { d, stale: false };
  } catch (e) {
    if (c && Date.now() - c.at < 24 * 3600_000) return { d: c, stale: true };
    // Zapasu nie zapisujemy i nie wchodzi do ryzyka łącznego, bo to inna giełda i mniej składników.
    try { return { d: await fetchDeribit(), stale: false }; } catch { /* Deribit też milczy */ }
    if (c) return { d: c, stale: true };
    throw e;
  }
}

let flowOpen = false;
export function mountLeverage(el: HTMLElement): void {
  el.innerHTML = `<div class="card" style="border-color:var(--wa)"><div class="row"><h2>Dźwignia i ryzyko likwidacji</h2><span class="chip" data-lv-st>…</span></div><div data-lv-b><p class="sm">Pobieram dane z rynku terminowego…</p></div></div>`;
  loadLev()
    .then(({ d, stale }) => {
      const st = el.querySelector<HTMLElement>('[data-lv-st]')!;
      const age = Math.round((Date.now() - d.at) / 60000);
      st.textContent = d.src ? `zapas: ${d.src}` : stale ? `z cache, ${age} min` : age < 2 ? 'na żywo' : `${age} min temu`;
      const t = levScore(d);
      const { f7, oiNow, oiCh, lsNow } = t;
      const sc = t.score;
      const lab = sc == null ? '—' : sc < 30 ? 'niskie' : sc < 60 ? 'umiarkowane' : 'wysokie';
      el.querySelector<HTMLElement>('[data-lv-b]')!.innerHTML = `<div class="row" style="margin-top:8px"><b>Napięcie ${sc ?? '—'}/100</b><b>${esc(lab)}</b></div>
      <div style="height:8px;border-radius:5px;background:var(--d);margin-top:8px"><div style="width:${sc ?? 0}%;height:100%;border-radius:5px;background:var(--wa)"></div></div>
      <p class="sm" style="margin:8px 0 0;color:var(--t1)"><b>${sc == null ? '' : sc >= 70 ? 'Uwaga: tłok lewarowanych longów. Spadek łatwo wywoła kaskadę likwidacji.' : f7 != null && f7 < 0 ? 'Finansowanie ujemne: shorty płacą longom. Przy spadkach bywało to blisko lokalnych dołków.' : sc < 30 ? 'Dźwignia spokojna. Rynek nie jest przelewarowany.' : 'Dźwignia umiarkowana. Bez skrajności.'}</b></p>
      ${t.parts.map(([n, v, m]) => `<div class="row sm" style="margin-top:4px"><span>${n}</span><span>${fx(v, 0)} / ${m} pkt</span></div>`).join('')}
      <div class="row" style="min-height:48px;border-top:1px solid var(--d);margin-top:8px"><span>Finansowanie (śr. 7 dni)<br><span class="sm">dodatnie = longi płacą shortom</span></span><b>${f7 == null ? '—' : sgn(f7, 1, '% r/r')}</b></div>
      <div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Otwarte pozycje<br><span class="sm">zmiana w 30 dni</span></span><span style="text-align:right"><b>${oiNow == null ? '—' : fx(oiNow, 1) + ' mld USD'}</b><br><span class="sm">${oiCh == null ? '—' : sgn(oiCh, 1, '%')}</span></span></div>
      <div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Konta long / short<br><span class="sm">ile kont gra na wzrost na 1 na spadek</span></span><b>${lsNow == null ? '—' : fx(lsNow, 2)}</b></div>
      <div data-lv-fl></div>
      <div data-lv-ch style="margin:8px -12px 0"></div>
      <details><summary class="sm">Jak czytać</summary><p class="sm">Wysokie finansowanie, szybko rosnące otwarte pozycje i przewaga longów oznaczają tłok po jednej stronie. Wtedy spadek łatwo wywołuje kaskadę likwidacji. Ujemne finansowanie przy spadkach często pojawiało się blisko lokalnych dołków. Źródło: ${d.src ? 'Deribit (BTC-PERPETUAL), bo Binance nie odpowiada; konta long/short są wtedy z OKX, a zmiany otwartych pozycji nie ma, więc napięcie liczę bez niej' : 'Binance Futures (kontrakt BTCUSDT), dane publiczne'}. To miara pozycjonowania, nie sygnał kupna ani sprzedaży.</p></details>`;
      const fl = el.querySelector<HTMLElement>('[data-lv-fl]')!;
      const drawFlow = (): void => {
        fl.innerHTML = flowHtml(d.funding, flowOpen);
        fl.querySelector('[data-lv-flow]')?.addEventListener('toggle', (e) => { flowOpen = (e.currentTarget as HTMLDetailsElement).open; });
      };
      drawFlow();
      void Promise.all([flow.load(), book.load(), dexFunding.load()]).then(() => { if (el.isConnected) drawFlow(); });
      new MultiChart(el.querySelector<HTMLElement>('[data-lv-ch]')!, [
        { name: 'Finansowanie % r/r', color: '#f59e0b', pts: d.funding, axis: 'L', fmt: (v) => sgn(v, 1, '%') },
        { name: 'OI mld USD', color: '#38bdf8', pts: d.src ? [] : d.oi, axis: 'R', fmt: (v) => fx(v, 1) },
      ], { height: 180, xMode: 'time', fmtL: (v) => fx(v, 0) + '%', fmtR: (v) => fx(v, 0), hlinesL: [{ y: 0 }] });
    })
    .catch(() => {
      el.querySelector<HTMLElement>('[data-lv-st]')!.textContent = 'niedostępne';
      el.querySelector<HTMLElement>('[data-lv-b]')!.innerHTML = '<p class="sm">Nie udało się pobrać danych z rynku terminowego. Spróbuję przy następnym otwarciu.</p>';
    });
}
