import { getData } from '../../core/store';
import { quantumPhase, type QuantumPhase } from '../../math/signals2412';
import { extraSeries } from '../../core/onchainExtra';
import { cachedProtocol, EXPOSED, EXPOSED_BTC, EXPOSED_P2PK, loadProtocol, statusPl, TRACKED_BIPS } from '../../core/protocolData';
import { drawdownByRegime, halfRetrace, smaSeries, trendFilter, type TrendCompare, type TrendRun } from '../../math/signals2212';
import type { Point } from '../../math/stats';
import { dateUtc, esc, fx, live, navAttr, sgn, usd } from '../ui';

/**
 * Filtr trendu (issue #252): „w BTC nad poziomem, w gotówce pod nim” dla kosztu STH i SMA 100 dni.
 * Używają go: Koszt nabycia holderów, Szczegóły wyceny i benchmark przy podglądzie bota. Tu też
 * próg 50% zniesienia (#253.3) i status protokołu (#248, #249, #250), zagnieżdżane w istniejących kartach.
 */
export const sthLevel = (): Point[] => getData().onchain?.series['sth-realized-price'] ?? [];
export const sma100 = (): Point[] => smaSeries(getData().closes, 100);

export const FEE_NOTE = 'Prowizja 0,1% od transakcji i podatek 20% od zysku przy każdej zyskownej sprzedaży (strat nie odliczam). Decyzja na zamknięciu dnia, transakcja na następnym. „Kup i trzymaj” bez podatku, bo nic nie sprzedaje.';

const line = (name: string, r: TrendRun, sub: string): string =>
  `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${esc(name)}<br><span class="sm">${sub}</span></span><span style="text-align:right"><b class="${r.ret >= 0 ? 'ok' : 'er'}">${sgn(r.ret, 0, '%')}</b><br><span class="sm">obsunięcie ${sgn(r.maxDd, 0, '%')}</span></span></div>`;

export function trendRows(sth: TrendCompare | null, sma: TrendCompare | null): string {
  const any = sth ?? sma;
  if (!any) return '<p class="sm">Za mało danych, żeby policzyć strategię.</p>';
  const st = (c: TrendCompare): string => `${c.filter.trades} transakcji · teraz ${c.inMarket ? 'w BTC (cena nad poziomem)' : 'w gotówce (cena pod poziomem)'}`;
  return line('Kup i trzymaj', any.hold, `od ${dateUtc(any.from)}`) + (sth ? line('Filtr: koszt STH', sth.filter, st(sth)) : '') + (sma ? line('Filtr: SMA 100 dni', sma.filter, st(sma)) : '');
}

/** Zdanie z wyniku, a nie z góry założonej tezy. */
export function trendVerdict(c: TrendCompare, name: string): string {
  const more = c.filter.ret > c.hold.ret, safer = c.filter.maxDd > c.hold.maxDd + 3;
  return more && safer ? `W tym okresie filtr (${name}) dał więcej i mniejsze obsunięcie.` : safer ? `W tym okresie filtr (${name}) zmniejszył obsunięcie, ale kosztem zysku.` : more ? `W tym okresie filtr (${name}) dał więcej, ale obsunięcie było podobne.` : `W tym okresie filtr (${name}) nie pomógł: częste przecięcia, prowizje i podatek zjadły przewagę.`;
}

export function compareFrom(from: number): { sth: TrendCompare | null; sma: TrendCompare | null } {
  const c = getData().closes, l = sthLevel();
  const start = Math.max(from, l[0]?.[0] ?? 0);
  return { sth: l.length ? trendFilter(c, l, { from: start }) : null, sma: trendFilter(c, sma100(), { from: l.length ? start : from }) };
}

/** Szczegóły wyceny → „Reżim STH” (zagnieżdżone w karcie rysowanej przez powłokę). */
export function mountSthRegime(el: HTMLElement): void {
  live(el, () => {
    const D = getData(), l = sthLevel(), sth = l[l.length - 1]?.[1], p = D.price ?? D.closes.at(-1)?.[1];
    if (!sth || !p) { el.innerHTML = '<p class="sm">Reżim STH: czekam na koszt krótkoterminowych holderów (BGeometrics).</p>'; return; }
    const d = (p / sth - 1) * 100, r = drawdownByRegime(D.closes, l);
    el.innerHTML = `<button ${navAttr({ page: 'analiza', feat: 'costbasis' })} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:52px;padding:8px 0"><span>Reżim STH<br><span class="sm">koszt nowych kupujących ${usd(sth)}. ${r ? `W danych z ${new Date(l[0][0]).getUTCFullYear()}–${new Date().getUTCFullYear()} najgłębsze obsunięcie: nad poziomem ${sgn(r.above, 0, '%')}, pod nim ${sgn(r.below, 0, '%')}.` : ''}</span></span><b class="${d >= 0 ? 'ok' : 'wa'}" style="white-space:nowrap">${d >= 0 ? 'powyżej' : 'poniżej'} ${sgn(d, 1, '%')} ›</b></button>`;
  });
}

/** Poziomy do obserwacji → próg 50% zniesienia i najbliższe zmiany protokołu. */
export function mountCycleLevels(el: HTMLElement): void {
  void loadProtocol().then(() => el.dispatchEvent(new Event('cm-redraw')));
  live(el, () => {
    const D = getData(), h = halfRetrace(D.closes);
    const p = cachedProtocol();
    const half = h ? `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Próg 50% zniesienia<br><span class="sm">${usd(h.level)} · połowa drogi między szczytem ${usd(h.ath[1])} (${dateUtc(h.ath[0])}) a dołkiem ${usd(h.low[1])} (${dateUtc(h.low[0])}). ${h.above ? 'Cena nad progiem: odzyskała ponad połowę spadku.' : 'Dopiero wyjście nad niego potwierdza koniec spadków; pod nim odbicia bywają pułapką.'}</span></span><b class="${h.above ? 'ok' : 'wa'}">${sgn((h.price / h.level - 1) * 100, 1, '%')}</b></div>` : '';
    el.innerHTML = half + (p ? `<button ${navAttr({ page: 'analiza', feat: 'hashribbons' })} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:52px;padding:8px 0"><span>Zmiany w protokole Bitcoina<br><span class="sm">${p.core ? `Bitcoin Core ${esc(p.core.tag)} z ${dateUtc(p.core.t)}. ` : ''}${protocolSummary()}</span></span><b>›</b></button>` : '');
  });
}

/** Jedno zdanie o soft forkach: wdrożone / gotowe / szkice. */
export function protocolSummary(): string {
  const b = cachedProtocol()?.bips ?? [];
  const n = (s: string): number => b.filter((x) => statusPl(x.status) === s).length;
  return `Śledzone soft forki: gotowe propozycje ${n('gotowa propozycja')}, szkice ${n('szkic')}, wdrożone ${n('wdrożona')}.`;
}

/** Status protokołu i ryzyko kwantowe w karcie Hash Ribbons (dane o sieci). */
function exposedHtml(): string {
  const l = EXPOSED[EXPOSED.length - 1], price = getData().price ?? getData().closes.at(-1)?.[1];
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Kwantowy wskaźnik ryzyka podaży<br><span class="sm">monety, których klucz publiczny widać w sieci: ok. ${fx(EXPOSED_BTC / 1e6, 2)} mln BTC${price ? `, dziś ${fx((EXPOSED_BTC * price) / 1e9, 0)} mld USD` : ''}</span></span><b class="wa">${fx(l.pct, 1)}%</b></div>
    ${EXPOSED.map((e) => `<div class="row" style="min-height:28px;gap:8px"><span class="sm" style="width:104px">${esc(e.label)}</span><span style="flex:1;height:7px;border-radius:3px;background:var(--d)"><span style="display:block;height:7px;border-radius:3px;background:#f59e0b;width:${e.pct}%"></span></span><b style="font-size:13px">${fx(e.pct, 1)}%</b></div>`).join('')}
    <p class="sm">Z tego ok. ${fx(EXPOSED_P2PK / 1e6, 2)} mln BTC leży na najstarszych adresach i nie da się ich zabezpieczyć bez ruchu właściciela. Większość reszty to adresy użyte ponownie, które wystarczy zmienić na nowe. <b>Dla Ciebie:</b> nie używaj drugi raz adresu, z którego szła już wypłata. Pomiary Glassnode, wpisane na stałe, bo darmowego API nie ma.</p>`;
}

/** Indeks i faza ryzyka kwantowego ze statusu BIP 360 i 361 (sugestie #165, #167, #265.1, #265.2). */
export function quantumNow(): QuantumPhase | null {
  const b = (cachedProtocol()?.bips ?? []).filter((x) => TRACKED_BIPS.some((y) => y.n === x.n && y.quantum));
  return b.length ? quantumPhase(EXPOSED[EXPOSED.length - 1].pct, b.map((x) => statusPl(x.status))) : null;
}

/** Monety nieruszane ponad 10 lat (#265.3): wśród nich są najstarsze adresy z widocznym kluczem. */
function oldCoinsHtml(): string {
  const s = extraSeries('hodl-waves-supply'), l = s[s.length - 1];
  return l ? `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Monety nieruszane ponad 10 lat<br><span class="sm">część z nich to najstarsze adresy z widocznym kluczem. Nagły spadek znaczyłby, że stare monety ruszyły · ${dateUtc(l[0])}</span></span><b>${fx(l[1], 1)}%</b></div>` : '';
}
function quantumHtml(): string {
  const q = quantumNow();
  return q ? `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Indeks ryzyka kwantowego<br><span class="sm">faza: ${q.phase}<br>${q.text}<br>Odsetek monet z widocznym kluczem, zmniejszany z postępem ochrony (BIP 360 i 361).</span></span><b>${fx(q.index, 0)}/100</b></div>` : '';
}

export function protocolHtml(open: boolean): string {
  const p = cachedProtocol() ?? { bips: [], core: null };
  const row = (b: (typeof TRACKED_BIPS)[number]): string => {
    const x = p.bips.find((y) => y.n === b.n);
    return x ? `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>BIP ${b.n}: ${esc(b.what)}<br><span class="sm">${esc(x.title)}</span></span><span class="chip ${statusPl(x.status) === 'wdrożona' ? 'ok' : ''}" style="white-space:nowrap">${esc(statusPl(x.status))}</span></div>` : '';
  };
  const q = p.bips.find((x) => x.n === 360);
  return `<details data-hr-p style="border-top:1px solid var(--d);margin-top:6px"${open ? ' open' : ''}><summary class="row" style="min-height:48px;cursor:pointer"><span>Protokół i ryzyko kwantowe<br><span class="sm">${q ? `ujawnione klucze ${fx(EXPOSED[EXPOSED.length - 1].pct, 1)}% podaży · ochrona (BIP 360): ${esc(statusPl(q.status))}` : `ujawnione klucze ${fx(EXPOSED[EXPOSED.length - 1].pct, 1)}% podaży`}</span></span><span class="chip">GitHub</span></summary>
    ${quantumHtml()}${exposedHtml()}${oldCoinsHtml()}${TRACKED_BIPS.map(row).join('')}
    ${p.core ? `<div class="row sm" style="min-height:36px;border-top:1px solid var(--d)"><span>Ostatnie wydanie Bitcoin Core</span><b>${esc(p.core.tag)} · ${dateUtc(p.core.t)}</b></div>` : ''}
    <p class="sm">Status czytam z oficjalnej listy bitcoin/bips. „Gotowa propozycja” znaczy tylko, że autorzy skończyli opis. Aktywacja wymaga jeszcze zgody górników i użytkowników, dlatego nie pokazuję dat: lista ich nie podaje. Komputer kwantowy, który złamałby podpisy Bitcoina, dziś nie istnieje; ryzyko rośnie, jeśli ochrona zostanie szkicem przez lata. To temat na dekadę, nie sygnał do kupna ani sprzedaży.</p></details>`;
}
