import { getData } from '../../core/store';
import { BANDS, bandPrice, bandSeries, coverage, quantileOf, regimeOf } from '../../math/quantileFan';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { DAY, fx, live, sgn, usd } from '../ui';

/**
 * Wachlarz kwantylowy Cowena (praca z 05.2026): cena BTC na tle 7 pasm Q1–Q99,
 * bieżący kwantyl, odległość od mediany i poziomy pasm dziś oraz za rok.
 */
export function mountQuantFan(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Wachlarz kwantylowy</h2><span class="chip" data-qf-q>…</span></div>
  <div class="sm" style="padding:2px 12px 0" data-qf-reg></div>
  <div data-qf-ch style="padding:0 4px"></div><div class="sm" data-qf-ro style="padding:4px 12px"></div>
  <div data-qf-tab style="padding:0 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Na czym to bazuje</summary><p class="sm">Model z darmowej pracy Benjamina Cowena „Asymmetric Tail Curvature in Bitcoin Price Quantiles” (29.05.2026, benjamincowen.com/reports). Każde pasmo to krzywa log10(cena) = c + a·x + b·x², gdzie x to logarytm dni od bloku genezy. Dolne pasma prawie nie zakrzywiają się (wsparcie rośnie jak prawo potęgowe), a górne zakrzywiają się mocno: szczyty kolejnych cykli są coraz niżej względem dołków. Q1 to poziom, poniżej którego cena była w ok. 1% dni. Współczynniki są stałe z pracy, nie dopasowujemy ich do nowych danych. To opis historii, nie prognoza ani gwarancja dna.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-qf-ch]')!, [], {
    height: 280, xMode: 'time', logR: true, fmtR: (v) => usd(v),
    readout: el.querySelector<HTMLElement>('[data-qf-ro]'), view: [Date.UTC(2013, 0, 1), Date.now() + 400 * DAY],
  });
  let key = '';
  const draw = (): void => {
    const D = getData();
    const last = D.closes[D.closes.length - 1];
    const price = D.price ?? last?.[1];
    if (!last || !price) { el.querySelector<HTMLElement>('[data-qf-reg]')!.textContent = 'Czekam na historię BTC…'; return; }
    const now = Date.now();
    const q = quantileOf(price, now);
    const med = bandPrice(BANDS[3], now);
    el.querySelector<HTMLElement>('[data-qf-q]')!.textContent = `kwantyl ~${fx(q, 0)}%`;
    el.querySelector<HTMLElement>('[data-qf-reg]')!.innerHTML = `Teraz: <b>${regimeOf(price, now)}</b> · do mediany ${sgn((price / med - 1) * 100, 1, '%')}`;
    const k = `${D.closes.length}|${Math.round(price)}`;
    if (k !== key) {
      key = k;
      const from = Date.UTC(2011, 0, 1), to = now + 3 * 365 * DAY;
      const ls: LineSeries[] = bandSeries(from, to, 7).map(({ band, pts }) => ({
        name: band.label, color: band.color, pts, axis: 'R', width: band.q === 50 ? 1.6 : 1, dash: band.q === 50 ? undefined : [4, 3], fmt: (v) => usd(v),
      }));
      ls.push({ name: 'BTC', color: '#f59e0b', pts: D.closes.filter(([t]) => t >= from), axis: 'R', width: 1.4, fmt: (v) => usd(v) });
      chart.setSeries(ls);
    }
    const cov = coverage(D.closes);
    const yr = now + 365 * DAY;
    el.querySelector<HTMLElement>('[data-qf-tab]')!.innerHTML = `<div class="sm" style="margin:8px 0 4px"><b>Poziomy pasm</b> (dziś · za rok · ile dni historii było poniżej)</div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px">${[...BANDS].reverse().map((b) => `<div style="border:1px solid var(--b);border-left:4px solid ${b.color};border-radius:10px;padding:6px 8px"><span class="sm">${b.label}</span> <b style="font-size:13px">${usd(bandPrice(b, now))}</b><br><span class="sm">za rok ${usd(bandPrice(b, yr))} · ${Number.isFinite(cov[b.q]) ? fx(cov[b.q], 0) + '% dni' : '—'}</span></div>`).join('')}</div>`;
  };
  live(el, draw);
}
