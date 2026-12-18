import { getData } from '../../core/store';
import { cachedHashrate } from '../../core/chainExtra';
import { sahmSeries } from '../../math/businessCycle';
import { hashRibbons } from '../../math/hashRibbons';
import { inversionClock, recessionProbNow } from '../../math/yieldCurve';
import { crowdInputs } from '../sentiment/crowdSignals';
import { esc, fx, live, navAttr } from '../ui';

/**
 * Pasek alertów nad Startem: pokazuje się tylko wtedy, gdy coś przekroczyło próg.
 * Każdy alert prowadzi do ekranu źródłowego. Bez alertów pasek znika.
 */
export interface Alert { text: string; cls: 'ok' | 'wa' | 'er'; nav: Record<string, unknown> }

export interface AlertInput { risk?: number | null; fng?: number | null; levHot?: boolean; hashCap?: boolean; sahm?: number | null; sthRatio?: number | null; social?: number | null; capitAgo?: number | null; uninvDays?: number | null; recProb?: number | null }

export function buildAlerts(i: AlertInput): Alert[] {
  const a: Alert[] = [];
  if (i.risk != null && i.risk < 0.2) a.push({ text: `Ryzyko ${fx(i.risk, 2)}: strefa głębokiej akumulacji`, cls: 'ok', nav: { page: 'analiza', an: 'risk', rk: 0 } });
  if (i.risk != null && i.risk > 0.8) a.push({ text: `Ryzyko ${fx(i.risk, 2)}: strefa dystrybucji`, cls: 'er', nav: { page: 'analiza', an: 'risk', rk: 0 } });
  // sugestia #40: kapitulacja z dużym wolumenem przy apatii tłumu (ryzyko społeczne < 0,10)
  if (i.social != null && i.social < 0.1 && i.capitAgo != null && i.capitAgo <= 56) a.push({ text: `Kapitulacja przy apatii tłumu (${i.capitAgo} dni temu)`, cls: 'ok', nav: { page: 'analiza', feat: 'watch' } });
  if (i.fng != null && i.fng <= 20) a.push({ text: `Skrajny strach (${i.fng}/100)`, cls: 'ok', nav: { page: 'analiza', an: 'risk', rk: 1 } });
  if (i.fng != null && i.fng >= 80) a.push({ text: `Skrajna chciwość (${i.fng}/100)`, cls: 'er', nav: { page: 'analiza', an: 'risk', rk: 1 } });
  if (i.levHot) a.push({ text: 'Dźwignia przegrzana: ryzyko kaskady likwidacji', cls: 'wa', nav: { page: 'analiza', an: 'risk', rk: 0, find: 'Dźwignia' } });
  if (i.hashCap) a.push({ text: 'Kapitulacja górników (Hash Ribbons)', cls: 'wa', nav: { page: 'analiza', feat: 'hashribbons' } });
  if (i.sahm != null && i.sahm >= 0.5) a.push({ text: `Reguła Sahm wyzwolona (${fx(i.sahm, 2)} pp)`, cls: 'er', nav: { page: 'analiza', feat: 'business' } });
  // pomysł 18.12.2026: powrót krzywej nad zero po długim odwróceniu (recesje zaczynały się zwykle w tej fazie)
  if (i.uninvDays != null && i.uninvDays <= 90) a.push({ text: `Krzywa 10Y–3M wróciła nad zero ${i.uninvDays} dni temu: faza, w której zwykle zaczynały się recesje`, cls: 'wa', nav: { page: 'analiza', feat: 'curve' } });
  if (i.recProb != null && i.recProb >= 0.5) a.push({ text: `Model NY Fed: recesja w 12 mies. ${Math.round(i.recProb * 100)}%`, cls: 'wa', nav: { page: 'analiza', feat: 'curve' } });
  if (i.sthRatio != null && i.sthRatio < 1) a.push({ text: `Cena pod kosztem nowych kupujących (STH ${fx(i.sthRatio, 2)}×): struktura bessy`, cls: i.sthRatio < 0.85 ? 'ok' : 'wa', nav: { page: 'analiza', an: 'risk', rk: 2, find: 'Koszt nabycia' } });
  if (i.sthRatio != null && i.sthRatio > 1.3) a.push({ text: `Cena ${fx((i.sthRatio - 1) * 100, 0)}% nad kosztem STH: przegrzanie`, cls: 'er', nav: { page: 'analiza', an: 'risk', rk: 2, find: 'Koszt nabycia' } });
  return a;
}

export function mountAlerts(el: HTMLElement): void {
  live(el, () => {
    const D = getData();
    const h = cachedHashrate()?.pts;
    const ur = D.macro?.UNRATE?.pts;
    const sahm = ur?.length ? sahmSeries(ur).at(-1)?.[1] ?? null : null;
    const list = buildAlerts({
      risk: D.risk ?? null,
      fng: D.ext?.fng?.value ?? null,
      levHot: localStorage.getItem('cm_ntf_lev') === '1',
      hashCap: h?.length ? hashRibbons(h)?.state === 'capitulation' : false,
      sahm,
      ...(() => { const s3 = D.macro?.T10Y3M?.pts ?? []; const inv = inversionClock(s3); return { uninvDays: inv?.uninvertedAt ? Math.round((Date.now() - inv.uninvertedAt) / 86_400_000) : null, recProb: recessionProbNow(s3) }; })(),
      ...(() => { try { return crowdInputs(); } catch { return {}; } })(),
      sthRatio: (() => { const s = D.onchain?.series['sth-realized-price']?.at(-1)?.[1]; const p = D.price ?? D.closes.at(-1)?.[1]; return s && p ? p / s : null; })(),
    });
    el.innerHTML = list.length
      ? `<div class="card" style="padding:8px 12px;border-color:var(--wa)">${list.map((x) => `<button ${navAttr(x.nav)} class="row" style="width:100%;background:none;border:0;color:inherit;min-height:40px;text-align:left;padding:0"><span><span class="chip ${x.cls}" style="margin-right:6px">!</span>${esc(x.text)}</span><span class="mut">›</span></button>`).join('')}</div>`
      : '';
  });
}
