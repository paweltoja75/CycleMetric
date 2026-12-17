import { getData } from '../../core/store';
import { midtermAccumulator } from '../../math/riskTools';
import { fx, live, sgn, usd } from '../ui';

/**
 * „Akumulacja w IV kwartale roku midterm” (sugestia z odcinka Cowena, zgłoszenie #9):
 * jak wypadały zakupy w październiku–grudniu (albo tylko w grudniu) lat wyborów środka kadencji w USA.
 */
export function mountMidterm(el: HTMLElement): void {
  let months = [9, 10, 11];
  el.innerHTML = `<div class="card"><div class="row"><h2>Zakupy pod koniec roku midterm</h2><span class="chip">2014 · 2018 · 2022 · 2026</span></div>
  <div class="sm">Cowen: sprzedaż w grudniu roku midterm historycznie była złym pomysłem na dłuższą metę. Tu widać, co dawało kupowanie w tym czasie.</div>
  <div class="pills" data-mt-p style="padding:6px 0"><button data-mtm="9,10,11" class="on">paź–gru</button><button data-mtm="11">tylko grudzień</button></div>
  <div data-mt-out></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Codziennie ta sama kwota w wybranym oknie roku midterm (lata 2014, 2018, 2022, 2026). Średnia cena to wynik takiego DCA. Zwroty liczymy od tej średniej: po roku i po dwóch latach od końca okna, do najwyższej ceny w ciągu 3 lat oraz do dziś. „Najgłębiej” to najniższa cena w roku po zakupach, czyli ile trzeba było wytrzymać. Tylko trzy pełne przykłady, więc to wskazówka, nie reguła.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const out = el.querySelector<HTMLElement>('[data-mt-out]')!;
    const rows = midtermAccumulator(D.closes, months);
    if (!rows.length) { out.innerHTML = '<p class="sm">Czekam na historię BTC…</p>'; return; }
    const c = (v: number | null): string => (v == null ? '<span class="sm">—</span>' : `<span class="${v >= 0 ? 'ok' : 'er'}">${sgn(v, 0, '%')}</span>`);
    out.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left">Rok</th><th style="text-align:right">Śr. cena</th><th style="text-align:right">po 1 r.</th><th style="text-align:right">po 2 l.</th><th style="text-align:right">szczyt</th><th style="text-align:right">najgłębiej</th></tr></thead><tbody>
    ${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${r.year}</b>${r.complete ? '' : ' <span class="sm">trwa</span>'}</td><td style="text-align:right">${usd(r.avg)}</td><td style="text-align:right">${c(r.r1)}</td><td style="text-align:right">${c(r.r2)}</td><td style="text-align:right">${c(r.peak)}</td><td style="text-align:right">${c(r.low)}</td></tr>`).join('')}
    </tbody></table>
    <p class="sm" style="margin-top:6px">Do dziś: ${rows.map((r) => `${r.year} ${sgn(r.now, 0, '%')}`).join(' · ')}. Dni zakupów w oknie: ${fx(rows[rows.length - 1].days, 0)} w ${rows[rows.length - 1].year}.</p>`;
  };
  el.querySelectorAll<HTMLButtonElement>('[data-mtm]').forEach((b) => (b.onclick = () => {
    months = b.dataset.mtm!.split(',').map(Number);
    el.querySelectorAll('[data-mtm]').forEach((x) => x.classList.toggle('on', x === b));
    draw();
  }));
  live(el, draw);
}
