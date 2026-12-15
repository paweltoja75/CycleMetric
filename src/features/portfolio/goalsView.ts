import { getData } from '../../core/store';
import { goalRows, yearsToPrice } from '../../math/goals';
import { evaluatePowerLawRisk, NORM_FROM } from '../../math/powerLaw';
import { DAY, esc, fx, live, usd } from '../ui';

/**
 * Kula Śnieżna: cele na 5, 10 i 20 lat z trendu Power Law, z opcjonalnym DCA miesięcznym.
 * To ekstrapolacja modelu, nie prognoza.
 */
const KEY = 'cm_goal'; // wspólne z kartą Kula Śnieżna (cel i wpłata miesięczna)
interface GoalCfg { monthly: number; target: number }
const cfg = (): GoalCfg => {
  try {
    return { monthly: 250, target: 1_000_000, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<GoalCfg>) };
  } catch {
    return { monthly: 250, target: 1_000_000 };
  }
};

function btcQty(): number {
  try {
    const h = (JSON.parse(localStorage.getItem('cm_hold') ?? '[]') as Array<{ t: string; a: number }>).find((x) => x.t === 'BTC')?.a ?? 0;
    if (h > 0) return h;
    const l = JSON.parse(localStorage.getItem('cm_ledger_v1') ?? '[]') as Array<{ a: string; side: string; q: number }>;
    return l.filter((e) => e.a === 'BTC').reduce((s, e) => s + (e.side === 'sell' ? -1 : 1) * (Number(e.q) || 0), 0);
  } catch {
    return 0;
  }
}

export function mountGoals(el: HTMLElement): void {
  const draw = (): void => {
    const D = getData();
    if (!D.weekly.length) {
      el.innerHTML = '';
      return;
    }
    const pts = D.weekly.map((k) => [k[0] + 7 * DAY, k[4]] as [number, number]).filter(([t]) => t >= NORM_FROM && t <= Date.now());
    const pl = evaluatePowerLawRisk(pts);
    if (!pl) return;
    const c = cfg();
    const q = btcQty();
    const rows = goalRows(Math.max(0, q), c.monthly, pl.minMultiple, pl.maxMultiple);
    const need = q > 0 ? c.target / q : null;
    const yt = need == null ? null : yearsToPrice(need);
    const cmp = (x: number): string => (x >= 1e6 ? fx(x / 1e6, x >= 1e7 ? 1 : 2) + ' mln' : x >= 1e3 ? fx(x / 1e3, 0) + ' tys.' : fx(x, 0)) + ' $';
    const v = (p: number, qty: number): string => cmp(qty > 0 ? p * qty : p);
    el.innerHTML = `<div class="card"><div class="row"><h2>Cele na 5, 10 i 20 lat</h2><span class="chip">Power Law</span></div>
    <p class="sm">${q > 0 ? `Twoje ${fx(q, 6)} BTC${c.monthly > 0 ? ` plus DCA ${usd(c.monthly)} miesięcznie` : ''}: wartość w trzech scenariuszach.` : 'Nie masz wpisanego BTC, więc pokazuję cenę 1 BTC.'}</p>
    <div class="row sm" style="border-bottom:1px solid var(--d);padding-bottom:4px"><span style="flex:.8">Za</span><span style="flex:1;text-align:right">Dno bessy</span><span style="flex:1;text-align:right">Trend</span><span style="flex:1;text-align:right">Hossa</span></div>
    ${rows.map((r) => `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><span style="flex:.8"><b>${r.years} lat</b></span><span style="flex:1;text-align:right" class="sm">${v(r.low, r.qty)}</span><span style="flex:1;text-align:right"><b>${v(r.base, r.qty)}</b></span><span style="flex:1;text-align:right" class="sm">${v(r.high, r.qty)}</span></div><div class="sm">${new Date(r.t).getFullYear()} · cena 1 BTC w trendzie ${cmp(r.base)}${r.invested ? ` · ${fx(r.qty, 3)} BTC, wpłaty ${cmp(r.invested)}` : ''}</div></div>`).join('')}
    <p class="sm">${need == null ? 'Wpisz ilość BTC, żeby policzyć, kiedy trend doprowadzi portfel do celu.' : esc(yt == null ? `Przy trendzie Twoje BTC już są warte co najmniej ${usd(c.target)} (cel).` : `Cel ${usd(c.target)} wymaga ceny ${usd(need)} za BTC. Trend Power Law dochodzi tam za ok. ${fx(yt, 1)} lat (${new Date(Date.now() + yt * 365.25 * DAY).getFullYear()}), bez dopłat.`)}</p>
    <details><summary class="sm">Jak to liczę</summary><p class="sm">Trend: model potęgowy ceny względem dni od bloku genezy. Dno bessy: trend × najniższa krotność trendu od 2017 r. (${fx(pl.minMultiple, 2)}×). Hossa: połowa drogi (w skali log) do najwyższej krotności (${fx(pl.maxMultiple, 2)}×). DCA kupuje po cenie trendu. Wpłatę miesięczną i cel zmieniasz przyciskiem „Edytuj aktywa i cel” wyżej. Im dalej w czasie, tym mniej pewny model: 20 lat to ekstrapolacja, nie prognoza.</p></details></div>`;
  };
  live(el, draw);
}
