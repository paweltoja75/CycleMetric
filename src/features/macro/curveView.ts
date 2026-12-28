import { getData } from '../../core/store';
import type { Point } from '../../math/stats';
import { curveAt, curveRegime, inversionClock, recessionProbNow, recessionProbSeries, TENORS } from '../../math/yieldCurve';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { squeezeSignal } from '../../math/signals2412';
import { loadPair } from '../../core/pairData';
import { DAY, dateUtc, esc, fx, live, sgn, spark } from '../ui';
import { riskColor } from '../risk/riskChartView';

/**
 * Krzywa rentowności USA (Makro → Płynność → Stopy i stres): cała krzywa dziś na tle przeszłości,
 * reżim krzywej, licznik odwrócenia 10Y–3M i prawdopodobieństwo recesji z modelu NY Fed.
 */

const get = (id: string): Point[] | undefined => getData().macro?.[id]?.pts;

interface Line { label: string; vals: Array<number | null>; color: string; width: number; dash?: string; op?: number }

function curveSvg(lines: Line[]): string {
  const W = 320, H = 190, L = 34, R = 10, T = 10, B = 24;
  const all = lines.flatMap((l) => l.vals).filter((v): v is number => v != null);
  if (!all.length) return '<p class="sm">Czekam na dane FRED (rentowności 1M–30Y).</p>';
  let lo = Math.floor(Math.min(...all) * 2) / 2, hi = Math.ceil(Math.max(...all) * 2) / 2;
  if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
  const n = TENORS.length;
  const X = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = hi - lo > 4 ? 1 : 0.5;
  let grid = '';
  for (let v = lo; v <= hi + 1e-9; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#222a36"/><text x="${L - 4}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#7d8799">${fx(v, step < 1 ? 1 : 0)}%</text>`;
  const xl = TENORS.map((t, i) => `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="#7d8799">${t.label}</text>`).join('');
  const path = (l: Line): string => {
    let d = '', pen = false;
    l.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
    const dots = l.width >= 2 ? l.vals.map((v, i) => (v == null ? '' : `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.6" fill="${l.color}"/>`)).join('') : '';
    return `<path d="${d}" fill="none" stroke="${l.color}" stroke-width="${l.width}" stroke-opacity="${l.op ?? 1}" ${l.dash ? `stroke-dasharray="${l.dash}"` : ''} stroke-linejoin="round"/>${dots}`;
  };
  return `<svg id="jv-curve" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;max-width:460px;margin:4px auto" role="img" aria-label="Krzywa rentowności USA">${grid}${xl}${[...lines].reverse().map(path).join('')}</svg>`;
}

const legend = (lines: Line[]): string => `<div class="sm" style="display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:center">${lines.map((l) => `<span><span style="display:inline-block;width:14px;vertical-align:middle;margin-right:4px;border-top:${l.width}px ${l.dash ? 'dashed' : 'solid'} ${l.color};opacity:${l.op ?? 1}"></span>${esc(l.label)}</span>`).join('')}</div>`;

const row = (name: string, val: string, sub: string, sp = ''): string =>
  `<div class="row" style="min-height:50px;border-top:1px solid var(--d);gap:8px"><span style="flex:1">${esc(name)}<br><span class="sm">${sub}</span></span><span style="text-align:right;white-space:nowrap">${sp}<b>${val}</b></span></div>`;

/**
 * Krzywe głównych gospodarek (sugestie #127, #218): spread 10Y minus stopa 3M w USA, Niemczech (strefa euro),
 * Wielkiej Brytanii i Korei Płd., miesięcznie (dane OECD przez FRED). Jednoczesne odwrócenie w kilku krajach
 * było silniejszym sygnałem globalnego spowolnienia niż odwrócenie w jednym.
 */
export function worldSpreads(get: (id: string) => Point[] | undefined): Array<{ name: string; now: number | null; at: number | null; invMonths: number }> {
  const one = (name: string, l: string, sh: string) => {
    const a = get(l) ?? [], b = new Map((get(sh) ?? []).map(([t, v]) => [t, v]));
    const s = a.filter(([t]) => b.has(t)).map(([t, v]) => [t, v - b.get(t)!] as Point);
    const lastP = s[s.length - 1];
    let inv = 0;
    for (const [, v] of s.slice(-24)) if (v < 0) inv++;
    return { name, now: lastP ? lastP[1] : null, at: lastP ? lastP[0] : null, invMonths: inv };
  };
  return [one('Niemcy (Bundy)', 'IRLTLT01DEM156N', 'IR3TIB01DEM156N'), one('Wielka Brytania (gilty)', 'IRLTLT01GBM156N', 'IR3TIB01GBM156N'), one('Korea Płd.', 'IRLTLT01KRM156N', 'IR3TIB01KRM156N')];
}

/** Różnica dwóch serii dziennych w tych samych dniach. */
export function diff(a: Point[], b: Point[]): Point[] {
  const m = new Map(b.map(([t, v]) => [t, v]));
  return a.filter(([t]) => m.has(t)).map(([t, v]) => [t, v - m.get(t)!] as Point);
}

let gold: Point[] = [];
let goldAsked = false;

/** Bear flattening i jednoczesna wyprzedaż złota i BTC (sugestia #268.2). */
function squeezeRow(): string {
  const s = squeezeSignal(get('DGS2') ?? [], get('DGS10') ?? [], gold, getData().closes);
  if (!s) return '';
  const done = s.past.filter((x) => x.r180 != null).length;
  return row('Spłaszczenie krzywej + wyprzedaż złota i BTC', s.on ? 'sygnał' : 'brak', `${s.flat ? 'Krzywa spłaszcza się przez wzrost 2Y' : 'Krzywa bez takiego spłaszczenia'}<br>3 mies.: złoto ${s.gold == null ? '—' : sgn(s.gold, 0, '%')} · BTC ${s.btc == null ? '—' : sgn(s.btc, 0, '%')}<br>Gdy wszystko naraz, rynek sprzedaje to, co płynne. Bywa to blisko dna płynności.<br>${s.past.length ? `Początki takich okresów od ${new Date(gold[0][0]).getUTCFullYear()} r.:<br>${s.past.map((x) => dateUtc(x.t)).join(', ')}${done ? `<br>Mediana BTC po 180 dniach: ${sgn(s.med180, 0, '%')} (${done}). Mała próba.` : ''}` : 'W dostępnych danych jeszcze się nie zdarzyło.'}`);
}

let pickDays = 0; // 0 = brak wybranej daty z suwaka

export function mountCurve(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Krzywa rentowności USA</h2><span class="chip">FRED</span></div>
  <div data-yc-head></div><div data-yc-svg></div><div data-yc-leg></div>
  <div style="margin:8px 0 2px"><input type="range" data-yc-sl min="0" max="100" value="0" style="width:100%" aria-label="Przewiń krzywą w czasie"><div class="row sm"><span>przewiń w czasie</span><span data-yc-sd>dziś</span></div></div>
  <div data-yc-rows></div>
  <details><summary class="sm">Jak czytać</summary><p class="sm">Krzywa pokazuje oprocentowanie długu USA od bonu 1-miesięcznego do obligacji 30-letniej. Zwykle rośnie w prawo, bo za dłuższe pożyczanie należy się więcej. Gdy krótkie terminy płacą więcej niż długie (krzywa „odwrócona”), rynek spodziewa się cięć stóp, czyli kłopotów w gospodarce. Reżim liczymy z 3-mies. zmian 2Y i 10Y: „bull” to spadek rentowności (obligacje drożeją), „bear” to wzrost; „steepener” to krzywa stromiejąca, „flattener” spłaszczająca się. Recesja w USA przychodziła zwykle nie w trakcie odwrócenia, tylko po powrocie krzywej nad zero. Prawdopodobieństwo recesji to publiczny model NY Fed (Estrella i Mishkin) ze spreadu 10Y–3M. To opis stanu, nie prognoza ceny BTC.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Spready i ryzyko recesji</h2><span class="chip">pinch-zoom</span></div><div data-yc-ch style="padding:0 4px"></div><div class="sm" data-yc-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Linie: spready 10Y–2Y, 10Y–3M i 5Y–2Y (prawa oś, pp). Kropki: prawdopodobieństwo recesji za 12 mies. (lewa oś, 0–100%), miesięcznie od 2000 r.</p></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-yc-ch]')!, [], {
    height: 210, xMode: 'time', fixedL: [0, 1], fmtL: (v) => Math.round(v * 100) + '%', fmtR: (v) => fx(v, 1),
    hlinesR: [{ y: 0, color: '#475569' }], readout: el.querySelector<HTMLElement>('[data-yc-ro]'), view: [Date.now() - 10 * 365 * DAY, Date.now() + 30 * DAY],
  });
  const sl = el.querySelector<HTMLInputElement>('[data-yc-sl]')!;
  let key = '';
  const draw = (): void => {
    const y10 = get('DGS10') ?? [];
    const lastT = y10.length ? y10[y10.length - 1][0] : Date.now();
    const firstT = y10.length ? y10[0][0] : lastT;
    const spanDays = Math.max(1, Math.floor((lastT - firstT) / DAY));
    sl.max = String(spanDays);
    const reg = curveRegime(get('DGS2') ?? [], y10);
    el.querySelector<HTMLElement>('[data-yc-head]')!.innerHTML = reg
      ? `<div class="big ${reg.tone}" style="margin-top:4px;font-size:20px">${esc(reg.name)}</div><p class="sm" style="margin:2px 0 4px">${esc(reg.text)} ${esc(reg.btc)}</p><div class="sm">3 mies.: 2Y ${sgn(reg.d2, 2, ' pp')} · 10Y ${sgn(reg.d10, 2, ' pp')}</div>`
      : '<p class="sm">Czekam na rentowności 2Y i 10Y.</p>';
    const lines: Line[] = [
      { label: `dziś (${dateUtc(lastT)})`, vals: curveAt(get, lastT), color: '#f2f5fa', width: 2.4 },
      { label: 'rok temu', vals: curveAt(get, lastT - 365 * DAY), color: '#38bdf8', width: 1.4, dash: '4 3', op: 0.8 },
      { label: '3 lata temu', vals: curveAt(get, lastT - 3 * 365 * DAY), color: '#7d8799', width: 1.2, dash: '2 3', op: 0.8 },
    ];
    if (pickDays > 0) {
      const t = lastT - pickDays * DAY;
      lines.splice(1, 0, { label: dateUtc(t), vals: curveAt(get, t), color: '#f59e0b', width: 2 });
      el.querySelector<HTMLElement>('[data-yc-sd]')!.textContent = dateUtc(t);
    } else el.querySelector<HTMLElement>('[data-yc-sd]')!.textContent = 'dziś';
    el.querySelector<HTMLElement>('[data-yc-svg]')!.innerHTML = curveSvg(lines);
    el.querySelector<HTMLElement>('[data-yc-leg]')!.innerHTML = legend(lines);
    const s3 = get('T10Y3M') ?? [], s2 = get('T10Y2Y') ?? [];
    // 5Y minus 2Y (sugestia #229): środek krzywej, pierwszy odwraca się i pierwszy wraca, gdy rynek zaczyna wyceniać cięcia
    const s25 = diff(get('DGS5') ?? [], get('DGS2') ?? []);
    const inv = inversionClock(s3);
    const p = recessionProbNow(s3);
    const invTxt = !inv ? 'brak danych' : inv.inverted
      ? `Odwrócona od ${dateUtc(inv.since!)} (${Math.round((lastT - inv.since!) / DAY)} dni). Klasyczny sygnał wyprzedzający recesję.`
      : inv.uninvertedAt ? `Wróciła nad zero ${dateUtc(inv.uninvertedAt)} (${Math.round((lastT - inv.uninvertedAt) / DAY)} dni temu) po ${inv.lastLength} dniach odwrócenia. Recesje zwykle zaczynały się w ciągu ok. 1,5 roku od takiego powrotu.`
      : 'Bez długiego odwrócenia w danych.';
    const fp = (v: number) => sgn(v, 2, ' pp');
    el.querySelector<HTMLElement>('[data-yc-rows]')!.innerHTML =
      row('10Y–3M (miara NY Fed)', inv ? fp(inv.now) : '—', invTxt, spark(s3, 730, '#a78bfa')) +
      row('10Y–2Y', s2.length ? fp(s2[s2.length - 1][1]) : '—', 'Najczęściej cytowana miara krzywej. Szczegóły w zegarze koniunktury.', spark(s2, 730, '#38bdf8')) +
      (s25.length ? row('5Y–2Y (2s5s)', fp(s25[s25.length - 1][1]), `Środek krzywej. ${s25[s25.length - 1][1] < 0 ? 'Odwrócony: rynek widzi niższe stopy za kilka lat niż za dwa.' : 'Dodatni.'} ${(() => { const c = inversionClock(s25); return !c ? '' : c.inverted ? `Pod zerem od ${dateUtc(c.since!)}.` : c.uninvertedAt ? `Nad zero wrócił ${dateUtc(c.uninvertedAt)}, po ${c.lastLength} dniach odwrócenia.` : ''; })()} Odwracał się jako pierwszy przed recesjami i pierwszy wracał nad zero, gdy rynek zaczynał wyceniać cięcia.`, spark(s25, 730, '#22c55e')) : '') +
      (() => {
        const w = worldSpreads(get).filter((x) => x.now != null);
        if (!w.length) return '';
        const invNow = w.filter((x) => x.now! < 0).length + (inv?.inverted ? 1 : 0);
        return row('Krzywe na świecie: 10Y minus 3M', `${invNow}/${w.length + 1} odwr.`, w.map((x) => `${esc(x.name)} ${fp(x.now!)} (odwrócona ${x.invMonths} z 24 mies., ${dateUtc(x.at!)})`).join(' · ') + '. ' + (invNow >= 2 ? 'Kilka gospodarek naraz z odwróconą krzywą: sygnał globalnego spowolnienia.' : 'Odwrócenie nie jest zsynchronizowane między krajami.'));
      })() +
      squeezeRow() +
      `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><span>Recesja w ciągu 12 mies. (model NY Fed)</span><b>${p == null ? '—' : Math.round(p * 100) + '%'}</b></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin:6px 0"><div style="height:6px;width:${(p ?? 0) * 100}%;background:${riskColor(Math.min(1, (p ?? 0) / 0.6))};border-radius:3px"></div></div>
      <div class="sm">Powyżej ok. 30% model w przeszłości wyprzedzał każdą recesję od lat 60., ale w 2022–24 dał fałszywy alarm (rekordowe odwrócenie bez recesji).</div></div>`;
    if (!goldAsked) { goldAsked = true; loadPair('XAU/USD', '1w').then((r) => { gold = r.rows.map((x) => [x[0], x[4]] as Point); el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined); }
    const k = `${s3.length}|${s2.length}|${s25.length}`;
    if (k !== key && (s3.length || s2.length)) {
      key = k;
      const pr = recessionProbSeries(s3);
      const ser: LineSeries[] = [
        { name: '10Y–2Y', color: '#38bdf8', pts: s2, axis: 'R', fmt: (v) => fx(v, 2) + ' pp' },
        { name: '10Y–3M', color: '#a78bfa', pts: s3, axis: 'R', fmt: (v) => fx(v, 2) + ' pp' },
        { name: '5Y–2Y', color: '#22c55e', pts: s25, axis: 'R', width: 1, dash: [3, 3], fmt: (v) => fx(v, 2) + ' pp' },
        { name: 'Recesja 12 mies.', color: '#f2f5fa', pts: pr, axis: 'L', fmt: (v) => Math.round(v * 100) + '%', colors: pr.map(([, v]) => riskColor(Math.min(1, v / 0.6))) },
      ];
      chart.setSeries(ser.filter((x) => x.pts.length));
    }
  };
  sl.oninput = () => { pickDays = Number(sl.max) - Number(sl.value); if (pickDays < 7) pickDays = 0; draw(); };
  sl.value = String(Math.max(0, Number(sl.max) - pickDays));
  live(el, draw);
  sl.value = String(Math.max(0, Number(sl.max) - pickDays));
}
