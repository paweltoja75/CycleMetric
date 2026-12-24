import { getData } from '../../core/store';
import { lateCycle, stressRows } from '../../math/macroStress';
import { stressHeat, viscosity } from '../../math/signals2212';
import { refiPressure, reservesGdp, reservesZone, treasuryRunwayModel } from '../../math/signals2412';
import { cachedTreasury, loadTreasury, treasuryHistory } from '../../core/treasuryData';
import type { Point } from '../../math/stats';
import { dateStr, dateUtc, esc, fredWait, fx, live, sgn, spark } from '../ui';
import { riskColor } from '../risk/riskChartView';

let lateOpen = false;
let heatOpen = false;
let viscOpen = false;
let refiOpen = false;
let treasOpen = false;

/** Mapa cieplna: te same oceny na koniec każdego z 12 miesięcy (sugestia #258.2). */
function heatHtml(get: (id: string) => Point[] | undefined): string {
  const h = stressHeat(get);
  if (!h.rows.length) return '';
  return `<details data-st-h style="border-top:1px solid var(--d);padding:6px 0"${heatOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Mapa cieplna 12 miesięcy<br><span class="sm">gdzie napięcie narasta, a gdzie schodzi</span></span><span class="chip">0–1</span></summary>
    <div style="display:grid;grid-template-columns:minmax(96px,1.6fr) repeat(${h.ends.length},1fr);gap:2px;font-size:10px;align-items:center"><span></span>${h.ends.map((e) => `<span class="sm" style="text-align:center;font-size:10px">${new Date(e).getUTCMonth() + 1}</span>`).join('')}
    ${h.rows.map((r) => `<span class="sm" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}</span>${r.cells.map((c, i) => `<span title="${new Date(h.ends[i]).toISOString().slice(0, 7)}: ${c == null ? '—' : fx(c, 2)}" style="height:20px;border-radius:3px;background:${c == null ? 'var(--d)' : riskColor(c)}"></span>`).join('')}`).join('')}</div>
    <p class="sm">Kolumny to miesiące (ostatnia: dziś), kolor to ocena z listy poniżej: niebieski i zielony to spokój, czerwony napięcie. Kilka wierszy czerwieniejących naraz znaczy więcej niż jeden mocny kolor. Liczę z danych, które były znane do końca danego miesiąca; późniejszych korekt nie widać.</p></details>`;
}

/** Lepkość rynku pieniężnego (sugestia #258.4). */
function viscHtml(get: (id: string) => Point[] | undefined): string {
  const v = viscosity(get);
  if (!v) return '';
  const txt = v.score > 0.75 ? 'gotówka płynie ciężko, banki dopłacają za finansowanie' : v.score > 0.5 ? 'trochę ciaśniej niż zwykle' : 'gotówka płynie swobodnie';
  return `<details data-st-vi style="border-top:1px solid var(--d);padding:6px 0"${viscOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Lepkość rynku pieniężnego<br><span class="sm">${txt}</span></span><b style="color:${riskColor(v.score)}">${fx(v.score, 2)}</b></summary>
    ${v.parts.map((p) => `<div class="row sm" style="min-height:34px"><span>${esc(p.name)}</span><span>${sgn(p.value, 0, ' pb')} · <b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></span></div>`).join('')}
    <p class="sm">Własny, jawny odpowiednik indeksu „viscosity” z Eurodollar University (ich wzór nie jest publiczny). Każdy składnik to średnia z 5 sesji na tle ostatnich 3 lat, 1 = najciaśniej. Skoki na koniec miesiąca i kwartału są normalne. pb = setna część punktu procentowego.</p></details>`;
}

/** Rezerwy banków do PKB z progami 10% i 8% (sugestie #268.1, #268.4, #268.7). */
function reservesHtml(get: (id: string) => Point[] | undefined): string {
  const s = reservesGdp(get('TOTRESNS') ?? [], get('GDP') ?? []), l = s[s.length - 1];
  if (!l) return '';
  return `<div class="row" style="min-height:52px;gap:8px;border-top:1px solid var(--d)"><span style="flex:1">Rezerwy banków do PKB<br><span class="sm">${reservesZone(l[1])} · ${dateUtc(l[0])}<br>Im bliżej 8%, tym bliżej końca zacieśniania i powrotu Fed do dodruku.</span></span><span style="text-align:right;white-space:nowrap">${spark(s)}<b>${fx(l[1], 1)}%</b></span></div>`;
}

/** Presja refinansowania długu firm (sugestie #164, #217, #228). */
function refiHtml(get: (id: string) => Point[] | undefined): string {
  const r = refiPressure(get);
  if (!r) return '';
  const txt = r.score > 0.66 ? 'dużo długu do odnowienia przy małym zapasie zysków' : r.score > 0.4 ? 'umiarkowana' : 'firmy mają zapas';
  return `<details data-st-re style="border-top:1px solid var(--d);padding:6px 0"${refiOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Presja refinansowania długu firm<br><span class="sm">${txt}</span></span><b style="color:${riskColor(r.score)}">${fx(r.score, 2)}</b></summary>
    ${r.parts.map((p) => `<div class="row sm" style="min-height:34px"><span>${esc(p.name)} · ${dateUtc(p.at)}</span><span>${fx(p.value, p.unit === '×' ? 1 : 2)}${p.unit} · <b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></span></div>`).join('')}
    <p class="sm">Ocena 0–1 na tle danych od 1990 r. Pokrycie odsetek pokazuje, ile razy zysk firm USA przewyższa odsetki; dla pojedynczej firmy „zombie” byłoby poniżej 1. Dane o długu prywatnym (KBRA, Moody’s) i osobno o spółkach technologicznych są płatne, więc to średnia z całej gospodarki USA (Fed i BEA przez FRED, raz na kwartał).</p></details>`;
}

/** Dźwignia i bufor skarbców spółek (Corporate Treasury Leverage & Runway). */
function treasuryHtml(get: (id: string) => Point[] | undefined): string {
  const btcPts = get('price') ?? get('BTC') ?? [];
  const currentPrice = btcPts.length ? btcPts[btcPts.length - 1][1] : 90000;
  const cached = cachedTreasury();
  const hist = treasuryHistory();
  const res = treasuryRunwayModel(hist, cached?.strategy ?? null, cached?.companies ?? null, currentPrice);
  const topNames = cached?.top ? cached.top.slice(0, 3).map(x => `${x.name} (${fx(x.btc, 0)} BTC)`).join(', ') : '';
  return `<details data-st-tr style="border-top:1px solid var(--d);padding:6px 0"${treasOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Corporate Treasury Leverage & Runway<br><span class="sm">${esc(res.status)}${topNames ? ' · ' + esc(topNames) : ''}</span></span><b style="color:${res.leverageRatio != null ? riskColor(res.leverageRatio) : 'var(--t)'}">${res.currentBtc != null ? fx(res.currentBtc, 0) + ' BTC' : '—'}</b></summary>
    ${res.companiesBtc != null ? `<div class="row sm" style="min-height:34px"><span>Total holdings in public company treasuries</span><span><b>${fx(res.companiesBtc, 0)} BTC</b></span></div>` : ''}
    ${res.change30d != null ? `<div class="row sm" style="min-height:34px"><span>Strategy reserves change (approx. 30 days)</span><span><b>${res.change30d >= 0 ? '+' : ''}${fx(res.change30d, 0)} BTC</b></span></div>` : ''}
    ${res.debtServiceCost != null ? `<div class="row sm" style="min-height:34px"><span>Estimated annual debt/obligations service cost</span><span><b>${fx(res.debtServiceCost / 1e6, 1)} mln USD</b></span></div>` : ''}
    ${res.cashBufferMonths != null ? `<div class="row sm" style="min-height:34px"><span>Estimated liquidity buffer & runway</span><span><b>${res.cashBufferMonths} mos.</b></span></div>` : ''}
    <p class="sm">Corporate treasury model based on equity and convertible debt (MSTR etc.): debt/dividend service cost and cash buffer relative to BTC reserve value. When premium evaporates, accumulation slows or refinancing pressure rises. Data: CoinGecko (free).</p></details>`;
}

/** Panel stresu finansowego i ryzyka recesji: 10 serii FRED, każda z oceną 0–1 względem własnej historii. */
export function mountStress(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Stres finansowy i recesja</h2><span class="chip" data-st-v>…</span></div>
  <div style="margin:6px 0;height:10px;border-radius:5px;background:var(--d);position:relative"><div data-st-bar style="height:10px;border-radius:5px"></div></div>
  <div data-st-late></div><div data-st-x></div>
  <div data-st-list></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Każdy wiersz pokazuje ostatni odczyt i ocenę 0–1: jak wysoko jest dziś ta wartość na tle całej jej historii (dla krzywej i nastrojów odwrotnie, bo kłopot to niska wartość). Zielony to spokój, czerwony to napięcie. Podobny zestaw śledzi Cowen w memo makro i ITC w „Macro Recession Risk Dashboard”: najpierw pękają najsłabsze firmy (spread CCC), potem rynek pracy (Sahm, zasiłki). Dane: FRED, bez klucza.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const { rows, total } = stressRows((id) => D.macro?.[id]?.pts);
    el.querySelector<HTMLElement>('[data-st-v]')!.textContent = total == null ? '—' : `łącznie ${fx(total, 2)}`;
    const bar = el.querySelector<HTMLElement>('[data-st-bar]')!;
    bar.style.width = `${(total ?? 0) * 100}%`;
    bar.style.background = riskColor(total ?? 0);
    const lc = lateCycle((id) => D.macro?.[id]?.pts);
    el.querySelector<HTMLElement>('[data-st-late]')!.innerHTML = lc.score == null ? '' : `<details data-st-ld style="border-top:1px solid var(--d);padding:6px 0"${lateOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Kruchość późnego cyklu<br><span class="sm">${esc(lc.label)} · inflacja (CPI, bazowa, energia) i rynek pracy (zasiłki, bezrobocie)</span></span><b style="color:${riskColor(lc.score)}">${fx(lc.score, 2)}</b></summary>
      ${lc.parts.map((p) => `<div class="row sm" style="min-height:34px"><span>${esc(p.name)}</span><span>${esc(p.value)} · <b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></span></div>`).join('')}
      <p class="sm">Memo Cowena (maj 2026): gospodarka jest odporna, ale gdy inflacja znów przyspiesza, a praca słabnie, Fed musi wybrać między cenami a zatrudnieniem. Obie grupy naraz powyżej 0,5 to „pułapka Fed”. Inflacja energii pochodzi z CPI (BLS przez FRED), bo dane EIA wymagają klucza. Ten sam wynik widać w Cykle → Gdzie jesteśmy.</p></details>`;
    el.querySelector('[data-st-ld]')?.addEventListener('toggle', (e) => { lateOpen = (e.currentTarget as HTMLDetailsElement).open; });
    const get = (id: string): Point[] | undefined => D.macro?.[id]?.pts;
    loadTreasury().then(() => { if (el.isConnected) draw(); });
    const x = el.querySelector<HTMLElement>('[data-st-x]')!;
    x.innerHTML = reservesHtml(get) + refiHtml(get) + viscHtml(get) + heatHtml(get) + treasuryHtml(get);
    x.querySelector('[data-st-re]')?.addEventListener('toggle', (e) => { refiOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-h]')?.addEventListener('toggle', (e) => { heatOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-vi]')?.addEventListener('toggle', (e) => { viscOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-tr]')?.addEventListener('toggle', (e) => { treasOpen = (e.currentTarget as HTMLDetailsElement).open; });
    el.querySelector<HTMLElement>('[data-st-list]')!.innerHTML = rows.every((r) => r.value == null) ? fredWait('stres, spready, recesja') : rows.map((r) => `<div style="padding:6px 0;border-top:1px solid var(--d)"><div class="row"><span>${esc(r.d.name)}</span><span><b>${r.value == null ? '—' : fx(r.value, r.d.dec) + (r.d.unit ? ' ' + r.d.unit : '')}</b></span></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin:4px 0"><div style="height:6px;width:${(r.score ?? 0) * 100}%;background:${riskColor(r.score ?? 0)};border-radius:3px"></div></div>
      <div class="sm">${esc(r.d.note)}${r.at ? ' · ' + dateStr(r.at) : ''}${r.score == null ? ' · brak danych' : ' · ocena ' + fx(r.score, 2)}</div></div>`).join('');
  };
  live(el, draw);
}
