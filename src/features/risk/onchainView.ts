import { getData, subscribe } from '../../core/store';
import { changeOver, type Point } from '../../math/stats';
import { MultiChart, compactNum, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, freshChip, fx, sgn, usd } from '../ui';
import { capitulationIndex, closesVsLevel } from '../../math/cycleMetrics';
import { holidayRows, monthAverages, outflowAlarm, yearSums } from '../../math/signals0201';
import { cachedStables, loadStables } from '../../core/chainExtra';
import { cot } from '../../core/extraFeeds';
import { weeklySums } from '../../math/signals2112';
import { belowByBear, etfSentiment, flowsUsd, monthlyDaysBelow, monthlySums } from '../../math/signals2212';
import { detectCycles } from '../../math/cycleStats';
import { ensureRealized, realizedHistory } from '../../core/realized';
import { extraSeries, loadExtra, type ExtraId } from '../../core/onchainExtra';
import { balancedPrice, rankLast, smooth } from '../../math/signals2412';
import { cachedGovernments, cachedTreasury, loadGovernments, loadTreasury, treasuryHistory } from '../../core/treasuryData';
import { basisHtml, basisLines, cotHtml, cotLines, flow30Line, strategyDebtHtml } from './etfExtra';
import { loadBasis } from '../../core/cmeBasis';
import { loadBalance } from '../../core/strategyBalance';
import { cachedMetcalfe, loadMetcalfe } from '../../core/metcalfeData';

const DAY = 86_400_000;
const S = (id: string): Point[] => getData().onchain?.series[id] ?? [];
const last = (p: Point[]) => (p.length ? p[p.length - 1] : null);

function zone(v: number, edges: Array<[number, string, string]>): [string, string] {
  for (const [lim, label, cls] of edges) if (v < lim) return [label, cls];
  const l = edges[edges.length - 1];
  return [l[1], l[2]];
}

const MVRV: Array<[number, string, string]> = [[0, 'poniżej wartości realizowanej (historyczne dna)', 'ok'], [2, 'wycena uczciwa', 'ok'], [5, 'podwyższona', 'wa'], [7, 'wysoka', 'er'], [Infinity, 'strefa szczytów', 'er']];
const NUPL: Array<[number, string, string]> = [[0, 'kapitulacja', 'ok'], [0.25, 'nadzieja / strach', 'ok'], [0.5, 'optymizm / niepokój', 'wa'], [0.75, 'wiara / chciwość', 'er'], [Infinity, 'euforia', 'er']];
const PUELL: Array<[number, string, string]> = [[0.5, 'kopacze pod presją (historyczne dna)', 'ok'], [1.2, 'neutralnie', 'ok'], [3, 'podwyższony', 'wa'], [Infinity, 'strefa szczytów', 'er']];

function card(title: string, value: string, sub: string, chip: string, info: string): string {
  return `<div class="card"><div class="row"><span class="eb">${esc(title)}</span>${chip}</div><div class="big" style="margin-top:6px">${value}</div><div class="sm">${sub}</div><details class="rw"><summary><span class="sm">Jak czytać</span></summary><p class="sm">${info}</p></details></div>`;
}

/** Indeks kapitulacji (#166) i stabilizacja zamknięć względem ceny realizowanej (#197). */
function rpExtra(rp: number, price: number): string {
  const ci = capitulationIndex(rp, price);
  const st = closesVsLevel(getData().closes, S('realized-price'));
  const cls = ci.zone === 'kapitulacja' ? 'ok' : ci.zone === 'ostrzeżenie' ? 'wa' : '';
  return `<br>Indeks kapitulacji <b class="${cls}">${fx(ci.v, 2)}</b> (${ci.zone})${st ? ` · zamknięcia: ${Math.abs(st.streak)} dni z rzędu ${st.streak > 0 ? 'nad' : 'pod'} ceną realizowaną, ${st.aboveOfN}/${st.n} ostatnich nad nią` : ''}`;
}

type OcMode = 'mvrv' | 'activity' | 'gap' | 'below' | 'term' | 'cdd' | 'whale';
let ocMode: OcMode = 'mvrv';
export const OC_MODES: Array<[OcMode, string]> = [['mvrv', 'MVRV Z'], ['activity', 'Aktywność on-chain'], ['gap', 'Luka do realizowanej'], ['below', 'Dni pod realizowaną'], ['term', 'Terminal i Balanced'], ['cdd', 'Stare monety i straty'], ['whale', 'Duże portfele']];
/** Serie z osobnej, oszczędnej kolejki (limit darmowego API). */
const NEED: Partial<Record<OcMode, ExtraId[]>> = { term: ['terminal-price'], cdd: ['cdd', 'realized-loss', 'hodl-waves-supply'], whale: ['coins-addr-10K-BTC', 'coins-addr-10K-1K-BTC', 'coins-addr-1K-100-BTC'] };
const WAIT = '<p class="sm">Ta seria dociąga się powoli, po kilka dziennie, bo darmowe źródło ma limit 15 zapytań na dobę. Zajrzyj później.</p>';
const pln = (v: number): string => Math.round(v).toLocaleString('pl-PL');

const loss30 = (): Point[] => smooth(extraSeries('realized-loss').map(([t, v]) => [t, Math.abs(v) / 1e6] as Point), 30);
const cdd30 = (): Point[] => smooth(extraSeries('cdd').map(([t, v]) => [t, v / 1e6] as Point), 30);
const btcCut = (from: number): LineSeries => ({ name: 'BTC', color: '#f59e0b', axis: 'R', pts: getData().closes.filter(([t]) => t >= from), fmt: pln });
const WHALES: Array<[ExtraId, string, string]> = [['coins-addr-10K-BTC', 'ponad 10 tys. BTC', '#a78bfa'], ['coins-addr-10K-1K-BTC', '1–10 tys. BTC', '#38bdf8'], ['coins-addr-1K-100-BTC', '100–1000 BTC', '#22c55e']];

/** Tryby z dodatkowych serii: Terminal/Balanced (#264.2, .6, .8), CDD i straty (#264.4, .9), duże portfele (#161, #168). */
export function rolling5(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 4; i < pts.length; i++) {
    let sum = 0;
    for (let j = i - 4; j <= i; j++) sum += pts[j][1];
    out.push([pts[i][0], sum]);
  }
  return out;
}

function extraLines(): LineSeries[] {
  if (ocMode === 'activity') {
    const rows = cachedMetcalfe();
    const pts = smooth(rows.map((r) => [r.t, r.aa] as Point), 30);
    if (!pts.length) return [];
    return [{ name: 'Aktywne adresy, śr. 30 dni', color: '#38bdf8', axis: 'L', pts, fmt: (v) => Math.round(v).toLocaleString('pl-PL') }, btcCut(pts[0][0])];
  }
  if (ocMode === 'term') {
    const tp = extraSeries('terminal-price'), rp = S('realized-price');
    if (!tp.length) return [];
    return [{ name: 'Terminal Price', color: '#f87171', axis: 'R', pts: tp, fmt: pln }, { name: 'Cena realizowana', color: '#a78bfa', axis: 'R', pts: rp, fmt: pln },
      { name: 'Balanced Price', color: '#22c55e', axis: 'R', pts: balancedPrice(rp, tp), fmt: pln }, btcCut(tp[0][0])];
  }
  if (ocMode === 'cdd') {
    const c = cdd30(), l = loss30();
    if (!c.length && !l.length) return [];
    return [...(l.length ? [{ name: 'Realizowana strata, śr. 30 dni', color: '#f87171', axis: 'L', pts: l, fmt: (v: number) => fx(v, 0) + ' mln USD' } as LineSeries] : [{ name: 'Coin Days Destroyed, śr. 30 dni', color: '#38bdf8', axis: 'L', pts: c, fmt: (v: number) => fx(v, 1) + ' mln' } as LineSeries]), btcCut((l[0] ?? c[0])[0])];
  }
  const w = WHALES.flatMap(([id, name, color]) => { const p = extraSeries(id); return p.length ? [{ name, color, axis: 'L', pts: p, fmt: (v: number) => pln(v) + ' BTC' } as LineSeries] : []; });
  return w.length ? [...w, btcCut(w[0].pts[0][0])] : [];
}

/** Opis trybu z dodatkowych serii. */
function extraNote(): string {
  const row = (l: string, sub: string, v: string): string => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${l}<br><span class="sm">${sub}</span></span><b style="text-align:right">${v}</b></div>`;
  if (ocMode === 'activity') {
    const rows = cachedMetcalfe();
    const lastRow = rows.length ? rows[rows.length - 1] : null;
    if (!lastRow) return WAIT;
    return row('Aktywne adresy w sieci', 'liczba adresów uczestniczących w transakcjach dziennie (CoinMetrics), wygładzenie 30-dniowe', Math.round(lastRow.aa).toLocaleString('pl-PL')) + '<p class="sm">Trend aktywności on-chain pokazuje realne zaangażowanie użytkowników w transakcje niezależnie od samej ceny.</p>';
  }
  if (ocMode === 'term') {
    const tp = extraSeries('terminal-price'), t = last(tp), b = last(balancedPrice(S('realized-price'), tp)), p = getData().price;
    if (!t) return WAIT;
    const d = (x: number): string => (p ? `cena BTC ${sgn((p / x - 1) * 100, 0, '%')} względem tego poziomu` : '');
    return row('Terminal Price', `górna granica oparta o Transferred Price / 21 (skumulowane CDD): w poprzednich cyklach szczyty wypadały w jej okolicy<br>${d(t[1])}`, usd(t[1])) + (b ? row('Balanced Price', `dolna granica: cena realizowana minus średnia cena wydanych monet; głębokie dna bywały blisko niej<br>${d(b[1])}`, usd(b[1])) : '');
  }
  if (ocMode === 'cdd') {
    const c = cdd30(), l = loss30(), lc = last(c), ll = last(l), lh = last(extraSeries('hodl-waves-supply')), pct = (s: Point[]): string => { const r = rankLast(s); return r == null ? '' : `wyżej niż w ${Math.round(r * 100)}% ostatnich lat`; };
    if (!lc && !ll && !lh) return WAIT;
    return (ll ? row('Realizowana strata (średnia 30 dni)', `ile sprzedający tracą dziennie; wysokie słupki to kapitulacja, często blisko dna<br>${pct(l)}`, `${fx(ll[1], 0)} mln USD`) : '') +
      (lc ? row('Coin Days Destroyed (średnia 30 dni)', `BTC × dni bezruchu; skok znaczy, że ruszyły stare monety<br>${pct(c)}`, `${fx(lc[1], 1)} mln`) : '') +
      (lh ? row('Monety nieruszane ponad 10 lat', 'udział w całej podaży; nagły spadek znaczy, że ruszyły najstarsze monety', `${fx(lh[1], 1)}%`) : '');
  }
  if (ocMode === 'whale') {
    const r = WHALES.flatMap(([id, name]) => { const p = extraSeries(id), l = last(p), c = changeOver(p, 90); return l ? [row(`Portfele ${name}`, `90 dni ${c == null ? '—' : sgn(c, 0, ' BTC')} · ${dateUtc(l[0])}`, `${fx(l[1] / 1e6, 2)} mln BTC`)] : []; });
    return r.length ? r.join('') + '<p class="sm">Gdy przybywa BTC w jednej grupie, a ubywa w sąsiedniej, duzi gracze przenoszą monety. Największe portfele to też giełdy i fundusze ETF, więc spadek nie musi oznaczać sprzedaży.</p>' : WAIT;
  }
  return '';
}

/** Luka cena / cena realizowana w %, z całej historii (sugestia #248.5). */
export function gapSeries(): Point[] {
  const rp = new Map(realizedHistory().map(([t, v]) => [Math.floor(t / DAY), v]));
  return getData().closes.filter(([t]) => rp.has(Math.floor(t / DAY))).map(([t, p]) => [t, (p / rp.get(Math.floor(t / DAY))! - 1) * 100] as Point);
}

/** Bessy pod ceną realizowaną: dni, miesiące i głębokość (sugestie #250.3, #249.5). */
function belowTable(): string {
  const rp = realizedHistory(), C = getData().closes;
  if (!rp.length || !C.length) return '';
  const rows = belowByBear(C, rp, detectCycles(C).filter((c) => c.top).map((c) => c.top!.t)).filter((r) => r.days || r.current);
  return `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Po szczycie</th><th style="text-align:right">dni pod</th><th style="text-align:right">miesiące</th><th style="text-align:right">najgłębiej</th></tr>${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 0">${r.year}${r.current ? ' (trwa)' : ''}</td><td style="text-align:right">${r.days}</td><td style="text-align:right">${r.months}</td><td style="text-align:right">${r.days ? sgn(r.deepest, 0, '%') : '—'}</td></tr>`).join('')}</table>
  <p class="sm">Dni z zamknięciem pod ceną realizowaną między kolejnymi szczytami. Cena realizowana: CoinMetrics (cała historia), zapas: BGeometrics (4 lata).</p>`;
}

export function mountOnchain(el: HTMLElement): void {
  el.innerHTML = `<div data-oc-cards></div><div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>MVRV Z-Score i cena BTC</h2><span class="chip">pinch-zoom</span></div><div class="pills" style="padding:4px 12px 0">${OC_MODES.map(([k, l]) => `<button data-ocm="${k}" class="${k === ocMode ? 'on' : ''}">${l}</button>`).join('')}</div><div data-oc-ch style="padding:0 4px"></div><div class="sm" data-oc-ro style="padding:4px 12px"></div><div data-oc-tab style="padding:0 12px"></div><p class="sm" style="padding:0 12px">Źródło: BGeometrics (bitcoin-data.com), darmowy plan: ostatnie 4 lata, odświeżane raz na dobę.</p></div>`;
  const cards = el.querySelector<HTMLElement>('[data-oc-cards]')!;
  const lines = (): LineSeries[] => {
    const out: LineSeries[] = [];
    if (NEED[ocMode]) return extraLines();
    if (ocMode !== 'mvrv') {
      const g = ocMode === 'gap' ? gapSeries() : monthlyDaysBelow(getData().closes, realizedHistory());
      if (g.length) out.push(ocMode === 'gap'
        ? { name: 'Luka do ceny realizowanej', color: '#38bdf8', axis: 'L', pts: g, fmt: (v) => sgn(v, 0, '%') }
        : { name: 'Dni pod w miesiącu', color: '#22c55e', axis: 'L', width: 1.6, pts: g, fmt: (v) => `${Math.round(v)} dni` });
      out.push({ name: 'BTC', color: '#f59e0b', axis: 'R', pts: getData().closes, fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
      return out;
    }
    if (S('mvrv-zscore').length) out.push({ name: 'MVRV Z', color: '#38bdf8', axis: 'L', pts: S('mvrv-zscore'), fmt: (v) => fx(v, 2) });
    if (S('realized-price').length) out.push({ name: 'Cena realizowana', color: '#a78bfa', axis: 'R', pts: S('realized-price'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    const btc = getData().closes.filter(([t]) => t > Date.now() - 4.2 * 365 * DAY);
    if (btc.length) out.push({ name: 'BTC', color: '#f59e0b', axis: 'R', pts: btc, fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    return out;
  };
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-oc-ch]')!, lines(), { height: 240, xMode: 'time', logR: true, fmtR: compactNum, hlinesL: [{ y: 0, color: 'rgba(34,197,94,.5)' }], readout: el.querySelector<HTMLElement>('[data-oc-ro]') });
  const tab = (): void => { el.querySelector<HTMLElement>('[data-oc-tab]')!.innerHTML = NEED[ocMode] ? extraNote() : ocMode === 'mvrv' ? '' : belowTable(); };
  const pull = (): void => { const ids = NEED[ocMode]; if (!ids) return; void loadExtra(ids).then(() => { if (el.isConnected) { chart.setSeries(lines(), false); tab(); } }); };
  el.querySelectorAll<HTMLElement>('[data-ocm]').forEach((b) => (b.onclick = () => {
    ocMode = b.dataset.ocm as OcMode;
    el.querySelectorAll('[data-ocm]').forEach((x) => x.classList.toggle('on', x === b));
    chart.setSeries(lines(), false);
    tab();
    if (NEED[ocMode]) pull();
  }));
  el.addEventListener('cm-redraw', () => { chart.setSeries(lines()); tab(); });
  ensureRealized(el);
  void loadMetcalfe().then(() => { if (el.isConnected) { chart.setSeries(lines(), false); tab(); } });
  tab();
  pull();
  const draw = () => {
    const oc = getData().onchain;
    const chip = freshChip(oc?.fetchedAt, oc?.ok, last(S('nupl'))?.[0], 4);
    const price = getData().price;
    const m = last(S('mvrv-zscore')), rp = last(S('realized-price')), n = last(S('nupl')), pu = last(S('puell-multiple'));
    if (!m && !rp && !n && !pu) { cards.innerHTML = '<div class="card"><p class="sm">Dane on-chain jeszcze się nie pobrały (darmowy limit API: 15 zapytań dziennie). Spróbuj za chwilę albo jutro.</p></div>'; return; }
    const z = (v: number | undefined, e: Array<[number, string, string]>) => (v == null ? ['—', ''] : zone(v, e));
    const [ml, mc] = z(m?.[1], MVRV), [nl, nc] = z(n?.[1], NUPL), [pl, pc] = z(pu?.[1], PUELL);
    cards.innerHTML =
      card('Cena realizowana (średni koszt monet)', rp ? usd(rp[1]) : '—', rp && price ? `cena BTC ${sgn((price / rp[1] - 1) * 100, 1, '%')} względem kosztu · ${dateUtc(rp[0])}${rpExtra(rp[1], price)}` : '—', chip, 'Średnia cena, po której każda moneta ostatnio się przemieściła. Cena pod nią oznaczała w historii głębokie dna, nad nią rynek jest w zysku. Indeks kapitulacji = cena realizowana / cena rynkowa (Checkonchain): od 0,9 ostrzeżenie, od 1 kapitulacja. Stabilizacja zamknięć (raport Cowena „The Q4 Correction”): ile dziennych zamknięć z rzędu po jednej stronie ceny realizowanej i ile z ostatnich 14 nad nią; dno potwierdzało się, gdy zamknięcia wracały nad poziom i tam zostawały.') +
      card('MVRV Z-Score', m ? fx(m[1], 2) : '—', `<span class="${mc}">${ml}</span> · 30 dni ${sgn(changeOver(S('mvrv-zscore'), 30), 2)}`, chip, 'Jak daleko wartość rynkowa odjechała od realizowanej, w odchyleniach standardowych. Poniżej 0: historyczne dna. Powyżej 6–7: historyczne szczyty. W kolejnych cyklach szczyty były niższe.') +
      card('NUPL (niezrealizowany zysk/strata)', n ? fx(n[1], 3) : '—', `<span class="${nc}">${nl}</span> · 30 dni ${sgn(changeOver(S('nupl'), 30), 3)}`, chip, 'Jaka część kapitalizacji to papierowy zysk. Ujemny = kapitulacja, powyżej 0,75 = euforia.') +
      card('Puell Multiple (przychód kopaczy)', pu ? fx(pu[1], 2) : '—', `<span class="${pc}">${pl}</span>`, chip, 'Dzienny przychód kopaczy w porównaniu ze średnią roczną. Niskie wartości: kopacze pod presją, często blisko den.');
  };
  draw();
  const unsub = subscribe(() => { if (!el.isConnected) return unsub(); draw(); chart.setSeries(lines()); });
}

/** Ostatnie 4 tygodnie przepływów (sugestia #243.3: dokładne kwoty tydzień po tygodniu). */
function weeksHtml(f: Point[]): string {
  const w = weeklySums(f).slice(-4);
  if (w.length < 2) return '';
  return `<div class="row sm" style="min-height:36px;border-top:1px solid var(--d);flex-wrap:wrap;gap:4px 10px"><span>Tygodnie:</span>${w.map(([t, v]) => `<span>${dateUtc(t).slice(0, 5)} <b class="${v >= 0 ? 'up' : 'er'}">${sgn(v, 0, '')}</b></span>`).join('')}<span>BTC</span></div>`;
}

/** Skarbiec Strategy i spółek na tle ETF (sugestie #241.2, #242.5). */
function treasuryHtml(etfTotal: number | null, price: number): string {
  const t = cachedTreasury();
  if (!t || t.strategy == null) return '';
  const h = treasuryHistory();
  const old = h.find(([x]) => t.at - x >= 25 * DAY && t.at - x <= 60 * DAY) ?? null;
  const pace = old ? ` · od ${dateUtc(old[0])} ${sgn(t.strategy - old[1], 0, ' BTC')}` : '';
  const share = etfTotal ? ` · ${fx((t.strategy / etfTotal) * 100, 0)}% tego, co mają wszystkie ETF` : '';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Skarbiec Strategy (MSTR)<br><span class="sm">${Math.round(t.strategy).toLocaleString('pl-PL')} BTC${price ? ` (ok. ${fx((t.strategy * price) / 1e9, 1)} mld USD)` : ''}${share}${pace}. Wszystkie spółki giełdowe: ${t.companies == null ? '—' : Math.round(t.companies).toLocaleString('pl-PL') + ' BTC'}. Firmy i ETF razem wchłaniają podaż z wydobycia; gdy kupują mniej, rynek traci największego kupca. Źródło: CoinGecko, ${dateUtc(t.at)}.</span></span><b>${fx((t.strategy / 21e6) * 100, 1)}%<br><span class="sm">podaży</span></b></div>`;
}

/** BTC w rękach rządów: skonfiskowane i kupione (sugestia #224.1). */
function govHtml(price: number): string {
  const g = cachedGovernments();
  if (!g) return '';
  const ch = g.prev && Math.abs(g.total - g.prev.total) >= 1 ? ` Od ${dateUtc(g.prev.at)}: ${sgn(g.total - g.prev.total, 0, ' BTC')}.` : '';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>BTC w rękach rządów<br><span class="sm">${g.list.slice(0, 3).map((x) => `${esc(x.name)} ${pln(x.btc)}`).join(' · ')}<br>W USA to głównie monety zajęte przez Departament Sprawiedliwości: sprzedaż dokłada podaży, zamrożenie ją zdejmuje.${ch ? '<br>' + ch.trim() : ''}</span></span><b style="text-align:right">${pln(g.total)} BTC${price ? `<br><span class="sm">${fx((g.total * price) / 1e9, 1)} mld USD</span>` : ''}</b></div>`;
}

type EtfMode = 'd' | 'w' | 'm' | '5' | '30' | 'basis' | 'holiday' | 'cot';
let etfMode: EtfMode = 'd';

/** Sesje od 1 grudnia do 10 stycznia. Na wykresie to kropki, bo linia łączyłaby styczeń z następnym grudniem. */
export function holidayFlows(f: Point[]): Point[] {
  return f.filter(([t]) => {
    const d = new Date(t);
    const m = d.getUTCMonth();
    const day = d.getUTCDate();
    return m === 11 || (m === 0 && day <= 10);
  });
}

/** Miesięczne przepływy: bieżący, rekordowy odpływ i napływ, udział napływów z 14 dni (#250.2, #256.8, #257.1). */
function monthsHtml(f: Point[]): string {
  const b = monthlySums(f), u = new Map(monthlySums(flowsUsd(f, getData().closes)));
  if (b.length < 3) return '';
  const nm = (t: number): string => new Date(t).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const mld = (t: number): string => (u.has(t) ? ' · ' + sgn(u.get(t)! / 1e9, 1, ' mld USD') : '');
  const byUsd = [...b].sort((x, y) => (u.get(x[0]) ?? x[1]) - (u.get(y[0]) ?? y[1]));
  const lo = byUsd[0], hi = byUsd[byUsd.length - 1], cur = b[b.length - 1];
  const s = etfSentiment(f), now = s[s.length - 1]?.[1], prev = s.length > 10 ? s[s.length - 11][1] : null;
  const line = (l: string, p: Point, cls: string) => `<div class="row sm" style="min-height:34px;border-top:1px solid var(--d)"><span>${l}: ${nm(p[0])}</span><b class="${cls}">${sgn(p[1], 0, ' BTC')}${mld(p[0])}</b></div>`;
  return line('Ten miesiąc', cur, cur[1] >= 0 ? 'up' : 'er') + (lo[1] < 0 ? line('Rekordowy odpływ', lo, 'er') : '') + (hi[1] > 0 ? line('Rekordowy napływ', hi, 'up') : '') +
    (now == null ? '' : `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Nastrój ETF (14 dni)<br><span class="sm">jaka część ruchu to napływy; 50% = równowaga. ${prev == null ? '' : `10 sesji temu ${fx(prev, 0)}%.`} Linia jest też przy Strachu i chciwości.</span></span><b class="${now >= 50 ? 'up' : 'er'}">${fx(now, 0)}%</b></div>`);
}

/** Próg dużego odpływu z własnej historii (sugestia #335.3). Stała liczba BTC starzeje się razem z rynkiem. */
function alarmHtml(f: Point[]): string {
  const a = outflowAlarm(f);
  if (!a) return '';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Próg dużego odpływu (5 sesji)<br><span class="sm">${a.hit ? '<b>Przekroczony:</b> fundusze oddają BTC tak szybko, jak w najgorszych 5% historii.' : 'Nieprzekroczony.'} Próg to najgorsze 5% wszystkich okien 5 sesji${a.last == null ? '' : `, ostatnio przebity ${dateUtc(a.last)}`}.</span></span><b class="${a.hit ? 'er' : ''}">${sgn(a.limit, 0, ' BTC')}</b></div>`;
}

/** Które miesiące dawały napływy, święta i cały rok (sugestie #319.3, #325.7, #333.2, #339). */
let seasonOpen = false;
function seasonHtml(f: Point[]): string {
  const m = monthAverages(f), y = yearSums(f), h = holidayRows(f, cachedStables()?.pts ?? []);
  if (m.length < 6) return '';
  const nm = (i: number): string => new Date(Date.UTC(2023, i, 1)).toLocaleDateString('pl-PL', { month: 'short', timeZone: 'UTC' }), max = Math.max(...m.map((x) => Math.abs(x.avg))), dec = m.find((x) => x.m === 11);
  const b = (v: number | null): string => (v == null ? '—' : `<span class="${v >= 0 ? 'up' : 'er'}">${sgn(v, 0)}</span>`), cur = new Date().getUTCFullYear();
  return `<details data-etf-s style="border-top:1px solid var(--d);padding:6px 0"${seasonOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>ETF według miesięcy i w Święta<br><span class="sm">${dec ? `grudzień średnio ${sgn(dec.avg, 0, ' BTC')} (lat: ${dec.n})` : 'średnie z pełnych miesięcy'}</span></span></summary>
    ${m.map((x) => `<div class="row sm" style="min-height:28px"><span style="flex:0 0 74px${x.m === 11 ? ';font-weight:700' : ''}">${nm(x.m)} (${x.n})</span><span style="flex:1;height:8px;border-radius:4px;background:var(--d)"><span style="display:block;height:8px;border-radius:4px;width:${(Math.abs(x.avg) / max) * 100}%;background:${x.avg >= 0 ? 'var(--ok)' : 'var(--er)'}"></span></span><span style="flex:0 0 74px;text-align:right">${b(x.avg)}</span></div>`).join('')}
    <div class="row sm" style="min-height:34px;border-top:1px solid var(--d)"><span>Cały rok, BTC</span><span>${y.map((x) => `${x.y}${x.y === cur ? ' (trwa)' : ''} ${b(x.sum)}`).join(' · ')}</span></div>
    ${h.length ? `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Święta</th><th style="text-align:right">2 sesje przed</th><th style="text-align:right">27 XII–5 I</th><th style="text-align:right">Stablecoiny</th></tr>${h.map((x) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 0">${x.year}${x.done ? '' : ' <span class="sm">trwa</span>'}</td><td style="text-align:right">${b(x.pre2)}</td><td style="text-align:right">${b(x.gap)}</td><td style="text-align:right">${x.stable == null ? '—' : sgn(x.stable, 1, ' mld')}</td></tr>`).join('')}</table>` : ''}
    <p class="sm">W nawiasie liczba lat. Liczę tylko pełne miesiące. ETF działają od stycznia 2024 r., więc 2 albo 3 lata to jeszcze nie reguła. Stablecoiny: zmiana podaży w tym samym oknie, w dolarach.</p></details>`;
}

export function mountEtf(el: HTMLElement): void {
  el.innerHTML = `<div data-etf-c></div><div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Przepływy ETF w czasie</h2><span class="chip">pinch-zoom</span></div>
  <div class="pills" style="padding:0 12px">${([['d', 'Dziennie'], ['w', 'Tygodniowo'], ['m', 'Miesięcznie'], ['5', '5 sesji'], ['30', '30 dni'], ['basis', 'Baza CME'], ['holiday', 'Święta (XII–10 I)'], ['cot', 'Kto gra na CME']] as const).map(([k, l]) => `<button data-etfw="${k}" class="${k === etfMode ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div data-etf-ch style="padding:0 4px"></div><div class="sm" data-etf-ro style="padding:4px 12px"></div></div>`;
  const c = el.querySelector<HTMLElement>('[data-etf-c]')!;
  const cum = (): Point[] => { let s = 0; return S('etf-flow-btc').map(([t, v]) => [t, (s += v)] as Point); };
  void loadTreasury().then((t) => { if (t) draw(); });
  void loadGovernments().then((g) => { if (g) draw(); });
  void loadBalance().then((b) => { if (b && el.isConnected) draw(); });
  void loadBasis().then((b) => { if (b && el.isConnected) { draw(); if (etfMode === 'basis') chart.setSeries(lines()); } });
  void cot.load().then((x) => { if (x && el.isConnected) { draw(); if (etfMode === 'cot') chart.setSeries(lines()); } });
  void loadStables().then((x) => { if (x && el.isConnected) draw(); });
  const lines = (): LineSeries[] => {
    const out: LineSeries[] = [];
    if (etfMode === 'cot') return cotLines(getData().closes);
    if (etfMode === 'basis') return basisLines(S('etf-flow-btc'));
    // tygodniowe sumy (sugestie #225, #242.1): mniej szumu, widać, czy fundusze kupują czy oddają w trendzie
    if (S('etf-flow-btc').length) out.push(etfMode === 'm'
      ? { name: 'Przepływ miesięczny', color: '#38bdf8', axis: 'L', pts: monthlySums(S('etf-flow-btc')), width: 1.8, fmt: (v) => sgn(v, 0, ' BTC') }
      : etfMode === 'w' ? { name: 'Przepływ tygodniowy', color: '#38bdf8', axis: 'L', pts: weeklySums(S('etf-flow-btc')), width: 1.6, fmt: (v) => sgn(v, 0, ' BTC') }
      : etfMode === '30' ? flow30Line(S('etf-flow-btc'))
      : etfMode === '5' ? { name: 'Net flow 5 sesji', color: '#38bdf8', axis: 'L', pts: rolling5(S('etf-flow-btc')), width: 1.6, fmt: (v) => sgn(v, 0, ' BTC') }
      : etfMode === 'holiday' ? { name: 'Przepływ w okresie świąt', color: '#38bdf8', axis: 'L', pts: holidayFlows(S('etf-flow-btc')), colors: holidayFlows(S('etf-flow-btc')).map(([, v]) => (v >= 0 ? '#22c55e' : '#ef4444')), fmt: (v) => sgn(v, 0, ' BTC') }
      : { name: 'Przepływ dzienny', color: '#38bdf8', axis: 'L', pts: S('etf-flow-btc'), width: 1, fmt: (v) => sgn(v, 0, ' BTC') });
    if (S('etf-btc-total').length) out.push({ name: 'BTC w ETF', color: '#f59e0b', axis: 'R', pts: S('etf-btc-total'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' BTC' });
    else if (S('etf-flow-btc').length) out.push({ name: 'Suma przepływów', color: '#f59e0b', axis: 'R', pts: cum(), fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' BTC' });
    return out;
  };
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-etf-ch]')!, lines(), { height: 220, xMode: 'time', hlinesL: [{ y: 0 }], readout: el.querySelector<HTMLElement>('[data-etf-ro]'), view: [Date.now() - 365 * DAY, Date.now() + 10 * DAY] });
  el.querySelectorAll<HTMLElement>('[data-etfw]').forEach((b) => (b.onclick = () => {
    etfMode = b.dataset.etfw as EtfMode;
    el.querySelectorAll('[data-etfw]').forEach((x) => x.classList.toggle('on', x === b));
    chart.setSeries(lines(), true);
  }));
  function draw(): void {
    const f = S('etf-flow-btc'), tot = last(S('etf-btc-total'));
    const oc = getData().onchain;
    const price = getData().price ?? 0;
    // Pusta karta „wpis ręczny” (z shell.js) ma sens tylko, gdy automatyczne dane ETF się nie pobrały.
    const manual = el.parentElement?.querySelector<HTMLElement>('[data-etf-manual]');
    if (manual) manual.hidden = !!(f.length || tot);
    if (!f.length && !tot) { c.innerHTML = '<div class="card"><p class="sm">Automatyczne dane ETF jeszcze się nie pobrały (darmowy limit API). Spróbuj później.</p></div>'; return; }
    const sum = (n: number) => f.slice(-n).reduce((a, x) => a + x[1], 0);
    const d1 = f.length ? f[f.length - 1] : null;
    const issuance5 = 450 * 5;
    const row = (l: string, btc: number) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${l}</span><b class="${btc >= 0 ? 'up' : 'er'}">${sgn(btc, 0, ' BTC')}<br><span class="sm">${price ? sgn((btc * price) / 1e6, 0, ' mln USD') : ''}</span></b></div>`;
    c.innerHTML = `<div class="card"><div class="row"><h2>ETF Spot BTC</h2>${freshChip(oc?.fetchedAt, oc?.ok, d1?.[0], 5)}</div>
    <div class="big" style="margin-top:6px">${tot ? Math.round(tot[1]).toLocaleString('pl-PL') + ' BTC' : '—'}</div><div class="sm">w funduszach${tot && price ? ' · ok. ' + fx((tot[1] * price) / 1e9, 1) + ' mld USD' : ''}${tot ? ' · ' + dateUtc(tot[0]) : ''}</div>
    ${d1 ? row('Ostatni dzień (' + dateUtc(d1[0]) + ')', d1[1]) : ''}${f.length >= 5 ? row('5 sesji', sum(5)) : ''}${f.length >= 20 ? row('20 sesji', sum(20)) : ''}
    ${f.length >= 5 ? (sum(5) >= 0
      ? `<p class="sm">5 sesji ETF = <b>${fx((sum(5) / issuance5) * 100, 0)}%</b> nowej podaży z wydobycia w tym czasie (ok. 450 BTC dziennie). Powyżej 100% fundusze wchłaniają więcej, niż kopacze wydobywają.</p>`
      : `<p class="sm">5 sesji: fundusze <b>oddały na rynek ${fx(-sum(5) / issuance5, 1)}×</b> tyle BTC, ile w tym czasie wydobyto (ok. 450 BTC dziennie). Do podaży z kopalni dochodzi więc podaż z ETF.</p>`) : ''}
    ${alarmHtml(f)}${basisHtml(f)}${cotHtml()}${weeksHtml(f)}${monthsHtml(f)}${seasonHtml(f)}${treasuryHtml(tot ? tot[1] : null, price)}${strategyDebtHtml(cachedTreasury()?.strategy ?? 0, price)}${govHtml(price)}
    <p class="sm">Źródło: BGeometrics (bitcoin-data.com). Dane z dnia poprzedniego, sesje giełdowe USA.</p></div>`;
    c.querySelector('[data-etf-s]')?.addEventListener('toggle', (e) => { seasonOpen = (e.currentTarget as HTMLDetailsElement).open; });
  }
  draw();
  const unsub = subscribe(() => { if (!el.isConnected) return unsub(); draw(); chart.setSeries(lines()); });
}
