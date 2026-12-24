import { getData } from '../../core/store';
import { midtermAccumulator } from '../../math/riskTools';
import { decemberReturns } from '../../math/cycleMetrics';
import { christmasReturns, christmasSummary } from '../../math/christmasCompare';
import { fx, live, sgn, usd } from '../ui';

/**
 * „Akumulacja w IV kwartale roku midterm” i macierz stóp zwrotu w grudniu (horyzonty 1–4 lat).
 */
export function mountMidterm(el: HTMLElement): void {
  let mode = 'midterm';
  let months = [9, 10, 11];
  el.innerHTML = `<div class="card"><div class="row"><h2>Zakupy pod koniec roku midterm</h2><span class="chip">2014 · 2018 · 2022 · 2026</span></div>
  <div class="sm">Cowen: sprzedaż w grudniu roku midterm historycznie była złym pomysłem na dłuższą metę. Tu widać, co dawało kupowanie w tym czasie oraz macierz zwrotów z grudnia w horyzontach 1–4 lat.</div>
  <div class="pills" data-mt-p style="padding:6px 0"><button data-mtm="9,10,11" class="on">paź–gru</button><button data-mtm="11">tylko grudzień</button><button data-mt-mat>macierz 1–4 lat</button><button data-mt-xmas>Prezent BTC (25 XII)</button></div>
  <div data-mt-out></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Codziennie ta sama kwota w wybranym oknie roku midterm, macierz zakupów w grudniu lub świąteczny prezent BTC (25 XII) z horyzontem 1–4 lat. Średnia cena i zwroty po 1, 2, 3 i 4 latach pokazują, że pełen potencjał zysku ujawnia się po latach.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const out = el.querySelector<HTMLElement>('[data-mt-out]')!;
    const c = (v: number | null): string => (v == null ? '<span class="sm">—</span>' : `<span class="${v >= 0 ? 'ok' : 'er'}">${sgn(v, 0, '%')}</span>`);
    if (mode === 'matrix') {
      const rows = decemberReturns(D.closes);
      if (!rows.length) { out.innerHTML = '<p class="sm">Czekam na historię BTC…</p>'; return; }
      out.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left">Rok (XII)</th><th style="text-align:right">Śr. cena</th><th style="text-align:right">+1r</th><th style="text-align:right">+2l</th><th style="text-align:right">+3l</th><th style="text-align:right">+4l</th></tr></thead><tbody>
      ${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${r.year}</b></td><td style="text-align:right">${usd(r.avg)}</td><td style="text-align:right">${c(r.r1)}</td><td style="text-align:right">${c(r.r2)}</td><td style="text-align:right">${c(r.r3)}</td><td style="text-align:right">${c(r.r4)}</td></tr>`).join('')}
      </tbody></table>
      <p class="sm" style="margin-top:6px">Zwroty z zakupów w grudniu w horyzontach 1 do 4 lat (średnia cena grudnia do średniej ceny grudnia w kolejnych latach).</p>`;
      return;
    }
    if (mode === 'xmas') {
      const rows = christmasReturns(D.closes);
      if (!rows.length) { out.innerHTML = '<p class="sm">Czekam na historię BTC…</p>'; return; }
      const sum = christmasSummary(rows);
      out.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left">Prezent (25 XII)</th><th style="text-align:right">Cena</th><th style="text-align:right">+1r</th><th style="text-align:right">+2l</th><th style="text-align:right">+3l</th><th style="text-align:right">+4l</th><th style="text-align:right">dziś</th></tr></thead><tbody>
      ${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${r.year}</b></td><td style="text-align:right">${usd(r.price)}</td><td style="text-align:right">${c(r.ret1)}</td><td style="text-align:right">${c(r.ret2)}</td><td style="text-align:right">${c(r.ret3)}</td><td style="text-align:right">${c(r.ret4)}</td><td style="text-align:right">${c(r.now)}</td></tr>`).join('')}
      </tbody></table>
      <p class="sm" style="margin-top:6px">Prezent świąteczny (zakup 25 grudnia). Skuteczność zysku: po 1 roku ${fx(sum.winRate1, 0)}% (śr. ${sgn(sum.avgRet1, 0, '%')}), po 4 latach ${fx(sum.winRate4, 0)}% (śr. ${sgn(sum.avgRet4, 0, '%')}). Cowen: podarowany Bitcoin wymaga cierpliwości — pełen potencjał ujawnia się dopiero po 3–4 latach.</p>`;
      return;
    }
    const rows = midtermAccumulator(D.closes, months);
    if (!rows.length) { out.innerHTML = '<p class="sm">Czekam na historię BTC…</p>'; return; }
    out.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left">Rok</th><th style="text-align:right">Śr. cena</th><th style="text-align:right">po 1 r.</th><th style="text-align:right">po 2 l.</th><th style="text-align:right">szczyt</th><th style="text-align:right">najgłębiej</th></tr></thead><tbody>
    ${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${r.year}</b>${r.complete ? '' : ' <span class="sm">trwa</span>'}</td><td style="text-align:right">${usd(r.avg)}</td><td style="text-align:right">${c(r.r1)}</td><td style="text-align:right">${c(r.r2)}</td><td style="text-align:right">${c(r.peak)}</td><td style="text-align:right">${c(r.low)}</td></tr>`).join('')}
    </tbody></table>
    <p class="sm" style="margin-top:6px">Do dziś: ${rows.map((r) => `${r.year} ${sgn(r.now, 0, '%')}`).join(' · ')}. Dni zakupów w oknie: ${fx(rows[rows.length - 1].days, 0)} w ${rows[rows.length - 1].year}.</p>`;
  };
  el.querySelectorAll<HTMLButtonElement>('[data-mtm]').forEach((b) => (b.onclick = () => {
    mode = 'midterm';
    months = b.dataset.mtm!.split(',').map(Number);
    el.querySelectorAll('[data-mt-p button]').forEach((x) => x.classList.toggle('on', x === b));
    draw();
  }));
  const matBtn = el.querySelector<HTMLButtonElement>('[data-mt-mat]');
  if (matBtn) {
    matBtn.onclick = () => {
      mode = 'matrix';
      el.querySelectorAll('[data-mt-p button]').forEach((x) => x.classList.toggle('on', x === matBtn));
      draw();
    };
  }
  const xmasBtn = el.querySelector<HTMLButtonElement>('[data-mt-xmas]');
  if (xmasBtn) {
    xmasBtn.onclick = () => {
      mode = 'xmas';
      el.querySelectorAll('[data-mt-p button]').forEach((x) => x.classList.toggle('on', x === xmasBtn));
      draw();
    };
  }
  live(el, draw);
}
