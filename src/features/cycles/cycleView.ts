import { buildFed, hikeFilter, HIKE_FILTERS, setHikeFilter, type FedKind } from './fedCycleView';
import { getData, subscribe } from '../../core/store';
import { DAY, anchorOf, cycleSeries, detectCycles, lastCompletedStats, type Anchor, type Cycle } from '../../math/cycleStats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, fx, sgn } from '../ui';
import { valueAtDay, yearAverage, yearSeries } from '../../math/yearCompare';
import { valueAt, type Point } from '../../math/stats';
import { arrSummary, rollingCagr } from '../../math/cycleMetrics';
import { afterYears, realSeries } from '../../math/signals0201';
import { loadPair } from '../../core/pairData';
import { cycleRoi, pathBand } from '../../math/signals2112';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { christmasReturns } from '../../math/christmasCompare';

type Mode = Anchor | 'year' | 'fed' | 'arr';
let fedKind: FedKind = 'cut';
const YEARS_KEY = 'cm_cy_years';
// paleta dla wielu lat (kolejne lata dostają kolejne kolory)
const YCOL = ['#64748b', '#f472b6', '#22d3ee', '#a3e635', '#fb923c', '#a78bfa', '#38bdf8', '#facc15', '#f87171', '#34d399', '#e879f9', '#94a3b8', '#fbbf24', '#60a5fa', '#4ade80', '#f97316', '#c084fc', '#2dd4bf'];
const ycol = (y: number) => YCOL[(((y - 2011) % YCOL.length) + YCOL.length) % YCOL.length];

/** Aktywo w trybie „Rok do roku” (sugestie #57, #61): BTC albo indeksy z FRED. */
type YAsset = 'btc' | 'spx' | 'ndx' | 'dxy';
let yAsset: YAsset = 'btc';
// Dolar (sugestie #240.3, #236): cykl prezydencki DXY obok BTC i S&P 500. DXY z Yahoo od 1971 r., zapas: szeroki indeks z FRED.
export const YASSETS: Array<[YAsset, string]> = [['btc', 'BTC'], ['spx', 'S&P 500'], ['ndx', 'Nasdaq'], ['dxy', 'Dolar']];
let dxyTried = false;
const ySeries = (): Point[] => {
  if (yAsset === 'btc') return getData().closes;
  if (yAsset === 'dxy') { const d = cachedEquity('DXY'); return d.length ? d : getData().macro?.DTWEXBGS?.pts ?? []; }
  return getData().macro?.[yAsset === 'spx' ? 'SP500' : 'NASDAQCOM']?.pts ?? [];
};
/** Rok w cyklu prezydenckim USA: 1 po wyborach, 2 midterm, 3 przedwyborczy, 4 wyborczy. */
export const presYear = (y: number): number => ((((y - 2021) % 4) + 4) % 4) + 1;
const PRESETS: Array<[number, string]> = [[2, 'Midterm'], [3, 'Przedwyborcze'], [4, 'Wyborcze'], [1, 'Po wyborach']];
function selYears(all: number[]): number[] {
  try {
    const raw = localStorage.getItem(YEARS_KEY);
    const v = raw ? (JSON.parse(raw) as number[]) : null;
    if (Array.isArray(v)) return v.filter((y) => all.includes(y));
  } catch {
    /* brak */
  }
  return all.slice(-4);
}
const saveYears = (v: number[]) => {
  try {
    localStorage.setItem(YEARS_KEY, JSON.stringify(v));
  } catch {
    /* brak miejsca */
  }
};

// średnia z zaznaczonych lat: 'off' | 'avg' (sama linia) | 'band' (linia + pas ±1σ)
const AVG_KEY = 'cm_cy_avg';
type AvgMode = 'off' | 'avg' | 'band';
const avgMode = (): AvgMode => (localStorage.getItem(AVG_KEY) as AvgMode) || 'band';

const COLORS = ['#94a3b8', '#a78bfa', '#38bdf8', '#f59e0b'];
export const ANCHORS: Array<[Anchor, string, string]> = [
  ['halving', 'Od halvingu', 'dni od halvingu'],
  ['bottom', 'Od dna', 'dni od dna cyklu'],
  ['top', 'Od szczytu', 'dni od szczytu'],
];
let anchor: Mode = 'halving';
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const dayLabel = (d: number) => {
  const dt = new Date(Date.UTC(2021, 0, 1) + Math.round(d) * DAY);
  return `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`;
};
const pctM = (m: number) => sgn((m - 1) * 100, Math.abs(m - 1) >= 1 ? 0 : 1, '%');

function buildYears(): { lines: LineSeries[]; today: number; all: number[]; html: string } {
  const ys = yearSeries(ySeries());
  const all = ys.map((y) => y.year);
  const sel = selYears(all);
  const cur = new Date().getUTCFullYear();
  const today = Math.floor((Date.now() - Date.UTC(cur, 0, 1)) / DAY);
  const lines: LineSeries[] = ys
    .filter((y) => sel.includes(y.year))
    .map((y) => ({ name: String(y.year), color: ycol(y.year), axis: 'R' as const, pts: y.pts, width: y.year === cur ? 2.6 : 1.4, fmt: pctM }));
  // średnia tylko z lat zamkniętych (bieżący rok porównujemy ze średnią, więc go nie wliczamy)
  const mode = avgMode();
  const avg = mode === 'off' ? null : yearAverage(ys.filter((y) => sel.includes(y.year) && y.complete));
  if (avg) {
    if (mode === 'band') {
      lines.push({ name: 'Pas +1σ', color: 'rgba(255,255,255,.55)', axis: 'R', pts: avg.hi, width: 1, dash: [5, 4], fmt: pctM });
      lines.push({ name: 'Pas −1σ', color: 'rgba(255,255,255,.55)', axis: 'R', pts: avg.lo, width: 1, dash: [5, 4], fmt: pctM });
    }
    lines.push({ name: 'Średnia', color: '#ffffff', axis: 'R', pts: avg.mean, width: 2.4, fmt: pctM });
  }
  const avgRow = avg
    ? (() => {
        const at = valueAt(avg.mean, today);
        const end = avg.mean[avg.mean.length - 1][1];
        const lo = valueAt(avg.lo, today), hi = valueAt(avg.hi, today);
        return `<tr style="font-weight:700"><td><i style="display:inline-block;width:10px;height:3px;background:#fff;vertical-align:middle"></i> Średnia<br><span class="sm">${avg.years.length} lat</span></td><td>${pctM(end)}</td><td>${mode === 'band' && lo != null && hi != null ? `<span class="sm">pas dziś<br>${pctM(lo)} … ${pctM(hi)}</span>` : '—'}</td><td>${at == null ? '—' : pctM(at)}</td></tr>`;
      })()
    : '';
  const rows = avgRow + ys
    .filter((y) => sel.includes(y.year))
    .map((y) => {
      const at = valueAtDay(y, today);
      return `<tr><td><i style="display:inline-block;width:10px;height:3px;background:${ycol(y.year)};vertical-align:middle"></i> ${y.year}${y.firstDay > 5 ? '<br><span class="sm">od ' + dayLabel(y.firstDay) + '</span>' : ''}</td>
      <td>${pctM(y.last / y.start)}${y.complete ? '' : '<br><span class="sm">na razie</span>'}</td>
      <td>${pctM(y.max / y.start)}<br><span class="sm">${pctM(y.min / y.start)}</span></td>
      <td>${at == null ? '—' : pctM(at)}</td></tr>`;
    })
    .join('');
  const html = `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px" class="ctab"><thead><tr class="sm"><th align="left">Rok</th><th align="left">Cały rok</th><th align="left">Maks. / min.</th><th align="left">Do ${dayLabel(today)}*</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="sm">* zmiana od 1 stycznia do tego samego dnia roku co dziś. ${yAsset === 'btc' ? 'Rok 2011 zaczyna się w sierpniu (początek historii Bitstamp).' : yAsset === 'dxy' ? (cachedEquity('DXY').length ? 'Indeks dolara DXY (Yahoo Finance) od 1971 r. Rok przedwyborczy: wybierz „Przedwyborcze”, żeby zobaczyć średnią ścieżkę dolara.' : 'Szeroki indeks dolara z FRED od 2006 r. (DXY z Yahoo jeszcze się pobiera).') : yAsset === 'spx' ? 'S&amp;P 500 z FRED: darmowa licencja daje tylko ostatnie 10 lat.' : 'Nasdaq Composite z FRED od 1985 r.'}</p>
  <p class="sm">Biała linia to średnia z zaznaczonych, zamkniętych lat (bez bieżącego roku, żeby było z czym go porównać). Liczymy ją na skali logarytmicznej, czyli rok +100% i rok −50% dają razem zero. Przerywany pas to średnia ± jedno odchylenie standardowe: w nim mieściła się mniej więcej co druga ścieżka. Potrzeba co najmniej dwóch zamkniętych lat.</p>`;
  return { lines, today, all, html };
}

const mult = (v: number) => (v >= 10 ? fx(v, 1) : fx(v, 2)) + '×';

function build(): { cycles: Cycle[]; lines: LineSeries[]; today: number | null } {
  if (anchor === 'year' || anchor === 'fed' || anchor === 'arr') return { cycles: [], lines: [], today: null };
  const a: Anchor = anchor;
  const closes = getData().closes;
  const cycles = detectCycles(closes);
  const lines: LineSeries[] = [];
  cycles.forEach((c, i) => {
    const pts = cycleSeries(closes, c, a);
    if (pts.length > 5) lines.push({ name: 'Cykl ' + c.label, color: COLORS[i % COLORS.length], axis: 'R', pts, width: i === cycles.length - 1 ? 2.4 : 1.4, fmt: mult });
  });
  // średnia zamkniętych cykli i pas ±1σ (sugestie #233, #219): czy bieżący cykl mieści się w normalnym rozrzucie
  const mode = avgMode();
  const band = mode === 'off' ? null : pathBand(cycles.filter((c) => c.complete).map((c) => cycleSeries(closes, c, a)));
  if (band) {
    if (mode === 'band') {
      lines.push({ name: 'Pas +1σ', color: 'rgba(255,255,255,.55)', axis: 'R', pts: band.hi, width: 1, dash: [5, 4], fmt: mult });
      lines.push({ name: 'Pas −1σ', color: 'rgba(255,255,255,.55)', axis: 'R', pts: band.lo, width: 1, dash: [5, 4], fmt: mult });
    }
    lines.push({ name: `Średnia ${band.n} cykli`, color: '#ffffff', axis: 'R', pts: band.mean, width: 2, fmt: mult });
  }
  const cur = cycles[cycles.length - 1];
  const an = cur ? anchorOf(cur, a) : null;
  const today = an ? Math.round((Date.now() - an.t) / DAY) : null;
  return { cycles, lines, today };
}

function christmasHtml(): string {
  const closes = getData().closes;
  const rows = christmasReturns(closes);
  if (!rows.length) return '';
  const m = (v: number | null) => (v == null ? '—' : sgn(v, 0, '%'));
  return `<details class="rw" style="margin-top:6px"><summary><span>Zysk z prezentu bożonarodzeniowego (1–4 lata)</span><b>${m(rows[rows.length - 1]?.ret1)}</b></summary>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px" class="ctab"><thead><tr class="sm"><th align="left">Rok zakupu</th><th align="left">Cena 25 XII</th><th align="left">+1 rok</th><th align="left">+2 lata</th><th align="left">+3 lata</th><th align="left">+4 lata</th></tr></thead><tbody>
  ${rows.map((x) => `<tr><td>${x.year}</td><td>$${Math.round(x.price).toLocaleString('us')}</td><td>${m(x.ret1)}</td><td>${m(x.ret2)}</td><td>${m(x.ret3)}</td><td>${m(x.ret4)}</td></tr>`).join('')}</tbody></table>
  <p class="sm">Zwrot z kupna Bitcoina w Boże Narodzenie (25 grudnia) w horyzoncie 1 do 4 lat. Historia pokazuje, że pełny potencjał zysku najczęściej uwalnia się po 3–4 latach trzymania.</p></details>`;
}

function tableHtml(cycles: Cycle[], today: number | null): string {
  const closes = getData().closes;
  const st = lastCompletedStats(cycles);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const rows = cycles
    .map((c, i) => {
      const s = cycleSeries(closes, c, anchor as Anchor);
      const atToday = today != null ? s.find(([d]) => d === today)?.[1] ?? null : null;
      const hTop = c.top ? Math.round((c.top.t - c.halving) / DAY) : null;
      const dd = c.top && c.bottomAfter ? (c.bottomAfter.p / c.top.p - 1) * 100 : null;
      const last = i === cycles.length - 1;
      return `<tr><td><i style="display:inline-block;width:10px;height:3px;background:${COLORS[i % COLORS.length]};vertical-align:middle"></i> ${c.label}</td>
      <td>${c.top ? dateUtc(c.top.t) + '<br><span class="sm">dz. ' + hTop + ' po halv.</span>' : '—'}</td>
      <td>${c.bottomAfter ? sgn(dd, 0, '%') + '<br><span class="sm">' + (last && !c.complete ? 'na razie' : 'dno ' + dateUtc(c.bottomAfter.t)) + '</span>' : '—'}</td>
      <td>${atToday == null ? '—' : mult(atToday)}</td></tr>`;
    })
    .join('');
  return `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px" class="ctab"><thead><tr class="sm"><th align="left">Cykl</th><th align="left">Szczyt</th><th align="left">Szczyt → dno</th><th align="left">Dziś*</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="sm">* mnożnik ceny względem punktu startu w tym samym dniu cyklu (${today ?? '—'}). Średnio w zamkniętych cyklach: halving → szczyt ${Math.round(avg(st.halvingToTop)) || '—'} dni, szczyt → dno ${Math.round(avg(st.topToBottom)) || '—'} dni, spadek ${Number.isFinite(avg(st.drawdown)) ? sgn(avg(st.drawdown), 0, '%') : '—'}.</p>${roiHtml(cycles)}${christmasHtml()}`;
}

/** Szczyt → szczyt i dno → dno (sugestia #219): malejące zwroty liczone wprost, średnia z 3 ostatnich par. */
function roiHtml(cycles: Cycle[]): string {
  const r = cycleRoi(cycles);
  if (!r.rows.length) return '';
  const m = (v: number | null) => (v == null ? '—' : mult(v));
  const avgTxt = (a: [number, number, number] | null) => (a ? `${mult(a[0])} <span class="sm">(±1σ ${mult(a[1])}–${mult(a[2])})</span>` : '—');
  const cur = cycles[cycles.length - 1];
  const lastPeak = [...r.rows].reverse().find((x) => x.peak != null);
  return `<details class="rw" style="margin-top:6px"><summary><span>Zwrot szczyt → szczyt i dno → dno</span><b>${lastPeak ? m(lastPeak.peak) : '—'}</b></summary>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px" class="ctab"><thead><tr class="sm"><th align="left">Cykle</th><th align="left">Szczyt → szczyt</th><th align="left">Dno → dno</th></tr></thead><tbody>
  ${r.rows.map((x) => `<tr><td>${esc(x.label)}</td><td>${m(x.peak)}${x.peakDays ? `<br><span class="sm">${x.peakDays} dni</span>` : ''}</td><td>${m(x.bottom)}${x.bottomDays ? `<br><span class="sm">${x.bottomDays} dni</span>` : ''}</td></tr>`).join('')}
  <tr style="font-weight:700"><td>Średnia 3 ostatnich</td><td>${avgTxt(r.peakAvg3)}</td><td>${avgTxt(r.bottomAvg3)}</td></tr></tbody></table>
  <p class="sm">Średnia geometryczna i pas ±1σ (w logarytmach). Każdy kolejny mnożnik jest niższy: to malejące zwroty, o których mówi Cowen. ${cur?.bottomBefore && r.bottomAvg3 ? `Dla ciekawości: dno ${new Date(cur.bottomBefore.t).getUTCFullYear()} (${Math.round(cur.bottomBefore.p).toLocaleString('pl-PL')} USD) × średnia dno → dno = ok. ${Math.round(cur.bottomBefore.p * r.bottomAvg3[0]).toLocaleString('pl-PL')} USD na następne dno, ale przy malejących zwrotach realny mnożnik bywał niższy niż średnia.` : ''} To opis historii, nie prognoza.</p></details>`;
}

/**
 * Zwrot 4-letni (sugestie #205, #208, #204; Saylor, ITC 2026): średnioroczny zwrot w każdym 4-letnim oknie.
 * BTC na tle Nasdaq, S&P 500, złota i M2 oraz progu 2,4% rocznie (Saylor: stopa „bez ryzyka” po inflacji).
 */
const HURDLE = 2.4;
/** Próg zysku Strategy (Saylor, rozmowa z Cowenem): powyżej 10,5% rocznie zyskują i akcjonariusze, i posiadacze kredytu. */
const HURDLE_HI = 10.5;
let gold: Point[] = [];
let goldTried = false;
function buildArr(): { lines: LineSeries[]; html: string } {
  const M = getData().macro ?? {};
  const assets: Array<[string, string, Point[]]> = [
    ['BTC', '#f59e0b', getData().closes],
    ['Nasdaq', '#38bdf8', M.NASDAQCOM?.pts ?? []],
    ['S&P 500', '#a78bfa', M.SP500?.pts ?? []],
    ['Złoto', '#facc15', gold],
    ['M2', '#22c55e', M.M2SL?.pts ?? []],
  ];
  const rows = assets.map(([n, c, p]) => { const r = rollingCagr(p, 4, n === 'M2' ? 30 : 7); return { n, c, r, s: arrSummary(r, HURDLE) }; }).filter((x) => x.r.length);
  const lines: LineSeries[] = rows.map((x) => ({ name: x.n, color: x.c, axis: 'R', width: x.n === 'BTC' ? 2.2 : 1.4, pts: x.r, fmt: (v: number) => sgn(v, 1, '%') }));
  const pct = (v: number | null) => (v == null ? '—' : sgn(v, 1, '%'));
  const btc = rows.find((x) => x.n === 'BTC');
  const html = `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px"><tr class="sm"><th style="text-align:left">Aktywo</th><th style="text-align:right">teraz</th><th style="text-align:right">najgorsze okno</th><th style="text-align:right">okien &gt; ${fx(HURDLE, 1)}%</th></tr>
    ${rows.map((x) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${x.c};margin-right:6px"></i>${x.n}</td><td style="text-align:right">${pct(x.s.now)}</td><td style="text-align:right">${pct(x.s.min)}${x.s.minAt ? ` <span class="sm">${new Date(x.s.minAt).getUTCFullYear()}</span>` : ''}</td><td style="text-align:right">${x.s.shareAbove == null ? '—' : Math.round(x.s.shareAbove * 100) + '%'}</td></tr>`).join('')}</table>
    <p class="sm">Każdy punkt to średnioroczny zwrot z kupna 4 lata wcześniej. ${btc?.s.min != null ? `Najgorsze 4-letnie okno BTC dało ${pct(btc.s.min)} rocznie: ${btc.s.min > 0 ? 'w historii nikt, kto trzymał 4 lata, nie stracił.' : 'było okno ze stratą.'} ` : ''}Linia ${fx(HURDLE, 1)}% to próg, który aktywo powinno bić (Saylor), niebieska ${fx(HURDLE_HI, 1)}% to próg zysku Strategy. Złoto z PAXG od 2019 r., S&P 500 z FRED od 2016 r., Nasdaq od 1985 r., M2 od 2010 r. Przeszłość nie gwarantuje przyszłości.</p>`;
  return { lines, html: html + decadeHtml() };
}

/** Utracona dekada (sugestie #325.1, #325.6): S&P 500 po szczycie z 1968 r. i BTC po swoim szczycie, oba po odjęciu inflacji. */
let spxTried = false;
function decadeHtml(): string {
  const cpi = getData().macro?.CPIAUCNS?.pts ?? [], btc = realSeries(getData().closes, cpi), spx = realSeries(cachedEquity('SPX'), cpi);
  if (!btc.length || !spx.length) return '';
  const pk = btc.reduce((a, p) => (p[1] > a[1] ? p : a), btc[0]), t68 = Date.UTC(1968, 10, 29);
  if (spx[0][0] > t68) return '';
  const v = (x: number | null): string => `<td style="text-align:right">${x == null ? '—' : sgn(x, 0, '%')}</td>`;
  return `<details class="rw" style="margin-top:6px"><summary><span>Utracona dekada: akcje po 1968 r. i BTC</span></summary>
    <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Po szczycie</th><th style="text-align:right">S&P 500 (XI 1968)</th><th style="text-align:right">BTC (${dateUtc(pk[0])})</th></tr>${[1, 2, 3, 5, 10, 14].map((n) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px">${n} ${n === 1 ? 'rok' : n < 5 ? 'lata' : 'lat'}</td>${v(afterYears(spx, t68, n))}${v(afterYears(btc, pk[0], n))}</tr>`).join('')}</table>
    <p class="sm">Ceny po odjęciu inflacji (CPI), bez dywidend. W latach 70. akcje długo wyglądały na stabilne w dolarach, a realnie traciły, bo inflacja wracała falami. To przykład, jak długo może trwać stanie w miejscu, a nie prognoza dla BTC.</p></details>`;
}

export function mountCycles(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Porównywarka cykli BTC</h2><span class="chip">dane rynkowe</span></div>
  <div class="pills" style="padding:0 12px">${ANCHORS.map(([k, n]) => `<button data-cya="${k}" class="${k === anchor ? 'on' : ''}">${n}</button>`).join('')}<button data-cya="year" class="${anchor === 'year' ? 'on' : ''}">Rok do roku</button><button data-cya="fed" class="${anchor === 'fed' ? 'on' : ''}">Od cyklu Fed</button><button data-cya="arr" class="${anchor === 'arr' ? 'on' : ''}">Zwrot 4-letni</button></div>
  <div data-cy-years style="padding:4px 12px;display:none;flex-wrap:wrap;gap:6px"></div>
  <div data-cy-ch style="padding:0 4px"></div><div class="sm" data-cy-ro style="padding:4px 12px"></div>
  <div style="padding:0 12px" data-cy-tab></div>
  <p class="sm" style="padding:0 12px">Oś X: dni od wybranego punktu. Oś Y (log): ile razy cena jest wyżej niż w punkcie startu. Dotknij wykresu, żeby porównać cykle tego samego dnia. Dwa palce: powiększenie, podwójne dotknięcie: cały zakres. Historia od 2011 (Bitstamp) i od 2017 (Binance). Historyczny rytm nie gwarantuje powtórzenia.</p></div>`;
  let b = build();
  const vl = () => (b.today != null ? [{ x: b.today, label: 'dziś: dzień ' + b.today, color: '#facc15' }] : []);
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-cy-ch]')!, b.lines, {
    height: 280, xMode: 'number', logR: true, xLabel: (x) => String(Math.round(x)), fmtR: mult, hlinesR: [{ y: 1 }], vlines: vl(), readoutAt: b.today ?? undefined, readout: el.querySelector<HTMLElement>('[data-cy-ro]'),
  });
  const tab = el.querySelector<HTMLElement>('[data-cy-tab]')!;
  const yBox = el.querySelector<HTMLElement>('[data-cy-years]')!;
  const refresh = (keep = true) => {
    if (anchor === 'arr') {
      yBox.style.display = 'none';
      if (!goldTried) { goldTried = true; loadPair('XAU/USD', '1d').then((r) => { gold = r.rows.map((k) => [k[0], k[4]] as Point); if (anchor === 'arr') refresh(); }).catch(() => undefined); }
      if (!spxTried) { spxTried = true; void loadEquity('SPX').then((p) => { if (p.length && anchor === 'arr' && el.isConnected) refresh(); }); }
      const a = buildArr();
      chart.setOptions({ xMode: 'time', logR: false, vlines: [], readoutAt: undefined, hlinesR: [{ y: 0 }, { y: HURDLE, color: 'rgba(34,197,94,.6)' }, { y: HURDLE_HI, color: 'rgba(56,189,248,.5)' }], fmtR: (v) => sgn(v, 0, '%') });
      chart.setSeries(a.lines, keep);
      if (!keep) chart.setView(Date.UTC(2014, 0, 1), Date.now() + 60 * DAY);
      tab.innerHTML = a.lines.length ? a.html : '<p class="sm">Czekam na historię cen.</p>';
      return;
    }
    chart.setOptions({ xMode: 'number', logR: true, hlinesR: [{ y: 1 }] });
    if (anchor === 'year') {
      const y = buildYears();
      const sel = selYears(y.all);
      yBox.style.display = 'flex';
      yBox.innerHTML =
        y.all.map((yr) => `<button class="chip" data-yr="${yr}" style="min-height:34px;${sel.includes(yr) ? `border-color:${ycol(yr)};color:${ycol(yr)};font-weight:700` : 'opacity:.55'}">${yr}</button>`).join('') +
        `<button class="chip" data-yr="all" style="min-height:34px">Wszystkie</button><button class="chip" data-yr="none" style="min-height:34px">Wyczyść</button>` +
        `<div class="pills" style="width:100%;padding:2px 0">${YASSETS.map(([k, l]) => `<button data-yas="${k}" class="${k === yAsset ? 'on' : ''}">${l}</button>`).join('')}</div>` +
        `<div class="pills" style="width:100%;padding:2px 0"><span class="sm" style="align-self:center;flex:none">Cykl prezydencki:</span>${PRESETS.map(([k, l]) => `<button data-ypre="${k}">${l}</button>`).join('')}</div>` +
        `<div class="pills" style="width:100%;padding:2px 0"><span class="sm" style="align-self:center;flex:none">Średnia:</span>${([['off', 'brak'], ['avg', 'linia'], ['band', 'linia + pas']] as const).map(([k, l]) => `<button data-cyavg="${k}" class="${avgMode() === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      yBox.querySelectorAll<HTMLButtonElement>('[data-yas]').forEach((bt) => {
        bt.onclick = () => {
          yAsset = bt.dataset.yas as YAsset;
          if (yAsset === 'dxy' && !dxyTried) { dxyTried = true; void loadEquity('DXY').then((p) => { if (p.length && yAsset === 'dxy') refresh(false); }); }
          refresh(false);
        };
      });
      yBox.querySelectorAll<HTMLButtonElement>('[data-ypre]').forEach((bt) => {
        // lata tego samego roku kadencji co wybrany + bieżący rok, żeby porównać go ze średnią
        bt.onclick = () => { const k = Number(bt.dataset.ypre); const cur = new Date().getUTCFullYear(); saveYears(y.all.filter((v) => presYear(v) === k || v === cur)); refresh(); };
      });
      yBox.querySelectorAll<HTMLButtonElement>('[data-cyavg]').forEach((bt) => {
        bt.onclick = () => { localStorage.setItem(AVG_KEY, bt.dataset.cyavg!); refresh(); };
      });
      yBox.querySelectorAll<HTMLButtonElement>('[data-yr]').forEach((bt) => {
        bt.onclick = () => {
          const k = bt.dataset.yr as string;
          const cur = selYears(y.all);
          saveYears(k === 'all' ? y.all : k === 'none' ? [] : cur.includes(Number(k)) ? cur.filter((v) => v !== Number(k)) : [...cur, Number(k)]);
          refresh();
        };
      });
      // rok przedwyborczy: lokalny szczyt lata wypadał w czerwcu albo lipcu (2011, 2015, 2019, 2023) (sugestia #256.4)
      const pre = sel.length > 0 && sel.filter((v) => presYear(v) === 3).length * 2 > sel.length;
      chart.setOptions({ vlines: [...(pre ? [{ x: 152, label: '1 VI', color: 'rgba(56,189,248,.6)' }, { x: 213, label: '1 VIII', color: 'rgba(56,189,248,.6)' }] : []), { x: y.today, label: 'dziś: ' + dayLabel(y.today), color: '#facc15' }], readoutAt: y.today, xLabel: dayLabel, fmtR: pctM });
      chart.setSeries(y.lines, keep);
      if (!keep) chart.setView(0, 366);
      tab.innerHTML = y.lines.length ? (pre ? '<p class="sm">Niebieskie linie: czerwiec i lipiec roku przedwyborczego. Najwyższe zamknięcie BTC między majem a wrześniem wypadało właśnie tu: 9 VI 2011, 12 VII 2015, 26 VI 2019 i 13 VII 2023. Cztery lata to jednak mała próba.</p>' : '') + y.html : '<p class="sm">Wybierz lata powyżej.</p>';
      return;
    }
    if (anchor === 'fed') {
      yBox.style.display = 'flex';
      yBox.innerHTML = `<div class="pills" style="width:100%;padding:2px 0">${(['cut', 'hike', 'each'] as const).map((k) => `<button data-fck="${k}" class="${k === fedKind ? 'on' : ''}">${k === 'cut' ? 'Od pierwszej obniżki' : k === 'hike' ? 'Od pierwszej podwyżki' : 'Po każdej podwyżce'}</button>`).join('')}</div>${fedKind === 'each' ? `<div class="pills" style="width:100%;padding:2px 0">${HIKE_FILTERS.map(([k, l]) => `<button data-fchf="${k}" class="${k === hikeFilter ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}`;
      yBox.querySelectorAll<HTMLButtonElement>('[data-fchf]').forEach((bt) => { bt.onclick = () => { setHikeFilter(bt.dataset.fchf!); refresh(); }; });
      const span = fedKind === 'each' ? 90 : 720;
      yBox.querySelectorAll<HTMLButtonElement>('[data-fck]').forEach((bt) => { bt.onclick = () => { fedKind = bt.dataset.fck as FedKind; refresh(false); }; });
      const f = buildFed(fedKind, mult);
      chart.setOptions({ vlines: [{ x: 0, label: 'Fed', color: '#facc15' }, ...(f.today != null && f.today <= span ? [{ x: f.today, label: 'dziś: dzień ' + f.today, color: '#94a3b8' }] : [])], readoutAt: f.today != null && f.today <= span ? f.today : undefined, xLabel: (x) => String(Math.round(x)), fmtR: mult });
      chart.setSeries(f.lines, keep);
      if (!keep) chart.setView(fedKind === 'each' ? 0 : -90, span);
      tab.innerHTML = f.html;
      return;
    }
    yBox.style.display = 'flex';
    yBox.innerHTML = `<div class="pills" style="width:100%;padding:2px 0"><span class="sm" style="align-self:center;flex:none">Średnia cykli:</span>${([['off', 'brak'], ['avg', 'linia'], ['band', 'linia + pas ±1σ']] as const).map(([k, l]) => `<button data-cyavg="${k}" class="${avgMode() === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    yBox.querySelectorAll<HTMLButtonElement>('[data-cyavg]').forEach((bt) => { bt.onclick = () => { localStorage.setItem(AVG_KEY, bt.dataset.cyavg!); refresh(); }; });
    b = build();
    chart.setOptions({ vlines: vl(), readoutAt: b.today ?? undefined, xLabel: (x) => String(Math.round(x)), fmtR: mult });
    chart.setSeries(b.lines, keep);
    tab.innerHTML = b.cycles.length ? tableHtml(b.cycles, b.today) : '<p class="sm">Czekam na historię cen.</p>';
  };
  refresh(false);
  el.querySelectorAll<HTMLElement>('[data-cya]').forEach((x) => (x.onclick = () => {
    anchor = x.dataset.cya as Mode;
    el.querySelectorAll('[data-cya]').forEach((y) => y.classList.toggle('on', y === x));
    refresh(false);
  }));
  let n = getData().closes.length;
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    if (getData().closes.length !== n) { n = getData().closes.length; refresh(); }
  });
}
