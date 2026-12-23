import { getData, subscribe } from '../../core/store';
import { rollingCorrelation, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { loadEquity } from '../../core/equityData';
import { esc, sgn } from '../ui';
import { extremeHtml, recoveryHtml } from './historyHtml';

const DAY = 86_400_000;
const PAIRS: Array<{ id: string; name: string; mode: 'log' | 'diff'; color: string; note: string }> = [
  { id: 'NASDAQCOM', name: 'Nasdaq', mode: 'log', color: '#38bdf8', note: 'akcje technologiczne' },
  { id: 'SP500', name: 'S&P 500', mode: 'log', color: '#a78bfa', note: 'szeroki rynek akcji USA' },
  { id: 'DTWEXBGS', name: 'Dolar', mode: 'log', color: '#f87171', note: 'ujemna = BTC rośnie, gdy dolar słabnie' },
  { id: 'DGS10', name: 'Rentowność 10Y', mode: 'diff', color: '#facc15', note: 'zmiany rentowności w pp' },
];
let win = 90;
type CoMode = 'corr' | 'days' | 'ath';
let coMode: CoMode = 'corr';
let eqTried = false;
const CO_MODES: Array<[CoMode, string]> = [['corr', 'Korelacja'], ['days', 'Najlepsze i najgorsze dni'], ['ath', 'Powrót do szczytu']];

function describe(r: number | null): string {
  if (r == null) return 'brak danych';
  const a = Math.abs(r);
  const s = a < 0.2 ? 'brak wyraźnego związku' : a < 0.4 ? 'słaba' : a < 0.6 ? 'umiarkowana' : 'silna';
  return a < 0.2 ? s : `${s} ${r > 0 ? 'dodatnia' : 'ujemna'}`;
}

function compute(): Array<{ p: (typeof PAIRS)[number]; r30: number | null; r90: number | null; series: Point[] }> {
  const D = getData();
  const btc = D.closes;
  return PAIRS.map((p) => {
    const other = D.macro?.[p.id]?.pts ?? [];
    if (!btc.length || !other.length) return { p, r30: null, r90: null, series: [] };
    const s30 = rollingCorrelation(btc, other, 30, p.mode);
    const sW = win === 30 ? s30 : rollingCorrelation(btc, other, win, p.mode);
    const s90 = win === 90 ? sW : rollingCorrelation(btc, other, 90, p.mode);
    return { p, r30: s30.length ? s30[s30.length - 1][1] : null, r90: s90.length ? s90[s90.length - 1][1] : null, series: sW };
  });
}

export function mountCorrelation(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Korelacja BTC z rynkami</h2><span class="chip">dzienne zwroty</span></div>
  <div class="pills" style="padding:4px 0">${CO_MODES.map(([k, l]) => `<button data-com="${k}" class="${k === coMode ? 'on' : ''}">${l}</button>`).join('')}</div><div data-co-list></div>
  <p class="sm" data-co-only>Korelacja Pearsona dziennych zmian w oknie 30 i 90 sesji. +1 = ruch razem, −1 = odwrotnie, 0 = brak związku. Liczona tylko na wspólnych dniach sesji.</p></div>
  <div class="card cc" data-co-only style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Korelacja w czasie</h2><span class="chip">pinch-zoom</span></div>
  <div class="pills" style="padding:0 12px">${[30, 90, 180].map((w) => `<button data-cow="${w}" class="${w === win ? 'on' : ''}">${w} sesji</button>`).join('')}</div>
  <div data-co-ch style="padding:0 4px"></div><div class="sm" data-co-ro style="padding:4px 12px"></div></div>`;
  const list = el.querySelector<HTMLElement>('[data-co-list]')!;
  let data = compute();
  const lines = (): LineSeries[] => data.filter((d) => d.series.length).map((d) => ({ name: d.p.name, color: d.p.color, axis: 'R', pts: d.series, fmt: (v: number) => sgn(v, 2) }));
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-co-ch]')!, lines(), {
    height: 240, xMode: 'time', fixedR: [-1, 1], fmtR: (v) => sgn(v, 1), hlinesR: [{ y: 0 }, { y: 0.5, color: 'rgba(34,197,94,.4)' }, { y: -0.5, color: 'rgba(239,68,68,.4)' }],
    readout: el.querySelector<HTMLElement>('[data-co-ro]'), view: [Date.now() - 3 * 365 * DAY, Date.now() + 20 * DAY],
  });
  const draw = () => {
    el.querySelectorAll<HTMLElement>('[data-co-only]').forEach((x) => { x.style.display = coMode === 'corr' ? '' : 'none'; });
    if (coMode !== 'corr') {
      if (!eqTried) { eqTried = true; void Promise.all((['SPY', 'GLD', 'SOXX', 'AAPL', 'MSFT', 'IBM'] as const).map((x) => loadEquity(x))).then(() => { if (coMode !== 'corr' && el.isConnected) draw(); }); }
      list.innerHTML = coMode === 'days' ? extremeHtml() : recoveryHtml();
      return;
    }
    list.innerHTML = data
      .map((d) => `<div class="row" style="min-height:52px;gap:8px;border-top:1px solid var(--d)"><span style="flex:1"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${d.p.color};margin-right:6px"></i>${esc(d.p.name)}<br><span class="sm">${describe(d.r90)} · ${esc(d.p.note)}</span></span><span style="text-align:right"><b>${d.r90 == null ? '—' : sgn(d.r90, 2)}</b><br><span class="sm">30 sesji: ${d.r30 == null ? '—' : sgn(d.r30, 2)}</span></span></div>`)
      .join('') || '<p class="sm">Czekam na dane FRED.</p>';
  };
  draw();
  el.querySelectorAll<HTMLElement>('[data-com]').forEach((b) => (b.onclick = () => {
    coMode = b.dataset.com as CoMode;
    el.querySelectorAll('[data-com]').forEach((x) => x.classList.toggle('on', x === b));
    draw();
    if (coMode === 'corr') chart.setSeries(lines());
  }));
  el.querySelectorAll<HTMLElement>('[data-cow]').forEach((b) => (b.onclick = () => {
    win = +b.dataset.cow!;
    el.querySelectorAll('[data-cow]').forEach((x) => x.classList.toggle('on', x === b));
    data = compute();
    chart.setSeries(lines());
  }));
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    data = compute();
    draw();
    chart.setSeries(lines());
  });
}
