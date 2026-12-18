import { summaryNow } from '../risk/summaryNow';
import { crowdInputs } from '../sentiment/crowdSignals';
import { getData } from '../../core/store';
import { DAY, detectCycles, lastCompletedStats } from '../../math/cycleStats';
import {
  belowRealized, bottomWatch, drawdownPath, liquidityRisk, midtermMonths, tideBoat, topWatch, weeklyStreak,
  type CheckItem, type LiquidityInput, type RiskPart, type WatchInput,
} from '../../math/compass';
import { netLiquidity } from '../../math/liquidity';
import type { Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { esc, fx, live, navAttr, sgn } from '../ui';
import { academyHtml, bindAcademy } from './academy';

/**
 * Zakładka „Kompas” (Analiza): przypływ (płynność) + łódka (BTC), obserwacja dna i szczytu,
 * obsunięcie na tle cykli, sezonowość lat midterm i Akademia.
 */


const macro = (id: string): Point[] => getData().macro?.[id]?.pts ?? [];
const chain = (id: string): Point[] => getData().onchain?.series[id] ?? [];
const lastV = (p: Point[]): number | null => (p.length ? p[p.length - 1][1] : null);
const cut = (p: Point[], t: number): Point[] => p.filter(([x]) => x <= t);

export function liqInput(at = Infinity): LiquidityInput {
  return {
    dxy: cut(macro('DTWEXBGS'), at),
    net: cut(netLiquidity(macro('WALCL'), macro('WTREGEN'), macro('RRPONTSYD')), at),
    hy: cut(macro('BAMLH0A0HYM2'), at),
    y10: cut(macro('DGS10'), at),
    spx: cut(macro('SP500'), at),
  };
}

function riskColor(r: number): string {
  return r < 0.35 ? 'var(--ok)' : r < 0.65 ? 'var(--wa)' : 'var(--er)';
}

function gauge(title: string, total: number | null, parts: RiskPart[], lowTxt: string, highTxt: string, info: string): string {
  const rows = parts.map((p) => `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><span>${esc(p.name)}</span><b>${p.value}</b></div>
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
  };
}

function compassHtml(): string {
  const sum = summaryNow();
  const liq = liquidityRisk(liqInput());
  const tb = tideBoat(liq.total, sum.total);
  const verdict = tb
    ? `<div class="card"><div class="row"><h2>Przypływ i łódka</h2><span class="chip ${tb.cls}">teraz</span></div><div class="big ${tb.cls}" style="margin-top:6px;font-size:20px">${esc(tb.title)}</div><p class="sm">${esc(tb.text)}</p>
      <div class="row sm" style="margin-top:6px"><span>Przypływ (płynność): <b>${fx(liq.total, 2)}</b></span><span>Łódka (ryzyko łączne): <b>${fx(sum.total, 2)}</b></span></div>
      <p class="sm">„Czytaj przypływ, nie łódkę”: ten sam wykres BTC znaczy co innego przy luźnych i przy ciasnych warunkach. To kompas, nie prognoza ceny.</p></div>`
    : `<div class="card"><h2>Przypływ i łódka</h2><p class="sm">Czekam na dane makro (FRED) i on-chain. Bez nich nie pokazuję werdyktu.</p></div>`;
  return verdict +
    gauge('Ryzyko łączne (łódka)', sum.total, sum.parts, '0 tanio', '1 drogo',
      'Średnia ważona trzech składników: 50% ryzyko ceny z modelu aplikacji, 30% ryzyko on-chain (pięć wskaźników z karty „Ryzyko on-chain”, a gdy ich brak, MVRV Z przeliczony na 0–1) i 20% nastroje: średnia z Fear &amp; Greed / 100, uwagi tłumu (ryzyko społeczne z Wikipedii i obrotu) i napięcia dźwigni / 100. Pomijamy brakujący składnik i przeskalowujemy wagi, potrzeba co najmniej dwóch. Historia w czasie: Analiza → Ryzyko. Cowen łączy ok. 40 wskaźników; my liczymy jawny odpowiednik z darmowych danych.') +
    gauge('Ryzyko płynności (przypływ)', liq.total, liq.parts, '0 luźno', '1 ciasno',
      'Każdy składnik to percentyl z ostatnich 10 lat: jaka część dni miała niższą wartość. Dla płynności netto bierzemy zmianę r/r i odwracamy (spadek płynności = wyższe ryzyko). Dla S&amp;P 500 bierzemy odległość od 200W SMA i też odwracamy (akcje nisko = risk-off). Wynik to średnia. Dane z FRED bez klucza.') +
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
  return `<div data-cw>${b}</div><div data-feat='capit'></div><div data-cw2>${t}</div>`;
}

function watchCards(): [string, string] {
  const i = watchInput();
  return [watchCard('Obserwacja dna', bottomWatch(i), 'Warunki z procedury, którą Cowen opisał w memo z 2026 r. Im więcej spełnionych, tym bliżej strefy akumulacji. Potwierdzenie przychodzi po fakcie: samo odzyskanie 200W SMA w 2022 r. było fałszywym sygnałem.'),
    watchCard('Obserwacja szczytu', topWatch(i), 'Szczyty kolejnych cykli były niższe w MVRV Z i ryzyku (malejące zwroty), więc nie czekaj, aż wszystko zaświeci się na czerwono. Sprzedawaj w krokach.')];
}

const CYCLE_COLORS = ['#7f8ca1', '#a78bfa', '#38bdf8', '#f59e0b'];

function drawdownHtml(): string {
  return `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Obsunięcie od szczytu cyklu</h2><span class="chip">pinch-zoom</span></div>
    <div data-dd-ch style="padding:0 4px"></div><div class="sm" data-dd-ro style="padding:4px 12px"></div>
    <p class="sm" style="padding:0 12px">Oś pozioma: dni od szczytu cyklu (zamknięcie dnia). Pionowa: % od szczytu. ${ddNote()}</p></div>`;
}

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
    <p class="sm">Rok wyborów połówkowych w USA. Średnia tylko z lat zakończonych. Mała próba (3–4 lata), więc to tło, nie reguła.</p></div>`;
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
  live(el, () => { el.innerHTML = compassHtml(); });
}

export function mountWatch(el: HTMLElement): void {
  live(el, () => {
    // Listy odświeżamy w miejscu, żeby zagnieżdżone „Kapitulacje i dryf” nie traciły stanu.
    const cw = el.querySelector<HTMLElement>('[data-cw]'), cw2 = el.querySelector<HTMLElement>('[data-cw2]');
    if (cw && cw2) { const [b, t] = watchCards(); cw.innerHTML = b; cw2.innerHTML = t; return; }
    el.innerHTML = watchHtml();
    window.__CM_FEAT__?.(el);
  });
}

export function mountMidtermMonths(el: HTMLElement): void {
  live(el, () => { el.innerHTML = midtermMonthsHtml(); });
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
