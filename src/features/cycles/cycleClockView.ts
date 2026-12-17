import { getData } from '../../core/store';
import { cycleClock } from '../../math/cycleClock';
import { fx, live, sgn } from '../ui';

/** Zegar cyklu: dni od szczytu i od halvingu na tle okien, w których wypadały poprzednie dołki. */
export function mountCycleClock(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Zegar cyklu</h2><span class="chip" data-cc-st>…</span></div><div data-cc-b></div>
  <details style="margin-top:6px"><summary class="sm">Skąd to</summary><p class="sm">Pomysł z memo Benjamina Cowena „Bitcoin and the Cycle Clock” (10.2026): w ostatnich cyklach dołek bessy wypadał ok. rok po szczycie, a liczenie dni od szczytu i od halvingu pokazuje, czy jesteśmy w typowym oknie dołka. Szczyty i dołki wyznaczamy z dziennych zamknięć. Okno to zakres z zakończonych cykli. To kalendarz historii, nie sygnał kupna.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const b = el.querySelector<HTMLElement>('[data-cc-b]')!;
    if (D.closes.length < 1000) { b.innerHTML = '<p class="sm">Czekam na pełną historię BTC…</p>'; return; }
    const c = cycleClock(D.closes);
    el.querySelector<HTMLElement>('[data-cc-st]')!.textContent = c.state;
    const bar = (v: number | null, w: [number, number] | null, max: number, label: string): string => {
      if (v == null || !w) return `<p class="sm">${label}: brak danych</p>`;
      const pos = Math.min(100, (v / max) * 100);
      return `<div style="margin:8px 0"><div class="row sm"><span>${label}</span><b>${v} dni</b></div>
      <div style="position:relative;height:12px;background:var(--d);border-radius:6px;margin-top:4px">
      <div style="position:absolute;top:0;bottom:0;left:${(w[0] / max) * 100}%;width:${((w[1] - w[0]) / max) * 100}%;background:rgba(34,197,94,.45);border-radius:6px"></div>
      <div style="position:absolute;top:-3px;bottom:-3px;left:${pos}%;width:3px;background:var(--p,#f59e0b);border-radius:2px"></div></div>
      <div class="sm">okno dołków w poprzednich cyklach: dzień ${w[0]}–${w[1]}</div></div>`;
    };
    b.innerHTML = bar(c.daysSinceTop, c.window, 800, 'Od szczytu cyklu') + bar(c.daysSinceHalving, c.halvingWindow, 1460, 'Od halvingu') +
      `<div class="sm" style="margin-top:4px">Obsunięcie od szczytu teraz: <b>${c.drawdownNow == null ? '—' : sgn(c.drawdownNow, 0, '%')}</b></div>
      <div style="display:grid;grid-template-columns:repeat(${Math.max(1, c.past.length)},1fr);gap:6px;margin-top:8px">${c.past.map((p) => `<div style="border:1px solid var(--b);border-radius:10px;padding:6px 8px"><span class="sm">cykl ${p.label}</span><br><b style="font-size:13px">${p.topToBottom} dni</b><br><span class="sm">${fx(p.drawdown, 0)}% · ${p.halvingToBottom} dni od halvingu</span></div>`).join('')}</div>`;
  };
  live(el, draw);
}
