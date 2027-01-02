import { getData, subscribe } from '../../core/store';
import { ratioSeries, rollingCorrelation, rollingBetaAsymmetry, latestBetaAsymmetry, type BetaAsymmetryResult, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { esc, fx, sgn } from '../ui';
import { extremeHtml, recoveryHtml } from './historyHtml';
import { drawLinks, mountLinks } from './linksView';

const DAY = 86_400_000;
export const PAIRS: Array<{ id: string; name: string; mode: 'log' | 'diff'; color: string; note: string }> = [
  { id: 'NASDAQCOM', name: 'Nasdaq', mode: 'log', color: '#38bdf8', note: 'akcje technologiczne' },
  { id: 'SP500', name: 'S&P 500', mode: 'log', color: '#a78bfa', note: 'szeroki rynek akcji USA' },
  { id: 'DTWEXBGS', name: 'Dolar', mode: 'log', color: '#f87171', note: 'ujemna = BTC rośnie, gdy dolar słabnie' },
  { id: 'DGS10', name: 'Rentowność 10Y', mode: 'diff', color: '#facc15', note: 'zmiany rentowności w pp' },
];
let win = 90;
/** Oś lewa: jedna seria naraz, bo każda ma inną jednostkę (sugestie #326.5, #340.4). */
type LeftAxis = 'asym' | 'vix' | 'bkx' | '';
export const LEFT: Array<[LeftAxis, string, string]> = [['asym', 'Asymetria NDX (120s)', 'asymetria Down/Up Beta vs Nasdaq (> 1 = słabość relatywna krypto)'], ['vix', 'VIX', 'VIX, czyli nerwowość akcji; przy skokach VIX BTC zwykle mocniej trzyma się Nasdaq'], ['bkx', 'Banki do S&P 500', 'banki USA (BKX) do S&P 500, 100 = rok temu; spadek = rynek boi się o banki']];
let left: LeftAxis = 'asym';
let asymPts: Point[] = [];
let asymLatest: BetaAsymmetryResult | null = null;
type CoMode = 'net' | 'corr' | 'days' | 'ath';
let coMode: CoMode = 'net';
let eqTried = false;
let bkTried = false;
export const CO_MODES: Array<[CoMode, string]> = [['net', 'Sieć powiązań'], ['corr', 'Korelacja BTC'], ['days', 'Najlepsze i najgorsze dni'], ['ath', 'Powrót do szczytu']];

function describe(r: number | null): string {
  if (r == null) return 'brak danych';
  const a = Math.abs(r);
  const s = a < 0.2 ? 'brak wyraźnego związku' : a < 0.4 ? 'słaba' : a < 0.6 ? 'umiarkowana' : 'silna';
  return a < 0.2 ? s : `${s} ${r > 0 ? 'dodatnia' : 'ujemna'}`;
}

function asymHtml(): string {
  if (!asymLatest) {
    return `<div style="margin-top:10px;padding:8px 10px;background:var(--card-sub,rgba(255,255,255,.03));border:1px solid var(--d);border-radius:8px"><div class="row"><b>Asymetria Spadek/Wzrost względem Nasdaq (120s)</b><span class="sm">brak danych</span></div></div>`;
  }
  const { downBeta, upBeta, ratio } = asymLatest;
  const isWeak = ratio > 1.05;
  const isStrong = ratio < 0.95;
  const badgeColor = isWeak ? 'var(--c-red,#ef4444)' : isStrong ? 'var(--c-green,#22c55e)' : 'var(--t2)';
  const badgeText = isWeak ? 'Słabość relatywna' : isStrong ? 'Siła relatywna' : 'Ekspozycja symetryczna';
  const desc = isWeak
    ? 'BTC reaguje na spadki Nasdaq silniej niż na jego odbicia (asymetryczne ryzyko w dół).'
    : isStrong
    ? 'BTC mocniej korzysta ze wzrostów Nasdaq niż traci przy jego spadkach.'
    : 'Reakcja BTC na spadki i wzrosty Nasdaq jest zbliżona.';

  return `<div style="margin-top:10px;padding:10px 12px;background:var(--card-sub,rgba(255,255,255,.03));border:1px solid var(--d);border-radius:8px">
    <div class="row" style="align-items:center;margin-bottom:6px"><span style="font-weight:600;font-size:13px">Asymetria Spadek/Wzrost względem Nasdaq (120s)</span><span class="chip" style="color:#fff;background:${badgeColor}">${badgeText}</span></div>
    <div class="row" style="gap:12px;font-size:12px;margin:4px 0"><span>Downside Beta: <b>${downBeta.toFixed(2)}</b></span><span>Upside Beta: <b>${upBeta.toFixed(2)}</b></span><span>Współczynnik (Down/Up): <b>${ratio.toFixed(2)}x</b></span></div>
    <p class="sm" style="margin:4px 0 0;color:var(--t2)">${desc}</p></div>`;
}

function compute(): Array<{ p: (typeof PAIRS)[number]; r30: number | null; r90: number | null; series: Point[] }> {
  const D = getData();
  const btc = D.closes;
  const ndx = D.macro?.['NASDAQCOM']?.pts ?? [];
  if (btc.length && ndx.length) {
    asymPts = rollingBetaAsymmetry(btc, ndx, 120);
    asymLatest = latestBetaAsymmetry(btc, ndx, 120);
  } else {
    asymPts = [];
    asymLatest = null;
  }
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
  el.innerHTML = `<div class="card"><div class="row"><h2>Powiązania rynków</h2><span class="chip" data-co-only>dzienne zwroty</span></div>
  <div class="pills" style="padding:4px 0">${CO_MODES.map(([k, l]) => `<button data-com="${k}" class="${k === coMode ? 'on' : ''}">${l}</button>`).join('')}</div><div data-co-list></div>
  <div data-co-asym data-co-only></div>
  <p class="sm" data-co-only>Korelacja Pearsona dziennych zmian w oknie 30 i 90 sesji. +1 = ruch razem, −1 = odwrotnie, 0 = brak związku. Liczona tylko na wspólnych dniach sesji.</p></div>
  <div data-co-net></div>
  <div class="card cc" data-co-only style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Korelacja w czasie</h2><span class="chip">pinch-zoom</span></div>
  <div class="pills" style="padding:0 12px">${[30, 90, 180].map((w) => `<button data-cow="${w}" class="${w === win ? 'on' : ''}">${w} sesji</button>`).join('')}${LEFT.map(([k, l]) => `<button data-coasym="${k}" class="${left === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div data-co-ch style="padding:0 4px"></div><div class="sm" data-co-ro style="padding:4px 12px"></div>
  <p class="sm" data-co-only style="padding:4px 12px 0;margin:0;color:var(--t2)">Oś prawa: korelacja (−1 do +1). <span data-co-left></span></p></div>`;
  const list = el.querySelector<HTMLElement>('[data-co-list]')!;
  let data = compute();
  const lines = (): LineSeries[] => {
    const listSeries: LineSeries[] = data.filter((d) => d.series.length).map((d) => ({ name: d.p.name, color: d.p.color, axis: 'R', pts: d.series, fmt: (v: number) => sgn(v, 2) }));
    if (left === 'vix') {
      const v = getData().macro?.['VIXCLS']?.pts ?? [];
      if (v.length) listSeries.push({ name: 'VIX', color: '#f59e0b', axis: 'L', pts: v, fmt: (x: number) => fx(x, 1) });
    } else if (left === 'bkx') {
      const r = ratioSeries(cachedEquity('BKX'), cachedEquity('SPY')), base = r.length > 250 ? r[r.length - 250][1] : r[0]?.[1];
      if (base) listSeries.push({ name: 'Banki do S&P 500', color: '#f59e0b', axis: 'L', pts: r.map(([t, v]) => [t, (v / base) * 100] as Point), fmt: (x: number) => fx(x, 0) });
    } else if (left === 'asym' && asymPts.length) {
      listSeries.push({ name: 'Asymetria NDX (Down/Up 120s)', color: '#f59e0b', axis: 'L', pts: asymPts, fmt: (v: number) => `${v.toFixed(2)}x` });
    }
    return listSeries;
  };
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-co-ch]')!, lines(), {
    height: 240, xMode: 'time', fixedR: [-1, 1], fmtR: (v) => sgn(v, 1), hlinesR: [{ y: 0 }, { y: 0.5, color: 'rgba(34,197,94,.4)' }, { y: -0.5, color: 'rgba(239,68,68,.4)' }],
    fmtL: (v) => (left === 'asym' ? `${v.toFixed(1)}x` : v.toFixed(0)),
    readout: el.querySelector<HTMLElement>('[data-co-ro]'), view: [Date.now() - 3 * 365 * DAY, Date.now() + 20 * DAY],
  });
  const leftTxt = (): void => { const l = LEFT.find(([k]) => k === left); el.querySelector('[data-co-left]')!.textContent = l ? `Oś lewa: ${l[2]}.` : ''; };
  leftTxt();
  let netReady = false;
  const draw = () => {
    el.querySelectorAll<HTMLElement>('[data-co-only]').forEach((x) => { x.style.display = coMode === 'corr' ? '' : 'none'; });
    const net = el.querySelector<HTMLElement>('[data-co-net]')!;
    net.style.display = coMode === 'net' ? '' : 'none';
    if (coMode === 'net') {
      list.innerHTML = '';
      if (netReady) drawLinks(net, true); else { netReady = true; mountLinks(net); }
      return;
    }
    if (coMode !== 'corr') {
      if (!eqTried) { eqTried = true; void Promise.all((['SPY', 'GLD', 'SOXX', 'AAPL', 'MSFT', 'IBM'] as const).map((x) => loadEquity(x))).then(() => { if (coMode !== 'corr' && el.isConnected) draw(); }); }
      list.innerHTML = coMode === 'days' ? extremeHtml() : recoveryHtml();
      return;
    }
    list.innerHTML = data
      .map((d) => `<div class="row" style="min-height:52px;gap:8px;border-top:1px solid var(--d)"><span style="flex:1"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${d.p.color};margin-right:6px"></i>${esc(d.p.name)}<br><span class="sm">${describe(d.r90)} · ${esc(d.p.note)}</span></span><span style="text-align:right"><b>${d.r90 == null ? '—' : sgn(d.r90, 2)}</b><br><span class="sm">30 sesji: ${d.r30 == null ? '—' : sgn(d.r30, 2)}</span></span></div>`)
      .join('') || '<p class="sm">Czekam na dane FRED.</p>';
    const asymDiv = el.querySelector<HTMLElement>('[data-co-asym]');
    if (asymDiv) asymDiv.innerHTML = asymHtml();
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
  el.querySelectorAll<HTMLElement>('[data-coasym]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.coasym as LeftAxis;
    left = left === k ? '' : k;
    el.querySelectorAll<HTMLElement>('[data-coasym]').forEach((x) => x.classList.toggle('on', x.dataset.coasym === left));
    leftTxt();
    chart.setSeries(lines());
    if (left === 'bkx' && !bkTried) { bkTried = true; void Promise.all([loadEquity('BKX'), loadEquity('SPY')]).then(() => { if (el.isConnected) chart.setSeries(lines()); }); }
  }));
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    data = compute();
    draw();
    chart.setSeries(lines());
  });
}
