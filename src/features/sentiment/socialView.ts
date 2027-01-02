import { getData } from '../../core/store';
import { cachedWikiMonthly, cachedInterestMonthly, loadWikiMonthly } from '../../core/interestData';
import { APATHY, apathyRun, socialLabel } from '../../math/socialRisk';
import { socialSeries } from './crowdSignals';
import type { Point } from '../../math/stats';
import { detectCycles } from '../../math/cycleStats';
import { peakMoods } from '../../math/signals2112';
import { valueAt } from '../../math/stats';
import { riskColor } from '../../math/heatmap';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { DAY, fx, live, usd } from '../ui';

/**
 * Ryzyko społeczne i indeks apatii (sugestie z odcinka Cowena „The Nature of Capitulations”).
 * Składniki: Wikipedia „Bitcoin” i „Cryptocurrency” + obrót BTC na Binance. Opis w math/socialRisk.ts.
 */
/**
 * Szczyt apatyczny czy mania (sugestia #241.6, odcinek „Bitcoin Market Cycles”): ryzyko społeczne w miesiącu
 * szczytu każdego cyklu. Szczyt przy niskiej uwadze tłumu to znak dojrzałego rynku i malejących zwrotów:
 * nie czekaj na manię jak w 2017, żeby rozpoznać szczyt.
 */
function moodHtml(s: Point[], closes: Point[]): string {
  if (!s.length) return '';
  const m = peakMoods(s, detectCycles(closes));
  if (!m.length) return '';
  const word = { apatia: 'apatyczny', mania: 'mania', umiarkowanie: 'umiarkowany' } as const;
  const lastP = m[m.length - 1];
  return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Szczyt apatyczny czy mania<br><span class="sm">ryzyko społeczne w miesiącu szczytu: ${m.map((x) => `${x.year} ${fx(x.social, 2)} (${word[x.kind]})`).join(' · ')}. ${lastP.kind === 'apatia' ? 'Ostatni szczyt przyszedł bez euforii tłumu: rynek dojrzewa, a szczyty są coraz cichsze.' : lastP.kind === 'mania' ? 'Ostatni szczyt miał manię uwagi jak dawne cykle.' : ''}</span></span><b>${word[lastP.kind]}</b></div>`;
}

export function mountSocial(el: HTMLElement): void {
  el.dataset.on = '1';
  el.innerHTML = `<div data-so-t style="padding:0 12px"></div><div data-so-ch style="padding:0 4px"></div><div class="sm" data-so-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Fioletowa: ryzyko społeczne 0–1 (lewa oś). Niebieska linia 0,10 = apatia, czerwona 0,8 = euforia uwagi. Kropki: cena BTC w kolejnych miesiącach, pokolorowana poziomem uwagi (od zielonego, gdy nikt nie patrzy, do czerwonego w euforii; szare = brak danych). Wynik zasila też Obserwację dna i szczytu w Kompasie.</p>
  <details style="padding:0 12px"><summary class="sm">Jak to liczę</summary><p class="sm">Cowen mierzy uwagę tłumu z wyszukiwań Google, YouTube i X. Te źródła nie mają darmowego API, więc łączę trzy darmowe: miesięczne wyświetlenia artykułów „Bitcoin” i „Cryptocurrency” w Wikipedii oraz miesięczny obrót BTC na Binance. Każdy w skali 0–1 (logarytm, od najniższego do najwyższego miesiąca w historii), wynik to ich średnia. Poniżej 0,10 = apatia. Dna cykli wypadały przy niskiej uwadze, szczyty przy euforii. Miesiące 07.2022–03.2023 bez obrotu Binance, bo promocja zero opłat zawyżała wolumen. Bieżący, niepełny miesiąc jest pomijany.</p></details>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-so-ch]')!, [], {
    height: 220, xMode: 'time', fixedL: [0, 1], logR: true, fmtL: (v) => fx(v, 2), fmtR: (v) => usd(v), hlinesL: [{ y: APATHY, color: 'rgba(56,189,248,.6)' }, { y: 0.8, color: 'rgba(239,68,68,.5)' }],
    readout: el.querySelector<HTMLElement>('[data-so-ro]'), view: [Date.UTC(2015, 6, 1), Date.now() + 60 * DAY],
  });
  let wb: Point[] = cachedInterestMonthly()?.pts ?? [];
  let wc: Point[] = cachedWikiMonthly('Cryptocurrency')?.pts ?? [];
  const draw = (): void => {
    const D = getData();
    const { s, parts: nParts } = socialSeries(wb, wc);
    const last = s.length ? s[s.length - 1] : null;
    const run = apathyRun(s);
    el.querySelector<HTMLElement>('[data-so-t]')!.innerHTML = last
      ? `<div class="row" style="min-height:48px"><span>${new Date(last[0]).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}<br><span class="sm">${socialLabel(last[1])}${run ? ` · apatia od ${run} mies.` : ''}</span></span><b class="big">${fx(last[1], 2)}</b></div>
         <p class="sm" style="margin:2px 0 6px">Składniki: ${nParts}/3${nParts < 3 ? ' (reszta jeszcze się pobiera albo brak sieci)' : ''}.</p>${moodHtml(s, D.closes)}`
      : '<p class="sm">Pobieram dane z Wikimedia…</p>';
    const mon = new Map<number, Point>();
    for (const [t, v] of D.closes) if (t >= Date.UTC(2015, 6, 1)) { const d = new Date(t); const k = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); mon.set(k, [k, v]); }
    const ls: LineSeries[] = [
      { name: 'Ryzyko społeczne', color: '#a78bfa', width: 2, axis: 'L', pts: s, fmt: (v) => fx(v, 2) },
      { name: 'BTC', color: '#f59e0b', axis: 'R', pts: [...mon.values()], fmt: (v) => usd(v), ...(s.length ? { dotR: 3, colors: [...mon.values()].map(([t]) => { const v = t >= s[0][0] && t <= s[s.length - 1][0] ? valueAt(s, t) : null; return v == null ? '#64748b' : riskColor(v); }) } : {}) },
    ];
    chart.setSeries(ls.filter((x) => x.pts.length));
  };
  void loadWikiMonthly('Bitcoin').then((d) => { if (d) { wb = d.pts; draw(); } });
  void loadWikiMonthly('Cryptocurrency').then((d) => { if (d) { wc = d.pts; draw(); } });
  live(el, draw);
}
