/**
 * Pulpit → karta „Agregat rynku”: jedna biała linia (Saz, 19.12.2026, zamiast osobnego widoku
 * do przeklikiwania). Linia idzie w dół ku czerwieni, gdy zbliżamy się do kryzysu i niskich cen,
 * a w górę ku zieleni, gdy rynek ciągnie dodruk i pompowanie. Liczby filarów pochodzą z tych
 * samych funkcji co karty źródłowe (Kompas, Ryzyko, Stres, Cykle), tu tylko je uśredniamy.
 */
import { chainRiskNow } from '../../core/chainRisk';
import { activeRisk } from '../../core/riskSelect';
import { getData } from '../../core/store';
import { liquidityRisk } from '../../math/compass';
import { derived, STRESS, stressRows } from '../../math/macroStress';
import {
  cycleRiskAt, cycleRiskSeries, expandingPercentile, meanOn, moodSeries, PILLARS, PULSE_FLIP, pulseLesson,
  pulseMovers, pulseNow, pulseParts, pulseSeries, pulseTrend, pulseZone, pillarShort, sampleOn, timeGrid,
  type PillarId, type PillarNow, type PillarSeries,
} from '../../math/marketAggregate';
import { valueAt, type Point } from '../../math/stats';
import { liqInput } from '../compass/compassView';
import { summaryNow } from '../risk/summaryNow';
import { socialSeries } from '../sentiment/crowdSignals';
import { loadFng } from '../sentiment/fngView';
import { esc, fx, live, navAttr } from '../ui';

const DAY = 86_400_000;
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

/** Linia agregatu teraz: 0 kryzys – 1 pompowanie (do Memo dnia i innych kart). */
export function aggregateNowValue(): { total: number | null; n: number; now: PillarNow } {
  const now = pillarsNow();
  return { ...pulseNow(now), now };
}

/** Linia agregatu 30 dni temu (z historii, jeśli już policzona). */
export function aggregate30dAgo(): number | null {
  const h = memo?.line;
  const t30 = Date.now() - 30 * DAY;
  return h?.length && h[0][0] <= t30 ? valueAt(h, t30) : null;
}

let memo: { key: string; parts: PillarSeries; line: Point[] } | null = null;

function dataKey(): string {
  const D = getData();
  return [D.daily.length, D.daily.at(-1)?.[0], Object.keys(D.macro ?? {}).length, D.macro?.WALCL?.fetchedAt, D.onchain?.fetchedAt, fngPts.length, socialSeries().s.length].join('|');
}

/** Historia filarów (w skali ryzyka) i linii agregatu na siatce tygodniowej (ciężkie liczenie, pamiętane do zmiany danych). */
export function history(): { parts: PillarSeries; line: Point[] } {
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
  const line = pulseSeries(parts, grid);
  const an = pulseNow(cur).total;
  if (an != null && line.length && now - line[line.length - 1][0] < DAY) line[line.length - 1] = [line[line.length - 1][0], an];
  memo = { key, parts, line };
  return memo;
}

const PERIODS: Array<[string, number]> = [['1R', 365], ['4L', 1461], ['Max', 0]];
const W = 320, H = 132;

const dateTxt = (t: number): string => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });

/** Wiersz filaru na osi kryzys (0) – pompowanie (1). */
function rowHtml(id: PillarId, v: number | null | undefined, prev: number | null | undefined): string {
  const p = PILLARS.find((x) => x.id === id)!;
  const d = v != null && prev != null ? v - prev : null;
  const arrow = d == null || Math.abs(d) < 0.05 ? '' : `<span class="sm ${d > 0 ? 'ok' : 'er'}">${d > 0 ? '▲' : '▼'} ${fx(Math.abs(d), 2)}</span>`;
  const z = v == null ? null : pulseZone(v);
  const inv = PULSE_FLIP.has(id) ? ' Liczone odwrotnie: ciasno i nerwowo = bliżej kryzysu.' : '';
  return `<button ${navAttr(NAV[id])} style="display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;padding:7px 0">
    <div class="row"><span>${esc(pillarShort(p))} ${arrow}</span><b style="color:${z ? z.color : 'var(--t3)'}">${v == null ? '—' : `${esc(z!.name)} · ${fx(v, 2)}`}</b></div>
    <div class="sm">${v == null ? 'brak danych · ' : ''}${esc(p.note)}${inv}</div></button>`;
}

export function mountAggregate(el: HTMLElement): void {
  let per = read<number>(PER_KEY, 1461);
  el.innerHTML = `<div class="row"><h2>Agregat rynku</h2><span class="chip" data-ag-chip>liczę…</span></div>
    <div data-ag-plot style="position:relative;margin-top:8px;height:${H}px;border-radius:10px;overflow:hidden;touch-action:pan-y">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="display:block;width:100%;height:${H}px;position:absolute;inset:0" aria-hidden="true">
        <defs><linearGradient id="agPulseBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#22c55e" stop-opacity=".32"/><stop offset=".45" stop-color="#22c55e" stop-opacity="0"/>
          <stop offset=".55" stop-color="#ef4444" stop-opacity="0"/><stop offset="1" stop-color="#ef4444" stop-opacity=".36"/></linearGradient></defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#agPulseBg)"/>
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="currentColor" stroke-opacity=".15" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
        <line data-ag-cur x1="0" x2="0" y1="0" y2="${H}" stroke="currentColor" stroke-opacity="0" vector-effect="non-scaling-stroke"/>
        <polyline data-ag-line fill="none" stroke="#f2f5fa" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" points=""/>
      </svg>
      <span class="sm" style="position:absolute;left:8px;top:5px;color:#22c55e">▲ dodruk, pompowanie</span>
      <span class="sm" style="position:absolute;left:8px;bottom:5px;color:#ef4444">▼ kryzys, niskie ceny</span>
      <span data-ag-dot style="position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:#f2f5fa;box-shadow:0 0 0 3px rgba(242,245,250,.25);display:none"></span>
    </div>
    <div class="row" style="margin-top:6px"><div class="pills" style="padding:0">${PERIODS.map(([l, d]) => `<button data-ag-per="${d}" class="${d === per ? 'on' : ''}">${l}</button>`).join('')}</div><span class="sm" data-ag-ro></span></div>
    <p data-ag-trend style="margin:8px 0 0"></p>
    <p class="sm" data-ag-lesson style="margin:4px 0 0"></p>
    <details class="rw"><summary><span class="sm">Z czego się składa ta linia</span></summary>
      <div class="sm" style="margin:2px 0 4px">Sześć filarów z kart aplikacji, każdy na tej samej osi: 0 kryzys, 1 pompowanie. Linia to ich zwykła średnia (potrzeba co najmniej trzech). Strzałka: zmiana w 30 dni. Dotknij wiersza, żeby otworzyć kartę źródłową. Historia jest uczciwa: każdy punkt liczy się tylko z danych znanych tamtego dnia. To kontekst, nie prognoza ceny.</div>
      <div data-ag-rows></div></details>`;
  const plot = el.querySelector<HTMLElement>('[data-ag-plot]')!;
  const lineEl = el.querySelector<SVGPolylineElement>('[data-ag-line]')!;
  const curEl = el.querySelector<SVGLineElement>('[data-ag-cur]')!;
  const dot = el.querySelector<HTMLElement>('[data-ag-dot]')!;
  const ro = el.querySelector<HTMLElement>('[data-ag-ro]')!;
  let shown: Point[] = [];
  let t0 = 0, t1 = 1;
  const xOf = (t: number): number => ((t - t0) / (t1 - t0 || 1)) * (W - 8);
  const yOf = (v: number): number => (1 - Math.max(0, Math.min(1, v))) * (H - 16) + 8;
  const drawLine = (): void => {
    const h = memo?.line ?? [];
    const end = Date.now();
    const from = per === 0 ? (h[0]?.[0] ?? end) : end - per * DAY;
    shown = h.filter(([t]) => t >= from);
    if (shown.length < 2) { lineEl.setAttribute('points', ''); dot.style.display = 'none'; return; }
    t0 = shown[0][0]; t1 = shown[shown.length - 1][0];
    lineEl.setAttribute('points', shown.map(([t, v]) => `${xOf(t).toFixed(1)},${yOf(v).toFixed(1)}`).join(' '));
    const [lt, lv] = shown[shown.length - 1];
    dot.style.display = '';
    dot.style.left = `${(xOf(lt) / W) * 100}%`;
    dot.style.top = `${yOf(lv)}px`;
  };
  // dotknięcie wykresu pokazuje datę i poziom linii w tym miejscu
  const pick = (e: PointerEvent): void => {
    if (shown.length < 2) return;
    const r = plot.getBoundingClientRect();
    const t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
    const v = valueAt(shown, t);
    if (v == null) return;
    curEl.setAttribute('x1', String(xOf(t))); curEl.setAttribute('x2', String(xOf(t)));
    curEl.setAttribute('stroke-opacity', '.35');
    ro.textContent = `${dateTxt(t)}: ${pulseZone(v).name.toLowerCase()} ${fx(v, 2)}`;
  };
  plot.addEventListener('pointerdown', pick);
  plot.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') pick(e); });
  plot.addEventListener('pointerleave', () => { curEl.setAttribute('stroke-opacity', '0'); ro.textContent = ''; });
  const draw = (): void => {
    const now = pillarsNow();
    const cur = pulseNow(now);
    // historia liczy się w tle, żeby Start pokazał się od razu
    window.setTimeout(() => {
      if (!el.isConnected) return;
      const h = history();
      const t30 = Date.now() - 30 * DAY;
      const before: PillarNow = {};
      for (const p of PILLARS) { const s = h.parts[p.id]; before[p.id] = s?.length && s[0][0] <= t30 ? valueAt(s, t30) : null; }
      const a30 = h.line.length && h.line[0][0] <= t30 ? valueAt(h.line, t30) : null;
      const tr = pulseTrend(cur.total, a30);
      const z = cur.total == null ? null : pulseZone(cur.total);
      const chip = el.querySelector<HTMLElement>('[data-ag-chip]')!;
      chip.textContent = z ? `${z.name} · ${fx(cur.total!, 2)}${tr === 'up' ? ' ▲' : tr === 'down' ? ' ▼' : ''}` : 'czekam na dane';
      chip.style.color = z ? z.color : '';
      const mv = pulseMovers(now, before);
      const dTxt = cur.total != null && a30 != null ? ` (${cur.total - a30 >= 0 ? '+' : '−'}${fx(Math.abs(cur.total - a30), 2)})` : '';
      const head = tr === 'up' ? `Od 30 dni linia idzie w górę${dTxt}, dalej od kryzysu.`
        : tr === 'down' ? `Od 30 dni linia idzie w dół${dTxt}, bliżej kryzysu.`
          : tr === 'flat' ? `Od 30 dni linia stoi w miejscu${dTxt}.` : '';
      const why = [mv.up ? `w górę pcha ${pillarShort(mv.up).toLowerCase()}` : '', mv.down ? `w dół ciągnie ${pillarShort(mv.down).toLowerCase()}` : ''].filter(Boolean).join(', ');
      el.querySelector<HTMLElement>('[data-ag-trend]')!.textContent = `${head}${why ? ` Najmocniej ${why}.` : ''}`.trim();
      el.querySelector<HTMLElement>('[data-ag-lesson]')!.textContent = pulseLesson(cur.total);
      const pp = pulseParts(now), pb = pulseParts(before);
      el.querySelector<HTMLElement>('[data-ag-rows]')!.innerHTML = PILLARS.map((p) => rowHtml(p.id, pp[p.id], pb[p.id])).join('');
      drawLine();
    }, 0);
  };
  el.querySelectorAll<HTMLButtonElement>('[data-ag-per]').forEach((b) => {
    b.onclick = () => {
      per = Number(b.dataset.agPer);
      write(PER_KEY, per);
      el.querySelectorAll('[data-ag-per]').forEach((x) => x.classList.toggle('on', x === b));
      drawLine();
    };
  });
  if (!fngAsked) {
    fngAsked = true;
    loadFng().then((r) => { fngPts = r.pts; el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined);
  }
  live(el, draw);
}
