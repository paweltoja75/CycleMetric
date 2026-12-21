import { getData, subscribe } from '../../core/store';
import { changeOver, type Point } from '../../math/stats';
import { MultiChart, compactNum, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, freshChip, fx, sgn, usd } from '../ui';
import { capitulationIndex, closesVsLevel } from '../../math/cycleMetrics';
import { weeklySums } from '../../math/signals2112';
import { cachedTreasury, loadTreasury, treasuryHistory } from '../../core/treasuryData';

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

export function mountOnchain(el: HTMLElement): void {
  el.innerHTML = `<div data-oc-cards></div><div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>MVRV Z-Score i cena BTC</h2><span class="chip">pinch-zoom</span></div><div data-oc-ch style="padding:0 4px"></div><div class="sm" data-oc-ro style="padding:4px 12px"></div><p class="sm" style="padding:0 12px">Źródło: BGeometrics (bitcoin-data.com), darmowy plan: ostatnie 4 lata, odświeżane raz na dobę.</p></div>`;
  const cards = el.querySelector<HTMLElement>('[data-oc-cards]')!;
  const lines = (): LineSeries[] => {
    const out: LineSeries[] = [];
    if (S('mvrv-zscore').length) out.push({ name: 'MVRV Z', color: '#38bdf8', axis: 'L', pts: S('mvrv-zscore'), fmt: (v) => fx(v, 2) });
    if (S('realized-price').length) out.push({ name: 'Cena realizowana', color: '#a78bfa', axis: 'R', pts: S('realized-price'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    const btc = getData().closes.filter(([t]) => t > Date.now() - 4.2 * 365 * DAY);
    if (btc.length) out.push({ name: 'BTC', color: '#f59e0b', axis: 'R', pts: btc, fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    return out;
  };
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-oc-ch]')!, lines(), { height: 240, xMode: 'time', logR: true, fmtR: compactNum, hlinesL: [{ y: 0, color: 'rgba(34,197,94,.5)' }], readout: el.querySelector<HTMLElement>('[data-oc-ro]') });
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

let etfWeekly = false;

export function mountEtf(el: HTMLElement): void {
  el.innerHTML = `<div data-etf-c></div><div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Przepływy ETF w czasie</h2><span class="chip">pinch-zoom</span></div>
  <div class="pills" style="padding:0 12px"><button data-etfw="0" class="${etfWeekly ? '' : 'on'}">Dziennie</button><button data-etfw="1" class="${etfWeekly ? 'on' : ''}">Tygodniowo</button></div>
  <div data-etf-ch style="padding:0 4px"></div><div class="sm" data-etf-ro style="padding:4px 12px"></div></div>`;
  const c = el.querySelector<HTMLElement>('[data-etf-c]')!;
  const cum = (): Point[] => { let s = 0; return S('etf-flow-btc').map(([t, v]) => [t, (s += v)] as Point); };
  void loadTreasury().then((t) => { if (t) draw(); });
  const lines = (): LineSeries[] => {
    const out: LineSeries[] = [];
    // tygodniowe sumy (sugestie #225, #242.1): mniej szumu, widać, czy fundusze kupują czy oddają w trendzie
    if (S('etf-flow-btc').length) out.push(etfWeekly
      ? { name: 'Przepływ tygodniowy', color: '#38bdf8', axis: 'L', pts: weeklySums(S('etf-flow-btc')), width: 1.6, fmt: (v) => sgn(v, 0, ' BTC') }
      : { name: 'Przepływ dzienny', color: '#38bdf8', axis: 'L', pts: S('etf-flow-btc'), width: 1, fmt: (v) => sgn(v, 0, ' BTC') });
    if (S('etf-btc-total').length) out.push({ name: 'BTC w ETF', color: '#f59e0b', axis: 'R', pts: S('etf-btc-total'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' BTC' });
    else if (S('etf-flow-btc').length) out.push({ name: 'Suma przepływów', color: '#f59e0b', axis: 'R', pts: cum(), fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' BTC' });
    return out;
  };
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-etf-ch]')!, lines(), { height: 220, xMode: 'time', hlinesL: [{ y: 0 }], readout: el.querySelector<HTMLElement>('[data-etf-ro]'), view: [Date.now() - 365 * DAY, Date.now() + 10 * DAY] });
  el.querySelectorAll<HTMLElement>('[data-etfw]').forEach((b) => (b.onclick = () => {
    etfWeekly = b.dataset.etfw === '1';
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
    ${weeksHtml(f)}${treasuryHtml(tot ? tot[1] : null, price)}
    <p class="sm">Źródło: BGeometrics (bitcoin-data.com). Dane z dnia poprzedniego, sesje giełdowe USA.</p></div>`;
  }
  draw();
  const unsub = subscribe(() => { if (!el.isConnected) return unsub(); draw(); chart.setSeries(lines()); });
}
