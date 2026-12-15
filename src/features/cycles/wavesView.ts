import { WAVES, average, convergences, countIn, waveValue, yearNow, type Wave } from '../../math/cycleWaves';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { esc } from '../ui';

const OFF_KEY = 'cm_waves_off';
let off: string[] = (() => { try { return JSON.parse(localStorage.getItem(OFF_KEY) || '[]') as string[]; } catch { return []; } })();

const pct = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100)) + '%';

function active(): Wave[] {
  return WAVES.filter((w) => !off.includes(w.name));
}

function lines(): LineSeries[] {
  const ws = active();
  const out: LineSeries[] = ws.map((w) => {
    const pts: Array<[number, number]> = [];
    for (let t = 1800; t <= 2100; t += 0.25) pts.push([t, waveValue(w.turns, t)]);
    return { name: w.name, color: w.color, axis: 'R', pts, width: 1.2, fmt: pct };
  });
  const avg: Array<[number, number]> = [];
  for (let t = 1800; t <= 2100; t += 0.25) avg.push([t, average(ws, t)]);
  out.push({ name: 'Średnia', color: '#f8fafc', axis: 'R', pts: avg, width: 3, fmt: pct });
  return out;
}

export function mountWaves(el: HTMLElement): void {
  const now = yearNow();
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Fale cykli: hossy i bessy</h2><span class="chip wa">model</span></div>
  <p class="sm" style="padding:0 12px">Szczyt fali to hossa, dołek to bessa. Gruba biała linia to średnia włączonych cykli: gdzie kilka fal idzie razem w górę lub w dół, cykle się nakładają.</p>
  <div data-wv-ch style="padding:0 4px"></div><div class="sm" data-wv-ro style="padding:4px 12px"></div>
  <div style="padding:0 12px"><div class="eb" style="margin-top:8px">Cykle (dotknij, żeby wyłączyć)</div><div class="pills" data-wv-ch2 style="flex-wrap:wrap"></div>
  <div data-wv-cv></div>
  <p class="sm">Model ilustracyjny przeniesiony z Twojej symulacji „Fale cykli”. Fazy zakotwiczone w datach z literatury, ale cykle są nieregularne i kwestionowane. Nie służą do prognoz. Dwa palce: powiększenie (np. same lata 2020–2035), podwójne dotknięcie: cały zakres.</p></div></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-wv-ch]')!, lines(), {
    height: 280, xMode: 'number', xLabel: (x) => String(Math.round(x)), fixedR: [-1.15, 1.15], fmtR: pct,
    hlinesR: [{ y: 0 }], vlines: [{ x: now, label: 'dziś', color: '#facc15' }], view: [1990, 2060], readoutAt: now, readout: el.querySelector<HTMLElement>('[data-wv-ro]'),
  });
  const chips = el.querySelector<HTMLElement>('[data-wv-ch2]')!;
  const cv = el.querySelector<HTMLElement>('[data-wv-cv]')!;
  const drawSide = () => {
    chips.innerHTML = WAVES.map((w, i) => `<button data-wv="${i}" class="${off.includes(w.name) ? '' : 'on'}" style="display:flex;align-items:center;gap:6px"><i style="width:14px;height:4px;border-radius:2px;background:${w.color};display:inline-block"></i>${esc(w.name)} <small>${esc(w.period)}</small></button>`).join('');
    const ws = active();
    const c = convergences(ws, now);
    const a = average(ws, now);
    const row = (e: [number, number], sg: 1 | -1) => `<div class="row sm" style="min-height:32px"><b>${Math.round(e[0])}</b><span>${pct(e[1])} · ${countIn(ws, e[0], sg)} cykli</span></div>`;
    cv.innerHTML = `<div class="row" style="margin-top:8px"><span>Teraz (${Math.floor(now)})</span><b>${pct(a)} · w hossie ${countIn(ws, now, 1)}, w bessie ${countIn(ws, now, -1)} z ${ws.length}</b></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px"><div><div class="eb" style="color:var(--er)">Najbliższe bessy</div>${c.lows.map((e) => row(e, -1)).join('')}</div><div><div class="eb" style="color:var(--ok)">Najbliższe hossy</div>${c.highs.map((e) => row(e, 1)).join('')}</div></div>`;
    chips.querySelectorAll<HTMLElement>('[data-wv]').forEach((b) => (b.onclick = () => {
      const n = WAVES[+b.dataset.wv!].name;
      off = off.includes(n) ? off.filter((x) => x !== n) : [...off, n];
      localStorage.setItem(OFF_KEY, JSON.stringify(off));
      chart.setSeries(lines());
      drawSide();
    }));
  };
  drawSide();
}
