import { getData } from '../../core/store';
import type { Kline } from '../../core/dataClient';
import { CAPIT_DAILY, CAPIT_WEEKLY, capitStats, findCapitulations, type CapitEvent, type CapitOpts } from '../../math/capitulation';
import type { Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, fx, live, sgn, usd } from '../ui';

/**
 * Świece kapitulacyjne i dryf po kapitulacji (sugestie z odcinka Cowena „The Nature of Capitulations”).
 * Teza: po świecy kapitulacyjnej z dużym wolumenem BTC zwykle nie odbija od razu, tylko przez 2–4 tygodnie
 * dryfuje słabo. Tu sprawdzamy to na całej historii BTC/USD (Bitstamp 2011–2017 + Binance).
 */
let tf: 'D' | 'W' = 'D';
const SPLIT = Date.UTC(2017, 7, 17);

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

export function mountCapitulation(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Świece kapitulacyjne</h2><span class="chip">wolumen ≥ 2σ</span></div>
  <div class="pills" data-cp-tf>${(['D', 'W'] as const).map((x) => `<button data-cpt="${x}" class="${x === tf ? 'on' : ''}">${x === 'D' ? 'Dzienne' : 'Tygodniowe'}</button>`).join('')}</div>
  <div data-cp-now></div><div data-cp-stats></div>
  <details><summary class="sm">Jak to liczę</summary><p class="sm">Kapitulacja to spadkowa świeca (zamknięcie niżej niż otwarcie), której wolumen jest co najmniej o 2 odchylenia standardowe wyższy od średniej z poprzednich 90 dni (albo 26 tygodni). Kolejne takie świece w ciągu 14 dni (4 tygodni) liczą się jako jedna. Dryf to to, co cena robiła potem: zmiana po 1–4 tygodniach, najgłębszy dołek i po ilu dniach wypadł. Wolumen z Bitstamp (do 08.2017) i Binance liczony osobno, bo to inne giełdy. To historia, nie prognoza.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Dryf po kapitulacji</h2><span class="chip">mediana</span></div>
  <div data-cp-ch style="padding:0 4px"></div><div class="sm" data-cp-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Biała: mediana zmiany ceny po wszystkich kapitulacjach (0 = zamknięcie świecy kapitulacji). Pomarańczowa: ostatnia kapitulacja.</p></div>
  <div class="card"><div class="row"><h2>Ostatnie kapitulacje</h2><span class="chip">historia</span></div><div data-cp-list></div></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-cp-ch]')!, [], {
    height: 200, xMode: 'number', xLabel: (x) => `${Math.round(x)} ${tf === 'D' ? 'd' : 'tyg.'}`, fmtR: (v) => sgn(v, Math.abs(v) < 10 ? 1 : 0, '%'), hlinesR: [{ y: 0 }], view: [0, 28], readout: el.querySelector<HTMLElement>('[data-cp-ro]'),
  });
  let reset = false;
  const draw = (): void => {
    const D = getData();
    const k = tf === 'D' ? D.daily : D.weekly;
    const o: CapitOpts = tf === 'D' ? { ...CAPIT_DAILY, splitAt: SPLIT } : CAPIT_WEEKLY;
    const unit = tf === 'D' ? 'dni' : 'tyg.';
    if (k.length < o.win + 10) {
      el.querySelector<HTMLElement>('[data-cp-now]')!.innerHTML = '<p class="sm">Czekam na świece BTC.</p>';
      return;
    }
    const ev = findCapitulations(k, o);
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
    el.querySelector<HTMLElement>('[data-cp-now]')!.innerHTML = now || '<p class="sm">Brak kapitulacji w historii przy tym progu.</p>';
    const hl = o.horizons.map((h) => `${h} ${unit}`);
    el.querySelector<HTMLElement>('[data-cp-stats]')!.innerHTML = `<div class="sm" style="margin-top:6px">Na ${st.n} zakończonych kapitulacjach:</div>
      ${hl.map((h, i) => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>Po ${esc(h)}</span><span style="text-align:right"><b>${st.medFwd[i] == null ? '—' : sgn(st.medFwd[i]!, 1, '%')}</b> <span class="sm">mediana · niżej w ${st.lowerPct[i] == null ? '—' : fx(st.lowerPct[i]!, 0)}%</span></span></div>`).join('')}
      <div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>Niższy dołek w ${o.depthWin} ${unit}</span><b>${st.lowerLowPct == null ? '—' : fx(st.lowerLowPct, 0) + '% przypadków'}</b></div>`;
    const len = o.depthWin;
    const ls: LineSeries[] = [{ name: 'Mediana', color: '#f2f5fa', width: 2, axis: 'R', pts: medianPath(k, ev.filter((e) => e.complete), len), fmt: (v) => sgn(v, 1, '%') }];
    if (lastEv) ls.push({ name: 'Ostatnia ' + dateUtc(lastEv.t), color: '#f59e0b', axis: 'R', pts: k.slice(lastEv.idx, lastEv.idx + len + 1).map((c, b) => [b, (c[4] / lastEv.close - 1) * 100] as Point), fmt: (v) => sgn(v, 1, '%') });
    chart.setSeries(ls.filter((s) => s.pts.length), !reset);
    reset = false;
    el.querySelector<HTMLElement>('[data-cp-list]')!.innerHTML = ev.slice(-8).reverse().map((e) =>
      `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${dateUtc(e.t)}<br><span class="sm">świeca ${sgn(e.candlePct, 1, '%')} · ${fx(e.z, 1)}σ</span></span><span style="text-align:right"><b>${e.fwd[o.horizons.length - 1] == null ? 'w toku' : sgn(e.fwd[o.horizons.length - 1]!, 1, '%')}</b><br><span class="sm">po ${o.horizons[o.horizons.length - 1]} ${unit} · dołek ${e.depth == null ? '—' : sgn(e.depth, 1, '%')}</span></span></div>`).join('') || '<p class="sm">Brak.</p>';
  };
  el.querySelectorAll<HTMLElement>('[data-cpt]').forEach((b) => (b.onclick = () => {
    tf = b.dataset.cpt as 'D' | 'W';
    el.querySelectorAll('[data-cpt]').forEach((x) => x.classList.toggle('on', x === b));
    reset = true;
    draw();
  }));
  live(el, draw);
}
