import { summaryNow } from '../risk/summaryNow';
import { SPLIT, crowdInputs } from '../sentiment/crowdSignals';
import { cachedOnchain } from '../../core/cvddData';
import { dist200w, volumeFlush } from '../../math/signals2212';
import { mriNow } from '../risk/mriNow';
import { getData } from '../../core/store';
import { DAY, detectCycles, lastCompletedStats } from '../../math/cycleStats';
import {
  belowRealized, bottomWatch, drawdownPath, liquidityRisk, midtermMonths, tideBoat, topWatch, weeklyStreak,
  type CheckItem, type LiquidityInput, type RiskPart, type WatchInput,
} from '../../math/compass';
import { globalLiquidity, netLiquidity, excessLiquidityRegime } from '../../math/liquidity';
import type { Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { activeRisk } from '../../core/riskSelect';
import { chainRiskNow } from '../../core/chainRisk';
import { CBBI_PARTS, cachedCbbi, cachedCbbiParts, cachedWooCvdd, loadCycleGauges } from '../../core/chainExtra';
import { SUM_WEIGHTS, summaryHistory } from '../../math/riskTools';
import { crossState, deathCrosses, premium200w } from '../../math/cycleMetrics';
import { valueAt } from '../../math/stats';
import { DXY_RESIST, dxyState, vol30 } from '../../math/signals2112';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { loadFng } from '../sentiment/fngView';
// jedna skala kolorów ryzyka w całej aplikacji (ta sama co na wykresach ryzyka, w stresie i surowcach)
import { riskColor } from '../risk/riskChartView';
import { socialSeries } from '../sentiment/crowdSignals';
import { dateUtc, esc, fx, live, navAttr, sgn, usd } from '../ui';
import { academyHtml, bindAcademy } from './academy';
import { annotate, rankHtml, setFngHistory } from './signalRank';

/**
 * Zakładka „Kompas” (Analiza): przypływ (płynność) + łódka (BTC), obserwacja dna i szczytu,
 * obsunięcie na tle cykli, sezonowość lat midterm i Akademia.
 */


const macro = (id: string): Point[] => getData().macro?.[id]?.pts ?? [];
const chain = (id: string): Point[] => getData().onchain?.series[id] ?? [];
const lastV = (p: Point[]): number | null => (p.length ? p[p.length - 1][1] : null);
const cut = (p: Point[], t: number): Point[] => p.filter(([x]) => x <= t);

/** Płynność globalna (Fed + EBC + BoJ) z danych FRED, pusta lista, gdy brakuje którejś serii. */
export function globalNow(): Point[] {
  return globalLiquidity(netLiquidity(macro('WALCL'), macro('WTREGEN'), macro('RRPONTSYD')), macro('ECBASSETSW'), macro('DEXUSEU'), macro('JPNASSETS'), macro('DEXJPUS'));
}

export function liqInput(at = Infinity): LiquidityInput {
  return {
    dxy: cut(macro('DTWEXBGS'), at),
    net: cut(netLiquidity(macro('WALCL'), macro('WTREGEN'), macro('RRPONTSYD')), at),
    hy: cut(macro('BAMLH0A0HYM2'), at),
    y10: cut(macro('DGS10'), at),
    spx: cut(macro('SP500'), at),
    real10: cut(macro('DFII10'), at),
    global: cut(globalNow(), at),
  };
}



/** Strzałka zmiany składnika w 30 dni (pomysł 18.12.2026: widać, co przesuwa werdykt). */
function arrow(now: number | null, prev: number | undefined): string {
  if (now == null || prev == null) return '';
  const d = now - prev;
  if (Math.abs(d) < 0.05) return '<span class="sm" title="30 dni: bez większej zmiany">· 30 dni ≈</span>';
  return `<span class="sm ${d > 0 ? 'er' : 'ok'}" title="zmiana w 30 dni">${d > 0 ? '▲' : '▼'} ${fx(Math.abs(d), 2)} w 30 dni</span>`;
}

function gauge(title: string, total: number | null, parts: RiskPart[], lowTxt: string, highTxt: string, info: string, prev: Record<string, number> = {}): string {
  const rows = parts.map((p) => `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><span>${esc(p.name)} ${arrow(p.risk, prev[p.id])}</span><b>${p.value}</b></div>
    <div style="height:6px;border-radius:4px;background:var(--d);margin:6px 0"><div style="width:${p.risk == null ? 0 : Math.round(p.risk * 100)}%;height:100%;border-radius:4px;background:${p.risk == null ? 'var(--d)' : riskColor(p.risk)}"></div></div>
    <div class="sm">${p.risk == null ? 'brak danych' : 'ryzyko ' + fx(p.risk, 2)} · ${esc(p.note)}</div></div>`).join('');
  return `<div class="card"><div class="row"><h2>${esc(title)}</h2><span class="chip">obliczone</span></div>
    <div class="big" style="margin-top:6px;color:${total == null ? 'var(--t)' : riskColor(total)}">${total == null ? '—' : fx(total, 2)}</div>
    <div class="scale"><div class="mk" style="left:${total == null ? 50 : Math.round(total * 100)}%"></div></div>
    <div class="row sm"><span>${lowTxt}</span><span>${highTxt}</span></div>${rows}
    <details class="rw"><summary><span class="sm">Jak to liczymy</span></summary><p class="sm">${info}</p></details></div>`;
}

function weeklyClosed(): number[] {
  const w = getData().weekly;
  const now = Date.now();
  return w.filter((k) => k[0] + 7 * DAY <= now).map((k) => k[4]);
}

/** Okno 14–21 dni po tygodniu z wolumenem ≥ 3× średniej (sugestia #256.2). */
function flushText(): string | null {
  const x = volumeFlush(getData().weekly, Date.now(), 3, 20, SPLIT);
  if (!x || x.phase === 'po') return null;
  return x.phase === 'okno' ? `trwa okno 14–21 dni po wyrzucie wolumenu (${x.days}. dzień)` : `okno 14–21 dni po wyrzucie wolumenu zacznie się za ${14 - x.days} dni`;
}

export function watchInput(): WatchInput {
  const D = getData();
  const now = Date.now();
  const closes = D.closes;
  const price = D.price ?? lastV(closes);
  const fng = D.ext?.fng?.value ?? null;
  const z = lastV(chain('mvrv-zscore'));
  const sum = summaryNow(now).total;
  const liq = liquidityRisk(liqInput(), now).total;
  const liq3 = liquidityRisk(liqInput(now - 91 * DAY), now - 91 * DAY).total;
  const cycles = detectCycles(closes, now);
  const st = lastCompletedStats(cycles);
  const cur = [...cycles].reverse().find((c) => c.top);
  const lowToTop = cycles.filter((c) => c.complete && c.top && c.bottomBefore).map((c) => Math.round((c.top!.t - c.bottomBefore!.t) / DAY));
  const lowT = cur ? (cur.bottomAfter && cur.bottomAfter.t > cur.top!.t + 30 * DAY ? cur.bottomAfter.t : cur.bottomBefore?.t) : undefined;
  const wk = weeklyClosed();
  return {
    now, price, priceRisk: D.risk ?? null, mvrvZ: z, nupl: lastV(chain('nupl')), realized: lastV(chain('realized-price')), fng,
    summary: sum, liquidity: liq, liquidity3mAgo: liq3,
    daysFromTop: cur?.top ? Math.floor((now - cur.top.t) / DAY) : null,
    bottomWindow: st.topToBottom.length ? [Math.min(...st.topToBottom), Math.max(...st.topToBottom)] : null,
    daysFromLow: lowT ? Math.floor((now - lowT) / DAY) : null,
    lowToTop: lowToTop.length ? [Math.min(...lowToTop), Math.max(...lowToTop)] : null,
    streak50w: weeklyStreak(wk, 50), streakBmsb: weeklyStreak(wk, 20),
    ...crowdInputs(now),
    belowRP: chain('realized-price').length ? belowRealized(closes, chain('realized-price')) : null,
    mri: (() => { const m = mriNow(); return m ? { last: m.last, q10: m.q10, q90: m.q90 } : null; })(),
    tmm: lastV(chain('true-market-mean')),
    cross: crossInput(closes),
    prem200: prem200Now(),
    spx200w: lastV(dist200w(D.macro?.SP500?.pts ?? [])),
    flushTxt: flushText(),
    ...gaugesNow(),
  };
}

/** Premia ceny nad 200W SMA (%), z zamkniętych tygodni i bieżącej ceny. */
function prem200Now(): number | null {
  const D = getData();
  const w = D.weekly.filter((k) => k[0] + 7 * DAY <= Date.now()).map((k) => [k[0], k[4]] as Point);
  const px = D.price ?? lastV(D.closes);
  if (px != null) w.push([Date.now(), px]);
  return premium200w(w).now;
}

let crossMemo: { n: number; v: WatchInput['cross'] } | null = null;
/** Krzyż śmierci liczony raz na nową świecę (pełna historia od 2011 to kilka tysięcy punktów). */
function crossInput(closes: Point[]): WatchInput['cross'] {
  if (crossMemo && crossMemo.n === closes.length) return crossMemo.v;
  const st = crossState(closes);
  const v = st ? { ...st, bearLags: deathCrosses(closes).filter((e) => e.regime === 'bessa' && e.end != null).map((e) => e.lagDays) } : null;
  crossMemo = { n: closes.length, v };
  return v;
}

/** CVDD (Woo) i CBBI z zapisu w telefonie; starsze niż 10 dni pomijamy, żeby nie udawać świeżych. */
function gaugesNow(): Pick<WatchInput, 'cvdd' | 'cvddApprox' | 'cbbi' | 'cbbiHot'> {
  const fresh = (p?: Point[]) => (p?.length && Date.now() - p[p.length - 1][0] < 10 * DAY ? p[p.length - 1][1] : null);
  const parts = cachedCbbiParts();
  const hot = CBBI_PARTS.filter(([k]) => parts[k] != null).sort((a, b) => parts[b[0]] - parts[a[0]]).slice(0, 2).map(([k, n]) => `${n} ${Math.round(parts[k])}`);
  let cvdd = fresh(cachedWooCvdd()?.pts);
  let cvddApprox = false;
  if (cvdd == null) {
    // zapas: przybliżenie z kodu AstralVision, realized cap / 22 mln (CoinMetrics, zapis z Chart Lab)
    const rc = cachedOnchain()?.rcap.at(-1);
    if (rc && Date.now() - rc.t < 10 * DAY) { cvdd = rc.v / 22_000_000; cvddApprox = true; }
  }
  return { cvdd, cvddApprox, cbbi: fresh(cachedCbbi()?.pts), cbbiHot: hot.length ? hot.join(', ') : null };
}

/** Składniki ryzyka płynności sprzed 30 dni (id → ryzyko). */
export function liqPrev(days = 30): Record<string, number> {
  const t = Date.now() - days * DAY;
  const out: Record<string, number> = {};
  for (const p of liquidityRisk(liqInput(t), t).parts) if (p.risk != null) out[p.id] = p.risk;
  return out;
}

/** Zdanie do Memo: który składnik przypływu najbardziej się zmienił w 30 dni. */
export function liqMover(): string | null {
  const prev = liqPrev();
  const now = liquidityRisk(liqInput()).parts;
  let best: RiskPart | null = null, bd = 0;
  for (const p of now) if (p.risk != null && prev[p.id] != null && Math.abs(p.risk - prev[p.id]) > Math.abs(bd)) { best = p; bd = p.risk - prev[p.id]; }
  if (!best || Math.abs(bd) < 0.05) return null;
  return `W 30 dni najbardziej ${bd > 0 ? 'pogorszył się' : 'poprawił się'}: ${best.name.toLowerCase()} (${bd > 0 ? '+' : '−'}${fx(Math.abs(bd), 2)}).`;
}

let trailOpen = false;
let fngHist: Point[] = [];
let fngAsked = false;
let trailMemo: { key: string; pts: Array<{ t: number; liq: number; sum: number }> } | null = null;

/** Punkty śladu: koniec każdego z ostatnich 18 miesięcy plus teraz (ryzyko płynności, ryzyko łączne). */
export function trailPoints(): Array<{ t: number; liq: number; sum: number }> {
  const D = getData();
  const key = `${D.closes.length}|${D.closes.at(-1)?.[1]}|${Object.keys(D.macro ?? {}).length}|${D.macro?.WALCL?.fetchedAt}|${D.onchain?.fetchedAt}|${fngHist.length}`;
  if (trailMemo?.key === key) return trailMemo.pts;
  const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
  const ch = chainRiskNow();
  const soc = socialSeries();
  const hist = ar ? summaryHistory(ar.series, ch?.series ?? [], fngHist, SUM_WEIGHTS, soc.parts === 3 ? soc.s : []) : [];
  const out: Array<{ t: number; liq: number; sum: number }> = [];
  const now = Date.now();
  for (let m = 18; m >= 1; m--) {
    const d = new Date(now);
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - m + 1, 1) - 1;
    const liq = liquidityRisk(liqInput(t), t).total;
    const sum = hist.length && hist[0][0] <= t ? valueAt(hist, t) : null;
    if (liq != null && sum != null) out.push({ t, liq, sum });
  }
  const ln = liquidityRisk(liqInput()).total, sn = summaryNow().total;
  if (ln != null && sn != null) out.push({ t: now, liq: ln, sum: sn });
  trailMemo = { key, pts: out };
  return out;
}

/** Historia F&G (ślad Kompasu i ranking trafności); pobierana raz, potem odświeża oba widoki. */
function ensureFng(): void {
  if (fngAsked) return;
  fngAsked = true;
  loadFng().then((r) => {
    fngHist = r.pts;
    setFngHistory(r.pts);
    document.querySelectorAll<HTMLElement>('[data-feat="compass"], [data-feat="watch"]').forEach((x) => x.dispatchEvent(new Event('cm-redraw')));
  }).catch(() => undefined);
}

function trailHtml(): string {
  ensureFng();
  const pts = trailPoints();
  if (pts.length < 2) return '<p class="sm">Za mało historii, żeby narysować ślad (potrzebne dane FRED i on-chain z kilku miesięcy).</p>';
  const W = 300, H = 220, P = 8;
  const X = (v: number) => P + v * (W - 2 * P);
  const Y = (v: number) => H - P - v * (H - 2 * P);
  const q = (x: number, y: number, w: number, h: number, c: string, label: string, ax: 'start' | 'end', ay: number) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/><text x="${ax === 'start' ? x + 6 : x + w - 6}" y="${ay}" text-anchor="${ax}" font-size="10" fill="#9aa3b2">${label}</text>`;
  const mx = X(0.5), my = Y(0.5);
  const quads = q(P, my, mx - P, H - P - my, 'rgba(34,197,94,.10)', 'sprzyja + tani', 'start', H - P - 6) +
    q(mx, my, W - P - mx, H - P - my, 'rgba(234,179,8,.08)', 'przeciw + tani', 'end', H - P - 6) +
    q(P, P, mx - P, my - P, 'rgba(234,179,8,.08)', 'sprzyja + drogi', 'start', P + 12) +
    q(mx, P, W - P - mx, my - P, 'rgba(239,68,68,.10)', 'przeciw + drogi', 'end', P + 12);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.liq).toFixed(1)},${Y(p.sum).toFixed(1)}`).join('');
  const n = pts.length;
  const dots = pts.map((p, i) => {
    const last = i === n - 1;
    const lab = i === 0 || (!last && new Date(p.t).getUTCMonth() === 11) ? `<text x="${(X(p.liq) + 5).toFixed(1)}" y="${(Y(p.sum) - 5).toFixed(1)}" font-size="9" fill="#7d8799">${new Date(p.t).toLocaleDateString('pl-PL', { month: 'short', year: '2-digit', timeZone: 'UTC' })}</text>` : '';
    return `<circle cx="${X(p.liq).toFixed(1)}" cy="${Y(p.sum).toFixed(1)}" r="${last ? 6 : 2.6}" fill="${last ? '#f2f5fa' : `rgba(56,189,248,${(0.25 + (0.6 * i) / n).toFixed(2)})`}"/>${lab}`;
  }).join('');
  const a = pts[0], b = pts[n - 1];
  const dl = b.liq - a.liq, ds = b.sum - a.sum;
  const dir = `${Math.abs(dl) < 0.05 ? 'przypływ bez większej zmiany' : dl > 0 ? 'przypływ coraz bardziej przeciw' : 'przypływ coraz bardziej sprzyja'}, ${Math.abs(ds) < 0.05 ? 'łódka podobnie wyceniona' : ds > 0 ? 'BTC drożeje względem cyklu' : 'BTC tanieje względem cyklu'}`;
  return `<svg id="jv-compass" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;max-width:420px;margin:6px auto" role="img" aria-label="Ślad Kompasu w czasie">
    ${quads}<line x1="${mx}" y1="${P}" x2="${mx}" y2="${H - P}" stroke="#2a3140"/><line x1="${P}" y1="${my}" x2="${W - P}" y2="${my}" stroke="#2a3140"/>
    <path d="${path}" fill="none" stroke="rgba(56,189,248,.45)" stroke-width="1.5"/>${dots}</svg>
    <p class="sm">Oś pozioma: przypływ (lewo luźno, prawo ciasno). Oś pionowa: łódka (dół tanio, góra drogo). Kropki to koniec każdego miesiąca (18 mies.), biała to dziś. Od ${new Date(a.t).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' })}: <b>${dir}</b>.</p>`;
}

/**
 * Flaga dolara (sugestia #241.4, odcinek „DXY Faces Resistance”): DXY przy oporze 106–107 to miejsce,
 * z którego dolar historycznie zawracał, a słabnący dolar luzuje płynność świata.
 */
let dxyTried = false;
function dxyFlag(): string {
  const d = dxyState(cachedEquity('DXY'));
  if (!d) { if (dxyTried) return ''; dxyTried = true; void loadEquity('DXY').then((p) => { if (p.length) document.querySelector<HTMLElement>('[data-feat="compass"]')?.dispatchEvent(new Event('cm-redraw')); }); return ''; }
  const ch = d.ch3m == null ? '' : ` · 3 mies. ${sgn(d.ch3m, 1, '%')}`;
  const txt = d.zone === 'opór' ? `<b class="wa">DXY przy kluczowym oporze ${DXY_RESIST[0]}–${DXY_RESIST[1]}</b>: możliwe wyhamowanie drenażu płynności, jeśli dolar stąd zawróci.` : d.zone === 'nad' ? `<b class="er">DXY nad oporem ${DXY_RESIST[0]}–${DXY_RESIST[1]}</b>: silny dolar dalej zaciska płynność świata.` : `DXY pod strefą oporu ${DXY_RESIST[0]}–${DXY_RESIST[1]}.`;
  return `<p class="sm" style="margin-top:6px">Dolar: DXY ${fx(d.now, 1)}${ch}. ${txt}</p>`;
}

function compassHtml(): string {
  const sum = summaryNow();
  const liq = liquidityRisk(liqInput());
  const tb = tideBoat(liq.total, sum.total);
  const exLiq = excessLiquidityRegime(liqInput().global?.length && liqInput().global!.length > 50 ? liqInput().global! : liqInput().net);
  const exLiqHtml = exLiq ? `<div class="row sm" style="margin-top:4px"><span>Reżim płynności: <b>${exLiq.loose ? 'Luźna (Excess Liquidity)' : 'Ciasna (Tight Liquidity)'}</b> (r/r: ${exLiq.yoy >= 0 ? '+' : ''}${fx(exLiq.yoy, 0)} mld)</span></div>` : '';
  const verdict = tb
    ? `<div class="card"><div class="row"><h2>Przypływ i łódka</h2><span class="chip ${tb.cls}">teraz</span></div><div class="big ${tb.cls}" style="margin-top:6px;font-size:20px">${esc(tb.title)}</div><p class="sm">${esc(tb.text)}</p>
      <div class="row sm" style="margin-top:6px"><span>Przypływ (płynność): <b>${fx(liq.total, 2)}</b></span><span>Łódka (ryzyko łączne): <b>${fx(sum.total, 2)}</b></span></div>
      ${exLiqHtml}
      ${dxyFlag()}
      <details class="rw" data-cp-trail-d ${trailOpen ? 'open' : ''}><summary><span class="sm">Ślad w czasie: skąd przyszliśmy i dokąd idziemy</span></summary><div data-cp-trail>${trailHtml()}</div></details>
      <p class="sm">„Czytaj przypływ, nie łódkę”: ten sam wykres BTC znaczy co innego przy luźnych i przy ciasnych warunkach. To kompas, nie prognoza ceny.</p></div>`
    : `<div class="card"><h2>Przypływ i łódka</h2><p class="sm">Czekam na dane makro (FRED) i on-chain. Bez nich nie pokazuję werdyktu.</p></div>`;
  return verdict +
    gauge('Ryzyko łączne (łódka)', sum.total, sum.parts, '0 tanio', '1 drogo',
      'Średnia ważona trzech składników: 50% ryzyko ceny z modelu aplikacji, 30% ryzyko on-chain (pięć wskaźników z karty „Ryzyko on-chain”, a gdy ich brak, MVRV Z przeliczony na 0–1) i 20% nastroje: średnia z Fear &amp; Greed / 100, uwagi tłumu (ryzyko społeczne z Wikipedii i obrotu) i napięcia dźwigni / 100. Pomijamy brakujący składnik i przeskalowujemy wagi, potrzeba co najmniej dwóch. Historia w czasie: Analiza → Ryzyko. Cowen łączy ok. 40 wskaźników; my liczymy jawny odpowiednik z darmowych danych.') +
    gauge('Ryzyko płynności (przypływ)', liq.total, liq.parts, '0 luźno', '1 ciasno',
      'Każdy składnik to percentyl z ostatnich 10 lat: jaka część dni miała niższą wartość. Dla płynności bierzemy zmianę r/r (globalnej: Fed + EBC + BoJ, a gdy brak danych, samej Fed) i odwracamy (spadek płynności = wyższe ryzyko). Rentowność to średnia percentyli nominalnej i realnej 10Y. Dla S&amp;P 500 bierzemy odległość od 200W SMA i też odwracamy (akcje nisko = risk-off). Wynik to średnia. Strzałki pokazują zmianę składnika w 30 dni. Dane z FRED bez klucza.', liqPrev()) +
    `<div class="card"><h2>Gdzie dalej</h2><div class="pills" style="flex-wrap:wrap">
      <button ${navAttr({ page: 'analiza', feat: 'liquidity' })}>Płynność i stopy</button>
      <button ${navAttr({ page: 'analiza', feat: 'watch' })}>Dno i szczyt</button>
      <button ${navAttr({ page: 'analiza', feat: 'onchainrisk' })}>On-chain</button>
      <button ${navAttr({ page: 'analiza', feat: 'where' })}>Gdzie jesteśmy</button></div></div>`;
}

function checkRow(c: CheckItem): string {
  const icon = c.ok == null ? '<span class="sm">?</span>' : c.ok ? '<b class="ok">✓</b>' : '<span class="sm">○</span>';
  return `<div class="row" style="gap:10px;border-top:1px solid var(--d);padding:8px 0;align-items:flex-start"><span style="width:18px;text-align:center">${icon}</span><span style="flex:1">${esc(c.label)}<br><span class="sm">${esc(c.detail)}</span></span></div>`;
}

function watchCard(title: string, w: ReturnType<typeof bottomWatch>, note: string): string {
  return `<div class="card"><div class="row"><h2>${esc(title)}</h2><span class="chip ${w.met >= 5 ? 'ok' : w.met >= 3 ? 'wa' : ''}">${w.met} z ${w.known}</span></div>
    ${w.items.map(checkRow).join('')}
    <div style="margin-top:8px;padding:8px;border:1px solid var(--b);border-radius:12px">${checkRow(w.confirm).replace('border-top:1px solid var(--d);', '')}</div>
    <p class="sm">${note}</p></div>`;
}

function watchHtml(): string {
  const [b, t] = watchCards();
  return `<div data-cw>${b}</div><div data-feat='capit'></div><div data-cw2>${t}</div><div data-cw3>${rankNow()}</div>${crossHtml()}`;
}

/** Tabela krzyży śmierci BTC: dno przed czy po przecięciu (sugestie #182, #191). */
function crossHtml(): string {
  const ep = deathCrosses(getData().closes).filter((e) => e.at >= Date.UTC(2013, 0, 1));
  if (!ep.length) return '';
  const rows = ep.map((e) => `<tr><td style="padding:4px 6px">${dateUtc(e.at)}</td><td style="padding:4px 6px">${dateUtc(e.low[0])}</td><td style="text-align:right;padding:4px 6px">${e.lagDays > 0 ? '+' : ''}${e.lagDays}</td><td style="text-align:right;padding:4px 6px">${Math.round(e.depth)}%</td><td style="padding:4px 6px" class="${e.regime === 'bessa' ? 'er' : 'sm'}">${e.regime}${e.end == null ? ' · trwa' : ''}</td></tr>`).join('');
  return `<div class="card" style="overflow-x:auto"><details><summary class="row" style="min-height:44px;cursor:pointer"><span><b>Krzyż śmierci a dno</b><br><span class="sm">czy dołek był przed, czy po przecięciu SMA50/200</span></span><span class="chip">${ep.length}×</span></summary>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px"><tr class="sm"><th style="text-align:left;padding:4px 6px">Krzyż</th><th style="text-align:left;padding:4px 6px">Dołek</th><th style="text-align:right;padding:4px 6px">dni</th><th style="text-align:right;padding:4px 6px">od szczytu</th><th style="text-align:left;padding:4px 6px">reżim</th></tr>${rows}</table>
    <p class="sm">Dołek = najniższe zamknięcie od 90 dni przed krzyżem do krzyża złotego. Bessa = dołek ponad 50% pod szczytem. Cowen: w bessach dno przychodziło dopiero wiele miesięcy po krzyżu śmierci, w korektach hossy blisko niego. Ten sam warunek liczy się na liście Obserwacja dna.</p></details></div>`;
}

let rankOpen = false;
function bindRank(el: HTMLElement): void {
  el.querySelector('[data-rank-d]')?.addEventListener('toggle', (e) => { rankOpen = (e.currentTarget as HTMLDetailsElement).open; });
}
/** Ranking trafności z bieżącymi listami (kolumna „teraz”). */
function rankNow(): string {
  const i = watchInput();
  const b = bottomWatch(i), t = topWatch(i);
  return rankHtml([...b.items, b.confirm, ...t.items, t.confirm]).replace('<details data-rank-d>', `<details data-rank-d${rankOpen ? ' open' : ''}>`);
}

function range30ToggleHtml(): string {
  const D = getData();
  const closes = D.closes;
  if (closes.length < 30) return '';
  const last30 = closes.slice(-30);
  const px = D.price ?? last30[last30.length - 1][1];
  const min30 = Math.min(...last30.map((p) => p[1]));
  const max30 = Math.max(...last30.map((p) => p[1]));
  const rangePct = ((max30 - min30) / px) * 100;
  const v30 = vol30(closes);
  return `<details style="border-top:1px solid var(--d);margin-top:8px;padding-top:6px"><summary class="sm" style="cursor:pointer"><b>Zmienność i zakres 30-dniowy</b></summary>
    <div class="row sm" style="margin-top:4px"><span>Zakres 30d: <b>${usd(min30)} – ${usd(max30)}</b> (${fx(rangePct, 1)}%)</span><span>Zmienność 30d: <b>${v30 == null ? '—' : fx(v30, 1) + '%'}</b></span></div>
    <p class="sm" style="margin-top:4px">Dynamiczny zakres cenowy i zmienność liczone na bieżących danych rynkowych (Ecoinometrics / Cowen).</p></details>`;
}

function watchCards(): [string, string] {
  const i = watchInput();
  const ann = (w: ReturnType<typeof bottomWatch>) => ({ ...w, items: annotate(w.items), confirm: annotate([w.confirm])[0] });
  return [watchCard('Obserwacja dna', ann(bottomWatch(i)), 'Warunki z procedury, którą Cowen opisał w memo z 2026 r. Im więcej spełnionych, tym bliżej strefy akumulacji. Potwierdzenie przychodzi po fakcie: samo odzyskanie 200W SMA w 2022 r. było fałszywym sygnałem.') + range30ToggleHtml(),
    watchCard('Obserwacja szczytu', ann(topWatch(i)), 'Szczyty kolejnych cykli były niższe w MVRV Z i ryzyku (malejące zwroty), więc nie czekaj, aż wszystko zaświeci się na czerwono. Sprzedawaj w krokach.')];
}

const CYCLE_COLORS = ['#7f8ca1', '#a78bfa', '#38bdf8', '#f59e0b'];

function drawdownHtml(): string {
  return `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Obsunięcie od szczytu cyklu</h2><span class="chip">pinch-zoom</span></div>
    <div data-dd-ch style="padding:0 4px"></div><div class="sm" data-dd-ro style="padding:4px 12px"></div>
    <p class="sm" style="padding:0 12px">Oś pozioma: dni od szczytu cyklu (zamknięcie dnia). Pionowa: % od szczytu. ${ddNote()}</p></div>`;
}

let mtOpen = false;
function midtermMonthsHtml(): string {
  const y = midtermMonths(getData().closes);
  const years = Object.keys(y).map(Number).sort();
  const M = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const cell = (v: number | null) => `<td style="text-align:right;padding:4px 6px" class="${v == null ? 'sm' : v >= 0 ? 'ok' : 'er'}">${v == null ? '—' : sgn(v, 0, '%')}</td>`;
  const rows = M.map((m, k) => {
    const vals = years.map((yr) => y[yr][k]);
    const cy = new Date().getUTCFullYear();
    const done = vals.filter((v, j): v is number => v != null && years[j] < cy);
    const avg = done.length ? done.reduce((a, b) => a + b, 0) / done.length : null;
    return `<tr><td style="padding:4px 6px">${m}</td>${vals.map(cell).join('')}${cell(avg)}</tr>`;
  }).join('');
  return `<div class="card" style="overflow-x:auto"><div class="row"><h2>Miesiące w latach midterm</h2><span class="chip">z historii BTC</span></div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:6px"><tr><th></th>${years.map((yr) => `<th style="text-align:right;padding:4px 6px">${yr}</th>`).join('')}<th style="text-align:right;padding:4px 6px">śr.</th></tr>${rows}</table>
    <p class="sm">Rok wyborów połówkowych w USA. Średnia tylko z lat zakończonych. Mała próba (3–4 lata), więc to tło, nie reguła.</p>
    <details data-mt-d${mtOpen ? ' open' : ''}><summary class="sm">Faza cyklu wyborczego i analogie z akcji</summary><p class="sm">Rok midterm to drugi rok kadencji: nowa administracja robi niepopularne rzeczy wcześnie, a rynek nie lubi niepewności przed wyborami do Kongresu. W S&P 500 dołki roku midterm wypadały zwykle latem albo jesienią: 1962 (czerwiec i kryzys kubański w październiku), 1974 (3 października, koniec bessy po szoku naftowym), 1982 (12 sierpnia, start wieloletniej hossy). Od 1950 r. od dołka roku midterm do szczytu roku przedwyborczego S&P rósł średnio o kilkadziesiąt procent. BTC dołkował na przełomie lat midterm: 2014/15, 2018 i 2022 (panel Cowena, Karsana i Yusko, ITC 2026). To powtarzalny rytm polityki, a nie gwarancja.</p></details></div>`;
}

function ddNote(): string {
  const st = lastCompletedStats(detectCycles(getData().closes));
  return st.drawdown.length ? `Największe spadki zakończonych cykli: ${st.drawdown.map((d) => Math.round(d) + '%').join(', ')}. Kolejne bessy były płytsze.` : '';
}

function ddSeries(): LineSeries[] {
  const closes = getData().closes;
  const cycles = detectCycles(closes).filter((c) => c.top);
  return cycles.map((c, i) => ({
    name: String(new Date(c.top!.t).getUTCFullYear()),
    color: i === cycles.length - 1 ? '#f59e0b' : CYCLE_COLORS[i % CYCLE_COLORS.length],
    width: i === cycles.length - 1 ? 2.4 : 1.4,
    axis: 'L' as const,
    pts: drawdownPath(closes, c.top!.t, c.top!.p, 600),
    fmt: (v: number) => sgn(v, 1, '%'),
  })).filter((s) => s.pts.length > 5);
}

/** Moduły Kompasu montowane osobno, żeby każdy miał swoje miejsce w układzie (features/layout.ts). */
export function mountCompass(el: HTMLElement): void {
  live(el, () => {
    el.innerHTML = compassHtml();
    el.querySelector<HTMLDetailsElement>('[data-cp-trail-d]')?.addEventListener('toggle', (e) => { trailOpen = (e.currentTarget as HTMLDetailsElement).open; });
  });
}

export function mountWatch(el: HTMLElement): void {
  live(el, () => {
    // Listy odświeżamy w miejscu, żeby zagnieżdżone „Kapitulacje i dryf” nie traciły stanu.
    const cw = el.querySelector<HTMLElement>('[data-cw]'), cw2 = el.querySelector<HTMLElement>('[data-cw2]');
    const cw3 = el.querySelector<HTMLElement>('[data-cw3]');
    if (cw && cw2) { const [b, t] = watchCards(); cw.innerHTML = b; cw2.innerHTML = t; if (cw3) { cw3.innerHTML = rankNow(); bindRank(el); } return; }
    el.innerHTML = watchHtml();
    bindRank(el);
    window.__CM_FEAT__?.(el);
  });
  void loadCycleGauges().then((got) => got && el.dispatchEvent(new Event('cm-redraw')));
  ensureFng();
}

export function mountMidtermMonths(el: HTMLElement): void {
  live(el, () => {
    el.innerHTML = midtermMonthsHtml();
    el.querySelector('[data-mt-d]')?.addEventListener('toggle', (e) => { mtOpen = (e.currentTarget as HTMLDetailsElement).open; });
  });
}

export function mountDrawdown(el: HTMLElement): void {
  let chart: MultiChart | null = null;
  live(el, () => {
    // Wykres nie przerysowuje się przy każdej zmianie danych (zachowuje zoom).
    if (chart) { chart.setSeries(ddSeries()); return; }
    el.innerHTML = drawdownHtml();
    const ch = el.querySelector<HTMLElement>('[data-dd-ch]');
    if (ch) chart = new MultiChart(ch, ddSeries(), { height: 260, xMode: 'number', xLabel: (x) => `d${Math.round(x)}`, fmtL: (v) => Math.round(v) + '%', hlinesL: [{ y: -50, color: 'rgba(229,163,59,.4)' }, { y: -80, color: 'rgba(228,93,104,.4)' }], readout: el.querySelector<HTMLElement>('[data-dd-ro]') });
  });
}

export function mountAcademy(el: HTMLElement): void {
  const render = () => { el.innerHTML = academyHtml(); bindAcademy(el, render); };
  render();
}
