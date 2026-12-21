import { getData } from '../../core/store';
import { powerLawFair } from '../../math/powerLaw';
import { activeRisk } from '../../core/riskSelect';
import { valueAt, type Point } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { premium200w, premiumPercentileSeries } from '../../math/cycleMetrics';
import { FROTH_HIGH, FROTH_LOW, froth200w } from '../../math/signals2112';
import { DAY, esc, fx, live, sgn, usd } from '../ui';

/**
 * Ryzyko w czasie (Teraz / 6M / 1R / 4L), położenie względem kluczowych średnich
 * i historia ryzyka na wykresie. Wszystko liczone z prawdziwych świec BTC.
 */

function smaAt(closes: number[], n: number): number | null {
  if (closes.length < n) return null;
  let s = 0;
  for (let i = closes.length - n; i < closes.length; i++) s += closes[i];
  return s / n;
}

function emaAt(closes: number[], n: number): number | null {
  if (closes.length < n) return null;
  const k = 2 / (n + 1);
  let e = closes[0];
  for (let i = 1; i < closes.length; i++) e = closes[i] * k + e * (1 - k);
  return e;
}

const zone = (r: number): [string, string] =>
  r < 0.2 ? ['Gł. akumulacja', 'ok'] : r < 0.4 ? ['Akumulacja', 'ok'] : r < 0.6 ? ['Neutralnie', ''] : r < 0.8 ? ['Podwyższone', 'wa'] : ['Wysokie', 'er'];

/**
 * Premia do 200W SMA i jej miejsce w historii (sugestie #200, #206, #207; Saylor, ITC 2026:
 * „przez 91% historii BTC był wyżej nad średnią niż dziś”). Im mniejszy odsetek, tym rzadziej było taniej.
 */
function premiumHtml(weekly: Point[]): string {
  const p = premium200w(weekly);
  if (p.now == null || p.shareAbove == null) return '';
  const below = 1 - p.shareAbove;
  const txt = p.now < 0 ? 'Cena pod 200W SMA: w historii zdarzało się to tylko przy dnach cykli.' : below <= 0.15 ? 'Rzadko bywało taniej względem średniej. Strefa, w której cierpliwe zakupy w historii się opłacały.' : below >= 0.7 ? 'Premia wysoka na tle historii: cena daleko od podłogi.' : 'Premia w środku historii.';
  const fr = froth200w(p.series);
  const zoneTxt = !fr ? '' : fr.zone === 'okazja' ? `<b class="ok">Strefa ekstremalnej okazji</b>: premia poniżej ${FROTH_LOW}%.` : fr.zone === 'euforia' ? `<b class="er">Strefa euforii</b>: ${fx(FROTH_HIGH, 0)}× średnia i więcej, tu kończyły się hossy.` : `Do strefy okazji (premia &lt; ${FROTH_LOW}%) i euforii (${fx(FROTH_HIGH, 0)}×) daleko.`;
  const peaks = fr?.peaks.length ? ` Szczyty mnożnika: ${fr.peaks.map(([y, m]) => `${y} ${fx(m, 1)}×`).join(', ')} (każdy cykl niżej, więc ${fx(FROTH_HIGH, 0)}× to już realny opór).` : '';
  return `<div class="row" style="min-height:52px;border-top:1px solid var(--d);margin-top:8px"><span>Premia do 200W SMA<br><span class="sm">przez ${fx(p.shareAbove * 100, 0)}% tygodni historii premia była wyższa niż dziś. ${txt}</span></span><b>${sgn(p.now, 0, '%')}</b></div>` +
    (fr ? `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Mnożnik 200W SMA (Froth Index)<br><span class="sm">${zoneTxt}${peaks} Na wykresie niżej: 200W SMA i linia ${fx(FROTH_HIGH, 0)}×. Ten sam próg liczy się w Obserwacji dna i szczytu.</span></span><b>${fx(fr.mult, 2)}×</b></div>` : '');
}

export function mountRiskHistory(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Ryzyko w czasie</h2><span class="chip">model z Ustawień</span></div><div data-rh-t></div>
  <p class="sm">Ten sam model co wskaźnik powyżej (wybór na wykresie ryzyka), policzony dla dat w przeszłości. Pokazuje, czy rynek jest dziś bliżej akumulacji czy dystrybucji niż pół roku, rok i cykl temu.</p></div>
  <div class="card"><div class="row"><h2>Cena a kluczowe średnie</h2><button class="i" data-info="ma" aria-label="Informacje">ⓘ</button></div><div data-rh-ma></div>
  <details><summary class="sm">Jak czytać</summary><p class="sm">20W SMA i 21W EMA tworzą wstęgę wsparcia hossy (BMSB): w hossie cena trzyma się nad nią, utrata wstęgi często zaczynała bessę. 200W SMA to historyczna podłoga bessy. Mayer Multiple = cena / 200D SMA: poniżej 1 to historycznie tanio, powyżej 2,4 przegrzanie.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Historia ryzyka i cena</h2><span class="chip">pinch-zoom</span></div><div data-rh-ch style="padding:0 4px"></div><div class="sm" data-rh-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Niebieska: ryzyko 0–1 (lewa oś). Pomarańczowa: cena BTC (prawa oś, log). Szara przerywana: trend Power Law. Zielona: 200W SMA (podłoga), czerwona kreskowana: 3× 200W SMA (opór euforii wg Saylora). Fioletowa kropkowana: percentyl premii nad 200W SMA (0 = najbliżej średniej w historii, liczony tylko z danych do tamtego dnia). Zielona linia 0,2 i czerwona 0,8 to progi stref.</p></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-rh-ch]')!, [], {
    height: 260,
    xMode: 'time',
    fixedL: [0, 1],
    logR: true,
    fmtL: (v) => fx(v, 1),
    hlinesL: [{ y: 0.2, color: 'rgba(34,197,94,.55)' }, { y: 0.8, color: 'rgba(239,68,68,.55)' }],
    readout: el.querySelector<HTMLElement>('[data-rh-ro]'),
    view: [Date.now() - 8 * 365 * DAY, Date.now() + 60 * DAY],
  });
  let lastLen = -1;
  const draw = (): void => {
    const D = getData();
    const weekly = D.weekly;
    const closesD = D.closes;
    if (!weekly.length || !closesD.length) {
      el.querySelector<HTMLElement>('[data-rh-t]')!.innerHTML = '<p class="sm">Czekam na świece BTC…</p>';
      return;
    }
    const price = closesD[closesD.length - 1][1];
    const pts: [number, number][] = weekly.map((k) => [k[0] + 7 * DAY, k[4]] as [number, number]).filter(([t]) => t <= Date.now());
    pts.push([Date.now(), price]);
    const rs = activeRisk(D.daily, D.weekly, price)?.series ?? [];
    const now = Date.now();
    const rows: [string, number][] = [['Teraz', now], ['6 mies. temu', now - 182 * DAY], ['Rok temu', now - 365 * DAY], ['4 lata temu', now - 4 * 365 * DAY]];
    el.querySelector<HTMLElement>('[data-rh-t]')!.innerHTML =
      `<div class="row sm" style="border-bottom:1px solid var(--d);padding-bottom:4px"><span style="flex:1.3">Kiedy</span><span style="flex:1;text-align:right">Ryzyko</span><span style="flex:1.3;text-align:right">Cena</span><span style="flex:1;text-align:right">× trend</span></div>` +
      rows
        .map(([l, t]) => {
          const r = valueAt(rs, t);
          const p = valueAt(closesD, t);
          const [zl, zc] = r == null ? ['—', ''] : zone(r);
          return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span style="flex:1.3">${esc(l)}<br><span class="sm">${t === now ? 'dziś' : new Date(t).toLocaleDateString('pl-PL')}</span></span><span style="flex:1;text-align:right"><b>${r == null ? '—' : fx(r, 2)}</b><br><span class="sm" style="color:${zc === 'ok' ? 'var(--ok,#22c55e)' : zc === 'wa' ? 'var(--wa)' : zc === 'er' ? 'var(--er,#ef4444)' : 'var(--t2)'}">${zl}</span></span><span style="flex:1.3;text-align:right">${p == null ? '—' : usd(p)}</span><span style="flex:1;text-align:right">${p == null ? '—' : fx(p / powerLawFair(t), 2) + '×'}</span></div>`;
        })
        .join('');

    const wc = weekly.map((k) => k[4]);
    wc[wc.length - 1] = price;
    const dc = closesD.map((p) => p[1]);
    const ma: [string, number | null, string][] = [
      ['20W SMA', smaAt(wc, 20), 'wstęga hossy'],
      ['21W EMA', emaAt(wc, 21), 'wstęga hossy'],
      ['50W SMA', smaAt(wc, 50), 'trend średni'],
      ['200W SMA', smaAt(wc, 200), 'podłoga bessy'],
      ['200D SMA', smaAt(dc, 200), 'Mayer Multiple'],
    ];
    el.querySelector<HTMLElement>('[data-rh-ma]')!.innerHTML =
      `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">` +
      ma
        .map(([n, v, note]) => {
          const d = v ? (price / v - 1) * 100 : null;
          const extra = n === '200D SMA' && v ? ` · ${fx(price / v, 2)}×` : n === '200W SMA' && v ? ` · ${fx(price / v, 2)}×` : '';
          return `<div style="border:1px solid var(--b);border-radius:12px;padding:10px"><div class="sm">${n} · ${note}</div><b style="display:block;margin-top:4px">${v ? usd(v) : '—'}</b><span class="sm" style="color:${d == null ? 'var(--t2)' : d >= 0 ? 'var(--ok,#22c55e)' : 'var(--er,#ef4444)'}">${d == null ? '—' : sgn(d, 1, '%') + (d >= 0 ? ' nad' : ' pod')}${extra}</span></div>`;
        })
        .join('') +
      `</div>` + premiumHtml(pts as Point[]);

    if (rs.length !== lastLen) {
      lastLen = rs.length;
      const fair: Point[] = [];
      for (let t = pts[0][0]; t <= now + 365 * DAY; t += 14 * DAY) fair.push([t, powerLawFair(t)]);
      const prem = premium200w(pts as Point[]).series;
      const pp = premiumPercentileSeries(prem);
      // 200W SMA i 3× 200W SMA (sugestie #215, #232): cena / (1 + premia)
      const pm = new Map(pts.map(([t, v]) => [t, v]));
      const sma: Point[] = prem.map(([t, v]) => [t, (pm.get(t) ?? 0) / (1 + v / 100)] as Point).filter((x) => x[1] > 0);
      chart.setSeries([
        { name: 'Ryzyko', color: '#38bdf8', pts: rs, axis: 'L', width: 2, fmt: (v) => fx(v, 2) },
        { name: 'Percentyl premii 200W', color: '#c084fc', pts: pp, axis: 'L', dash: [2, 3], fmt: (v) => fx(v * 100, 0) + '%' },
        { name: 'BTC', color: '#f59e0b', pts: pts as Point[], axis: 'R', fmt: (v) => usd(v) },
        { name: 'Trend PL', color: '#94a3b8', pts: fair, axis: 'R', dash: [5, 4], fmt: (v) => usd(v) },
        { name: '200W SMA', color: '#22c55e', pts: sma, axis: 'R', width: 1.2, fmt: (v) => usd(v) },
        { name: `${FROTH_HIGH}× 200W SMA`, color: '#ef4444', pts: sma.map(([t, v]) => [t, v * FROTH_HIGH] as Point), axis: 'R', width: 1, dash: [3, 3], fmt: (v) => usd(v) },
      ]);
    }
  };
  live(el, draw);
}
