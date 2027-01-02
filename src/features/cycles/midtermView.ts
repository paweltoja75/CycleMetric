import { getData } from '../../core/store';
import { basisXmasHtml } from '../risk/etfExtra';
import { loadBasis } from '../../core/cmeBasis';
import { taxPressure } from '../../math/signals0201';
import { median } from '../../math/signals2612';
import { midtermAccumulator } from '../../math/riskTools';
import { decemberReturns } from '../../math/cycleMetrics';
import { MIDTERM_BOTTOM_WINDOW, isInMidtermBottomWindow } from '../../math/christmasWindow';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { bindXmasPills, bottomHtml, xmasNote, xmasPills, xmasWait, xmasWindow } from './midtermXmas';
import { fx, live, sgn, usd } from '../ui';

/**
 * „Akumulacja w IV kwartale roku midterm” i macierz stóp zwrotu w grudniu (horyzonty 1–4 lat).
 */
export function mountMidterm(el: HTMLElement): void {
  let mode = 'midterm';
  let months = [9, 10, 11];
  let xmasFilter: 'all' | 'midterm' = 'midterm';
  el.innerHTML = `<div class="card"><div class="row"><h2>Zakupy pod koniec roku midterm</h2><span class="chip">2014 · 2018 · 2022 · 2026</span></div>
  <div class="sm">Cowen: sprzedaż w grudniu roku midterm historycznie była złym pomysłem na dłuższą metę. Tu widać, co dawało kupowanie w tym czasie oraz macierz zwrotów z grudnia w horyzontach 1–4 lat.</div>
  <div class="pills" data-mt-p style="padding:6px 0"><button data-mtm="9,10,11" class="on">paź–gru</button><button data-mtm="11">tylko grudzień</button><button data-mt-mat>macierz 1–4 lat</button><button data-mt-xmas>Święta (-60/+180d)</button><button data-mt-tax>Podatki w grudniu</button></div>
  <div data-mt-out></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Codziennie ta sama kwota w wybranym oknie roku midterm lub macierz zakupów w grudniu z horyzontem 1–4 lat. Średnia cena w grudniu i zwroty po 1, 2, 3 i 4 latach pokazują, że pełen potencjał zysku ujawnia się po latach.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const out = el.querySelector<HTMLElement>('[data-mt-out]')!;
    const c = (v: number | null): string => (v == null ? '<span class="sm">—</span>' : `<span class="${v >= 0 ? 'ok' : 'er'}">${sgn(v, 0, '%')}</span>`);
    const mult = (v: number | null): string => (v == null ? '<span class="sm">—</span>' : `${fx(v, 2)}×`);
    if (mode === 'xmas') {
      const redraw = (): void => { if (el.isConnected && mode === 'xmas') draw(); };
      const win = xmasWindow(D.closes, redraw);
      if (!win.series.length) { out.innerHTML = `${xmasPills()}<p class="sm">${xmasWait()}</p>`; bindXmasPills(out, redraw); return; }
      const list = xmasFilter === 'midterm' ? win.series.filter((s) => s.isMidterm) : win.series;
      const getValAt = (pts: Array<[number, number]>, d: number) => pts.find(([day]) => day === d)?.[1] ?? null;
      const medPts = xmasFilter === 'midterm' ? win.denseMedianMidterm : win.denseMedianAll;
      const MIDTERM_COLORS: Record<number, string> = {
        2014: '#38bdf8',
        2018: '#a855f7',
        2022: '#f97316',
        2026: '#ec4899',
      };
      const chartSeries: LineSeries[] = list.map((s) => ({
        name: `${s.year}`,
        color: MIDTERM_COLORS[s.year] ?? (s.isMidterm ? '#38bdf8' : 'rgba(148, 163, 184, 0.4)'),
        width: s.isMidterm ? 1.8 : 1.2,
        pts: s.pts,
      }));
      const denseMed = xmasFilter === 'midterm' ? win.denseMedianMidterm : win.denseMedianAll;
      if (denseMed.length > 0) {
        chartSeries.push({
          name: xmasFilter === 'midterm' ? 'Mediana midterm' : 'Mediana',
          color: '#10b981',
          width: 2.6,
          pts: denseMed,
        });
      }
      out.innerHTML = `${xmasPills()}<div class="pills" style="padding:4px 0">
        <button data-xf="midterm" class="${xmasFilter === 'midterm' ? 'on' : ''}">Tylko lata midterm</button>
        <button data-xf="all" class="${xmasFilter === 'all' ? 'on' : ''}">Wszystkie lata</button>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin:6px 0 2px">
        <span class="chip" style="background:rgba(16,185,129,0.15);color:var(--ok,#10b981);border:1px solid rgba(16,185,129,0.35);font-size:11px">Okno Dna Cyklu 4-letniego (21 lis - 14 sty)</span>
        <span class="sm">baza: 25 XII = 1,00×</span>
      </div>
      <div data-xmas-ro class="sm" style="min-height:18px;margin-bottom:2px"></div>
      <div data-xmas-chart style="margin:4px 0 8px;height:220px"></div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:4px"><thead><tr class="sm"><th style="text-align:left">Rok</th><th style="text-align:right">-60d</th><th style="text-align:right">-30d</th><th style="text-align:right">25 XII</th><th style="text-align:right">+30d</th><th style="text-align:right">+90d</th><th style="text-align:right">+180d</th></tr></thead><tbody>
      ${list.map((s) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${s.year}</b>${s.isMidterm ? ' <span class="chip" style="font-size:10px;padding:1px 4px">midterm</span>' : ''}</td><td style="text-align:right">${mult(getValAt(s.pts, -60))}</td><td style="text-align:right">${mult(getValAt(s.pts, -30))}</td><td style="text-align:right">1,00×</td><td style="text-align:right">${mult(getValAt(s.pts, 30))}</td><td style="text-align:right">${mult(getValAt(s.pts, 90))}</td><td style="text-align:right">${mult(getValAt(s.pts, 180))}</td></tr>`).join('')}
      <tr style="border-top:2px solid var(--d);font-weight:700"><td style="padding:5px 2px">Mediana</td><td style="text-align:right">${mult(getValAt(medPts, -60))}</td><td style="text-align:right">${mult(getValAt(medPts, -30))}</td><td style="text-align:right">1,00×</td><td style="text-align:right">${mult(getValAt(medPts, 30))}</td><td style="text-align:right">${mult(getValAt(medPts, 90))}</td><td style="text-align:right">${mult(getValAt(medPts, 180))}</td></tr>
      </tbody></table>
      <p class="sm" style="margin-top:6px">Sezonowość wokół Świąt: znormalizowana ścieżka ceny od -60 do +180 dni względem 25 grudnia (25 XII = 1,00×).</p>${xmasNote()}${bottomHtml(D.closes)}${basisXmasHtml()}`;
      bindXmasPills(out, redraw);
      const chartEl = out.querySelector<HTMLElement>('[data-xmas-chart]');
      if (chartEl) {
        new MultiChart(chartEl, chartSeries, {
          height: 220,
          xMode: 'number',
          xLabel: (x: number) => (x === 0 ? '25 XII' : `${x > 0 ? '+' : ''}${x}d`),
          fmtL: (v: number) => `${fx(v, 2)}×`,
          hlinesL: [{ y: 1.0, color: 'rgba(148, 163, 184, 0.25)' }],
          vlines: [
            { x: MIDTERM_BOTTOM_WINDOW.startDay, label: '21 XI', color: '#10b981' },
            { x: 0, label: '', color: '#f59e0b' },
            { x: MIDTERM_BOTTOM_WINDOW.endDay, label: '14 I', color: '#10b981' },
          ],
          readout: out.querySelector<HTMLElement>('[data-xmas-ro]'),
          xReadout: (x: number) => {
            const dStr = x === 0 ? '25 XII (baza 1,00×)' : `${x > 0 ? '+' : ''}${x}d od 25 XII`;
            const inWin = isInMidtermBottomWindow(x);
            return `${dStr}${inWin ? ' · Okno dna cyklu 4-letniego' : ''}`;
          },
        });
      }
      out.querySelectorAll<HTMLButtonElement>('[data-xf]').forEach((btn) => {
        btn.onclick = () => {
          xmasFilter = btn.dataset.xf as 'all' | 'midterm';
          draw();
        };
      });
      return;
    }
    if (mode === 'tax') {
      // sugestia #319.1: wyprzedaż dla odliczenia straty i styczniowe odbicie
      const rows = taxPressure(D.closes);
      if (!rows.length) { out.innerHTML = '<p class="sm">Czekam na historię BTC…</p>'; return; }
      const grp = (hi: boolean): string => { const g = rows.filter((r) => r.share >= 50 === hi && r.dec != null), d = median(g.map((r) => r.dec!)), j = median(g.flatMap((r) => (r.jan == null ? [] : [r.jan]))); return g.length ? `grudzień ${sgn(d, 0, '%')}, styczeń ${j == null ? '—' : sgn(j, 0, '%')} (lat: ${g.length})` : 'brak takich lat'; };
      out.innerHTML = `<div class="row" style="min-height:44px"><span>Dużo stratnych (ponad połowa dni roku drożej)<br><span class="sm">${grp(true)}</span></span></div><div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Mało stratnych<br><span class="sm">${grp(false)}</span></span></div>
      <table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left">Rok</th><th style="text-align:right">1 XII</th><th style="text-align:right">Stratni</th><th style="text-align:right">Grudzień</th><th style="text-align:right">Styczeń</th></tr></thead><tbody>
      ${[...rows].reverse().map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${r.year}</b>${r.term === 2 ? ' <span class="sm">midterm</span>' : ''}</td><td style="text-align:right">${usd(r.price)}</td><td style="text-align:right">${fx(r.share, 0)}%</td><td style="text-align:right">${c(r.dec)}</td><td style="text-align:right">${c(r.jan)}</td></tr>`).join('')}</tbody></table>
      <p class="sm" style="margin-top:6px">Stratni: jaka część dni od stycznia do listopada miała cenę wyższą niż 1 grudnia, czyli ilu tegorocznych kupujących może sprzedać ze stratą i odliczyć ją od podatku. To przybliżenie, bo każdy dzień liczy się tak samo. Grupy są małe i mediana zmienia się po każdym roku, więc traktuj to jako opis, nie regułę.</p>`;
      return;
    }
    if (mode === 'matrix') {
      const rows = decemberReturns(D.closes);
      if (!rows.length) { out.innerHTML = '<p class="sm">Czekam na historię BTC…</p>'; return; }
      out.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left">Rok (XII)</th><th style="text-align:right">Śr. cena</th><th style="text-align:right">+1r</th><th style="text-align:right">+2l</th><th style="text-align:right">+3l</th><th style="text-align:right">+4l</th></tr></thead><tbody>
      ${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${r.year}</b></td><td style="text-align:right">${usd(r.avg)}</td><td style="text-align:right">${c(r.r1)}</td><td style="text-align:right">${c(r.r2)}</td><td style="text-align:right">${c(r.r3)}</td><td style="text-align:right">${c(r.r4)}</td></tr>`).join('')}
      </tbody></table>
      <p class="sm" style="margin-top:6px">Zwroty z zakupów w grudniu w horyzontach 1 do 4 lat (średnia cena grudnia do średniej ceny grudnia w kolejnych latach).</p>`;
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
    el.querySelectorAll('[data-mt-p] button').forEach((x) => x.classList.toggle('on', x === b));
    draw();
  }));
  const matBtn = el.querySelector<HTMLButtonElement>('[data-mt-mat]');
  if (matBtn) {
    matBtn.onclick = () => {
      mode = 'matrix';
      el.querySelectorAll('[data-mt-p] button').forEach((x) => x.classList.toggle('on', x === matBtn));
      draw();
    };
  }
  const xmasBtn = el.querySelector<HTMLButtonElement>('[data-mt-xmas]');
  if (xmasBtn) {
    xmasBtn.onclick = () => {
      mode = 'xmas';
      el.querySelectorAll('[data-mt-p] button').forEach((x) => x.classList.toggle('on', x === xmasBtn));
      draw();
    };
  }
  const taxBtn = el.querySelector<HTMLButtonElement>('[data-mt-tax]');
  if (taxBtn) taxBtn.onclick = () => { mode = 'tax'; el.querySelectorAll('[data-mt-p] button').forEach((x) => x.classList.toggle('on', x === taxBtn)); draw(); };
  void loadBasis().then((b) => { if (b && el.isConnected && mode === 'xmas') draw(); });
  live(el, draw);
}
