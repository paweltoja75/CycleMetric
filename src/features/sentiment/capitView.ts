import { getData } from '../../core/store';
import type { Kline } from '../../core/dataClient';
import { CAPIT_DAILY, CAPIT_WEEKLY, capitStats, findCapitulations, type CapitEvent, type CapitOpts } from '../../math/capitulation';
import type { Point } from '../../math/stats';
import { cachedAggVolume, loadAggVolume } from '../../core/aggVolume';
import { FLUSH_WINDOW, volumeFlush, weekVolumeRatio } from '../../math/signals2212';
import { SPLIT, dailyCapitulations } from './crowdSignals';
import { capMedian, capWeeks } from '../../math/signals2412';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, fx, live, sgn, usd } from '../ui';

/**
 * Świece kapitulacyjne i dryf po kapitulacji (sugestie z odcinka Cowena „The Nature of Capitulations”).
 * Teza: po świecy kapitulacyjnej z dużym wolumenem BTC zwykle nie odbija od razu, tylko przez 2–4 tygodnie
 * dryfuje słabo. Tu sprawdzamy to na całej historii BTC/USD (Bitstamp 2011–2017 + Binance).
 */
let tf: 'D' | 'W' = 'D';

function median(a: number[]): number | null {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Mediana ścieżki ceny po zdarzeniach (cena / cena kapitulacji − 1, %), świeca po świecy. */
function medianPath(k: Kline[], ev: CapitEvent[], len: number): Point[] {
  const out: Point[] = [];
  for (let b = 0; b <= len; b++) {
    const v = ev.filter((e) => e.idx + b < k.length).map((e) => (k[e.idx + b][4] / e.close - 1) * 100);
    const m = median(v);
    if (m != null && v.length >= 3) out.push([b, m]);
  }
  return out;
}

/** Licznik okna 14–21 dni po tygodniu z wolumenem ≥ 3× średniej i potwierdzenie ze wszystkich giełd (#256.2, #256.5, #256.7). */
function flushHtml(weekly: Kline[]): string {
  const f = volumeFlush(weekly, Date.now(), 3, 20, SPLIT);
  const all = weekVolumeRatio(cachedAggVolume());
  const st = f && { przed: `okno otworzy się za ${FLUSH_WINDOW[0] - f.days} dni`, okno: `okno trwa, zamknie się za ${FLUSH_WINDOW[1] - f.days} dni`, po: 'okno minęło' }[f.phase];
  return `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Okno dna 14–21 dni po wyrzucie wolumenu<br><span class="sm">${f ? `tydzień od ${dateUtc(f.t)}: wolumen ${fx(f.ratio, 1)}× średniej z 20 tygodni, ${f.days} dni od zamknięcia` : 'brak spadkowego tygodnia z wolumenem 3× średniej na Binance (od 2017)'}</span></span><b class="${f?.phase === 'okno' ? 'ok' : ''}" style="text-align:right">${st ?? '—'}</b></div>
  ${all ? `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Obrót na wszystkich giełdach<br><span class="sm">ostatnie 7 dni do średniej z 20 tygodni (CoinMarketCap); potwierdza, czy skok nie jest tylko na Binance</span></span><b class="${all.ratio >= 2 ? 'ok' : ''}">${fx(all.ratio, 2)}×</b></div>` : ''}`;
}

/** Tygodnie z dużym wolumenem i długim dolnym knotem (sugestie #268.3, #268.6). */
function wickHtml(weekly: Kline[]): string {
  const w = capWeeks(weekly, Date.now(), SPLIT), l = w[w.length - 1];
  if (!l) return '';
  const m = (k: 'r4' | 'r12' | 'r52', n: string): string => { const x = capMedian(w, k); return x.med == null ? '' : `${n} ${sgn(x.med, 0, '%')} (${x.n})`; };
  return `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Tydzień kapitulacji: wolumen i knot<br><span class="sm">ostatni od ${dateUtc(l.t)}: wolumen ${fx(l.ratio, 1)}× średniej, dolny knot ${fx(l.wick * 100, 0)}% świecy<br>Mediana BTC po takim tygodniu (w nawiasie liczba przypadków):<br>${[m('r4', '4 tyg.'), m('r12', '12 tyg.'), m('r52', 'rok')].filter(Boolean).join(' · ')}</span></span><b>${w.length}×</b></div>`;
}

export function mountCapitulation(el: HTMLElement): void {
  el.innerHTML = `<details class="card" data-cp-box><summary style="min-height:48px;cursor:pointer"><div class="row" style="display:inline-flex;width:calc(100% - 20px)"><span><b>Kapitulacje i dryf</b><br><span class="sm" data-cp-sum>liczę…</span></span><span class="chip">szczegóły</span></div></summary>
  <div class="pills" data-cp-tf>${(['D', 'W'] as const).map((x) => `<button data-cpt="${x}" class="${x === tf ? 'on' : ''}">${x === 'D' ? 'Dzienne' : 'Tygodniowe'}</button>`).join('')}</div>
  <div data-cp-now></div><div data-cp-stats></div>
  <div class="row" style="margin-top:10px"><b>Dryf po kapitulacji</b><span class="chip">mediana</span></div>
  <div data-cp-ch style="margin:0 -12px"></div><div class="sm" data-cp-ro></div>
  <p class="sm">Biała: mediana zmiany ceny po wszystkich kapitulacjach (0 = zamknięcie świecy kapitulacji). Pomarańczowa: ostatnia kapitulacja.</p>
  <details><summary class="sm">Ostatnie kapitulacje</summary><div data-cp-list></div></details>
  <details><summary class="sm">Jak to liczę</summary><p class="sm">Kapitulacja to spadkowa świeca (zamknięcie niżej niż otwarcie), której wolumen jest co najmniej o 2 odchylenia standardowe wyższy od średniej z poprzednich 90 dni (albo 26 tygodni). Kolejne takie świece w ciągu 14 dni (4 tygodni) liczą się jako jedna. Dryf to to, co cena robiła potem: zmiana po 1–4 tygodniach, najgłębszy dołek i po ilu dniach wypadł. Wolumen z Bitstamp (do 08.2017) i Binance liczony osobno, bo to inne giełdy. Ten sam sygnał zasila warunek „Była kapitulacja” w Obserwacji dna. To historia, nie prognoza.</p></details></details>`;
  const box = el.querySelector<HTMLDetailsElement>('[data-cp-box]')!;
  let chart: MultiChart | null = null;
  let reset = false;
  const draw = (): void => {
    const D = getData();
    const k = tf === 'D' ? D.daily : D.weekly;
    const o: CapitOpts = tf === 'D' ? { ...CAPIT_DAILY, splitAt: SPLIT } : CAPIT_WEEKLY;
    const unit = tf === 'D' ? 'dni' : 'tyg.';
    const sum = el.querySelector<HTMLElement>('[data-cp-sum]')!;
    const dEv = dailyCapitulations();
    const dl = dEv[dEv.length - 1];
    sum.textContent = dl ? `ostatnia ${dateUtc(dl.t)}, ${Math.floor((Date.now() - dl.t) / 86_400_000)} dni temu` : D.daily.length ? 'brak kapitulacji w historii' : 'czekam na świece BTC';
    if (!box.open) return;
    if (k.length < o.win + 10) {
      el.querySelector<HTMLElement>('[data-cp-now]')!.innerHTML = '<p class="sm">Czekam na świece BTC.</p>';
      return;
    }
    const ev = tf === 'D' ? dEv : findCapitulations(k, o);
    const st = capitStats(ev, o.horizons.length);
    const lastEv = ev[ev.length - 1];
    const lastIdx = k.length - 1;
    let now = '';
    if (lastEv) {
      const ago = lastIdx - lastEv.idx;
      const drift = (k[lastIdx][4] / lastEv.close - 1) * 100;
      const active = ago <= o.depthWin;
      now = `<div class="row" style="min-height:52px"><span>Ostatnia kapitulacja<br><span class="sm">${dateUtc(lastEv.t)} · ${ago} ${unit} temu · wolumen ${fx(lastEv.z, 1)}σ</span></span><span style="text-align:right"><b>${sgn(drift, 1, '%')}</b><br><span class="sm">od zamknięcia ${usd(lastEv.close)}</span></span></div>
      <p class="sm" style="margin:4px 0">${active ? `Trwa okno dryfu (${o.depthWin} ${unit}). Historycznie mediana dołka po kapitulacji to ${st.medDepth == null ? '—' : sgn(st.medDepth, 1, '%')} po ok. ${st.medBarsToLow == null ? '—' : fx(st.medBarsToLow, 0)} ${unit}.` : 'Okno dryfu po ostatniej kapitulacji już minęło.'}</p>`;
    }
    el.querySelector<HTMLElement>('[data-cp-now]')!.innerHTML = (now || '<p class="sm">Brak kapitulacji w historii przy tym progu.</p>') + flushHtml(D.weekly) + wickHtml(D.weekly);
    const hl = o.horizons.map((h) => `${h} ${unit}`);
    el.querySelector<HTMLElement>('[data-cp-stats]')!.innerHTML = `<div class="sm" style="margin-top:6px">Na ${st.n} zakończonych kapitulacjach:</div>
      ${hl.map((h, i) => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>Po ${esc(h)}</span><span style="text-align:right"><b>${st.medFwd[i] == null ? '—' : sgn(st.medFwd[i]!, 1, '%')}</b> <span class="sm">mediana · niżej w ${st.lowerPct[i] == null ? '—' : fx(st.lowerPct[i]!, 0)}%</span></span></div>`).join('')}
      <div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>Niższy dołek w ${o.depthWin} ${unit}</span><b>${st.lowerLowPct == null ? '—' : fx(st.lowerLowPct, 0) + '% przypadków'}</b></div>`;
    const len = o.depthWin;
    const ls: LineSeries[] = [{ name: 'Mediana', color: '#f2f5fa', width: 2, axis: 'R', pts: medianPath(k, ev.filter((e) => e.complete), len), fmt: (v) => sgn(v, 1, '%') }];
    if (lastEv) ls.push({ name: 'Ostatnia ' + dateUtc(lastEv.t), color: '#f59e0b', axis: 'R', pts: k.slice(lastEv.idx, lastEv.idx + len + 1).map((c, b) => [b, (c[4] / lastEv.close - 1) * 100] as Point), fmt: (v) => sgn(v, 1, '%') });
    if (!chart) {
      chart = new MultiChart(el.querySelector<HTMLElement>('[data-cp-ch]')!, [], {
        height: 200, xMode: 'number', xLabel: (x) => `${Math.round(x)} ${tf === 'D' ? 'd' : 'tyg.'}`, fmtR: (v) => sgn(v, Math.abs(v) < 10 ? 1 : 0, '%'), hlinesR: [{ y: 0 }], view: [0, len], readout: el.querySelector<HTMLElement>('[data-cp-ro]'),
      });
    }
    chart.setSeries(ls.filter((x) => x.pts.length), !reset);
    reset = false;
    el.querySelector<HTMLElement>('[data-cp-list]')!.innerHTML = ev.slice(-8).reverse().map((e) =>
      `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${dateUtc(e.t)}<br><span class="sm">świeca ${sgn(e.candlePct, 1, '%')} · ${fx(e.z, 1)}σ</span></span><span style="text-align:right"><b>${e.fwd[o.horizons.length - 1] == null ? 'w toku' : sgn(e.fwd[o.horizons.length - 1]!, 1, '%')}</b><br><span class="sm">po ${o.horizons[o.horizons.length - 1]} ${unit} · dołek ${e.depth == null ? '—' : sgn(e.depth, 1, '%')}</span></span></div>`).join('') || '<p class="sm">Brak.</p>';
  };
  box.addEventListener('toggle', () => { draw(); if (box.open) void loadAggVolume().then(draw); });
  el.querySelectorAll<HTMLElement>('[data-cpt]').forEach((b) => (b.onclick = () => {
    tf = b.dataset.cpt as 'D' | 'W';
    el.querySelectorAll('[data-cpt]').forEach((x) => x.classList.toggle('on', x === b));
    reset = true;
    draw();
  }));
  live(el, draw);
}
