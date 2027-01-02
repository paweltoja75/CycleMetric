import { getData } from '../../core/store';
import { costBasisState } from '../../math/costBasis';
import { valueAt, type Point } from '../../math/stats';
import { MultiChart, compactNum, type LineSeries } from '../../ui/chart/multiChart';
import { fx, live, sgn, usd } from '../ui';
import { compareFrom, FEE_NOTE, sma100, trendRows, trendVerdict } from './trendView';
import { trendFilter } from '../../math/signals2212';

/** Karta „Koszt nabycia holderów” (STH, LTH, cena realizowana) z oceną struktury rynku. */
const S = (id: string): Point[] => getData().onchain?.series[id] ?? [];
const DAY = 86_400_000;

/** Opis położenia ceny względem True Market Mean (sugestie #74, #102, #103, #141). */
export function tmmText(price: number, tmm: number): string {
  const d = price / tmm - 1;
  if (d < 0) return `<b>Cena pod True Market Mean</b> (${sgn(d * 100, 0, '%')}): przeciętny aktywny inwestor jest na stracie. Według Checka to faza kapitulacji, w której budowały się dna.`;
  if (d < 0.05) return `<b>Cena tuż nad True Market Mean</b> (${sgn(d * 100, 1, '%')}): test kosztu aktywnych inwestorów. Utrzymanie poziomu to wsparcie, utrata otwiera drogę do ceny realizowanej.`;
  return `Cena ${sgn(d * 100, 0, '%')} nad True Market Mean, czyli nad kosztem aktywnych inwestorów.`;
}

/** Strefa wyjścia na zero (sugestia #333.3): ±5% od średnich kosztów, bo tam najwięcej osób odzyskuje wpłacone pieniądze. */
export function evenHtml(price: number, lv: Array<[string, number | null]>): string {
  const near = lv.filter((x): x is [string, number] => x[1] != null && Math.abs(price / x[1] - 1) <= 0.05), above = lv.filter((x): x is [string, number] => x[1] != null && x[1] > price * 1.05).sort((a, b) => a[1] - b[1])[0];
  const txt = near.length ? `Cena jest teraz przy: ${near.map((x) => x[0]).join(', ')}. Wielu kupujących wychodzi tu na zero i część sprzedaje, więc przebicie w górę bywa trudne, a w hossie ten sam poziom trzyma od dołu.` : above ? `Najbliższa strefa nad ceną: ${above[0]}, ${usd(above[1] * 0.95)}–${usd(above[1] * 1.05)}. Tam może pojawić się podaż od osób, które czekały na odzyskanie pieniędzy.` : 'Cena jest nad wszystkimi średnimi kosztami, więc z góry nie ma strefy wyjścia na zero.';
  return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Strefa wyjścia na zero<br><span class="sm">${txt} To przybliżenie ze średnich; dokładny rozkład cen zakupu jest płatny.</span></span><span class="chip ${near.length ? 'wa' : ''}" style="white-space:nowrap">${near.length ? 'w strefie' : 'poza strefą'}</span></div>`;
}

let mode: 'cost' | 'trend' = 'cost';

export function mountCostBasis(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Koszt nabycia holderów</h2><span class="chip" data-cb-chip>on-chain</span></div>
  <div class="pills" style="padding:4px 12px 0">${([['cost', 'Koszt i cena'], ['trend', 'Strategia trendu']] as const).map(([k, l]) => `<button data-cbm="${k}" class="${k === mode ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div data-cb-top style="padding:0 12px"></div><div data-cb-ch style="padding:0 4px"></div><div class="sm" data-cb-ro style="padding:4px 12px"></div>
  <details class="rw" style="padding:0 12px"><summary><span class="sm">Jak czytać (metoda Jamesa Checka)</span></summary><p class="sm">STH to monety kupione w ostatnich ok. 155 dniach, czyli nowi kupujący. Ich średni koszt to granica między hossą a bessą: nad nim nowi są w zysku i bronią poziomu, pod nim sprzedają przy powrotach do kosztu. LTH to cierpliwi holderzy. Ich koszt i cena realizowana (koszt wszystkich monet) wyznaczały w historii strefy den. Stosunek ceny do kosztu STH powyżej 1,3 oznaczał przegrzanie, poniżej 0,85 kapitulację nowych. True Market Mean (Check, ITC 2026) to koszt tylko aktywnych inwestorów: cena realizowana bez monet uśpionych od lat, które zaniżają średnią. Check uważa ją za lepszą „wartość godziwą” niż klasyczna cena realizowana; spadek pod nią to głęboka faza kapitulacji. Cenę zbalansowaną (Balanced Price) zastępuje tu TMM, bo darmowe API jej nie podaje.</p></details>
  <p class="sm" style="padding:0 12px">Źródło: BGeometrics (bitcoin-data.com), darmowe dane z 4 lat.</p></div>`;
  const lines = (): LineSeries[] => {
    const out: LineSeries[] = [];
    const btc = getData().closes.filter(([t]) => t > Date.now() - 4.2 * 365 * DAY);
    if (btc.length) out.push({ name: 'BTC', color: '#f59e0b', axis: 'R', pts: btc, fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    if (S('sth-realized-price').length) out.push({ name: 'Koszt STH', color: '#ef4444', axis: 'R', pts: S('sth-realized-price'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    if (S('lth-realized-price').length) out.push({ name: 'Koszt LTH', color: '#22c55e', axis: 'R', pts: S('lth-realized-price'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    if (S('true-market-mean').length) out.push({ name: 'True Market Mean', color: '#38bdf8', axis: 'R', pts: S('true-market-mean'), dash: [5, 3], fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    if (S('realized-price').length) out.push({ name: 'Cena realizowana', color: '#a78bfa', axis: 'R', pts: S('realized-price'), fmt: (v) => Math.round(v).toLocaleString('pl-PL') });
    return out;
  };
  let chart: MultiChart | null = null;
  const show = (s: LineSeries[], keep = true): void => {
    if (!chart) chart = new MultiChart(el.querySelector<HTMLElement>('[data-cb-ch]')!, s, { height: 230, xMode: 'time', logR: true, fmtR: compactNum, readout: el.querySelector<HTMLElement>('[data-cb-ro]') });
    else chart.setSeries(s, keep);
  };
  let shown = mode;
  /** Strategia „nad kosztem STH w BTC, pod nim w gotówce” na tle kup i trzymaj oraz SMA 100 dni (issue #252). */
  const drawTrend = (top: HTMLElement): void => {
    const { sth, sma } = compareFrom(0);
    const long = trendFilter(getData().closes, sma100(), { from: Date.UTC(2012, 0, 1) });
    top.innerHTML = `<p class="sm" style="margin:6px 0">Reguła: BTC, gdy cena zamyka się nad poziomem, gotówka, gdy pod nim.</p>${trendRows(sth, sma)}
    ${sth ? `<p class="sm"><b>${trendVerdict(sth, 'koszt STH')}</b></p>` : ''}
    ${long ? `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>SMA 100 dni od 2012 r.<br><span class="sm">${long.filter.trades} transakcji · obsunięcie ${sgn(long.filter.maxDd, 0, '%')} zamiast ${sgn(long.hold.maxDd, 0, '%')}</span></span><span style="text-align:right"><b>${fx(1 + long.filter.ret / 100, 0)}×</b><br><span class="sm">trzymanie ${fx(1 + long.hold.ret / 100, 0)}×</span></span></div>` : ''}
    <p class="sm">${FEE_NOTE} Koszt STH mam za darmo tylko z 4 lat, czyli z jednego cyklu, więc to mała próba.</p>`;
    const s: LineSeries[] = [];
    const mul = (v: number): string => fx(v, 2) + '×';
    const any = sth ?? sma;
    if (any) s.push({ name: 'Kup i trzymaj', color: '#f59e0b', axis: 'R', pts: any.hold.equity, fmt: mul });
    if (sth) s.push({ name: 'Filtr STH', color: '#22c55e', axis: 'R', width: 2, pts: sth.filter.equity, fmt: mul });
    if (sma) s.push({ name: 'Filtr SMA 100', color: '#38bdf8', axis: 'R', pts: sma.filter.equity, fmt: mul });
    show(s, shown === mode);
    shown = mode;
  };
  el.querySelectorAll<HTMLElement>('[data-cbm]').forEach((b) => (b.onclick = () => {
    mode = b.dataset.cbm as typeof mode;
    el.querySelectorAll('[data-cbm]').forEach((x) => x.classList.toggle('on', x === b));
    el.dispatchEvent(new Event('cm-redraw'));
  }));
  live(el, () => {
    const top = el.querySelector<HTMLElement>('[data-cb-top]')!;
    if (mode === 'trend') { drawTrend(top); return; }
    const D = getData();
    const price = D.price ?? D.closes.at(-1)?.[1];
    const sth = S('sth-realized-price').at(-1)?.[1] ?? null;
    const lth = S('lth-realized-price').at(-1)?.[1] ?? null;
    const rp = S('realized-price').at(-1)?.[1] ?? null;
    const tmm = S('true-market-mean').at(-1)?.[1] ?? null;
    if (!price || (!sth && !lth)) { top.innerHTML = '<p class="sm">Dane o koszcie holderów jeszcze się nie pobrały (darmowy limit: 15 zapytań dziennie). Wrócą przy następnym odświeżeniu.</p>'; return; }
    const st = costBasisState({ price, sth, lth, realized: rp });
    const sth30 = valueAt(S('sth-realized-price'), Date.now() - 30 * DAY);
    top.innerHTML = `<div class="row" style="margin-top:6px"><b class="big">${st.sthRatio != null ? fx(st.sthRatio, 2) + '×' : '—'}</b><span class="chip ${st.cls}">${st.label}</span></div>
    <div class="sm">cena do kosztu STH</div><p class="sm">${st.text}</p>
    <div class="grid"><div class="m"><span class="l">Koszt STH</span><b>${usd(sth)}</b><span class="sm">${sth && sth30 ? 'trend 30 dni ' + sgn((sth / sth30 - 1) * 100, 1, '%') : ''}</span></div><div class="m"><span class="l">Koszt LTH</span><b>${usd(lth)}</b><span class="sm">${lth ? 'cena ' + sgn((price / lth - 1) * 100, 0, '%') : ''}</span></div><div class="m"><span class="l">Cena realizowana</span><b>${usd(rp)}</b><span class="sm">${rp ? 'cena ' + sgn((price / rp - 1) * 100, 0, '%') : ''}</span></div>${tmm ? `<div class="m"><span class="l">True Market Mean</span><b>${usd(tmm)}</b><span class="sm">cena ${sgn((price / tmm - 1) * 100, 0, '%')}</span></div>` : ''}</div>
    ${tmm ? `<p class="sm">${tmmText(price, tmm)}</p>` : ''}${evenHtml(price, [['koszt STH', sth], ['cena realizowana', rp], ['True Market Mean', tmm]])}`;
    show(lines(), shown === mode);
    shown = mode;
  });
}
