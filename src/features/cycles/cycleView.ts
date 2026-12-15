import { getData, subscribe } from '../../core/store';
import { DAY, anchorOf, cycleSeries, detectCycles, lastCompletedStats, type Anchor, type Cycle } from '../../math/cycleStats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, fx, sgn } from '../ui';

const COLORS = ['#94a3b8', '#a78bfa', '#38bdf8', '#f59e0b'];
const ANCHORS: Array<[Anchor, string, string]> = [
  ['halving', 'Od halvingu', 'dni od halvingu'],
  ['bottom', 'Od dna', 'dni od dna cyklu'],
  ['top', 'Od szczytu', 'dni od szczytu'],
];
let anchor: Anchor = 'halving';

const mult = (v: number) => (v >= 10 ? fx(v, 1) : fx(v, 2)) + '×';

function build(): { cycles: Cycle[]; lines: LineSeries[]; today: number | null } {
  const closes = getData().closes;
  const cycles = detectCycles(closes);
  const lines: LineSeries[] = [];
  cycles.forEach((c, i) => {
    const pts = cycleSeries(closes, c, anchor);
    if (pts.length > 5) lines.push({ name: 'Cykl ' + c.label, color: COLORS[i % COLORS.length], axis: 'R', pts, width: i === cycles.length - 1 ? 2.4 : 1.4, fmt: mult });
  });
  const cur = cycles[cycles.length - 1];
  const an = cur ? anchorOf(cur, anchor) : null;
  const today = an ? Math.round((Date.now() - an.t) / DAY) : null;
  return { cycles, lines, today };
}

function tableHtml(cycles: Cycle[], today: number | null): string {
  const closes = getData().closes;
  const st = lastCompletedStats(cycles);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const rows = cycles
    .map((c, i) => {
      const s = cycleSeries(closes, c, anchor);
      const atToday = today != null ? s.find(([d]) => d === today)?.[1] ?? null : null;
      const hTop = c.top ? Math.round((c.top.t - c.halving) / DAY) : null;
      const dd = c.top && c.bottomAfter ? (c.bottomAfter.p / c.top.p - 1) * 100 : null;
      const last = i === cycles.length - 1;
      return `<tr><td><i style="display:inline-block;width:10px;height:3px;background:${COLORS[i % COLORS.length]};vertical-align:middle"></i> ${c.label}</td>
      <td>${c.top ? dateUtc(c.top.t) + '<br><span class="sm">dz. ' + hTop + ' po halv.</span>' : '—'}</td>
      <td>${c.bottomAfter ? sgn(dd, 0, '%') + '<br><span class="sm">' + (last && !c.complete ? 'na razie' : 'dno ' + dateUtc(c.bottomAfter.t)) + '</span>' : '—'}</td>
      <td>${atToday == null ? '—' : mult(atToday)}</td></tr>`;
    })
    .join('');
  return `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px" class="ctab"><thead><tr class="sm"><th align="left">Cykl</th><th align="left">Szczyt</th><th align="left">Szczyt → dno</th><th align="left">Dziś*</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="sm">* mnożnik ceny względem punktu startu w tym samym dniu cyklu (${today ?? '—'}). Średnio w zamkniętych cyklach: halving → szczyt ${Math.round(avg(st.halvingToTop)) || '—'} dni, szczyt → dno ${Math.round(avg(st.topToBottom)) || '—'} dni, spadek ${Number.isFinite(avg(st.drawdown)) ? sgn(avg(st.drawdown), 0, '%') : '—'}.</p>`;
}

export function mountCycles(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Porównywarka cykli BTC</h2><span class="chip">dane rynkowe</span></div>
  <div class="pills" style="padding:0 12px">${ANCHORS.map(([k, n]) => `<button data-cya="${k}" class="${k === anchor ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div data-cy-ch style="padding:0 4px"></div><div class="sm" data-cy-ro style="padding:4px 12px"></div>
  <div style="padding:0 12px" data-cy-tab></div>
  <p class="sm" style="padding:0 12px">Oś X: dni od wybranego punktu. Oś Y (log): ile razy cena jest wyżej niż w punkcie startu. Dotknij wykresu, żeby porównać cykle tego samego dnia. Dwa palce: powiększenie, podwójne dotknięcie: cały zakres. Historia od 2011 (Bitstamp) i od 2017 (Binance). Historyczny rytm nie gwarantuje powtórzenia.</p></div>`;
  let b = build();
  const vl = () => (b.today != null ? [{ x: b.today, label: 'dziś: dzień ' + b.today, color: '#facc15' }] : []);
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-cy-ch]')!, b.lines, {
    height: 280, xMode: 'number', logR: true, xLabel: (x) => String(Math.round(x)), fmtR: mult, hlinesR: [{ y: 1 }], vlines: vl(), readoutAt: b.today ?? undefined, readout: el.querySelector<HTMLElement>('[data-cy-ro]'),
  });
  const tab = el.querySelector<HTMLElement>('[data-cy-tab]')!;
  const refresh = (keep = true) => {
    b = build();
    chart.setOptions({ vlines: vl(), readoutAt: b.today ?? undefined });
    chart.setSeries(b.lines, keep);
    tab.innerHTML = b.cycles.length ? tableHtml(b.cycles, b.today) : '<p class="sm">Czekam na historię cen.</p>';
  };
  refresh(false);
  el.querySelectorAll<HTMLElement>('[data-cya]').forEach((x) => (x.onclick = () => {
    anchor = x.dataset.cya as Anchor;
    el.querySelectorAll('[data-cya]').forEach((y) => y.classList.toggle('on', y === x));
    refresh(false);
  }));
  let n = getData().closes.length;
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    if (getData().closes.length !== n) { n = getData().closes.length; refresh(); }
  });
}
