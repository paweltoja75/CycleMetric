/** „Spot czy dźwignia” (sugestie #333.5, #334.3, #334.4): kto napędza ruch ceny, kupujący monety czy gracze na kontraktach. */
import { book, dexFunding, flow } from '../../core/extraFeeds';
import { getData } from '../../core/store';
import { cvd, perpShare } from '../../math/signals0201';
import { changeOver, pctOver, type Point } from '../../math/stats';
import { dateUtc, fx, sgn, spark } from '../ui';

const DAY = 86_400_000;
const mean = (p: Point[]): number | null => (p.length ? p.reduce((a, x) => a + x[1], 0) / p.length : null);

/** Średnia stawka z tych samych dni na Binance (% rocznie) minus Hyperliquid. */
export function dexGap(cex: Point[], dex: Point[], days = 3): { cex: number; dex: number } | null {
  const end = Math.min(cex.at(-1)?.[0] ?? 0, dex.at(-1)?.[0] ?? 0), w = (p: Point[]): number | null => mean(p.filter(([t]) => t > end - days * DAY && t <= end + 3600_000));
  const a = w(cex), b = w(dex);
  return a == null || b == null ? null : { cex: a, dex: b };
}

export function flowHtml(cexFunding: Point[], open: boolean): string {
  const f = flow.cached(), b = book.cached(), dx = dexFunding.cached();
  const row = (l: string, sub: string, v: string, s?: Point[]): string => `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${l}<br><span class="sm">${sub}</span></span><span style="text-align:right;white-space:nowrap">${spark(s)}<b>${v}</b></span></div>`;
  let out = '', head = '';
  if (f) {
    const sh = perpShare(f.spot, f.perp), l = sh.at(-1), sc = cvd(f.spot), pc = cvd(f.perp), s30 = changeOver(sc, 30), p30 = changeOver(pc, 30), c30 = pctOver(getData().closes, 30);
    if (l) {
      const pct = (sh.filter((p) => p[1] < l[1]).length / Math.max(1, sh.length - 1)) * 100;
      out += row('Udział kontraktów w obrocie', `średnia 7 dni do ${dateUtc(l[0])}, Binance BTCUSDT. ${pct >= 80 ? 'Wysoko jak na ostatni rok: ruchy napędza dźwignia, więc łatwiej o gwałtowny zwrot.' : pct <= 20 ? 'Nisko jak na ostatni rok: rządzi zwykły handel monetami, ruchy są trwalsze.' : 'Typowo jak na ostatni rok.'}`, fx(l[1], 0) + '%', sh);
    }
    if (s30 != null) {
      const txt = p30 == null || !f.perp.length ? '' : s30 > 0 && p30 <= 0 ? 'Kupują monety, a kontrakty sprzedają: zdrowszy rodzaj popytu.' : s30 <= 0 && p30 > 0 ? 'Kupują tylko kontrakty, monety są sprzedawane: ruch na dźwigni.' : s30 > 0 ? 'Przewaga kupujących po obu stronach.' : 'Przewaga sprzedających po obu stronach.';
      head = txt;
      out += row('Kto był pilniejszy w 30 dniach (CVD)', `zakupy minus sprzedaż po cenie rynkowej. Monety ${sgn(s30, 1, ' mld')}${p30 == null || !f.perp.length ? '' : `, kontrakty ${sgn(p30, 1, ' mld')}`}, cena ${c30 == null ? '—' : sgn(c30, 0, '%')}. ${txt}`, sgn(s30, 1, ' mld USD'), sc.slice(-90));
    }
  }
  if (b) out += row(`Zlecenia czekające do ±${fx(b.pct, b.pct < 1 ? 2 : 1)}% od ceny`, `kupno ${fx(b.bid, 0)}, sprzedaż ${fx(b.ask, 0)} mln USD (Binance, monety). To zdjęcie z jednej chwili, a duże zlecenia często znikają.`, sgn(b.imb, 0, '%'));
  const g = dx && cexFunding.length ? dexGap(cexFunding, dx) : null;
  if (g) out += row('Finansowanie: giełda a DEX', `3 dni, rocznie: duża giełda ${sgn(g.cex, 1, '%')}, Hyperliquid ${sgn(g.dex, 1, '%')}. ${Math.abs(g.cex - g.dex) < 5 ? 'Podobnie po obu stronach.' : g.dex > g.cex ? 'Na giełdzie zdecentralizowanej gracze mocniej stawiają na wzrost.' : 'Na giełdzie zdecentralizowanej gracze są ostrożniejsi.'}`, sgn(g.cex - g.dex, 1, ' pp'));
  return out ? `<details data-lv-flow style="border-top:1px solid var(--d);padding:6px 0"${open ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Spot czy dźwignia<br><span class="sm">${head || 'skąd bierze się ruch ceny'}</span></span></summary>${out}</details>` : '';
}
