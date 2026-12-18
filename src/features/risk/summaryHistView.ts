import { chainRiskNow } from '../../core/chainRisk';
import { activeRisk } from '../../core/riskSelect';
import { getData } from '../../core/store';
import { SUM_WEIGHTS, summaryHistory } from '../../math/riskTools';
import type { Point } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { loadFng } from '../sentiment/fngView';
import { summaryNow } from './summaryNow';
import { socialSeries } from '../sentiment/crowdSignals';
import { fx, live, usd } from '../ui';
import { riskColor } from './riskChartView';

/** Ryzyko łączne w czasie: 50% cena, 30% on-chain, 20% nastroje (sugestia z odcinka Cowena, zgłoszenie #10). */
export function mountSummaryHist(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Ryzyko łączne w czasie</h2><span class="chip" data-sh-v>…</span></div>
  <div class="sm" style="padding:2px 12px">50% cena · 30% on-chain · 20% nastroje (F&amp;G i uwaga tłumu)</div>
  <div data-sh-ch style="padding:0 4px"></div><div class="sm" style="padding:6px 12px 2px;line-height:1.6"><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;height:6px;border-radius:3px;background:linear-gradient(90deg,hsl(240 85% 55%),hsl(120 85% 55%),hsl(0 85% 55%))"></span>Kolorowe kropki: ryzyko łączne (lewa oś). 0 = BTC tani, 1 = drogi.</div><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;height:2px;background:#94a3b8"></span>Szara linia: cena BTC (prawa oś).</div><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;border-top:2px dashed #64748b"></span>Szare przerywane 0,2 / 0,5 / 0,8: tanio / środek / drogo.</div></div><div class="sm" data-sh-ro style="padding:4px 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak to liczymy</summary><p class="sm">Każdego dnia bierzemy ryzyko ceny z wybranego modelu (0–1), ryzyko on-chain z pięciu wskaźników (0–1) i nastroje: średnią z Fear &amp; Greed / 100 i miesięcznego ryzyka społecznego (uwaga tłumu). Napięcie dźwigni liczy się tylko w bieżącym odczycie, bo darmowa historia ma 30 dni. Wynik to średnia ważona 50/30/20, a brakujący składnik pomijamy i przeskalowujemy wagi. To ta sama liczba co „Ryzyko łączne” na Starcie i w Kompasie. Historia sięga tak daleko, jak darmowe dane on-chain (BGeometrics, ok. 4 lata) i nastrojów (alternative.me, ok. 3 lata). Podobną kartę „Historical Summary Risk” ma płatna aplikacja Cowena; jego wagi i składniki są zamknięte.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-sh-ch]')!, [], {
    height: 220, xMode: 'time', fixedL: [0, 1], logR: true, fmtL: (v) => fx(v, 2), fmtR: (v) => usd(v),
    hlinesL: [0.2, 0.5, 0.8].map((y) => ({ y })), readout: el.querySelector<HTMLElement>('[data-sh-ro]'),
  });
  let fng: Point[] = [];
  let key = '';
  const draw = (): void => {
    const D = getData();
    const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
    const ch = chainRiskNow();
    const chip = el.querySelector<HTMLElement>('[data-sh-v]')!;
    if (!ar) { chip.textContent = 'czekam na dane'; return; }
    const curF = D.ext?.fng?.value;
    const f2 = curF != null && fng.length ? [...fng.slice(0, -1), [Date.now(), curF] as Point] : fng;
    const soc = socialSeries();
    const s = summaryHistory(ar.series, ch?.series ?? [], f2, SUM_WEIGHTS, soc.parts === 3 ? soc.s : []);
    // ostatni punkt = bieżący odczyt (z dźwignią), żeby zgadzał się z Kompasem i Startem
    const nowV = summaryNow().total;
    if (s.length && nowV != null && Date.now() - s[s.length - 1][0] < 2 * 86_400_000) s[s.length - 1] = [s[s.length - 1][0], nowV];
    chip.textContent = s.length ? `teraz ${fx(s[s.length - 1][1], 2)}` : 'czekam na dane';
    const k = `${s.length}|${s.at(-1)?.[1]}`;
    if (k === key || !s.length) return;
    key = k;
    const from = s[0][0];
    chart.setSeries([
      { name: 'BTC', color: '#94a3b8', pts: D.closes.filter(([t]) => t >= from), axis: 'R', fmt: (v) => usd(v) },
      { name: 'Ryzyko łączne', color: '#f2f5fa', pts: s, axis: 'L', width: 1.5, fmt: (v) => fx(v, 2), colors: s.map(([, v]) => riskColor(v)) },
    ]);
  };
  loadFng().then((r) => { fng = r.pts; key = ''; draw(); }).catch(() => draw());
  live(el, draw);
}
