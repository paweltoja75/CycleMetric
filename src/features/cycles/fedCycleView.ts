import { getData } from '../../core/store';
import { fedTurns, trajAt, trajectory, type FedTurn } from '../../math/fedCycles';
import type { Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, fx, live, sgn } from '../ui';

/**
 * BTC od początku cyklu stóp Fed (sugestia z odcinka Cowena): trajektorie ceny znormalizowane
 * do dnia pierwszej podwyżki albo obniżki, nałożone na jeden wykres. Stopa: FRED DFEDTARU.
 */
let kind: 'cut' | 'hike' = 'cut';
const COLORS = ['#38bdf8', '#a78bfa', '#22c55e', '#f472b6', '#facc15', '#f59e0b'];

export function mountFedCycles(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>BTC od początku cyklu Fed</h2><span class="chip">overlay</span></div>
  <div class="pills" style="padding:0 12px">${(['cut', 'hike'] as const).map((k) => `<button data-fck="${k}" class="${k === kind ? 'on' : ''}">${k === 'cut' ? 'Pierwsza obniżka' : 'Pierwsza podwyżka'}</button>`).join('')}</div>
  <div data-fc-ch style="padding:0 4px"></div><div class="sm" data-fc-ro style="padding:4px 12px"></div><div data-fc-tab style="padding:0 12px"></div>
  <p class="sm" style="padding:0 12px">Cena BTC podzielona przez cenę z dnia pierwszego ruchu stopy (dzień 0, oś log). Początek cyklu to pierwsza zmiana stopy w przeciwną stronę niż poprzednia albo po co najmniej 9 miesiącach przerwy. Stopa Fed z FRED (od 2015). Mało cykli, więc to kontekst, nie reguła.</p></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-fc-ch]')!, [], {
    height: 240, xMode: 'number', xLabel: (x) => `${Math.round(x)} d`, logR: true, fmtR: (v) => '×' + fx(v, v < 2 ? 2 : 1), hlinesR: [{ y: 1 }], vlines: [{ x: 0, label: 'Fed' }], view: [-90, 540], readout: el.querySelector<HTMLElement>('[data-fc-ro]'),
  });
  const draw = (): void => {
    const D = getData();
    const rate = D.macro?.DFEDTARU?.pts ?? [];
    const turns: FedTurn[] = fedTurns(rate).filter((t) => t.kind === kind);
    const tab = el.querySelector<HTMLElement>('[data-fc-tab]')!;
    if (!turns.length || !D.closes.length) {
      tab.innerHTML = '<p class="sm">Czekam na dane FRED i ceny BTC.</p>';
      chart.setSeries([]);
      return;
    }
    const tr = turns.map((t) => ({ t, pts: trajectory(D.closes, t.t, 90, 540) as Point[] })).filter((x) => x.pts.length);
    chart.setSeries(tr.map((x, i): LineSeries => ({ name: dateUtc(x.t.t), color: COLORS[i % COLORS.length], width: i === tr.length - 1 ? 2.5 : 1.5, axis: 'R', pts: x.pts, fmt: (v) => '×' + fx(v, 2) })));
    const H = [30, 90, 180, 365];
    tab.innerHTML = `<div class="row sm" style="min-height:32px"><span style="flex:1.4">Start</span>${H.map((h) => `<span style="flex:1;text-align:right">${h} d</span>`).join('')}</div>` +
      tr.map((x) => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span style="flex:1.4">${dateUtc(x.t.t)}<br><span class="sm">${fx(x.t.from, 2)} → ${fx(x.t.to, 2)}%</span></span>${H.map((h) => { const v = trajAt(x.pts, h); return `<b style="flex:1;text-align:right">${v == null ? '—' : sgn((v - 1) * 100, 0, '%')}</b>`; }).join('')}</div>`).join('');
  };
  el.querySelectorAll<HTMLElement>('[data-fck]').forEach((b) => (b.onclick = () => {
    kind = b.dataset.fck as 'cut' | 'hike';
    el.querySelectorAll('[data-fck]').forEach((x) => x.classList.toggle('on', x === b));
    draw();
  }));
  live(el, draw);
}
