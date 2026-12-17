import { getData } from '../../core/store';
import { activeRisk } from '../../core/riskSelect';
import { forwardReturnByBand, timeInBands } from '../../math/cycleClock';
import { fx, live, sgn } from '../ui';
import { riskColor } from './riskChartView';

/** Czas w pasmach ryzyka i historyczny zwrot po roku od zakupu w danym paśmie (jak „Time in Risk Bands” w ITC). */
export function mountRiskBands(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Czas w pasmach ryzyka</h2><span class="chip" data-rb-h>od 2012</span></div>
  <div class="pills" style="padding:6px 0" data-rb-p><button data-rbd="365" class="on">zwrot po 1 roku</button><button data-rbd="730">po 2 latach</button><button data-rbd="1461">po 4 latach</button></div>
  <div data-rb-list></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Dla każdego pasma ryzyka widać, jaki procent dni BTC w nim spędził i jaki był środkowy (mediana) zwrot, gdy kupowało się w tym paśmie i trzymało przez wybrany czas. „Na plusie” to odsetek takich zakupów, które po tym czasie dawały zysk. Ostatnie miesiące nie mają jeszcze pełnego okresu, więc się nie liczą. Historia nie gwarantuje przyszłości.</p></details></div>`;
  let days = 365;
  const draw = (): void => {
    const D = getData();
    const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
    const list = el.querySelector<HTMLElement>('[data-rb-list]')!;
    if (!ar) { list.innerHTML = '<p class="sm">Czekam na pełną historię BTC…</p>'; return; }
    const from = Date.UTC(2012, 0, 1);
    const tib = timeInBands(ar.series, from);
    const fr = forwardReturnByBand(ar.series.filter(([t]) => t >= from), D.closes, days);
    const cur = Math.min(9, Math.floor(ar.last * 10));
    const mx = Math.max(...tib, 1);
    list.innerHTML = tib.map((p, i) => {
      const r = fr[i];
      return `<div style="padding:6px 0;border-top:1px solid var(--d);${i === cur ? 'background:rgba(255,255,255,.04)' : ''}"><div class="row"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${riskColor(i / 10 + 0.05)};margin-right:6px"></i>${fx(i / 10, 1)}–${fx((i + 1) / 10, 1)}${i === cur ? ' <b>· teraz</b>' : ''}</span><span class="sm">${fx(p, 1)}% dni</span></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin:4px 0"><div style="height:6px;width:${(p / mx) * 100}%;background:${riskColor(i / 10 + 0.05)};border-radius:3px"></div></div>
      <div class="sm">${r.median == null ? 'za mało danych' : `mediana zwrotu ${sgn(r.median, 0, '%')} · na plusie ${fx(r.up, 0)}% · ${r.n} dni`}</div></div>`;
    }).join('');
  };
  el.querySelectorAll<HTMLElement>('[data-rbd]').forEach((b) => (b.onclick = () => {
    days = +b.dataset.rbd!;
    el.querySelectorAll('[data-rbd]').forEach((x) => x.classList.toggle('on', x === b));
    draw();
  }));
  live(el, draw);
}
