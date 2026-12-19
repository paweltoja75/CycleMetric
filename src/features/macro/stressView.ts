import { getData } from '../../core/store';
import { stressRows } from '../../math/macroStress';
import { dateStr, esc, fredWait, fx, live } from '../ui';
import { riskColor } from '../risk/riskChartView';

/** Panel stresu finansowego i ryzyka recesji: 10 serii FRED, każda z oceną 0–1 względem własnej historii. */
export function mountStress(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Stres finansowy i recesja</h2><span class="chip" data-st-v>…</span></div>
  <div style="margin:6px 0;height:10px;border-radius:5px;background:var(--d);position:relative"><div data-st-bar style="height:10px;border-radius:5px"></div></div>
  <div data-st-list></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Każdy wiersz pokazuje ostatni odczyt i ocenę 0–1: jak wysoko jest dziś ta wartość na tle całej jej historii (dla krzywej i nastrojów odwrotnie, bo kłopot to niska wartość). Zielony to spokój, czerwony to napięcie. Podobny zestaw śledzi Cowen w memo makro i ITC w „Macro Recession Risk Dashboard”: najpierw pękają najsłabsze firmy (spread CCC), potem rynek pracy (Sahm, zasiłki). Dane: FRED, bez klucza.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const { rows, total } = stressRows((id) => D.macro?.[id]?.pts);
    el.querySelector<HTMLElement>('[data-st-v]')!.textContent = total == null ? '—' : `łącznie ${fx(total, 2)}`;
    const bar = el.querySelector<HTMLElement>('[data-st-bar]')!;
    bar.style.width = `${(total ?? 0) * 100}%`;
    bar.style.background = riskColor(total ?? 0);
    el.querySelector<HTMLElement>('[data-st-list]')!.innerHTML = rows.every((r) => r.value == null) ? fredWait('stres, spready, recesja') : rows.map((r) => `<div style="padding:6px 0;border-top:1px solid var(--d)"><div class="row"><span>${esc(r.d.name)}</span><span><b>${r.value == null ? '—' : fx(r.value, r.d.dec) + (r.d.unit ? ' ' + r.d.unit : '')}</b></span></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin:4px 0"><div style="height:6px;width:${(r.score ?? 0) * 100}%;background:${riskColor(r.score ?? 0)};border-radius:3px"></div></div>
      <div class="sm">${esc(r.d.note)}${r.at ? ' · ' + dateStr(r.at) : ''}${r.score == null ? ' · brak danych' : ' · ocena ' + fx(r.score, 2)}</div></div>`).join('');
  };
  live(el, draw);
}
