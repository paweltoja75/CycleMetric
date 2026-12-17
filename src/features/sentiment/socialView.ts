import { getData } from '../../core/store';
import { cachedWikiMonthly, cachedInterestMonthly, loadWikiMonthly } from '../../core/interestData';
import { APATHY, apathyRun, composite, logMinMax, monthlyUsdVolume, socialLabel } from '../../math/socialRisk';
import type { Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { DAY, fx, live, usd } from '../ui';

/**
 * Ryzyko społeczne i indeks apatii (sugestie z odcinka Cowena „The Nature of Capitulations”).
 * Składniki: Wikipedia „Bitcoin” i „Cryptocurrency” + obrót BTC na Binance. Opis w math/socialRisk.ts.
 */
export function mountSocial(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Ryzyko społeczne i apatia</h2><span class="chip">0–1</span></div>
  <div data-so-t style="padding:0 12px"></div><div data-so-ch style="padding:0 4px"></div><div class="sm" data-so-ro style="padding:4px 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak to liczę</summary><p class="sm">Cowen mierzy uwagę tłumu z wyszukiwań Google, YouTube i X. Te źródła nie mają darmowego API, więc łączę trzy darmowe: miesięczne wyświetlenia artykułów „Bitcoin” i „Cryptocurrency” w Wikipedii oraz miesięczny obrót BTC na Binance. Każdy w skali 0–1 (logarytm, od najniższego do najwyższego miesiąca w historii), wynik to ich średnia. Poniżej 0,10 = apatia. Dna cykli wypadały przy niskiej uwadze, szczyty przy euforii. Miesiące 07.2022–03.2023 bez obrotu Binance, bo promocja zero opłat zawyżała wolumen. Bieżący, niepełny miesiąc jest pomijany.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-so-ch]')!, [], {
    height: 220, xMode: 'time', fixedL: [0, 1], logR: true, fmtL: (v) => fx(v, 2), fmtR: (v) => usd(v), hlinesL: [{ y: APATHY, color: 'rgba(56,189,248,.6)' }, { y: 0.8, color: 'rgba(239,68,68,.5)' }],
    readout: el.querySelector<HTMLElement>('[data-so-ro]'), view: [Date.UTC(2015, 6, 1), Date.now() + 60 * DAY],
  });
  let wb: Point[] = cachedInterestMonthly()?.pts ?? [];
  let wc: Point[] = cachedWikiMonthly('Cryptocurrency')?.pts ?? [];
  const MONTH0 = (() => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); })();
  const draw = (): void => {
    const D = getData();
    const full = (s: Point[]) => s.filter((p) => p[0] < MONTH0);
    const parts = [logMinMax(full(wb)), logMinMax(full(wc)), logMinMax(monthlyUsdVolume(D.daily, Date.UTC(2017, 8, 1)))].filter((p) => p.length);
    const s = composite(parts);
    const last = s.length ? s[s.length - 1] : null;
    const run = apathyRun(s);
    el.querySelector<HTMLElement>('[data-so-t]')!.innerHTML = last
      ? `<div class="row" style="min-height:48px"><span>${new Date(last[0]).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}<br><span class="sm">${socialLabel(last[1])}${run ? ` · apatia od ${run} mies.` : ''}</span></span><b class="big">${fx(last[1], 2)}</b></div>
         <p class="sm" style="margin:2px 0 6px">Składniki: ${parts.length}/3${parts.length < 3 ? ' (reszta jeszcze się pobiera albo brak sieci)' : ''}.</p>`
      : '<p class="sm">Pobieram dane z Wikimedia…</p>';
    const mon = new Map<number, Point>();
    for (const [t, v] of D.closes) if (t >= Date.UTC(2015, 6, 1)) { const d = new Date(t); const k = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); mon.set(k, [k, v]); }
    const ls: LineSeries[] = [
      { name: 'Ryzyko społeczne', color: '#a78bfa', width: 2, axis: 'L', pts: s, fmt: (v) => fx(v, 2) },
      { name: 'BTC', color: '#f59e0b', axis: 'R', pts: [...mon.values()], fmt: (v) => usd(v) },
    ];
    chart.setSeries(ls.filter((x) => x.pts.length));
  };
  void loadWikiMonthly('Bitcoin').then((d) => { if (d) { wb = d.pts; draw(); } });
  void loadWikiMonthly('Cryptocurrency').then((d) => { if (d) { wc = d.pts; draw(); } });
  live(el, draw);
}
