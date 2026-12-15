import { getData } from '../../core/store';
import { analyzeCycle, type CycleWindow } from '../../math/loukas';
import { detectCycles } from '../../math/cycleStats';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, dateStr, esc, fx, live, usd } from '../ui';

/** Okna cykli czasowych (styl Boba Loukasa): dzienny ~60 dni, tygodniowy ~26 tyg., 4-letni. */

function card(title: string, sub: string, c: CycleWindow | null, unit: 'dni' | 'tyg.'): string {
  if (!c) return `<div class="card"><h2>${esc(title)}</h2><p class="sm">Za mało danych.</p></div>`;
  const k = unit === 'tyg.' ? 7 : 1;
  const len = Math.round(c.avgLen / k);
  const since = Math.round(c.daysSinceLow / k);
  const pos = Math.min(100, (c.daysSinceLow / (c.avgLen * 1.1)) * 100);
  const w0 = (0.9 / 1.1) * 100;
  const trCol = c.translation === 'prawa' ? 'var(--ok,#22c55e)' : c.translation === 'lewa' ? 'var(--er,#ef4444)' : 'var(--t2)';
  const stCol = c.status === 'w oknie' ? 'var(--wa)' : c.status === 'po oknie' ? 'var(--er,#ef4444)' : 'var(--t2)';
  return `<div class="card"><div class="row"><h2>${esc(title)}</h2><span class="chip" style="color:${stCol}">${c.status}</span></div><p class="sm">${esc(sub)}</p>
  <div style="position:relative;height:14px;border-radius:7px;background:var(--d);margin:10px 0 4px">
    <div style="position:absolute;left:${w0}%;right:0;top:0;bottom:0;background:rgba(245,158,11,.35);border-radius:0 7px 7px 0"></div>
    <div style="position:absolute;left:calc(${pos}% - 2px);top:-3px;bottom:-3px;width:4px;border-radius:2px;background:var(--t)"></div></div>
  <div class="row sm"><span>dołek ${dateStr(c.lastLow[0])}</span><span>okno dołka ${dateStr(c.windowFrom)} – ${dateStr(c.windowTo)}</span></div>
  <div class="row" style="min-height:44px;border-top:1px solid var(--d);margin-top:6px"><span>Bieżący cykl</span><b>${since} z ok. ${len} ${unit}</b></div>
  <div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Szczyt cyklu<br><span class="sm">${usd(c.peak[1])} · ${Math.round(c.peakDay / k)}. ${unit === 'dni' ? 'dzień' : 'tydzień'}</span></span><b style="color:${trCol}">${c.translation === 'za wcześnie' ? 'za wcześnie na ocenę' : c.translation + ' translacja'}</b></div>
  <div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Dołek cyklu ${usd(c.lastLow[1])}</span><b style="color:${c.failed ? 'var(--er,#ef4444)' : c.lowerLow ? 'var(--wa)' : 'var(--ok,#22c55e)'}">${c.failed ? 'przebity (cykl nieudany)' : c.lowerLow ? 'niższy od poprzedniego' : 'utrzymany'}</b></div></div>`;
}

export function mountLoukas(el: HTMLElement): void {
  el.innerHTML = `<div data-lk></div><div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Dołki cykli dziennych</h2><span class="chip">pinch-zoom</span></div><div data-lk-ch style="padding:0 4px"></div><div class="sm" data-lk-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Pionowe linie: wykryte dołki cykli dziennych. Bursztynowe: okno kolejnego dołka (średnia długość ±10%).</p></div>
  <div class="card"><details><summary>Jak czytać cykle czasowe</summary><p class="sm">Rynek porusza się falami od dołka do dołka. Prawa translacja (szczyt w drugiej połowie cyklu) świadczy o sile kupujących, lewa o słabości. Gdy cena spada poniżej dołka, od którego zaczął się cykl, cykl jest „nieudany” i zwykle oznacza słabość cyklu wyższego rzędu. W oknie dołka warto spodziewać się lokalnego minimum, ale okno to zakres, a nie data. Dołki wykrywa algorytm z historii zamknięć dziennych, więc mogą się różnić od oznaczeń analityków. Metoda w duchu Boba Loukasa, nie jego oryginalne narzędzie.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-lk-ch]')!, [], { height: 220, xMode: 'time', logR: true, readout: el.querySelector<HTMLElement>('[data-lk-ro]'), view: [Date.now() - 400 * DAY, Date.now() + 60 * DAY] });
  let lastN = -1;
  const draw = (): void => {
    const closes = getData().closes;
    const box = el.querySelector<HTMLElement>('[data-lk]')!;
    if (closes.length < 400) {
      box.innerHTML = '<div class="card"><p class="sm">Czekam na świece dzienne BTC…</p></div>';
      return;
    }
    const cycles = detectCycles(closes);
    const withBottom = cycles.filter((c) => c.bottomAfter && c.complete);
    const low4 = withBottom.length ? withBottom[withBottom.length - 1].bottomAfter! : null;
    const lastT = closes[closes.length - 1][0];
    // Łańcuch cykli startuje od dołka 4-letniego, jeśli jest wystarczająco daleko; inaczej 3 lata wstecz.
    const start = low4 && low4.t < lastT - 400 * DAY ? low4.t : lastT - 3 * 365 * DAY;
    const dc = analyzeCycle(closes, start, 45, 75);
    const wc = analyzeCycle(closes, start, 140, 224);
    // 4-letni: dołek → szczyt → okno kolejnego dołka (4 lata ±10%)
    const cur = cycles.find((c) => c.top && low4 && c.top.t > low4.t);
    let four = '';
    if (low4) {
      const len = 1461;
      const since = Math.round((Date.now() - low4.t) / DAY);
      const peakDay = cur?.top ? Math.round((cur.top.t - low4.t) / DAY) : null;
      const from = low4.t + len * 0.9 * DAY;
      const to = low4.t + len * 1.1 * DAY;
      const pos = Math.min(100, (since / (len * 1.1)) * 100);
      four = `<div class="card"><div class="row"><h2>Cykl 4-letni</h2><span class="chip">${Date.now() < from ? 'przed oknem' : Date.now() <= to ? 'w oknie' : 'po oknie'}</span></div><p class="sm">Od dołka cyklu do kolejnego dołka, historycznie ok. 4 lata.</p>
      <div style="position:relative;height:14px;border-radius:7px;background:var(--d);margin:10px 0 4px"><div style="position:absolute;left:${(0.9 / 1.1) * 100}%;right:0;top:0;bottom:0;background:rgba(245,158,11,.35);border-radius:0 7px 7px 0"></div><div style="position:absolute;left:calc(${pos}% - 2px);top:-3px;bottom:-3px;width:4px;border-radius:2px;background:var(--t)"></div></div>
      <div class="row sm"><span>dołek ${dateStr(low4.t)} · ${usd(low4.p)}</span><span>okno ${dateStr(from)} – ${dateStr(to)}</span></div>
      <div class="row" style="min-height:44px;border-top:1px solid var(--d);margin-top:6px"><span>Bieżący cykl</span><b>${fx(since / 365.25, 1)} z ok. 4 lat</b></div>
      ${peakDay != null && cur?.top ? `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Szczyt ${dateStr(cur.top.t)}<br><span class="sm">${usd(cur.top.p)} · ${fx((peakDay / len) * 100, 0)}% długości cyklu</span></span><b style="color:${peakDay > len / 2 ? 'var(--ok,#22c55e)' : 'var(--er,#ef4444)'}">${peakDay > len / 2 ? 'prawa' : 'lewa'} translacja</b></div>` : ''}</div>`;
    }
    box.innerHTML = four + card('Cykl tygodniowy (inwestorski)', 'Zwykle 20–32 tygodnie od dołka do dołka.', wc, 'tyg.') + card('Cykl dzienny', 'Zwykle 45–75 dni od dołka do dołka.', dc, 'dni');
    if (dc && closes.length !== lastN) {
      lastN = closes.length;
      chart.setSeries([{ name: 'BTC', color: '#f59e0b', pts: closes.filter((p) => p[0] >= start), axis: 'R', fmt: (v) => usd(v) }]);
      chart.setOptions({
        vlines: [
          ...dc.lows.map((p) => ({ x: p[0], label: '', color: 'rgba(56,189,248,.6)' })),
          { x: dc.windowFrom, label: 'okno', color: 'rgba(245,158,11,.9)' },
          { x: dc.windowTo, label: '', color: 'rgba(245,158,11,.9)' },
        ],
      });
    }
  };
  live(el, draw);
}
