import { getData } from '../../core/store';
import { COMPONENTS } from '../../math/onchainRisk';
import { chainRiskNow, OCR_WKEY as WKEY, ocrWeights as weights } from '../../core/chainRisk';
import { BOTTOM_LINE, bottomSignals } from '../../math/riskTools';
import { MultiChart } from '../../ui/chart/multiChart';
import { esc, fx, live, usd } from '../ui';
import { riskColor } from './riskChartView';


/** Ryzyko on-chain 0–1 z pięciu wskaźników (wzorowane na „On-Chain Metrics Historical Risk” ITC). */
export function mountOnchainRisk(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Ryzyko on-chain</h2><span class="chip" data-or-v>…</span></div>
  <div class="sm" data-or-alert style="padding:2px 12px"></div><div data-or-ch style="padding:0 4px"></div><div class="sm" data-or-leg style="padding:6px 12px 2px;line-height:1.6"><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;height:6px;border-radius:3px;background:linear-gradient(90deg,hsl(240 85% 55%),hsl(120 85% 55%),hsl(0 85% 55%))"></span>Kolorowe kropki: ryzyko on-chain (lewa oś). 0 = BTC tani, 1 = drogi.</div><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;height:2px;background:#94a3b8"></span>Szara linia: cena BTC (prawa oś).</div><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;border-top:2px dashed #22c55e"></span>Zielona przerywana 0,10: strefa dna, zielone kropki to dni pod nią.</div><div><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:6px;border-top:2px dashed #64748b"></span>Szare przerywane 0,2 / 0,5 / 0,8: tanio / środek / drogo.</div></div><div class="sm" data-or-ro style="padding:4px 12px"></div>
  <div data-or-list style="padding:0 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak to liczymy</summary><p class="sm">Każdy wskaźnik przeliczamy na skalę 0–1 według jego zakresu w całej historii BTC (dolny próg to okolice dołków bessy, górny okolice szczytów cykli). Wynik to średnia z zaznaczonych wskaźników, dotknięcie wiersza włącza go lub wyłącza. Podobny zestaw ma płatna karta „On-Chain Metrics Historical Risk” w Into the Cryptoverse; tamte progi są zamknięte, nasze są jawne. Dane z BGeometrics (ostatnie 4 lata), odświeżane raz dziennie.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-or-ch]')!, [], {
    height: 220, xMode: 'time', fixedL: [0, 1], logR: true, fmtL: (v) => fx(v, 2), fmtR: (v) => usd(v),
    hlinesL: [{ y: BOTTOM_LINE, color: '#22c55e' }, ...[0.2, 0.5, 0.8].map((y) => ({ y }))], readout: el.querySelector<HTMLElement>('[data-or-ro]'),
  });
  let key = '';
  const draw = (): void => {
    const D = getData();
    const s = D.onchain?.series ?? {};
    const list = el.querySelector<HTMLElement>('[data-or-list]')!;
    if (!s['mvrv-zscore']) { list.innerHTML = '<p class="sm">Czekam na dane on-chain (BGeometrics)…</p>'; return; }
    const w = weights();
    const r = chainRiskNow()!;
    const sig = bottomSignals(r.series);
    el.querySelector<HTMLElement>('[data-or-alert]')!.innerHTML = r.total != null && r.total < BOTTOM_LINE
      ? `<span class="chip ok">Strefa dna: ryzyko on-chain poniżej ${fx(BOTTOM_LINE, 2)}</span> Historycznie takie odczyty były blisko dołków cyklu.`
      : `Zielona linia ${fx(BOTTOM_LINE, 2)} = strefa dna${sig.length ? `, zielone kropki to dni pod nią (ostatnio ${new Date(sig[sig.length - 1][0]).toLocaleDateString('pl-PL')})` : ''}. Alert przychodzi, gdy ryzyko zejdzie pod tę linię.`;
    el.querySelector<HTMLElement>('[data-or-v]')!.textContent = r.total == null ? '—' : `teraz ${fx(r.total, 2)}`;
    const k = `${r.series.length}|${r.total}`;
    if (k !== key) {
      key = k;
      const from = r.series[0]?.[0] ?? 0;
      chart.setSeries([
        { name: 'BTC', color: '#94a3b8', pts: D.closes.filter(([t]) => t >= from), axis: 'R', fmt: (v) => usd(v) },
        { name: 'Ryzyko on-chain', color: '#f2f5fa', pts: r.series, axis: 'L', width: 1.5, fmt: (v) => fx(v, 2), colors: r.series.map(([, v]) => riskColor(v)) },
        ...(sig.length ? [{ name: 'Strefa dna', color: '#22c55e', pts: sig, axis: 'L' as const, fmt: (v: number) => fx(v, 2), colors: sig.map(() => '#22c55e') }] : []),
      ]);
    }
    list.innerHTML = r.parts.map((p) => {
      const on = (w[p.c.id] ?? 1) > 0;
      return `<button data-orw="${p.c.id}" style="display:block;width:100%;text-align:left;padding:6px 0;border-top:1px solid var(--d);opacity:${on ? 1 : 0.45}"><div class="row"><span>${on ? '☑' : '☐'} ${esc(p.c.name)}</span><span><b>${p.value == null ? '—' : fx(p.value, 2)}</b> <span class="sm">→ ${p.risk == null ? '—' : fx(p.risk, 2)}</span></span></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin-top:4px"><div style="height:6px;width:${(p.risk ?? 0) * 100}%;background:${riskColor(p.risk ?? 0)};border-radius:3px"></div></div></button>`;
    }).join('');
    list.querySelectorAll<HTMLElement>('[data-orw]').forEach((b) => (b.onclick = () => {
      const ww = weights();
      ww[b.dataset.orw!] = (ww[b.dataset.orw!] ?? 1) > 0 ? 0 : 1;
      localStorage.setItem(WKEY, JSON.stringify(ww));
      key = '';
      draw();
    }));
  };
  live(el, draw);
}
export const ONCHAIN_RISK_IDS = COMPONENTS.map((c) => c.id);
