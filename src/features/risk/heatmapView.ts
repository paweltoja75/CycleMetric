import { getData } from '../../core/store';
import { monthGrid, retColor, riskColor } from '../../math/heatmap';
import { activeRisk } from '../../core/riskSelect';
import type { Point } from '../../math/stats';
import { fx, live } from '../ui';

/**
 * Mapa cieplna rok × miesiąc: średnie ryzyko z wybranego modelu albo zwrot BTC w miesiącu.
 * Pozwala jednym rzutem oka zobaczyć, kiedy rynek był tani i drogi, i jak wyglądały poprzednie cykle.
 */
const MON = ['S', 'L', 'M', 'K', 'M', 'C', 'L', 'S', 'W', 'P', 'L', 'G'];
let mode: 'avg' | 'ret' = 'avg';

export function mountRiskHeatmap(el: HTMLElement): void {
  let cacheLen = -1;
  let cache: Point[] = [];
  const draw = (): void => {
    const D = getData();
    if (!D.weekly.length) {
      el.innerHTML = '';
      return;
    }
    let series: Point[];
    if (mode === 'avg') {
      if (D.weekly.length !== cacheLen) {
        cacheLen = D.weekly.length;
        cache = activeRisk(D.daily, D.weekly, D.price)?.series ?? [];
      }
      series = cache;
    } else series = D.closes;
    const grid = monthGrid(series, mode).slice(0, 14);
    const cell = (v: number | null): string =>
      v == null
        ? `<span style="background:var(--d);opacity:.35"></span>`
        : `<span style="background:${mode === 'avg' ? riskColor(v) : retColor(v)}">${mode === 'avg' ? fx(v, 2).replace(/^0/, '') : Math.round(v)}</span>`;
    el.innerHTML = `<div class="card"><div class="row"><h2>Mapa cieplna</h2>
      <span><button class="chip ${mode === 'avg' ? 'ok' : ''}" data-hm="avg">Ryzyko</button> <button class="chip ${mode === 'ret' ? 'ok' : ''}" data-hm="ret">Zwrot %</button></span></div>
      <div class="hm" id="jv-heatmap"><b></b>${MON.map((m) => `<b>${m}</b>`).join('')}
      ${grid.map((r) => `<b>${String(r.year).slice(2)}</b>${r.cells.map(cell).join('')}`).join('')}</div>
      <p class="sm">${mode === 'avg' ? 'Średnie ryzyko (model z Ustawień) w miesiącu: zielone = tanio względem trendu, czerwone = drogo. Szczyty cykli to czerwone pasy, dna to zielone.' : 'Zmiana ceny BTC od końca poprzedniego miesiąca do końca miesiąca, w procentach.'} Wiersze to lata (ostatnie 14).</p></div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-hm]').forEach((b) =>
      b.addEventListener('click', () => {
        mode = b.dataset.hm as 'avg' | 'ret';
        draw();
      }),
    );
  };
  live(el, draw);
}
