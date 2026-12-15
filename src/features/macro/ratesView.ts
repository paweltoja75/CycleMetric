import { getData } from '../../core/store';
import { changeOver, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { DAY, esc, fx, live, sgn } from '../ui';

/**
 * Stopy i kredyt. Fed zwykle podąża za rentownością 2Y (rynek wycenia przyszłą stopę),
 * a 10Y wyznacza „cenę pieniądza” dla wszystkich aktywów. Spready HY i CCC pokazują stres kredytowy.
 */

const last = (s: Point[] | undefined): number | null => (s && s.length ? s[s.length - 1][1] : null);

function gapText(gap: number | null): string {
  if (gap == null) return 'brak danych';
  if (gap > 0.25) return 'rynek wycenia podwyżki albo dłużej wysokie stopy';
  if (gap < -0.25) return 'rynek wycenia obniżki stóp';
  return 'rynek nie oczekuje dużych zmian stóp';
}

export function mountRates(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Stopy procentowe</h2><span class="chip">FRED</span></div><div data-r-tiles></div>
  <details><summary class="sm">Jak czytać</summary><p class="sm">Rentowność 2-letnich obligacji to dobre przybliżenie, gdzie rynek widzi stopę Fed za rok. Gdy 2Y jest wyraźnie nad stopą Fed, rynek wycenia podwyżki. Fed historycznie podąża za 2Y. Wysoka i rosnąca 10Y dyskontuje przyszłe zyski wszystkich aktywów, co zwykle szkodzi BTC i akcjom wzrostowym. Szczyt jastrzębiego tonu Fed często zbiegał się z dołkiem BTC.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Fed, 2Y i 10Y</h2><span class="chip">pinch-zoom</span></div><div data-r-ch1 style="padding:0 4px"></div><div class="sm" data-r-ro1 style="padding:4px 12px"></div></div>
  <div class="card"><div class="row"><h2>Stres kredytowy</h2><span class="chip">spready</span></div><div data-r-cr></div>
  <p class="sm">Różnica oprocentowania obligacji śmieciowych i rządowych. Rosnący spread = rynek boi się bankructw, ryzyko ucieka. Najpierw zwykle rośnie CCC (najsłabsze firmy).</p></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Spready HY i CCC</h2><span class="chip">pinch-zoom</span></div><div data-r-ch2 style="padding:0 4px"></div><div class="sm" data-r-ro2 style="padding:4px 12px"></div></div>`;
  const view: [number, number] = [Date.now() - 5 * 365 * DAY, Date.now() + 20 * DAY];
  const c1 = new MultiChart(el.querySelector<HTMLElement>('[data-r-ch1]')!, [], { height: 220, xMode: 'time', fmtR: (v) => fx(v, 1) + '%', readout: el.querySelector<HTMLElement>('[data-r-ro1]'), view });
  const c2 = new MultiChart(el.querySelector<HTMLElement>('[data-r-ch2]')!, [], { height: 200, xMode: 'time', fmtR: (v) => fx(v, 1), readout: el.querySelector<HTMLElement>('[data-r-ro2]'), view });
  const tile = (name: string, v: number | null, ch: number | null, suf: string, d = 2): string =>
    `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${esc(name)}</span><span style="text-align:right"><b>${v == null ? '—' : fx(v, d) + suf}</b><br><span class="sm">3 mies.: ${ch == null ? '—' : sgn(ch, 2, ' pp')}</span></span></div>`;
  const draw = (): void => {
    const M = getData().macro ?? {};
    const fed = M.DFEDTARU?.pts;
    const y2 = M.DGS2?.pts;
    const y10 = M.DGS10?.pts;
    const hy = M.BAMLH0A0HYM2?.pts;
    const ccc = M.BAMLH0A3HYC?.pts;
    const gap = last(y2) != null && last(fed) != null ? (last(y2) as number) - (last(fed) as number) : null;
    el.querySelector<HTMLElement>('[data-r-tiles]')!.innerHTML =
      tile('Stopa Fed (górna granica)', last(fed), fed ? changeOver(fed, 91) : null, '%') +
      tile('Rentowność 2Y', last(y2), y2 ? changeOver(y2, 91) : null, '%') +
      tile('Rentowność 10Y', last(y10), y10 ? changeOver(y10, 91) : null, '%') +
      `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>2Y minus Fed<br><span class="sm">${gapText(gap)}</span></span><b>${gap == null ? '—' : sgn(gap, 2, ' pp')}</b></div>`;
    el.querySelector<HTMLElement>('[data-r-cr]')!.innerHTML =
      tile('Spread HY', last(hy), hy ? changeOver(hy, 91) : null, ' pp') + tile('Spread CCC i niżej', last(ccc), ccc ? changeOver(ccc, 91) : null, ' pp');
    const l1: LineSeries[] = [
      { name: 'Fed', color: '#f2f5fa', pts: fed ?? [], axis: 'R', width: 2, fmt: (v) => fx(v, 2) + '%' },
      { name: '2Y', color: '#f59e0b', pts: y2 ?? [], axis: 'R', fmt: (v) => fx(v, 2) + '%' },
      { name: '10Y', color: '#38bdf8', pts: y10 ?? [], axis: 'R', fmt: (v) => fx(v, 2) + '%' },
    ];
    const l2: LineSeries[] = [
      { name: 'HY', color: '#a78bfa', pts: hy ?? [], axis: 'R', fmt: (v) => fx(v, 2) },
      { name: 'CCC', color: '#ef4444', pts: ccc ?? [], axis: 'R', fmt: (v) => fx(v, 2) },
    ];
    c1.setSeries(l1.filter((l) => l.pts.length));
    c2.setSeries(l2.filter((l) => l.pts.length));
  };
  live(el, draw);
}
