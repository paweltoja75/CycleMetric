import { getData } from '../../core/store';
import { changeOver, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { rateExpectations } from '../../math/fedCycles';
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
  <details><summary class="row" style="min-height:44px;cursor:pointer"><span>Czego rynek oczekuje od Fed<br><span class="sm" data-r-exs>3, 6, 12 i 24 mies.</span></span><span class="chip">bony</span></summary><div data-r-exp></div>
  <p class="sm">Rentowność bonu na 3, 6, 12 i 24 miesiące to mniej więcej średnia stopa, jakiej rynek oczekuje do tego terminu. Porównuję ją z dzisiejszą efektywną stopą Fed (EFFR). Zakładam, że stopa zmienia się równomiernie, więc stopa na końcu terminu ≈ EFFR + 2 × różnica. Liczba ruchów to ta zmiana w krokach po 0,25 pp (minus = obniżki). To przybliżenie z darmowych danych FRED, nie CME FedWatch (ono jest płatne), i nie uwzględnia premii terminowej.</p></details>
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
    const y1 = M.DGS1?.pts;
    const hy = M.BAMLH0A0HYM2?.pts;
    const ccc = M.BAMLH0A3HYC?.pts;
    const gap = last(y2) != null && last(fed) != null ? (last(y2) as number) - (last(fed) as number) : null;
    el.querySelector<HTMLElement>('[data-r-tiles]')!.innerHTML =
      tile('Stopa Fed (górna granica)', last(fed), fed ? changeOver(fed, 91) : null, '%') +
      tile('Rentowność 2Y', last(y2), y2 ? changeOver(y2, 91) : null, '%') +
      tile('Rentowność 10Y', last(y10), y10 ? changeOver(y10, 91) : null, '%') +
      `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>2Y minus Fed<br><span class="sm">${gapText(gap)}</span></span><b>${gap == null ? '—' : sgn(gap, 2, ' pp')}</b></div>`;
    const effr = last(M.DFF?.pts) ?? (last(fed) != null && last(M.DFEDTARL?.pts) != null ? ((last(fed) as number) + (last(M.DFEDTARL?.pts) as number)) / 2 : null);
    const ex = effr == null ? [] : rateExpectations(effr, [
      { label: '3 mies.', months: 3, v: last(M.DGS3MO?.pts) },
      { label: '6 mies.', months: 6, v: last(M.DGS6MO?.pts) },
      { label: '12 mies.', months: 12, v: last(y1) },
      { label: '24 mies.', months: 24, v: last(y2) },
    ]);
    const mv = (n: number): string => (Math.abs(n) < 0.5 ? 'bez zmian' : `${n < 0 ? 'obniżki' : 'podwyżki'}: ok. ${fx(Math.abs(n), Math.abs(n) % 1 ? 1 : 0)}`);
    const y12 = ex.find((e) => e.months === 12);
    el.querySelector<HTMLElement>('[data-r-exs]')!.textContent = y12 ? `za rok: ${mv(y12.moves)} (≈ ${fx(effr! + 2 * y12.diff, 2)}%)` : '3, 6, 12 i 24 mies.';
    el.querySelector<HTMLElement>('[data-r-exp]')!.innerHTML = effr == null || !ex.length ? '<p class="sm">Czekam na dane FRED.</p>' :
      `<div class="row sm" style="min-height:32px"><span>EFFR dziś: <b>${fx(effr, 2)}%</b></span></div>` +
      ex.map((e) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Za ${esc(e.label)}<br><span class="sm">bon ${fx(e.yield, 2)}% · ${sgn(e.diff, 2, ' pp')} vs EFFR</span></span><span style="text-align:right"><b>≈ ${fx(effr + 2 * e.diff, 2)}%</b><br><span class="sm">${mv(e.moves)}</span></span></div>`).join('');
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
