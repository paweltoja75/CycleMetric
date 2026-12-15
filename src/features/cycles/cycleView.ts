import { getData, subscribe } from '../../core/store';
import { DAY, anchorOf, cycleSeries, detectCycles, lastCompletedStats, type Anchor, type Cycle } from '../../math/cycleStats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, fx, sgn } from '../ui';
import { valueAtDay, yearSeries } from '../../math/yearCompare';

type Mode = Anchor | 'year';
const YEARS_KEY = 'cm_cy_years';
// paleta dla wielu lat (kolejne lata dostają kolejne kolory)
const YCOL = ['#64748b', '#f472b6', '#22d3ee', '#a3e635', '#fb923c', '#a78bfa', '#38bdf8', '#facc15', '#f87171', '#34d399', '#e879f9', '#94a3b8', '#fbbf24', '#60a5fa', '#4ade80', '#f97316', '#c084fc', '#2dd4bf'];
const ycol = (y: number) => YCOL[(y - 2011) % YCOL.length];
function selYears(all: number[]): number[] {
  try {
    const raw = localStorage.getItem(YEARS_KEY);
    const v = raw ? (JSON.parse(raw) as number[]) : null;
    if (Array.isArray(v)) return v.filter((y) => all.includes(y));
  } catch {
    /* brak */
  }
  return all.slice(-4);
}
const saveYears = (v: number[]) => {
  try {
    localStorage.setItem(YEARS_KEY, JSON.stringify(v));
  } catch {
    /* brak miejsca */
  }
};

const COLORS = ['#94a3b8', '#a78bfa', '#38bdf8', '#f59e0b'];
const ANCHORS: Array<[Anchor, string, string]> = [
  ['halving', 'Od halvingu', 'dni od halvingu'],
  ['bottom', 'Od dna', 'dni od dna cyklu'],
  ['top', 'Od szczytu', 'dni od szczytu'],
];
let anchor: Mode = 'halving';
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const dayLabel = (d: number) => {
  const dt = new Date(Date.UTC(2021, 0, 1) + Math.round(d) * DAY);
  return `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`;
};
const pctM = (m: number) => sgn((m - 1) * 100, Math.abs(m - 1) >= 1 ? 0 : 1, '%');

function buildYears(): { lines: LineSeries[]; today: number; all: number[]; html: string } {
  const ys = yearSeries(getData().closes);
  const all = ys.map((y) => y.year);
  const sel = selYears(all);
  const cur = new Date().getUTCFullYear();
  const today = Math.floor((Date.now() - Date.UTC(cur, 0, 1)) / DAY);
  const lines: LineSeries[] = ys
    .filter((y) => sel.includes(y.year))
    .map((y) => ({ name: String(y.year), color: ycol(y.year), axis: 'R' as const, pts: y.pts, width: y.year === cur ? 2.6 : 1.4, fmt: pctM }));
  const rows = ys
    .filter((y) => sel.includes(y.year))
    .map((y) => {
      const at = valueAtDay(y, today);
      return `<tr><td><i style="display:inline-block;width:10px;height:3px;background:${ycol(y.year)};vertical-align:middle"></i> ${y.year}${y.firstDay > 5 ? '<br><span class="sm">od ' + dayLabel(y.firstDay) + '</span>' : ''}</td>
      <td>${pctM(y.last / y.start)}${y.complete ? '' : '<br><span class="sm">na razie</span>'}</td>
      <td>${pctM(y.max / y.start)}<br><span class="sm">${pctM(y.min / y.start)}</span></td>
      <td>${at == null ? '—' : pctM(at)}</td></tr>`;
    })
    .join('');
  const html = `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px" class="ctab"><thead><tr class="sm"><th align="left">Rok</th><th align="left">Cały rok</th><th align="left">Maks. / min.</th><th align="left">Do ${dayLabel(today)}*</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="sm">* zmiana od 1 stycznia do tego samego dnia roku co dziś. Rok 2011 zaczyna się w sierpniu (początek historii Bitstamp).</p>`;
  return { lines, today, all, html };
}

const mult = (v: number) => (v >= 10 ? fx(v, 1) : fx(v, 2)) + '×';

function build(): { cycles: Cycle[]; lines: LineSeries[]; today: number | null } {
  if (anchor === 'year') return { cycles: [], lines: [], today: null };
  const a: Anchor = anchor;
  const closes = getData().closes;
  const cycles = detectCycles(closes);
  const lines: LineSeries[] = [];
  cycles.forEach((c, i) => {
    const pts = cycleSeries(closes, c, a);
    if (pts.length > 5) lines.push({ name: 'Cykl ' + c.label, color: COLORS[i % COLORS.length], axis: 'R', pts, width: i === cycles.length - 1 ? 2.4 : 1.4, fmt: mult });
  });
  const cur = cycles[cycles.length - 1];
  const an = cur ? anchorOf(cur, a) : null;
  const today = an ? Math.round((Date.now() - an.t) / DAY) : null;
  return { cycles, lines, today };
}

function tableHtml(cycles: Cycle[], today: number | null): string {
  const closes = getData().closes;
  const st = lastCompletedStats(cycles);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const rows = cycles
    .map((c, i) => {
      const s = cycleSeries(closes, c, anchor as Anchor);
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
  <div class="pills" style="padding:0 12px">${ANCHORS.map(([k, n]) => `<button data-cya="${k}" class="${k === anchor ? 'on' : ''}">${n}</button>`).join('')}<button data-cya="year" class="${anchor === 'year' ? 'on' : ''}">Rok do roku</button></div>
  <div data-cy-years style="padding:4px 12px;display:none;flex-wrap:wrap;gap:6px"></div>
  <div data-cy-ch style="padding:0 4px"></div><div class="sm" data-cy-ro style="padding:4px 12px"></div>
  <div style="padding:0 12px" data-cy-tab></div>
  <p class="sm" style="padding:0 12px">Oś X: dni od wybranego punktu. Oś Y (log): ile razy cena jest wyżej niż w punkcie startu. Dotknij wykresu, żeby porównać cykle tego samego dnia. Dwa palce: powiększenie, podwójne dotknięcie: cały zakres. Historia od 2011 (Bitstamp) i od 2017 (Binance). Historyczny rytm nie gwarantuje powtórzenia.</p></div>`;
  let b = build();
  const vl = () => (b.today != null ? [{ x: b.today, label: 'dziś: dzień ' + b.today, color: '#facc15' }] : []);
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-cy-ch]')!, b.lines, {
    height: 280, xMode: 'number', logR: true, xLabel: (x) => String(Math.round(x)), fmtR: mult, hlinesR: [{ y: 1 }], vlines: vl(), readoutAt: b.today ?? undefined, readout: el.querySelector<HTMLElement>('[data-cy-ro]'),
  });
  const tab = el.querySelector<HTMLElement>('[data-cy-tab]')!;
  const yBox = el.querySelector<HTMLElement>('[data-cy-years]')!;
  const refresh = (keep = true) => {
    if (anchor === 'year') {
      const y = buildYears();
      const sel = selYears(y.all);
      yBox.style.display = 'flex';
      yBox.innerHTML =
        y.all.map((yr) => `<button class="chip" data-yr="${yr}" style="min-height:34px;${sel.includes(yr) ? `border-color:${ycol(yr)};color:${ycol(yr)};font-weight:700` : 'opacity:.55'}">${yr}</button>`).join('') +
        `<button class="chip" data-yr="all" style="min-height:34px">Wszystkie</button><button class="chip" data-yr="none" style="min-height:34px">Wyczyść</button>`;
      yBox.querySelectorAll<HTMLButtonElement>('[data-yr]').forEach((bt) => {
        bt.onclick = () => {
          const k = bt.dataset.yr as string;
          const cur = selYears(y.all);
          saveYears(k === 'all' ? y.all : k === 'none' ? [] : cur.includes(Number(k)) ? cur.filter((v) => v !== Number(k)) : [...cur, Number(k)]);
          refresh();
        };
      });
      chart.setOptions({ vlines: [{ x: y.today, label: 'dziś: ' + dayLabel(y.today), color: '#facc15' }], readoutAt: y.today, xLabel: dayLabel, fmtR: pctM });
      chart.setSeries(y.lines, keep);
      if (!keep) chart.setView(0, 366);
      tab.innerHTML = y.lines.length ? y.html : '<p class="sm">Wybierz lata powyżej.</p>';
      return;
    }
    yBox.style.display = 'none';
    b = build();
    chart.setOptions({ vlines: vl(), readoutAt: b.today ?? undefined, xLabel: (x) => String(Math.round(x)), fmtR: mult });
    chart.setSeries(b.lines, keep);
    tab.innerHTML = b.cycles.length ? tableHtml(b.cycles, b.today) : '<p class="sm">Czekam na historię cen.</p>';
  };
  refresh(false);
  el.querySelectorAll<HTMLElement>('[data-cya]').forEach((x) => (x.onclick = () => {
    anchor = x.dataset.cya as Mode;
    el.querySelectorAll('[data-cya]').forEach((y) => y.classList.toggle('on', y === x));
    refresh(false);
  }));
  let n = getData().closes.length;
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    if (getData().closes.length !== n) { n = getData().closes.length; refresh(); }
  });
}
