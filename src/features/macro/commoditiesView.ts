import { getData } from '../../core/store';
import { loadPair } from '../../core/pairData';
import { assetRisk, COMMODITIES, demandDestruction, dominoChain, fairYieldFromRatio, momentum, monthly, ratioMonthly } from '../../math/commodities';
import type { Point } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { goldFair } from '../../math/signals2412';
import { logBands } from '../../math/signals0201';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { mineralTension } from '../../math/signals2212';
import { dateUtc, esc, fx, live, navAttr, sgn } from '../ui';
import { riskColor } from '../risk/riskChartView';

/**
 * Surowce i energia: ryzyko 0–1 każdego surowca (cena miesięczna do średniej 4-letniej),
 * ranking siły (12 miesięcy) i proporcje, które Cowen i analitycy cykli surowcowych śledzą najczęściej.
 */
let gold: Point[] = [];
let goldLoading = false;
let xleTried = false;

function seriesOf(id: string): Point[] {
  if (id === 'GOLD') return monthly(gold);
  if (id === 'BTC') return monthly(getData().closes);
  const pts = getData().macro?.[id]?.pts ?? [];
  return id.startsWith('P') ? pts : monthly(pts);
}

export function mountCommodities(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Surowce i energia</h2><span class="chip">FRED · MFW · PAXG</span></div>
  <div class="sm" data-cm-lead style="margin:4px 0"></div><div data-cm-list></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Ryzyko 0–1 liczymy jak dla BTC: logarytm średniej ceny z miesiąca do średniej z 48 miesięcy, porównany z najniższym i najwyższym odczytem dotąd. 0 = surowiec historycznie tani względem trendu, 1 = drogi. Siła to zmiana w 12 miesięcy. W typowym późnym cyklu najpierw rośnie złoto, potem metale przemysłowe, a na końcu energia; drogie paliwo często poprzedza recesję. To obserwacja z historii, nie reguła. Ceny metali i uranu to miesięczne średnie MFW (z opóźnieniem ok. miesiąca), ropa i gaz dziennie z EIA przez FRED, złoto z tokenu PAXG.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Proporcje cyklu</h2><span class="chip">miesięcznie</span></div>
  <div class="pills" style="padding:6px 12px 0" data-cm-rp></div>
  <div data-cm-ch style="padding:0 4px"></div><div class="sm" data-cm-ro style="padding:4px 12px"></div><p class="sm" data-cm-rn style="padding:0 12px"></p></div>`;
  const RATIOS: Array<[string, string, string, string]> = [
    ['cu-au', 'Miedź / złoto', 'PCOPPUSDM', 'rośnie = rynek wierzy we wzrost gospodarczy; spada = strach. Często idzie razem z rentownością 10Y.'],
    ['oil-au', 'Ropa / złoto', 'DCOILWTICO', 'wysoko = presja inflacyjna z energii; skoki poprzedzały recesje.'],
    ['au-fair', 'Złoto: cena a model', 'GOLD', 'model liczy, ile złoto powinno się zmienić w 6 miesięcy przy danej zmianie dolara i realnej rentowności 10Y (TIPS).'],
    ['btc-au', 'BTC / złoto', 'BTC', 'ile uncji kosztuje 1 BTC: BTC kontra „stary” bezpieczny pieniądz.'],
    ['btc-xle', 'BTC / energetyka', 'BTC', 'BTC do spółek energetycznych (XLE). Spada = pieniądze idą z ryzyka do energii, typowe dla późnego cyklu i inflacji.'],
  ];
  let ratio = 'cu-au';
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-cm-ch]')!, [], { height: 220, xMode: 'time', logR: true, fmtR: (v) => fx(v, v < 10 ? 3 : 0), readout: el.querySelector<HTMLElement>('[data-cm-ro]') });
  let key = '';
  const draw = (): void => {
    if (!gold.length && !goldLoading) {
      goldLoading = true;
      loadPair('XAU/USD', '1w').then((r) => { gold = r.rows.map((k) => [k[0], k[4]] as Point); }).catch(() => undefined).finally(() => { goldLoading = false; el.dispatchEvent(new Event('cm-redraw')); });
    }
    const rows = COMMODITIES.map((c) => {
      const m = seriesOf(c.id);
      const r = assetRisk(m, Math.max(12, Math.min(48, Math.floor(m.length / 3))));
      return { c, last: m[m.length - 1], risk: r.length ? r[r.length - 1][1] : null, mom: momentum(m, 12) };
    });
    const ranked = rows.filter((r) => r.mom != null).sort((a, b) => b.mom! - a.mom!);
    el.querySelector<HTMLElement>('[data-cm-lead]')!.innerHTML = ranked.length ? `Najsilniejszy w 12 mies.: <b>${esc(ranked[0].c.name)}</b> (${sgn(ranked[0].mom, 0, '%')}), najsłabszy: <b>${esc(ranked[ranked.length - 1].c.name)}</b> (${sgn(ranked[ranked.length - 1].mom, 0, '%')})` : 'Pobieram ceny surowców…';
    const M = getData().macro ?? {};
    const dd = demandDestruction(seriesOf('PCOPPUSDM'), seriesOf('DCOILWTICO'), M.T10YIE?.pts ?? []);
    const dom = dominoChain([
      { name: 'BTC', m: monthly(getData().closes) }, { name: 'miedź', m: seriesOf('PCOPPUSDM') },
      { name: 'ropa', m: seriesOf('DCOILWTICO') }, { name: 'S&P 500', m: monthly(M.SP500?.pts ?? []) },
    ]);
    const nDown = dom.filter((d) => d.down).length;
    const lead = el.querySelector<HTMLElement>('[data-cm-lead]')!;
    if (dd.risk != null) lead.innerHTML += `<div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--d)"><div class="row"><span>Surowce przemysłowe (miedź + ropa)</span><b style="color:${riskColor(dd.risk)}">ryzyko ${fx(dd.risk, 2)}</b></div>
      <div class="sm">6 mies.: miedź ${sgn(dd.cu6, 0, '%')}, ropa ${sgn(dd.oil6, 0, '%')} · oczekiwana inflacja 3 mies. ${dd.be3 == null ? '—' : sgn(dd.be3, 2, ' pp')}. ${dd.state === 'destruction' ? '<b>Destrukcja popytu:</b> metale i paliwo tanieją razem z oczekiwaną inflacją, gospodarka hamuje.' : dd.state === 'reflation' ? 'Reflacja: popyt na surowce rośnie razem z oczekiwaną inflacją.' : 'Obraz mieszany, bez wyraźnej destrukcji popytu.'}</div>
      <div class="sm" style="margin-top:4px">Kaskada (3 mies.): ${dom.map((d) => `${d.down ? '▼' : '▲'} ${esc(d.name)} ${sgn(d.mom, 0, '%')}`).join(' → ')}. ${nDown === 0 ? 'Żadna kostka nie upadła.' : dom.every((d, i) => i >= nDown ? !d.down : d.down) ? `Domino przewraca się po kolei (${nDown} z 4): BTC często prowadzi resztę.` : `${nDown} z 4 w trendzie spadkowym, nie po kolei.`}</div></div>`;
    // sugestia #262.2: napięcie surowcowo-handlowe. Darmowych danych o zapasach minerałów nie ma, więc ceny metali + cła.
    const mt = mineralTension(['PCOPPUSDM', 'PNICKUSDM', 'PTINUSDM', 'PALUMUSDM'].map(seriesOf), M.EPUTRADE?.pts ?? []);
    if (mt) lead.innerHTML += `<div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--d)"><div class="row"><span>Napięcie surowcowo-handlowe</span><b class="${mt.score >= 75 ? 'er' : mt.score >= 55 ? 'wa' : ''}">${fx(mt.score, 0)}/100</b></div>
      <div class="sm">Metale do elektroniki i sieci (miedź, nikiel, cyna, aluminium) r/r ${sgn(mt.metalsYoy, 0, '%')}, wyżej niż w ${fx(mt.metals, 0)}% historii · niepewność handlowa wyżej niż w ${fx(mt.trade, 0)}%. ${mt.score >= 75 && mt.metals >= 50 ? 'Metale drożeją i trwa spór handlowy: ryzyko inflacji kosztowej i opóźnień w dostawach chipów.' : mt.metals < 50 && mt.trade >= 75 ? 'Spór handlowy trwa, ale metale nie drożeją: rynek nie widzi niedoboru.' : 'Bez wyraźnego napięcia w obu miejscach naraz.'} Darmowych danych o zapasach minerałów krytycznych nie ma. Dane do ${dateUtc(mt.at)}.</div>
      <a href="#" class="sm" ${navAttr({ page: 'analiza', feat: 'rates' })}>Podaż obligacji i dług AI: Stopy i spready ›</a></div>`;
    el.querySelector<HTMLElement>('[data-cm-list]')!.innerHTML = ['energia', 'metale', 'szlachetne'].map((g) => `<div class="sm" style="margin:8px 0 2px;text-transform:uppercase;letter-spacing:.05em">${g}</div>` + rows.filter((r) => r.c.group === g).map((r) => `<div style="padding:6px 0;border-top:1px solid var(--d)"><div class="row"><span>${esc(r.c.name)}</span><span><b>${r.last ? fx(r.last[1], r.last[1] < 20 ? 2 : 0) : '—'}</b> <span class="sm">${esc(r.c.unit)}</span></span></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin:4px 0"><div style="height:6px;width:${(r.risk ?? 0) * 100}%;background:${riskColor(r.risk ?? 0)};border-radius:3px"></div></div>
      <div class="sm">ryzyko ${r.risk == null ? '—' : fx(r.risk, 2)} · 12 mies. ${sgn(r.mom, 0, '%')} · ${esc(r.c.note)}</div></div>`).join('')).join('');
    el.querySelector<HTMLElement>('[data-cm-rp]')!.innerHTML = RATIOS.map(([id, l]) => `<button data-cmr="${id}" class="${ratio === id ? 'on' : ''}">${l}</button>`).join('');
    el.querySelectorAll<HTMLElement>('[data-cmr]').forEach((b) => (b.onclick = () => { ratio = b.dataset.cmr!; key = ''; draw(); }));
    const def = RATIOS.find((r) => r[0] === ratio)!;
    if (ratio === 'au-fair') {
      const gm = monthly(gold), f = goldFair(gm, monthly(M.DTWEXBGS?.pts ?? []), monthly(M.DFII10?.pts ?? []));
      const g = f?.gap.at(-1)?.[1] ?? null, k = `au-fair|${gm.length}|${f?.fair.length}`;
      el.querySelector<HTMLElement>('[data-cm-rn]')!.innerHTML = esc(def[3]) + (!f || g == null ? '<br>Czekam na dane o złocie, dolarze i TIPS.' :
        `<br><b>Złoto jest ${sgn(g, 0, '%')} ${g >= 0 ? 'nad' : 'pod'} modelem.</b> ${g <= f.cheap ? 'To najtańsze 10% historii: strefa okazji, często wymuszona wyprzedaż.' : `Strefa okazji zaczyna się ${sgn(f.cheap, 0, '%')} (najtańsze 10% historii).`}<br>Dopasowanie R² ${fx(f.r2, 2)}${f.r2 < 0.2 ? ', czyli słabe: dolar i stopy tłumaczą dziś małą część ruchów złota, traktuj to jako ciekawostkę' : ''}.<br>Złoto z tokenu PAXG od 2019 r.`);
      if (f && k !== key) {
        key = k;
        chart.setSeries([
          { name: 'Złoto', color: '#f59e0b', pts: gm.filter(([t]) => t >= f.fair[0][0]), axis: 'R', width: 2, fmt: (v) => fx(v, 0) },
          { name: 'Wartość z modelu', color: '#38bdf8', pts: f.fair, axis: 'R', dash: [4, 3], fmt: (v) => fx(v, 0) },
        ]);
        chart.setView(f.fair[0][0], f.fair[f.fair.length - 1][0] + 40 * 86_400_000);
      }
      return;
    }
    if (ratio === 'btc-xle') {
      // sugestie #329.2, #330.8, #331.4: proporcja z pasami odchylenia, żeby było widać, kiedy jest skrajnie
      if (!xleTried) { xleTried = true; void loadEquity('XLE').then((p) => { if (p.length) el.dispatchEvent(new Event('cm-redraw')); }); }
      const r = ratioMonthly(seriesOf('BTC'), monthly(cachedEquity('XLE'))), b = logBands(r, 24), k = `btc-xle|${r.length}`;
      el.querySelector<HTMLElement>('[data-cm-rn]')!.innerHTML = esc(def[3]) + (!b ? '<br>Czekam na ceny XLE.' : `<br><b>Dziś ${sgn(b.z, 1, 'σ')} od średniej z 24 miesięcy.</b> ${b.z <= -1.5 ? 'BTC jest wyjątkowo słaby wobec energetyki; w takich miejscach kończyły się bessy, ale dopiero zwrot w górę to potwierdza.' : b.z >= 1.5 ? 'BTC jest wyjątkowo mocny wobec energetyki; tak bywało blisko szczytów.' : 'W zwykłym zakresie.'} Pasy: ±1σ i ±2σ, liczone w logarytmach.`);
      if (b && k !== key) {
        key = k;
        const band = (name: string, pts: Point[], color: string) => ({ name, color, pts, axis: 'R' as const, width: 1, dash: [4, 3], fmt: (v: number) => fx(v, 0) });
        chart.setSeries([
          { name: def[1], color: '#f59e0b', pts: r, axis: 'R', width: 1.8, fmt: (v) => fx(v, 0) }, band('Średnia 24 mies.', b.mid, '#94a3b8'),
          band('+1σ', b.hi1, 'rgba(56,189,248,.6)'), band('−1σ', b.lo1, 'rgba(56,189,248,.6)'), band('+2σ', b.hi2, 'rgba(248,113,113,.6)'), band('−2σ', b.lo2, 'rgba(34,197,94,.6)'),
        ]);
        chart.setView(r[0][0], r[r.length - 1][0] + 40 * 86_400_000);
      }
      return;
    }
    const num = def[2] === 'BTC' ? monthly(getData().closes) : seriesOf(def[2]);
    const pts = ratioMonthly(num, monthly(gold));
    // pomysł 18.12.2026 (Jeffrey Gundlach): miedź/złoto jako „uczciwa” rentowność 10Y, na wspólnym wykresie
    const y10m = ratio === 'cu-au' ? monthly(getData().macro?.DGS10?.pts ?? []) : [];
    const fy = ratio === 'cu-au' ? fairYieldFromRatio(pts, y10m) : { fair: [], gap: null, r2: null };
    el.querySelector<HTMLElement>('[data-cm-rn]')!.innerHTML = esc(def[3]) + (fy.gap == null ? '' :
      `<br><b>10Y wg miedź/złoto:</b> rentowność jest ${sgn(fy.gap, 2, ' pp')} ${fy.gap >= 0 ? 'powyżej' : 'poniżej'} wartości z modelu (${fy.gap >= 0.5 ? 'obligacje tanie względem gospodarki, rynek boi się długu lub inflacji' : fy.gap <= -0.5 ? 'obligacje drogie: rynek gra spowolnienie mocniej niż surowce' : 'zgodnie z gospodarką'}). Dopasowanie R² ${fx(fy.r2, 2)}. Metoda Jeffreya Gundlacha (DoubleLine); linie: 10Y i 10Y z modelu (lewa oś).`);
    const k = `${ratio}|${pts.length}|${y10m.length}`;
    if (k !== key && pts.length) {
      key = k;
      chart.setSeries([
        { name: def[1], color: '#f59e0b', pts, axis: 'R', width: 1.5, fmt: (v) => fx(v, v < 10 ? 3 : 1) },
        ...(fy.fair.length ? [
          { name: '10Y', color: '#38bdf8', pts: y10m.filter(([t]) => t >= pts[0][0]), axis: 'L' as const, fmt: (v: number) => fx(v, 2) + '%' },
          { name: '10Y z modelu', color: '#38bdf8', pts: fy.fair, axis: 'L' as const, dash: [4, 3], fmt: (v: number) => fx(v, 2) + '%' },
        ] : []),
      ]);
      chart.setView(pts[0][0], pts[pts.length - 1][0] + 40 * 86_400_000);
    }
  };
  live(el, draw);
}
