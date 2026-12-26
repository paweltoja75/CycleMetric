import { getData } from '../../core/store';
import { cachedInterestMonthly, cachedWikiMonthly, loadWikiMonthly, interestScore, loadInterest, loadInterestMonthly } from '../../core/interestData';
import type { Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { mountSocial } from './socialView';
import { DAY, fx, live, sgn, usd } from '../ui';

/**
 * Zainteresowanie publiczne Bitcoinem w czasie: miesięczne wyświetlenia artykułu „Bitcoin”
 * w Wikipedii (od 07.2015) na tle ceny. Szczyty uwagi tłumu wypadały blisko szczytów cyklu (12.2017, 2021).
 */
let view: 'a' | 'b' = 'a';
const AI = 'Artificial_intelligence';

/** Uwaga: AI kontra Bitcoin (sugestia #306.6), z ostatniego pełnego miesiąca i sprzed roku. */
export function aiVsBtc(ai: Point[], btc: Point[]): { now: number; yearAgo: number | null } | null {
  const b = new Map(btc), r = ai.slice(0, -1).filter(([t]) => (b.get(t) ?? 0) > 0).map(([t, v]) => v / b.get(t)!);
  return r.length ? { now: r[r.length - 1], yearAgo: r.length > 12 ? r[r.length - 13] : null } : null;
}

export function mountInterest(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Zainteresowanie publiczne</h2><span class="chip">Wikipedia</span></div>
  <div class="pills" style="padding:0 12px">${(['a', 'b'] as const).map((k) => `<button data-inv="${k}" class="${k === view ? 'on' : ''}">${k === 'a' ? 'Wyświetlenia' : 'Ryzyko społeczne'}</button>`).join('')}</div>
  <div data-in-a${view === 'a' ? '' : ' hidden'}>
  <div data-in-t style="padding:0 12px"></div><div data-in-ch style="padding:0 4px"></div><div class="sm" data-in-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Fioletowa: miesięczne wyświetlenia artykułu „Bitcoin” w angielskiej Wikipedii (lewa oś, log). Pomarańczowa: cena BTC (prawa oś, log). Google Trends nie ma darmowego API, a Wikipedia mierzy podobną rzecz: ile osób z zewnątrz szuka informacji. Szczyty uwagi tłumu wypadały blisko szczytów cyklu. Niska uwaga przy wysokiej cenie = rynek bez euforii. Niebieska: artykuł „Artificial intelligence”, czyli dokąd idzie uwaga, gdy nie do krypto. To zamiennik ankiet o używaniu AI, które nie mają darmowego API.</p></div>
  <div data-in-b${view === 'b' ? '' : ' hidden'}></div></div>`;
  const boxB = el.querySelector<HTMLElement>('[data-in-b]')!;
  if (view === 'b') mountSocial(boxB);
  el.querySelectorAll<HTMLElement>('[data-inv]').forEach((b) => (b.onclick = () => {
    view = b.dataset.inv as 'a' | 'b';
    el.querySelectorAll('[data-inv]').forEach((x) => x.classList.toggle('on', x === b));
    el.querySelector<HTMLElement>('[data-in-a]')!.hidden = view !== 'a';
    boxB.hidden = view !== 'b';
    if (view === 'b' && !boxB.dataset.on) mountSocial(boxB);
  }));
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-in-ch]')!, [], { height: 220, xMode: 'time', logL: true, logR: true, fmtL: (v) => fx(v / 1e6, 1) + ' mln', readout: el.querySelector<HTMLElement>('[data-in-ro]'), view: [Date.UTC(2015, 6, 1), Date.now() + 60 * DAY] });
  let m: Point[] = cachedInterestMonthly()?.pts ?? [];
  let daily: Point[] = [];
  let ai: Point[] = cachedWikiMonthly(AI)?.pts ?? [];
  const draw = (): void => {
    const sc = daily.length ? interestScore(daily) : null;
    const peak = m.length ? m.reduce((a, p) => (p[1] > a[1] ? p : a)) : null;
    const lastFull = m.length > 1 ? m[m.length - 2] : null;
    el.querySelector<HTMLElement>('[data-in-t]')!.innerHTML = sc || lastFull
      ? `<div class="row" style="min-height:44px"><span>Średnia 7 dni<br><span class="sm">${sc ? `percentyl ${sc.score}/100 · ${sgn(sc.vsYear, 0, '%')} vs rok` : '—'}</span></span><b>${sc ? fx(sc.avg7, 0) + ' / dzień' : '—'}</b></div>
         ${lastFull && peak ? `<div class="row sm" style="min-height:36px;border-top:1px solid var(--d)"><span>Ostatni pełny miesiąc vs rekord (${new Date(peak[0]).toLocaleDateString('pl-PL', { month: 'short', year: 'numeric' })})</span><b>${fx((lastFull[1] / peak[1]) * 100, 0)}%</b></div>` : ''}${(() => { const r = aiVsBtc(ai, m); return r ? `<div class="row sm" style="min-height:36px;border-top:1px solid var(--d)"><span>Uwaga: AI do Bitcoina<br>${r.yearAgo == null ? '' : `rok temu ${fx(r.yearAgo, 1)}× · `}${r.now > 1 ? 'ludzie częściej czytają o AI niż o Bitcoinie' : 'Bitcoin przyciąga więcej uwagi niż AI'}</span><b>${fx(r.now, 1)}×</b></div>` : ''; })()}`
      : '<p class="sm">Pobieram dane z Wikimedia…</p>';
    const btc = getData().closes.filter((p) => p[0] >= Date.UTC(2015, 6, 1));
    // cena miesięczna (ostatnie zamknięcie w miesiącu, w połowie miesiąca jak wyświetlenia)
    const mon = new Map<number, Point>();
    for (const [t, v] of btc) { const d = new Date(t); mon.set(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), [Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), v]); }
    const ls: LineSeries[] = [
      { name: 'Wyświetlenia / mies.', color: '#a78bfa', pts: m.slice(0, -1), axis: 'L', width: 2, fmt: (v) => fx(v / 1e6, 2) + ' mln' },
      { name: 'AI / mies.', color: '#38bdf8', pts: ai.slice(0, -1), axis: 'L', width: 1.4, fmt: (v) => fx(v / 1e6, 2) + ' mln' },
      { name: 'BTC', color: '#f59e0b', pts: [...mon.values()].filter((p) => p[0] < Date.now() - 20 * DAY), axis: 'R', fmt: (v) => usd(v) },
    ];
    chart.setSeries(ls.filter((s) => s.pts.length));
  };
  void loadInterestMonthly().then((d) => { if (d) { m = d.pts; draw(); } });
  void loadWikiMonthly(AI).then((d) => { if (d) { ai = d.pts; draw(); } });
  void loadInterest().then((d) => { if (d) { daily = d.pts; draw(); } });
  live(el, draw);
}
