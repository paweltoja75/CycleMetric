import { getData } from '../../core/store';
import { monthGrid, retColor, riskColor } from '../../math/heatmap';
import { activeRisk } from '../../core/riskSelect';
import type { Point } from '../../math/stats';
import { summerRows } from '../../math/signals0201';
import { fx, live } from '../ui';

/**
 * Mapa cieplna rok × miesiąc: średnie ryzyko z wybranego modelu albo zwrot BTC w miesiącu.
 * Pozwala jednym rzutem oka zobaczyć, kiedy rynek był tani i drogi, i jak wyglądały poprzednie cykle.
 */
const MON = ['S', 'L', 'M', 'K', 'M', 'C', 'L', 'S', 'W', 'P', 'L', 'G'];
let mode: 'avg' | 'ret' = 'avg';
let summerOpen = false;
/** Lato na tle reszty roku (sugestia #335.4). Obrót bez 2017 r. (zmiana giełdy w danych) i bez lat promocji „zero opłat”. */
function summerHtml(): string {
  const r = summerRows(getData().daily.map((k) => [k[0], k[4], k[5] * k[4]])).filter((x) => x.done);
  if (r.length < 4) return '';
  const calm = r.filter((x) => x.vol < x.volRest).length, ok = (y: number): boolean => y !== 2017 && y !== 2022 && y !== 2023, tr = r.filter((x) => ok(x.year)), low = tr.filter((x) => x.turn < 100).length;
  return `<details data-hm-s style="border-top:1px solid var(--d);padding:6px 0"${summerOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Czy latem jest spokojniej<br><span class="sm">mniejsze wahania w ${calm} z ${r.length} lat, mniejszy obrót w ${low} z ${tr.length}</span></span></summary>
    <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Rok</th><th style="text-align:right">Wahania latem</th><th style="text-align:right">Reszta roku</th><th style="text-align:right">Obrót latem</th></tr>${[...r].reverse().map((x) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 0">${x.year}</td><td style="text-align:right">${fx(x.vol, 0)}%</td><td style="text-align:right">${fx(x.volRest, 0)}%</td><td style="text-align:right">${ok(x.year) ? fx(x.turn, 0) + '%' : '—'}</td></tr>`).join('')}</table>
    <p class="sm">Lato to czerwiec, lipiec i sierpień. Wahania: roczna zmienność dziennych zmian ceny. Obrót: średni dzień latem, gdy średni dzień reszty roku to 100%. Przy małym obrocie nawet niewielkie zlecenia ruszają ceną, więc letnie wybicia łatwiej okazują się fałszywe.</p></details>`;
}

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
      <p class="sm">${mode === 'avg' ? 'Średnie ryzyko (model z Ustawień) w miesiącu: zielone = tanio względem trendu, czerwone = drogo. Szczyty cykli to czerwone pasy, dna to zielone.' : 'Zmiana ceny BTC od końca poprzedniego miesiąca do końca miesiąca, w procentach.'} Wiersze to lata (ostatnie 14).</p>${summerHtml()}</div>`;
    el.querySelector('[data-hm-s]')?.addEventListener('toggle', (e) => { summerOpen = (e.currentTarget as HTMLDetailsElement).open; });
    el.querySelectorAll<HTMLButtonElement>('[data-hm]').forEach((b) =>
      b.addEventListener('click', () => {
        mode = b.dataset.hm as 'avg' | 'ret';
        draw();
      }),
    );
  };
  live(el, draw);
}
