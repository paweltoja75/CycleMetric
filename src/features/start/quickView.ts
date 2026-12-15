import { getData } from '../../core/store';
import { liquidityRisk, summaryRisk, bottomWatch, topWatch } from '../../math/compass';
import { HALVINGS, nextHalvingEta, DAY } from '../../math/cycleStats';
import { liqInput, watchInput } from '../compass/compassView';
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

interface Tile { label: string; value: string; tag: string; cls: string; nav: Record<string, unknown> }

function tiles(): Tile[] {
  const D = getData();
  const now = Date.now();
  const out: Tile[] = [];
  const fng = D.ext?.fng?.value ?? null;
  const z = lastV('mvrv-zscore');
  const sum = summaryRisk(D.risk, z, fng).total;
  const liq = liquidityRisk(liqInput(), now).total;
  const kompas = { page: 'analiza', an: 'kompas' };
  out.push({ label: 'Strach/chciwość', value: fng == null ? '—' : String(fng), tag: fng == null ? 'brak' : fngLabelPl(fng), cls: fng == null ? '' : fngCls(fng), nav: { page: 'analiza', an: 'risk', rk: 1 } });
  out.push({ label: 'Ryzyko łączne', value: sum == null ? '—' : fx(sum, 2), tag: 'cena+on-chain+F&G', cls: sum == null ? '' : rCls(sum), nav: kompas });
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
  return out;
}

export function mountQuick(el: HTMLElement): void {
  live(el, () => {
    el.innerHTML = `<div class="row"><h2>Szybki podgląd</h2><span class="chip">na żywo</span></div><div class="grid" style="margin-top:8px">${tiles()
      .map((t) => `<button class="m" style="text-align:left" ${navAttr(t.nav)}><span class="l">${esc(t.label)}</span><b style="font-size:20px">${t.value}</b><span class="tag ${t.cls}">${esc(t.tag)}</span></button>`)
      .join('')}</div><p class="sm" style="margin:8px 0 0">Dotknij kafelka, żeby przejść do szczegółów.</p>`;
  });
}
