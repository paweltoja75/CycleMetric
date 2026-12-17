import { chainRiskNow } from '../../core/chainRisk';
import { getData } from '../../core/store';
import { liquidityRisk, summaryRisk, bottomWatch, topWatch } from '../../math/compass';
import { HALVINGS, nextHalvingEta, DAY } from '../../math/cycleStats';
import { liqInput, watchInput } from '../compass/compassView';
import { loadLev } from '../sentiment/leverageView';
import { cachedInterest, interestScore, loadInterest } from '../../core/interestData';
import type { Point } from '../../math/stats';
import { esc, fx, live, navAttr, sgn } from '../ui';

/**
 * Start: wskaźnik strachu i chciwości 0–100 (jak skala ryzyka) oraz kafelki szybkiego podglądu.
 * Każdy kafelek prowadzi do ekranu źródłowego. Brak danych = „—”, nigdy liczba przykładowa.
 */

const fngLabelPl = (v: number): string =>
  v < 25 ? 'Skrajny strach' : v < 45 ? 'Strach' : v <= 55 ? 'Neutralnie' : v <= 75 ? 'Chciwość' : 'Skrajna chciwość';
const fngCls = (v: number): string => (v < 45 ? 'ok' : v <= 55 ? '' : v <= 75 ? 'wa' : 'er');
const rCls = (r: number): string => (r < 0.35 ? 'ok' : r < 0.65 ? 'wa' : 'er');
const lastV = (id: string): number | null => {
  const s = getData().onchain?.series[id];
  return s && s.length ? s[s.length - 1][1] : null;
};

export function mountFngGauge(el: HTMLElement): void {
  live(el, () => {
    const f = getData().ext?.fng;
    const v = f?.value ?? null;
    el.innerHTML = `<div class="row"><h2>Strach i chciwość 0–100</h2><span class="chip">${v == null ? 'brak danych' : 'alternative.me'}</span></div>
      <div class="scale"><div class="mk" style="left:${v == null ? 50 : Math.max(0, Math.min(100, v))}%;${v == null ? 'opacity:.3' : ''}"></div></div>
      <div class="row sm"><span>0 strach</span><b style="color:var(--t);font-size:13px" class="${v == null ? '' : fngCls(v)}">${v == null ? '—' : `${v} · ${fngLabelPl(v)}`}</b><span>100 chciwość</span></div>
      <p class="sm" style="margin:6px 0 0">Skrajny strach bywał okazją do kupna, skrajna chciwość ostrzeżeniem. Dotknij, żeby zobaczyć historię.</p>`;
  });
}

interface Tile { label: string; value: string; tag: string; cls: string; nav: Record<string, unknown>; lvl?: 'd' }

let lev: { funding: Point[]; oi: Point[]; ls: Point[] } | null = null;
const lastOf = (p: Point[] | undefined): number | null => (p && p.length ? p[p.length - 1][1] : null);
const mpts = (id: string): Point[] => getData().macro?.[id]?.pts ?? [];

/** Kafelki widoczne tylko w gęstości „Dense”: wszystko o rynku na jednym ekranie. */
function denseTiles(): Tile[] {
  const D = getData();
  const out: Tile[] = [];
  const risk = { page: 'analiza', an: 'risk', rk: 1 };
  const mac = { page: 'analiza', an: 'macro', mc: 2 };
  const wi = cachedInterest();
  const sc = wi ? interestScore(wi.pts) : null;
  out.push({ label: 'Zainteresowanie (Wikipedia)', value: sc ? String(sc.score) : '—', tag: sc ? `${sgn(sc.vsYear, 0, '%')} vs rok` : 'brak', cls: sc ? (sc.score > 80 ? 'er' : sc.score < 30 ? 'ok' : '') : '', nav: risk, lvl: 'd' });
  const fr = lastOf(lev?.funding);
  out.push({ label: 'Finansowanie', value: fr == null ? '—' : sgn(fr, 1, '%'), tag: 'rocznie, futures', cls: fr == null ? '' : fr > 20 ? 'er' : fr < 0 ? 'ok' : '', nav: risk, lvl: 'd' });
  const ls = lastOf(lev?.ls);
  out.push({ label: 'Long/short', value: ls == null ? '—' : fx(ls, 2), tag: 'konta Binance', cls: ls == null ? '' : ls > 2 ? 'wa' : '', nav: risk, lvl: 'd' });
  const oi = lastOf(lev?.oi);
  out.push({ label: 'Otwarte pozycje', value: oi == null ? '—' : fx(oi, 1) + ' mld', tag: 'USD, BTC futures', cls: '', nav: risk, lvl: 'd' });
  const etf = D.onchain?.series['etf-flow-btc'];
  const e7 = etf && etf.length ? etf.slice(-7).reduce((a, p) => a + p[1], 0) : null;
  out.push({ label: 'ETF 7 dni', value: e7 == null ? '—' : sgn(e7, 0, ''), tag: 'BTC netto', cls: e7 == null ? '' : e7 >= 0 ? 'ok' : 'er', nav: { page: 'analiza', an: 'risk', rk: 3 }, lvl: 'd' });
  const c = D.closes;
  let mayer: number | null = null;
  if (c.length >= 200 && D.price) mayer = D.price / (c.slice(-200).reduce((a, p) => a + p[1], 0) / 200);
  out.push({ label: 'Mayer', value: mayer == null ? '—' : fx(mayer, 2), tag: 'cena / 200D', cls: mayer == null ? '' : mayer < 0.8 ? 'ok' : mayer > 2.4 ? 'er' : '', nav: { page: 'analiza', an: 'chart' }, lvl: 'd' });
  const dx = lastOf(mpts('DTWEXBGS')), y10 = lastOf(mpts('DGS10')), hy = lastOf(mpts('BAMLH0A0HYM2'));
  out.push({ label: 'Dolar', value: dx == null ? '—' : fx(dx, 1), tag: 'szeroki indeks', cls: '', nav: mac, lvl: 'd' });
  out.push({ label: 'Rentowność 10Y', value: y10 == null ? '—' : fx(y10, 2) + '%', tag: 'koszt pieniądza', cls: '', nav: mac, lvl: 'd' });
  out.push({ label: 'Spread HY', value: hy == null ? '—' : fx(hy, 2), tag: 'stres kredytowy', cls: hy == null ? '' : hy > 5 ? 'er' : '', nav: mac, lvl: 'd' });
  const ch = D.ext?.chain;
  out.push({ label: 'Hashrate', value: ch ? fx(ch.hashrate, 0) : '—', tag: 'EH/s', cls: '', nav: { page: 'analiza', an: 'risk', rk: 2 }, lvl: 'd' });
  out.push({ label: 'Opłaty', value: ch ? String(ch.fees) : '—', tag: 'sat/vB, 30 min', cls: '', nav: { page: 'analiza', an: 'risk', rk: 2 }, lvl: 'd' });
  const pu = D.onchain?.series['puell-multiple'];
  const p = lastOf(pu);
  out.push({ label: 'Puell', value: p == null ? '—' : fx(p, 2), tag: 'przychód kopaczy', cls: p == null ? '' : p < 0.5 ? 'ok' : p > 3 ? 'er' : '', nav: { page: 'analiza', an: 'risk', rk: 2 }, lvl: 'd' });
  return out;
}

function tiles(): Tile[] {
  const D = getData();
  const now = Date.now();
  const out: Tile[] = [];
  const fng = D.ext?.fng?.value ?? null;
  const z = lastV('mvrv-zscore');
  const sum = summaryRisk(D.risk, z, fng, chainRiskNow()?.total).total;
  const liq = liquidityRisk(liqInput(), now).total;
  const kompas = { page: 'analiza', an: 'kompas' };
  out.push({ label: 'Strach/chciwość', value: fng == null ? '—' : String(fng), tag: fng == null ? 'brak' : fngLabelPl(fng), cls: fng == null ? '' : fngCls(fng), nav: { page: 'analiza', an: 'risk', rk: 1 } });
  out.push({ label: 'Ryzyko łączne', value: sum == null ? '—' : fx(sum, 2), tag: 'cena 50 · on-chain 30 · F&G 20', cls: sum == null ? '' : rCls(sum), nav: kompas });
  out.push({ label: 'Płynność', value: liq == null ? '—' : fx(liq, 2), tag: liq == null ? 'brak' : liq < 0.5 ? 'sprzyja' : 'ciasno', cls: liq == null ? '' : rCls(liq), nav: kompas });
  out.push({ label: 'MVRV Z', value: z == null ? '—' : fx(z, 2), tag: z == null ? 'brak' : z < 0 ? 'pod kosztem' : z < 2 ? 'uczciwie' : z < 5 ? 'podwyższony' : 'szczytowo', cls: z == null ? '' : z < 2 ? 'ok' : z < 5 ? 'wa' : 'er', nav: { page: 'analiza', an: 'risk', rk: 2 } });
  const rp = lastV('realized-price');
  const price = D.price;
  const vsRp = rp && price ? (price / rp - 1) * 100 : null;
  out.push({ label: 'Do ceny realiz.', value: vsRp == null ? '—' : sgn(vsRp, 0, '%'), tag: rp ? Math.round(rp / 1000) + ' tys. USD' : 'brak', cls: vsRp == null ? '' : vsRp < 0 ? 'ok' : vsRp < 50 ? '' : 'wa', nav: { page: 'analiza', an: 'risk', rk: 2 } });
  const dom = D.ext?.dom;
  out.push({ label: 'Dominacja BTC', value: dom == null ? '—' : fx(dom, 1) + '%', tag: 'CoinGecko', cls: '', nav: { page: 'analiza', an: 'risk', rk: 1 } });
  const w = watchInput();
  out.push({ label: 'Od szczytu cyklu', value: w.daysFromTop == null ? '—' : `${w.daysFromTop} dni`, tag: w.bottomWindow ? `dna: ${w.bottomWindow[0]}–${w.bottomWindow[1]}` : 'brak', cls: 'wa', nav: { page: 'analiza', an: 'macro', mc: 0 } });
  const eta = nextHalvingEta(D.ext?.chain?.height, now);
  const H = HALVINGS[HALVINGS.length - 1].t;
  out.push({ label: 'Do halvingu', value: `${Math.max(0, Math.round((eta - now) / DAY))} dni`, tag: `dzień ${Math.floor((now - H) / DAY)} cyklu`, cls: '', nav: { page: 'analiza', an: 'macro', mc: 0 } });
  const b = bottomWatch(w);
  const t = topWatch(w);
  const bottomish = b.met >= t.met;
  out.push({ label: bottomish ? 'Obserwacja dna' : 'Obserwacja szczytu', value: `${bottomish ? b.met : t.met}/${bottomish ? b.known : t.known}`, tag: 'warunki', cls: bottomish ? 'ok' : 'er', nav: kompas });
  return out.concat(denseTiles());
}

export function mountQuick(el: HTMLElement): void {
  // Dane spoza magazynu (dźwignia, Wikipedia) dociągamy w tle i przerysowujemy.
  if (!lev) loadLev().then((r) => { lev = r.d; el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined);
  loadInterest().then(() => el.dispatchEvent(new Event('cm-redraw'))).catch(() => undefined);
  live(el, () => {
    el.innerHTML = `<div class="row"><h2>Szybki podgląd</h2><span class="chip">na żywo</span></div><div class="grid" style="margin-top:8px">${tiles()
      .map((t) => `<button class="m" style="text-align:left" ${t.lvl ? `data-lvl="${t.lvl}"` : ''} ${navAttr(t.nav)}><span class="l">${esc(t.label)}</span><b style="font-size:20px">${t.value}</b><span class="tag ${t.cls}">${esc(t.tag)}</span></button>`)
      .join('')}</div><p class="sm" style="margin:8px 0 0">Dotknij kafelka, żeby przejść do szczegółów. W gęstości „Dense” widać 21 kafelków, w tym zainteresowanie z Wikipedii.</p>`;
  });
}
