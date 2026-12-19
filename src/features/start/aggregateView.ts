/**
 * Start → widok „Agregat”: jeden wykres, który streszcza całą aplikację (prośba Saz, 19.12.2026).
 * Cena wybranego aktywa (prawa oś) i agregat rynku 0–1 (lewa oś) ze składnikami do włączenia.
 * Liczby filarów pochodzą z tych samych funkcji co karty źródłowe (Kompas, Ryzyko, Stres, Cykle),
 * więc „teraz” zgadza się z resztą aplikacji. Tu tylko je uśredniamy.
 */
import { chainRiskNow } from '../../core/chainRisk';
import type { Kline } from '../../core/dataClient';
import { loadGlobalRows } from '../../core/globalHistory';
import { loadPair, type PairId } from '../../core/pairData';
import { activeRisk } from '../../core/riskSelect';
import { START_ASSETS, globalBars, loadFredAsset, startAsset } from '../../core/startAssets';
import { getData } from '../../core/store';
import { liquidityRisk } from '../../math/compass';
import { derived, STRESS, stressRows } from '../../math/macroStress';
import {
  aggregateNow, aggregateSeries, aggregateVerdict, cycleRiskAt, cycleRiskSeries, expandingPercentile, meanOn, moodSeries,
  PILLARS, pillarExtremes, sampleOn, timeGrid, type PillarId, type PillarNow, type PillarSeries,
} from '../../math/marketAggregate';
import { valueAt, type Point } from '../../math/stats';
import { MultiChart, compactNum } from '../../ui/chart/multiChart';
import { liqInput } from '../compass/compassView';
import { riskColor } from '../risk/riskChartView';
import { summaryNow } from '../risk/summaryNow';
import { socialSeries } from '../sentiment/crowdSignals';
import { loadFng } from '../sentiment/fngView';
import { esc, fx, live, navAttr } from '../ui';

const DAY = 86_400_000;
const ASSET_KEY = 'cm_agg_asset';
const PARTS_KEY = 'cm_agg_parts';
const PER_KEY = 'cm_agg_per';

const read = <T>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* brak miejsca */ } };

/** Gdzie w aplikacji leży źródło każdego filaru (dotknięcie wiersza otwiera kartę). */
const NAV: Record<PillarId, Record<string, unknown>> = {
  price: { page: 'analiza', feat: 'riskchart' },
  chain: { page: 'analiza', feat: 'onchainrisk' },
  mood: { page: 'analiza', feat: 'fng' },
  liq: { page: 'analiza', feat: 'liquidity' },
  stress: { page: 'analiza', feat: 'stress' },
  cycle: { page: 'analiza', feat: 'cycles' },
};

let fngPts: Point[] = [];
let fngAsked = false;

/** Bieżące odczyty filarów z tych samych funkcji co karty źródłowe. */
export function pillarsNow(now = Date.now()): PillarNow {
  const D = getData();
  const s = summaryNow(now);
  const part = (id: string) => s.parts.find((p) => p.id === id)?.risk ?? null;
  const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
  let liq: number | null = null, stress: number | null = null;
  try { liq = liquidityRisk(liqInput(), now).total; } catch { /* brak FRED */ }
  try { stress = stressRows((id) => D.macro?.[id]?.pts).total; } catch { /* brak FRED */ }
  return {
    price: part('price'), chain: part('chain'), mood: part('social'), liq, stress,
    cycle: ar ? cycleRiskAt(ar.series, now) : null,
  };
}

/** Agregat teraz (do Memo dnia i innych kart). */
export function aggregateNowValue(): { total: number | null; n: number; now: PillarNow } {
  const now = pillarsNow();
  return { ...aggregateNow(now), now };
}

let memo: { key: string; parts: PillarSeries; agg: Point[] } | null = null;

function dataKey(): string {
  const D = getData();
  return [D.daily.length, D.daily.at(-1)?.[0], Object.keys(D.macro ?? {}).length, D.macro?.WALCL?.fetchedAt, D.onchain?.fetchedAt, fngPts.length, socialSeries().s.length].join('|');
}

/** Historia filarów i agregatu na siatce tygodniowej (ciężkie liczenie, pamiętane do zmiany danych). */
export function history(): { parts: PillarSeries; agg: Point[] } {
  const key = dataKey();
  if (memo?.key === key) return memo;
  const D = getData();
  const now = Date.now();
  const grid = timeGrid(Date.UTC(2011, 0, 1), now, 7);
  const parts: PillarSeries = {};
  const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
  if (ar) {
    parts.price = sampleOn(ar.series, grid, 10 * DAY);
    parts.cycle = cycleRiskSeries(ar.series, grid);
  }
  const ch = chainRiskNow();
  if (ch?.series.length) parts.chain = sampleOn(ch.series, grid, 10 * DAY);
  const soc = socialSeries();
  parts.mood = moodSeries(fngPts, soc.parts === 3 ? soc.s : [], grid);
  // płynność: ta sama funkcja co Kompas, liczona co 4 tygodnie z danych znanych tego dnia
  // (wolny filar makro; gęściej kosztowałoby ok. 1–2 s na telefonie)
  const liq: Point[] = [];
  if (D.macro && Object.keys(D.macro).length) {
    for (let i = 0; i < grid.length; i += 4) {
      const t = grid[i];
      try { const v = liquidityRisk(liqInput(t), t).total; if (v != null) liq.push([t, v]); } catch { /* brak danych */ }
    }
  }
  parts.liq = liq;
  // stres i recesja: każdy wskaźnik jako percentyl do dnia t (jak karta Stres, ale w czasie)
  const longGrid = timeGrid(Date.UTC(1990, 0, 1), now, 7);
  const get = (id: string) => D.macro?.[id]?.pts;
  const sc = STRESS.map((d) => {
    const pts = derived(d.id, get) ?? [];
    return pts.length >= 20 ? expandingPercentile(sampleOn(pts, longGrid, 120 * DAY), d.badHigh, 52) : [];
  }).filter((s) => s.length);
  parts.stress = meanOn(sc, grid, 3, 120 * DAY);
  // ostatni punkt każdego filaru = bieżący odczyt z karty źródłowej
  const cur = pillarsNow(now);
  for (const p of PILLARS) {
    const v = cur[p.id];
    const s = parts[p.id];
    if (v == null || !s) continue;
    if (s.length && now - s[s.length - 1][0] < 3 * DAY) s[s.length - 1] = [s[s.length - 1][0], v];
    else s.push([now, v]);
  }
  const agg = aggregateSeries(parts, grid);
  const an = aggregateNow(cur).total;
  if (an != null && agg.length && now - agg[agg.length - 1][0] < DAY) agg[agg.length - 1] = [agg[agg.length - 1][0], an];
  memo = { key, parts, agg };
  return memo;
}

/** Zamknięcia wybranego aktywa (te same źródła co „Główne aktywo”). */
async function assetCloses(id: string): Promise<Point[]> {
  const toPts = (r: Kline[]) => r.map((k) => [k[0], k[4]] as Point).filter(([, v]) => Number.isFinite(v) && v > 0);
  if (id === 'BTC/USD') return getData().closes;
  const a = startAsset(id);
  if (a?.kind === 'fred') return toPts(await loadFredAsset(id));
  if (a?.kind === 'global') { await loadGlobalRows(); return toPts(globalBars(id)); }
  return toPts((await loadPair(id as PairId, '1d')).rows);
}

const PERIODS: Array<[string, number]> = [['1R', 365], ['4L', 1461], ['Max', 0]];

function rowHtml(id: PillarId, v: number | null | undefined, prev: number | null): string {
  const p = PILLARS.find((x) => x.id === id)!;
  const d = v != null && prev != null ? v - prev : null;
  const arrow = d == null || Math.abs(d) < 0.05 ? '' : `<span class="sm ${d > 0 ? 'er' : 'ok'}">${d > 0 ? '▲' : '▼'} ${fx(Math.abs(d), 2)}</span>`;
  return `<button ${navAttr(NAV[id])} style="display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;padding:7px 0">
    <div class="row"><span><span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${p.color};margin-right:6px"></span>${esc(p.name)} ${arrow}</span><b style="color:${v == null ? 'var(--t3)' : riskColor(v)}">${v == null ? '—' : fx(v, 2)}</b></div>
    <div style="height:5px;border-radius:3px;background:var(--d);margin:5px 0 2px"><div style="width:${v == null ? 0 : Math.round(v * 100)}%;height:100%;border-radius:3px;background:${v == null ? 'var(--d)' : riskColor(v)}"></div></div>
    <div class="sm">${v == null ? 'brak danych · ' : ''}${esc(p.note)}</div></button>`;
}

export function mountAggregate(el: HTMLElement): void {
  let asset = read<string>(ASSET_KEY, 'BTC/USD');
  if (!startAsset(asset)) asset = 'BTC/USD';
  let showParts = read<boolean>(PARTS_KEY, false);
  let per = read<number>(PER_KEY, 1461);
  el.innerHTML = `<section class="card"><div class="row"><h2>Agregat rynku</h2><span class="chip" data-ag-chip>liczę…</span></div>
    <div class="big" data-ag-v style="margin-top:6px">—</div>
    <div class="scale"><div class="mk" data-ag-mk style="left:50%"></div></div>
    <div class="row sm"><span>0 tanio i luźno</span><span>1 rozgrzane i ciasne</span></div>
    <b data-ag-title style="display:block;margin-top:8px"></b><p class="sm" data-ag-text style="margin:4px 0 0"></p></section>
  <section class="card"><div class="row"><span class="eb">Wykres</span><select data-ag-asset aria-label="Aktywo na wykresie" style="max-width:62%">${START_ASSETS.map((a) => `<option value="${esc(a.id)}"${a.id === asset ? ' selected' : ''}>${esc(a.id)} · ${esc(a.label)}</option>`).join('')}</select></div>
    <div data-ag-ch style="margin-top:8px"></div>
    <div class="pills" style="padding:6px 0 0;flex-wrap:wrap">${PERIODS.map(([l, d]) => `<button data-ag-per="${d}" class="${d === per ? 'on' : ''}">${l}</button>`).join('')}<button data-ag-parts class="${showParts ? 'on' : ''}" aria-pressed="${showParts}">Składniki</button></div>
    <div class="sm" data-ag-ro style="padding:4px 0"></div>
    <div class="sm" style="line-height:1.6"><div>Kolorowe kropki: agregat 0–1 (lewa oś), od niebieskiego (tanio) do czerwonego (gorąco).</div><div>Szara linia: cena wybranego aktywa (prawa oś, skala log).</div><div data-ag-legend></div></div></section>
  <section class="card"><div class="row"><h2>Z czego się składa</h2><span class="chip">równe wagi</span></div><div class="sm" style="margin-top:2px">Strzałka: zmiana w 30 dni. Dotknij wiersza, żeby otworzyć kartę źródłową.</div><div data-ag-rows></div>
    <details class="rw"><summary><span class="sm">Jak to liczymy</span></summary><p class="sm">Sześć filarów, każdy to gotowa karta aplikacji przeliczona na 0–1: cena BTC (model ryzyka z ustawień), on-chain (pięć wskaźników), nastroje (Fear &amp; Greed i uwaga tłumu), płynność (przypływ z Kompasu: dolar, płynność netto i globalna, spread HY, rentowności, S&amp;P 500), stres i recesja (16 wskaźników z karty Stres: m.in. NFCI, spready, reguła Sahm, krzywa 10Y–3M, inflacja oczekiwana, dług, Fed względem neutralnej) i cykl 4-letni (średnie ryzyko BTC w tym samym dniu po halvingu w poprzednich cyklach). Agregat to zwykła średnia dostępnych filarów, potrzeba co najmniej trzech. Historia jest uczciwa: każdy punkt liczy się tylko z danych znanych tamtego dnia. Trzy filary opisują samego BTC (łódka), trzy otoczenie (przypływ), więc obie strony ważą po połowie. Inne aktywa na wykresie to tło: agregat jest ten sam, bo opisuje rynek, a nie jedną monetę. To kontekst, nie prognoza ceny.</p></details></section>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-ag-ch]')!, [], {
    height: 240, xMode: 'time', fixedL: [0, 1], logR: true, fmtL: (v) => fx(v, 2), fmtR: (v) => compactNum(v),
    hlinesL: [0.25, 0.5, 0.75].map((y) => ({ y })), readout: el.querySelector<HTMLElement>('[data-ag-ro]'),
  });
  let closes: Point[] = asset === 'BTC/USD' ? getData().closes : [];
  let chartKey = '';
  const applyPer = (): void => {
    const h = memo?.agg;
    if (!h?.length) return;
    const end = Date.now();
    if (per === 0) chart.setView(h[0][0], end + 20 * DAY);
    else chart.setView(end - per * DAY, end + 20 * DAY);
  };
  const drawChart = (): void => {
    const h = memo;
    if (!h?.agg.length) return;
    const k = `${h.key}|${asset}|${closes.length}|${showParts}`;
    if (k === chartKey) return;
    chartKey = k;
    const from = h.agg[0][0];
    const series = [
      { name: asset, color: '#94a3b8', pts: closes.filter(([t]) => t >= from), axis: 'R' as const, fmt: (v: number) => compactNum(v) },
      ...(showParts ? PILLARS.filter((p) => h.parts[p.id]?.length).map((p) => ({ name: p.name, color: p.color, pts: h.parts[p.id]!, axis: 'L' as const, width: 1, fmt: (v: number) => fx(v, 2) })) : []),
      { name: 'Agregat', color: '#f2f5fa', pts: h.agg, axis: 'L' as const, width: 1.5, fmt: (v: number) => fx(v, 2), colors: h.agg.map(([, v]) => riskColor(v)) },
    ];
    chart.setSeries(series, false);
    applyPer();
    const lg = el.querySelector<HTMLElement>('[data-ag-legend]')!;
    lg.innerHTML = showParts ? PILLARS.map((p) => `<span style="white-space:nowrap;margin-right:10px"><span style="display:inline-block;width:12px;height:2px;vertical-align:middle;background:${p.color};margin-right:4px"></span>${esc(p.name)}</span>`).join('') : 'Przerywane 0,25 / 0,5 / 0,75: chłodno / środek / gorąco.';
  };
  const loadAsset = (): void => {
    const id = asset;
    const ro = el.querySelector<HTMLElement>('[data-ag-ro]')!;
    if (id !== 'BTC/USD') ro.textContent = 'Pobieram notowania…';
    assetCloses(id).then((c) => { if (id !== asset) return; closes = c; chartKey = ''; ro.textContent = ''; drawChart(); })
      .catch(() => { ro.textContent = `Nie udało się pobrać ${startAsset(id)?.label ?? id}.`; });
  };
  const draw = (): void => {
    const now = pillarsNow();
    const agg = aggregateNow(now);
    const vEl = el.querySelector<HTMLElement>('[data-ag-v]')!;
    vEl.textContent = agg.total == null ? '—' : fx(agg.total, 2);
    vEl.style.color = agg.total == null ? '' : riskColor(agg.total);
    el.querySelector<HTMLElement>('[data-ag-mk]')!.style.left = `${agg.total == null ? 50 : Math.round(agg.total * 100)}%`;
    const vd = aggregateVerdict(agg.total);
    const ex = pillarExtremes(now);
    el.querySelector<HTMLElement>('[data-ag-title]')!.textContent = vd ? vd.title : 'Czekam na dane (potrzebne co najmniej 3 filary).';
    el.querySelector<HTMLElement>('[data-ag-text]')!.textContent = vd
      ? `${vd.text}${ex.cold && ex.hot ? ` Najchłodniej: ${ex.cold.name.toLowerCase()} (${fx(now[ex.cold.id], 2)}). Najgoręcej: ${ex.hot.name.toLowerCase()} (${fx(now[ex.hot.id], 2)}).` : ''}`
      : '';
    // historia liczy się w tle, żeby Start pokazał się od razu
    window.setTimeout(() => {
      if (!el.isConnected) return;
      const h = history();
      const t30 = Date.now() - 30 * DAY;
      const prev = (id: PillarId): number | null => { const s = h.parts[id]; return s?.length && s[0][0] <= t30 ? valueAt(s, t30) : null; };
      el.querySelector<HTMLElement>('[data-ag-rows]')!.innerHTML = PILLARS.map((p) => rowHtml(p.id, now[p.id], prev(p.id))).join('');
      const a30 = h.agg.length && h.agg[0][0] <= t30 ? valueAt(h.agg, t30) : null;
      el.querySelector<HTMLElement>('[data-ag-chip]')!.textContent = `${agg.n}/6 filarów${a30 != null && agg.total != null ? ` · 30 dni ${agg.total - a30 >= 0 ? '+' : '−'}${fx(Math.abs(agg.total - a30), 2)}` : ''}`;
      if (asset === 'BTC/USD') closes = getData().closes;
      drawChart();
    }, 0);
  };
  el.querySelector<HTMLSelectElement>('[data-ag-asset]')!.onchange = (e) => {
    asset = (e.target as HTMLSelectElement).value;
    write(ASSET_KEY, asset);
    closes = [];
    loadAsset();
  };
  el.querySelectorAll<HTMLButtonElement>('[data-ag-per]').forEach((b) => {
    b.onclick = () => {
      per = Number(b.dataset.agPer);
      write(PER_KEY, per);
      el.querySelectorAll('[data-ag-per]').forEach((x) => x.classList.toggle('on', x === b));
      applyPer();
    };
  });
  const pb = el.querySelector<HTMLButtonElement>('[data-ag-parts]')!;
  pb.onclick = () => {
    showParts = !showParts;
    write(PARTS_KEY, showParts);
    pb.classList.toggle('on', showParts);
    pb.setAttribute('aria-pressed', String(showParts));
    chartKey = '';
    drawChart();
  };
  if (!fngAsked) {
    fngAsked = true;
    loadFng().then((r) => { fngPts = r.pts; el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined);
  }
  if (asset !== 'BTC/USD') loadAsset();
  live(el, draw);
}
