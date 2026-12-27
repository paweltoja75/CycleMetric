/**
 * Pulpit → karta „Agregat rynku”: jedna biała linia rynku światowego (Saz, 19.12.2026).
 * W dół ku czerwieni = bliżej kryzysu, w górę ku zieleni = dodruk i pompowanie. Liczona z Fedu,
 * ilości pieniądza, giełdy i jej wyceny, stresu finansowego, gospodarki i inflacji
 * (src/math/worldPulse.ts). Krypto nie wchodzi do linii; BTC można tylko porównać cienką linią.
 */
import { activeRisk } from '../../core/riskSelect';
import { getData } from '../../core/store';
import { pulseLesson, pulseTrend, pulseZone, sampleOn, timeGrid } from '../../math/marketAggregate';
import { valueAt, type Point } from '../../math/stats';
import { WORLD, worldHistory, worldNow, type WorldHistory, type WorldId } from '../../math/worldPulse';
import { globalNow } from '../compass/compassView';
import { esc, fx, live, navAttr } from '../ui';
import { addChart } from '../../ui/chart/jarvisCharts';

const DAY = 86_400_000;
const PER_KEY = 'cm_agg_per';
const BTC_KEY = 'cm_agg_btc';

const read = <T>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* brak miejsca */ } };

let memo: (WorldHistory & { key: string; btc: Point[] }) | null = null;

function dataKey(): string {
  const D = getData();
  const M = D.macro ?? {};
  return [Object.keys(M).length, M.WALCL?.fetchedAt, M.SP500?.fetchedAt, M.NFCI?.fetchedAt, D.daily.length, D.daily.at(-1)?.[0]].join('|');
}

/** Historia filarów i linii (ciężkie liczenie, pamiętane do zmiany danych). */
export function history(): WorldHistory & { btc: Point[] } {
  const key = dataKey();
  if (memo?.key === key) return memo;
  const D = getData();
  const grid = timeGrid(Date.UTC(2000, 0, 1), Date.now(), 7);
  let global: Point[] = [];
  try { global = globalNow(); } catch { /* brak EBC/BoJ */ }
  const h = worldHistory((id) => D.macro?.[id]?.pts, grid, global);
  // ryzyko ceny BTC tylko do porównania (nie wchodzi do linii)
  const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
  const btc = ar ? sampleOn(ar.series, grid, 10 * DAY) : [];
  memo = { ...h, key, btc };
  return memo;
}

/** Linia teraz: 0 kryzys – 1 dodruk i pompowanie (do Memo dnia). */
export function aggregateNowValue(): { total: number | null; n: number } {
  const h = history();
  const now = worldNow(h);
  const n = Object.values(now).filter((v) => v != null).length;
  return { total: h.line.length && n >= 3 ? h.line[h.line.length - 1][1] : null, n };
}

/** Linia 30 dni temu. */
export function aggregate30dAgo(): number | null {
  const h = memo?.line;
  const t30 = Date.now() - 30 * DAY;
  return h?.length && h[0][0] <= t30 ? valueAt(h, t30) : null;
}

/** Zdanie o BTC względem świata: rozjazd uczy najwięcej. */
export function btcVsWorld(world: number | null, btc: number | null): string {
  if (world == null || btc == null) return '';
  const d = btc - world;
  if (d <= -0.25) return `BTC jest dużo chłodniejszy niż świat (ryzyko ${fx(btc, 2)}). Gdy giełda jest napompowana, a krypto tanie, pieniądz często wychodzi najpierw z najbardziej płynnych i ryzykownych aktywów.`;
  if (d >= 0.25) return `BTC jest dużo goręcej niż świat (ryzyko ${fx(btc, 2)}). Krypto biegnie przed tłem, więc jest wrażliwe na każde zacieśnienie.`;
  return `BTC idzie w parze ze światem (ryzyko ${fx(btc, 2)}).`;
}

const PERIODS: Array<[string, number]> = [['1R', 365], ['4L', 1461], ['Max', 0]];
const W = 320, H = 132;

const dateTxt = (t: number): string => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });

/** Wiersz filaru na osi kryzys (0) – pompowanie (1). */
function rowHtml(id: WorldId, v: number | null | undefined, prev: number | null | undefined): string {
  const p = WORLD.find((x) => x.id === id)!;
  const d = v != null && prev != null ? v - prev : null;
  const arrow = d == null || Math.abs(d) < 0.05 ? '' : `<span class="sm ${d > 0 ? 'ok' : 'er'}">${d > 0 ? '▲' : '▼'} ${fx(Math.abs(d), 2)}</span>`;
  const z = v == null ? null : pulseZone(v);
  return `<button ${navAttr(p.nav)} style="display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;padding:7px 0">
    <div class="row"><span>${esc(p.name)} ${arrow}</span><b style="color:${z ? z.color : 'var(--t3)'}">${v == null ? '—' : `${esc(z!.name)} · ${fx(v, 2)}`}</b></div>
    <div class="sm">${v == null ? 'brak danych · ' : ''}${esc(p.note)}</div></button>`;
}

export function mountAggregate(el: HTMLElement): void {
  let per = read<number>(PER_KEY, 1461);
  let showBtc = read<boolean>(BTC_KEY, false);
  el.innerHTML = `<div class="row"><h2>Agregat rynku</h2><span class="chip" data-ag-chip>liczę…</span></div>
    <div data-ag-plot role="img" aria-label="Agregat rynku światowego" style="position:relative;margin-top:8px;height:${H}px;border-radius:10px;overflow:hidden;touch-action:pan-y">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="display:block;width:100%;height:${H}px;position:absolute;inset:0" aria-hidden="true">
        <defs><linearGradient id="agPulseBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#22c55e" stop-opacity=".32"/><stop offset=".45" stop-color="#22c55e" stop-opacity="0"/>
          <stop offset=".55" stop-color="#ef4444" stop-opacity="0"/><stop offset="1" stop-color="#ef4444" stop-opacity=".36"/></linearGradient></defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#agPulseBg)"/>
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="currentColor" stroke-opacity=".15" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
        <line data-ag-cur x1="0" x2="0" y1="0" y2="${H}" stroke="currentColor" stroke-opacity="0" vector-effect="non-scaling-stroke"/>
        <polyline data-ag-btc fill="none" stroke="#f59e0b" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" points=""/>
        <polyline data-ag-line fill="none" stroke="#f2f5fa" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" points=""/>
      </svg>
      <span class="sm" style="position:absolute;left:8px;top:5px;color:#22c55e">▲ dodruk, pompowanie</span>
      <span class="sm" style="position:absolute;left:8px;bottom:5px;color:#ef4444">▼ kryzys, niskie ceny</span>
      <span data-ag-dot style="position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:#f2f5fa;box-shadow:0 0 0 3px rgba(242,245,250,.25);display:none"></span>
    </div>
    <div class="row" style="margin-top:6px"><div class="pills" style="padding:0">${PERIODS.map(([l, d]) => `<button data-ag-per="${d}" class="${d === per ? 'on' : ''}">${l}</button>`).join('')}<button data-ag-btcb class="${showBtc ? 'on' : ''}" aria-pressed="${showBtc}" title="Porównaj z ryzykiem BTC">₿</button></div><span class="sm" data-ag-ro></span></div>
    <p data-ag-trend style="margin:8px 0 0"></p>
    <p class="sm" data-ag-lesson style="margin:4px 0 0"></p>
    <details class="rw"><summary><span class="sm">Z czego się składa ta linia</span></summary>
      <div class="sm" style="margin:2px 0 4px">Rynek światowy, bez krypto: sześć filarów z danych Fedu i FRED, każdy na tej samej osi: 0 kryzys, 1 dodruk i pompowanie. Każdy wskaźnik to jego miejsce w historii od 1990 r., a linia to średnia filarów (potrzeba co najmniej trzech). Strzałka: zmiana w 30 dni. Dotknij wiersza, żeby otworzyć kartę źródłową. Przycisk ₿ dokłada przerywaną linię ryzyka BTC do porównania. Historia jest uczciwa: każdy punkt liczy się tylko z danych znanych tamtego dnia. To kontekst, nie prognoza.</div>
      <div data-ag-rows></div></details>`;
  const plot = el.querySelector<HTMLElement>('[data-ag-plot]')!;
  addChart('jv-start-agg', plot, { view: () => {
    if (!shown.length) return null;
    const r = plot.getBoundingClientRect(), kx = r.width / W, ky = r.height / H;
    return { plot: [r.left, r.top + 8 * ky, r.left + (W - 8) * kx, r.bottom - 8 * ky], from: t0, to: t1, time: true, min: 0, max: 1, scale: 'linear' };
  } });
  const lineEl = el.querySelector<SVGPolylineElement>('[data-ag-line]')!;
  const btcEl = el.querySelector<SVGPolylineElement>('[data-ag-btc]')!;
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
    const bs = showBtc ? (memo?.btc ?? []).filter(([t]) => t >= t0 && t <= t1) : [];
    btcEl.setAttribute('points', bs.map(([t, v]) => `${xOf(t).toFixed(1)},${yOf(v).toFixed(1)}`).join(' '));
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
    // historia liczy się w tle, żeby Start pokazał się od razu
    window.setTimeout(() => {
      if (!el.isConnected) return;
      const h = history();
      const now = worldNow(h);
      const n = Object.values(now).filter((v) => v != null).length;
      const total = h.line.length && n >= 3 ? h.line[h.line.length - 1][1] : null;
      const t30 = Date.now() - 30 * DAY;
      const before: Partial<Record<WorldId, number | null>> = {};
      for (const w of WORLD) { const s = h.parts[w.id]; before[w.id] = s?.length && s[0][0] <= t30 ? valueAt(s, t30) : null; }
      const a30 = h.line.length && h.line[0][0] <= t30 ? valueAt(h.line, t30) : null;
      const tr = pulseTrend(total, a30);
      const z = total == null ? null : pulseZone(total);
      const chip = el.querySelector<HTMLElement>('[data-ag-chip]')!;
      chip.textContent = z ? `${z.name} · ${fx(total!, 2)}${tr === 'up' ? ' ▲' : tr === 'down' ? ' ▼' : ''}` : 'czekam na dane';
      chip.style.color = z ? z.color : '';
      // który filar najmocniej pchnął linię w 30 dni
      let up: (typeof WORLD)[number] | null = null, down: (typeof WORLD)[number] | null = null, du = 0.02, dd = -0.02;
      for (const w of WORLD) {
        const x = now[w.id], y = before[w.id];
        if (x == null || y == null) continue;
        if (x - y > du) { du = x - y; up = w; }
        if (x - y < dd) { dd = x - y; down = w; }
      }
      const dTxt = total != null && a30 != null ? ` (${total - a30 >= 0 ? '+' : '−'}${fx(Math.abs(total - a30), 2)})` : '';
      const head = tr === 'up' ? `Od 30 dni linia idzie w górę${dTxt}, dalej od kryzysu.`
        : tr === 'down' ? `Od 30 dni linia idzie w dół${dTxt}, bliżej kryzysu.`
          : tr === 'flat' ? `Od 30 dni linia stoi w miejscu${dTxt}.` : '';
      const why = [up ? `w górę pcha ${up.short}` : '', down ? `w dół ciągnie ${down.short}` : ''].filter(Boolean).join(', ');
      el.querySelector<HTMLElement>('[data-ag-trend]')!.textContent = `${head}${why ? ` Najmocniej ${why}.` : ''}`.trim();
      const btcNow = h.btc.length ? h.btc[h.btc.length - 1][1] : null;
      el.querySelector<HTMLElement>('[data-ag-lesson]')!.textContent = `${pulseLesson(total)} ${btcVsWorld(total, btcNow)}`.trim();
      el.querySelector<HTMLElement>('[data-ag-rows]')!.innerHTML = WORLD.map((w) => rowHtml(w.id, now[w.id], before[w.id])).join('');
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
  const bb = el.querySelector<HTMLButtonElement>('[data-ag-btcb]')!;
  bb.onclick = () => {
    showBtc = !showBtc;
    write(BTC_KEY, showBtc);
    bb.classList.toggle('on', showBtc);
    bb.setAttribute('aria-pressed', String(showBtc));
    drawLine();
  };
  live(el, draw);
}
