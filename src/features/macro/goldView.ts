import { getData } from '../../core/store';
import { loadPair } from '../../core/pairData';
import { pctOver, ratioSeries, valueAt, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { returnSharpe } from '../../math/cycleMetrics';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { DAY, dateUtc, esc, fx, live, sgn } from '../ui';

/**
 * „Złoty kompas”: BTC, Nasdaq i S&P 500 mierzone w uncjach złota zamiast w dolarach.
 * Dolar traci siłę nabywczą, a złoto pokazuje realny wzrost lub spadek wyceny.
 * Złoto: PAXG z Binance (1 token = 1 uncja), akcje: FRED (SP500, NASDAQCOM).
 */

let gold: Point[] = [];
let goldAt = 0;
let goldErr = false;
let loading: Promise<void> | null = null;

function ensureGold(onDone: () => void): void {
  if (gold.length || loading) return;
  loading = loadPair('XAU/USD', '1d')
    .then((r) => {
      gold = r.rows.map((k) => [k[0], k[4]] as Point);
      goldAt = r.at;
    })
    .catch(() => {
      goldErr = true;
    })
    .finally(() => {
      loading = null;
      onDone();
    });
}

interface Row {
  id: string;
  name: string;
  color: string;
  unit: string;
  dec: number;
  series: Point[];
}

/** W czym mierzymy: w złocie (domyślnie) albo w akcjach (BTC/S&P 500, BTC/Nasdaq, sugestia z odcinka #58/#64). */
let base: 'gold' | 'stocks' | 'real' = 'gold';

/** Cena w dzisiejszych dolarach: przeliczona przez CPI (sugestie #39, #50: nominalnie vs realnie). */
export function deflate(s: Point[], cpi: Point[]): Point[] {
  if (!cpi.length) return [];
  const last = cpi[cpi.length - 1][1];
  const out: Point[] = [];
  for (const [t, v] of s) { const c = valueAt(cpi, t); if (c) out.push([t, (v * last) / c]); }
  return out;
}

/** Siła nabywcza dolara (indeks, start = 100): odwrotność CPI. Sugestie #72, #89. */
export function dollarPower(cpi: Point[]): Point[] {
  if (!cpi.length) return [];
  const c0 = cpi[0][1];
  return cpi.map(([t, v]) => [t, (c0 / v) * 100] as Point);
}

/** Ile siły nabywczej stracił dolar od daty `from` (ułamek, 0,97 = −97%). */
export function dollarLoss(cpi: Point[], from: number): number | null {
  const a = cpi.find((p) => p[0] >= from), b = cpi[cpi.length - 1];
  return a && b ? 1 - a[1] / b[1] : null;
}

/** Zmienność roczna z dziennych zmian logarytmicznych z ostatnich `n` notowań. */
export function realizedVol(s: Point[], n = 30): number | null {
  if (s.length < n + 1) return null;
  const r: number[] = [];
  for (let i = s.length - n; i < s.length; i++) r.push(Math.log(s[i][1] / s[i - 1][1]));
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252);
}

/** Sugestia #85 (McGlone): zmienność złota względem zmienności S&P 500. Powyżej 2 = rzadkie przesilenie płynności. */
function volRatioHtml(spx: Point[]): string {
  const gv = realizedVol(gold.filter((p) => new Date(p[0]).getUTCDay() % 6 !== 0)), sv = realizedVol(spx);
  if (gv == null || sv == null || !sv) return '';
  const r = gv / sv;
  return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Zmienność złota / S&amp;P 500 (30 sesji)<br><span class="sm">złoto ${fx(gv * 100, 0)}% · S&amp;P ${fx(sv * 100, 0)}% rocznie. ${r >= 2 ? '<b>Złoto ponad 2× bardziej zmienne niż akcje: rzadki sygnał przesilenia płynności (McGlone).</b>' : r >= 1.3 ? 'Złoto wyraźnie nerwowsze niż akcje: ucieczka do bezpieczeństwa się rozpędza.' : 'Bez sygnału przesilenia.'}</span></span><b>${fx(r, 2)}×</b></div>`;
}

/**
 * Transformator zmienności (sugestia #223, Saylor ITC 2026): zmienność 30 dni BTC na tle MSTR, S&P 500 i złota.
 * Saylor: MSTR „przetwarza” zmienność BTC (akcja bardziej zmienna niż BTC, obligacje i STRC mniej).
 */
function volTransformHtml(): string {
  const btc = getData().closes;
  const bv = realizedVol(btc, 30);
  const a: Array<[string, number | null]> = [['MSTR', realizedVol(cachedEquity('MSTR'))], ['S&P 500 (SPY)', realizedVol(cachedEquity('SPY'))], ['Złoto (GLD)', realizedVol(cachedEquity('GLD'))]];
  if (bv == null || a.every(([, v]) => v == null)) return '';
  const btcY = bv * Math.sqrt(365 / 252);
  const mstr = a[0][1];
  return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Zmienność 30 dni: BTC, MSTR, akcje, złoto<br><span class="sm">BTC ${fx(btcY * 100, 0)}% · ${a.map(([n, v]) => `${n} ${v == null ? '—' : fx(v * 100, 0) + '%'}`).join(' · ')} rocznie. ${mstr != null ? (mstr > btcY ? `MSTR ${fx(mstr / btcY, 1)}× zmienność BTC: akcja działa jak dźwignia na BTC (model „transformatora zmienności” Saylora).` : 'MSTR spokojniejszy niż BTC: premia do BTC się kurczy.') : ''}</span></span><b>${fx(btcY * 100, 0)}%</b></div>`;
}

function powerHtml(): string {
  const D = getData();
  const cpi = D.macro?.CPIAUCNS?.pts ?? [];
  const a = dollarLoss(cpi, Date.UTC(1913, 0, 1)), b = dollarLoss(cpi, Date.UTC(2009, 0, 1));
  if (a == null) return '';
  const btc09 = D.closes.find((p) => p[0] >= Date.UTC(2011, 0, 1));
  return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Siła nabywcza dolara (CPI)<br><span class="sm">od 1913 (powstanie Fed): <b>−${fx(a * 100, 1)}%</b> · od 2009 (blok genezy): <b>−${fx((b ?? 0) * 100, 0)}%</b>${btc09 ? `. 1 USD włożony w BTC na początku 2011 r. to dziś ok. ${fx((D.price ?? D.closes.at(-1)![1]) / btc09[1], 0)} USD.` : ''}</span></span><b>${fx((1 - a) * 100, 1)} ¢</b></div>`;
}

function rows(): Row[] {
  const D = getData();
  const btc = D.closes;
  const spx = D.macro?.SP500?.pts ?? [];
  const ndx = D.macro?.NASDAQCOM?.pts ?? [];
  if (base === 'real') {
    const cpi = D.macro?.CPIAUCSL?.pts ?? [];
    return [
      { id: 'btcr', name: 'BTC realnie', color: '#f59e0b', unit: 'USD', dec: 0, series: deflate(btc, cpi) },
      { id: 'ndxr', name: 'Nasdaq realnie', color: '#38bdf8', unit: 'pkt', dec: 0, series: deflate(ndx, cpi) },
      { id: 'spxr', name: 'S&P 500 realnie', color: '#a78bfa', unit: 'pkt', dec: 0, series: deflate(spx, cpi) },
      { id: 'xaur', name: 'Złoto realnie', color: '#facc15', unit: 'USD', dec: 0, series: deflate(gold, cpi) },
      { id: 'usdp', name: 'Siła nabywcza dolara', color: '#94a3b8', unit: 'pkt', dec: 1, series: dollarPower(cpi) },
    ];
  }
  if (base === 'stocks') return [
    { id: 'btcspx', name: 'BTC / S&P 500', color: '#f59e0b', unit: '×', dec: 2, series: ratioSeries(btc, spx, 4) },
    { id: 'btcndx', name: 'BTC / Nasdaq', color: '#38bdf8', unit: '×', dec: 2, series: ratioSeries(btc, ndx, 4) },
    { id: 'btcdji', name: 'BTC / Dow Jones', color: '#22c55e', unit: '×', dec: 2, series: ratioSeries(btc, D.macro?.DJIA?.pts ?? [], 4) },
    { id: 'xauspx', name: 'Złoto / S&P 500', color: '#facc15', unit: '×', dec: 3, series: ratioSeries(gold, spx, 4) },
  ];
  return [
    { id: 'btc', name: 'BTC / złoto', color: '#f59e0b', unit: 'oz', dec: 2, series: ratioSeries(btc, gold, 2) },
    { id: 'ndx', name: 'Nasdaq / złoto', color: '#38bdf8', unit: 'oz', dec: 2, series: ratioSeries(ndx, gold, 3) },
    { id: 'spx', name: 'S&P 500 / złoto', color: '#a78bfa', unit: 'oz', dec: 3, series: ratioSeries(spx, gold, 3) },
    { id: 'xau', name: 'Złoto w USD', color: '#facc15', unit: 'USD', dec: 0, series: gold },
  ];
}

/** Normalizacja do 100 od wspólnej daty startu. */
function norm(s: Point[], from: number): Point[] {
  const base = s.find((p) => p[0] >= from);
  if (!base) return [];
  return s.filter((p) => p[0] >= from).map((p) => [p[0], (p[1] / base[1]) * 100] as Point);
}

/**
 * Zwrot i Sharpe: BTC, złoto, akcje i nieruchomości (sugestia #193, Cardone na ITC 2026: „nieruchomości + BTC”).
 * REIT = ETF VNQ, półprzewodniki = SOXX (Yahoo/Stooq). Sharpe liczony ponad rentowność bonu 3M.
 */
/**
 * Od szczytu złota (sugestie #253.2, #253.4): zwrot od dnia najwyższej ceny złota do dziś dla BTC, S&P 500
 * z dywidendami, gotówki w bonach 3M i samego złota.
 */
let peakOpen = false;
export function cashFrom(bill: Point[], from: number, to: number): number | null {
  const p = bill.filter(([t]) => t <= to);
  if (!p.length || valueAt(bill, from) == null) return null;
  let v = 1, t = from, r = valueAt(bill, from)!;
  for (const [x, y] of p) if (x > from) { v *= 1 + (r / 100) * ((x - t) / (365 * DAY)); t = x; r = y; }
  return (v * (1 + (r / 100) * (Math.max(0, to - t) / (365 * DAY))) - 1) * 100;
}
function goldPeakHtml(): string {
  if (!gold.length) return '';
  const top = gold.reduce((a, p) => (p[1] >= a[1] ? p : a), gold[0]);
  const now = Date.now(), days = Math.round((now - top[0]) / DAY);
  const ret = (p: Point[]): number | null => { const a = valueAt(p, top[0]), b = p[p.length - 1]?.[1]; return a && b ? (b / a - 1) * 100 : null; };
  const spx = cachedEquity('SPXTR').length ? cachedEquity('SPXTR') : cachedEquity('SPY');
  const rows: Array<[string, number | null]> = [['BTC', ret(getData().closes)], ['S&P 500 z dywidendami', ret(spx)], ['Gotówka (bony 3M)', cashFrom(getData().macro?.DGS3MO?.pts ?? [], top[0], now)], ['Złoto', ret(gold)]];
  const best = rows.filter((r) => r[1] != null).sort((a, b) => b[1]! - a[1]!)[0];
  return `<details data-g-pk style="margin-top:8px;border-top:1px solid var(--d)"${peakOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Od szczytu złota: gdzie poszedł kapitał<br><span class="sm">${dateUtc(top[0])} · ${days} dni temu</span></span><span class="chip">${best && days > 20 ? esc(best[0]) : '—'}</span></summary>
    ${rows.map(([n, v]) => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>${esc(n)}</span><b class="${v == null ? '' : v >= 0 ? 'ok' : 'er'}">${v == null ? '—' : sgn(v, 1, '%')}</b></div>`).join('')}
    <p class="sm">${days <= 20 ? 'Złoto jest przy szczycie, więc porównanie jest jeszcze za krótkie. ' : ''}Szczyt to najwyższe dzienne zamknięcie złota (PAXG od 2019 r.). Teza z odcinka: po szczycie złota kapitał przechodzi do akcji, a na końcu do BTC.</p></details>`;
}

let eqTried = false;
let sharpeOpen = false;
function sharpeHtml(): string {
  const M = getData().macro ?? {};
  const rf = M.DGS3MO?.pts.at(-1)?.[1] ?? 0;
  const assets: Array<[string, Point[]]> = [['BTC', getData().closes], ['Złoto', gold], ['S&P 500', M.SP500?.pts ?? []], ['Nasdaq', M.NASDAQCOM?.pts ?? []], ['REIT (VNQ)', cachedEquity('VNQ')], ['Chipy (SOXX)', cachedEquity('SOXX')]];
  const cell = (r: ReturnType<typeof returnSharpe>): string => (r ? `<td style="text-align:right">${sgn(r.cagr, 0, '%')}<br><span class="sm">Sharpe ${fx(r.sharpe, 2)}</span></td>` : '<td style="text-align:right" class="sm">—</td>');
  const rows = assets.filter(([, p]) => p.length > 30).map(([n, p]) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px">${esc(n)}</td>${cell(returnSharpe(p, 1, rf))}${cell(returnSharpe(p, 4, rf))}</tr>`).join('');
  return `<details data-g-sh style="margin-top:8px"${sharpeOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Zwrot i Sharpe: BTC, złoto, akcje, nieruchomości<br><span class="sm">rocznie, 1 rok i 4 lata</span></span><span class="chip">Sharpe</span></summary>
    <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Aktywo</th><th style="text-align:right">1 rok</th><th style="text-align:right">4 lata</th></tr>${rows}</table>
    <p class="sm">Sharpe = (zwrot roczny − bon 3M ${fx(rf, 2)}%) / roczna zmienność. Powyżej 1 to dużo zysku na jednostkę huśtawki. REIT (VNQ) i chipy (SOXX) z Yahoo Finance albo Stooq, złoto z PAXG od 2019 r. Cardone łączy nieruchomości (przepływ gotówki) z BTC (wzrost); ta tabela pokazuje, ile każda klasa dała i jak bardzo bujała.</p></details>`;
}

export function mountGold(el: HTMLElement): void {
  if (!eqTried) { eqTried = true; Promise.all([loadEquity('VNQ'), loadEquity('SOXX'), loadEquity('MSTR'), loadEquity('SPY'), loadEquity('GLD'), loadEquity('SPXTR')]).then(() => el.dispatchEvent(new Event('cm-redraw'))).catch(() => undefined); }
  el.innerHTML = `<div class="card"><div class="row"><h2>Siła względem złota i akcji</h2><span class="chip" data-g-src>PAXG · FRED</span></div>
  <div class="pills" style="padding:6px 0 0">${[['gold', 'W złocie'], ['stocks', 'W akcjach'], ['real', 'Po inflacji']].map(([k, l]) => `<button data-gb="${k}" class="${k === base ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div class="pills" style="padding:4px 0 4px">${[[90, '90 dni'], [365, '1 rok'], [730, '2 lata']].map(([d, l], i) => `<button data-gw="${d}" class="${i === 1 ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div data-g-list></div>
  <details style="margin-top:8px"><summary class="sm">Jak czytać</summary><p class="sm">Dzielimy cenę przez cenę uncji złota. Wynik pokazuje, ile uncji kosztuje 1 BTC albo jednostka indeksu. Gdy wszystkie trzy paski są czerwone, wygrywa samo złoto (ucieczka do bezpieczeństwa). Gdy BTC rośnie szybciej niż Nasdaq, kapitał woli ryzyko krypto. Rekordy S&amp;P 500 w dolarach przy spadającym S&amp;P/złoto to „ukryta bessa” realna. „Po inflacji”: ceny w dzisiejszych dolarach (CPI z FRED), czyli ile naprawdę zyskała siła nabywcza. „W akcjach”: cena BTC podzielona przez S&amp;P 500 albo Nasdaq. Rosnąca linia = BTC wygrywa z giełdą, spadająca = akcje są silniejsze (Cowen: w bessie BTC zwykle traci do akcji, zanim znajdzie dno). Złoto z tokenu PAXG (1 token = 1 uncja), dane od 09.2019, w weekend akcje biorą ostatnie zamknięcie z piątku.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2 data-g-ct>${base === 'stocks' ? 'Porównanie w akcjach' : base === 'real' ? 'Porównanie po inflacji' : 'Porównanie w złocie'}</h2><span class="chip">start = 100</span></div>
  <div data-g-ch style="padding:0 4px"></div><div class="sm" data-g-ro style="padding:4px 12px"></div></div>`;
  let win = 365;
  let viewFor = 0;
  const list = el.querySelector<HTMLElement>('[data-g-list]')!;
  const chartEl = el.querySelector<HTMLElement>('[data-g-ch]')!;
  const chart = new MultiChart(chartEl, [], {
    height: 240,
    xMode: 'time',
    fmtR: (v) => fx(v, 0),
    hlinesR: [{ y: 100 }],
    readout: el.querySelector<HTMLElement>('[data-g-ro]'),
  });
  const draw = (): void => {
    ensureGold(() => el.dispatchEvent(new Event('cm-redraw')));
    const R = rows();
    if (!gold.length) {
      list.innerHTML = `<p class="sm">${goldErr ? 'Nie udało się pobrać ceny złota. Spróbuję ponownie przy następnym odświeżeniu.' : 'Pobieram cenę złota…'}</p>`;
      if (goldErr) goldErr = false;
      return;
    }
    const ch = R.map((r) => pctOver(r.series, win));
    const maxAbs = Math.max(10, ...ch.map((v) => Math.abs(v ?? 0)));
    list.innerHTML = R.map((r, i) => {
      const last = r.series[r.series.length - 1];
      const v = ch[i];
      const w = v == null ? 0 : (Math.abs(v) / maxAbs) * 50;
      const color = v == null ? 'var(--t2)' : v >= 0 ? 'var(--ok,#22c55e)' : 'var(--er,#ef4444)';
      return `<div style="padding:8px 0;border-top:1px solid var(--d)"><div class="row"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${r.color};margin-right:6px"></i>${esc(r.name)}</span><span><b>${last ? fx(last[1], r.dec) + ' ' + r.unit : '—'}</b> <span class="sm" style="color:${color}">${v == null ? '—' : sgn(v, 1, '%')}</span></span></div>
      <div style="position:relative;height:8px;background:var(--d);border-radius:4px;margin-top:6px"><div style="position:absolute;top:0;bottom:0;left:50%;width:1px;background:var(--t2)"></div><div style="position:absolute;top:0;bottom:0;${v != null && v < 0 ? `right:50%` : `left:50%`};width:${w}%;background:${color};border-radius:4px"></div></div></div>`;
    }).join('') + (base === 'real' ? powerHtml() : '') + volRatioHtml(getData().macro?.SP500?.pts ?? []) + volTransformHtml() + goldPeakHtml() + sharpeHtml();
    list.querySelector('[data-g-pk]')?.addEventListener('toggle', (e) => { peakOpen = (e.currentTarget as HTMLDetailsElement).open; });
    list.querySelector('[data-g-sh]')?.addEventListener('toggle', (e) => { sharpeOpen = (e.currentTarget as HTMLDetailsElement).open; });
    const from = Date.now() - win * DAY;
    const lines: LineSeries[] = R.filter((r) => r.id !== 'xau' && r.series.length)
      .map((r) => ({ name: r.name, color: r.color, axis: 'R' as const, pts: norm(r.series, from), fmt: (v: number) => fx(v, 1) }))
      .filter((l) => l.pts.length);
    chart.setSeries(lines);
    if (viewFor !== win && lines.length) {
      viewFor = win;
      chart.setView(from, Date.now() + 5 * DAY);
    }
    const age = Math.round((Date.now() - goldAt) / 60000);
    el.querySelector<HTMLElement>('[data-g-src]')!.textContent = `złoto: ${age < 2 ? 'na żywo' : `${age} min temu`}`;
  };
  el.querySelectorAll<HTMLElement>('[data-gb]').forEach(
    (b) =>
      (b.onclick = () => {
        base = (b.dataset.gb as typeof base) || 'gold';
        el.querySelectorAll('[data-gb]').forEach((x) => x.classList.toggle('on', x === b));
        el.querySelector<HTMLElement>('[data-g-ct]')!.textContent = base === 'stocks' ? 'Porównanie w akcjach' : base === 'real' ? 'Porównanie po inflacji' : 'Porównanie w złocie';
        viewFor = 0;
        draw();
      }),
  );
  el.querySelectorAll<HTMLElement>('[data-gw]').forEach(
    (b) =>
      (b.onclick = () => {
        win = +b.dataset.gw!;
        el.querySelectorAll('[data-gw]').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      }),
  );
  live(el, draw);
}
