import { getData, setData } from '../../core/store';
import { activeRisk, riskModel, riskSmooth, setRiskModel } from '../../core/riskSelect';
import { riskSteps } from '../../math/riskTools';
import { priceAtRisk, RISK_MODELS, type CowenRisk, type RiskModel } from '../../math/cowenRisk';
import { valueAt, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { DAY, esc, fx, live, usd } from '../ui';
import { mriNow } from './mriNow';
import { mriText } from '../../math/meanReversion';
import { ensureRealized } from '../../core/realized';
import { REGIME_COLORS, regimeLevel } from '../../math/signals2212';
import { regimeNow, type RegimeNow } from './regimeNow';

/**
 * Wykres ryzyka w stylu Benjamina Cowena: cena BTC (log) kolorowana ryzykiem od niebieskiego (0)
 * do czerwonego (1) i linia ryzyka na drugiej osi. Do tego ceny odpowiadające poziomom ryzyka dziś.
 */
export function riskColor(r: number): string {
  const x = Math.max(0, Math.min(1, r));
  return `hsl(${Math.round(240 - 240 * x)} 85% ${x > 0.45 && x < 0.65 ? 48 : 55}%)`;
}

let showPrice = true;
let showLine = true;
let showMri = false;
/** Cena w trzech kolorach reżimu zamiast skali ryzyka (sugestia #249.7). */
let showReg = false;

export function mountRiskChart(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Wykres ryzyka</h2><span class="chip" data-rc-m></span></div>
  <div class="pills" style="padding:6px 12px 0" data-rc-model></div>
  <div class="pills" style="padding:0 12px" data-rc-opt></div>
  <div data-rc-ch style="padding:0 4px"></div><div class="sm" data-rc-ro style="padding:4px 12px"></div>
  <div style="margin:4px 12px;height:10px;border-radius:5px;background:linear-gradient(90deg,${[0, 0.2, 0.4, 0.6, 0.8, 1].map(riskColor).join(',')})"></div>
  <div class="row sm" style="padding:0 12px"><span>0 · historycznie tanio</span><span>1 · historycznie drogo</span></div>
  <div data-rc-lv style="padding:0 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Na czym to bazuje</summary><p class="sm">Cowen opisuje swój wskaźnik jako ryzyko liczone z historycznej ceny, czasu i zmienności, z uwzględnieniem malejących zwrotów i wydłużających się cykli. Dokładnego wzoru nie publikuje. Model „Cowen” to najpopularniejsze otwarte odwzorowanie: logarytm ceny do średniej 374-dniowej, pomnożony przez (dni od bloku genezy)^0,395, znormalizowany 0–1 od najniższego do najwyższego odczytu dotąd. Historia od 07.2010 (CoinDesk), dalej Bitstamp i Binance. Odczyty z przeszłości się nie zmieniają. Wygładzanie EMA zdejmuje dzienny szum kosztem kilku dni opóźnienia. Odczyty mogą różnić się od wykresu Cowena o kilka setnych.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-rc-ch]')!, [], {
    height: 280, xMode: 'time', logR: true, fixedL: [0, 1], fmtL: (v) => fx(v, 1), fmtR: (v) => usd(v),
    hlinesL: [0.2, 0.4, 0.6, 0.8].map((y) => ({ y, color: riskColor(y).replace('hsl(', 'hsla(').replace(')', ' / .45)') })),
    readout: el.querySelector<HTMLElement>('[data-rc-ro]'), view: [Date.UTC(2012, 0, 1), Date.now() + 90 * DAY],
  });
  let key = '';
  const draw = (): void => {
    const D = getData();
    const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
    const m = riskModel(), sm = riskSmooth();
    el.querySelector<HTMLElement>('[data-rc-m]')!.textContent = ar ? `teraz ${fx(ar.last, 2)}` : '…';
    el.querySelector<HTMLElement>('[data-rc-model]')!.innerHTML = RISK_MODELS.map(([id, l]) => `<button data-rcm="${id}" class="${m === id ? 'on' : ''}">${esc(l.split(' (')[0])}</button>`).join('') +
      `<button data-rct="p" class="${showPrice ? 'on' : ''}">Cena kolorem</button><button data-rct="l" class="${showLine ? 'on' : ''}">Linia ryzyka</button><button data-rct="m" class="${showMri ? 'on' : ''}">Mean Reversion</button><button data-rct="r" class="${showReg ? 'on' : ''}">Reżim</button>`;
    el.querySelector<HTMLElement>('[data-rc-opt]')!.innerHTML =
      '<span class="sm" style="align-self:center;flex:none">Wygładzanie:</span>' + [0, 7, 14, 30].map((d) => `<button data-rcs="${d}" class="${sm === d ? 'on' : ''}">${d ? `${d} dni` : 'brak'}</button>`).join('');
    if (!ar) {
      el.querySelector<HTMLElement>('[data-rc-lv]')!.innerHTML = '<p class="sm">Czekam na pełną historię BTC…</p>';
      return;
    }
    const mri = mriNow(), reg = regimeNow();
    const k = `${m}|${sm}|${ar.series.length}|${ar.last}|${showPrice}|${showLine}|${showMri}|${mri?.series.length ?? 0}|${showReg}|${reg?.series.length ?? 0}`;
    if (k !== key) {
      key = k;
      const rs = showReg ? reg?.series ?? [] : [];
      const price: Point[] = D.closes.filter(([t]) => t >= (rs[0]?.[0] ?? ar.series[0][0]));
      const ls: LineSeries[] = [];
      if (showPrice) ls.push({ name: 'BTC', color: '#94a3b8', pts: price, axis: 'R', fmt: (v) => usd(v), colors: price.map(([t]) => rs.length ? REGIME_COLORS[regimeLevel(valueAt(rs, t) ?? 0.5)] : riskColor(valueAt(ar.series, t) ?? 0.5)) });
      if (showLine) ls.push({ name: 'Ryzyko', color: '#f2f5fa', pts: ar.series, axis: 'L', width: 1.4, fmt: (v) => fx(v, 2) });
      if (showMri && mri) {
        ls.push({ name: 'Mean Reversion', color: '#22d3ee', pts: mri.series, axis: 'L', width: 1.2, fmt: (v) => fx(v, 2) });
        const span: [number, number] = [mri.series[0][0], mri.series[mri.series.length - 1][0]];
        ls.push({ name: 'Q10', color: '#22d3ee', pts: span.map((t) => [t, mri.q10] as Point), axis: 'L', dash: [3, 4], width: 1, fmt: (v) => fx(v, 2) });
        ls.push({ name: 'Q90', color: '#22d3ee', pts: span.map((t) => [t, mri.q90] as Point), axis: 'L', dash: [3, 4], width: 1, fmt: (v) => fx(v, 2) });
      }
      chart.setSeries(ls);
    }
    const cw = ar.cowen;
    el.querySelector<HTMLElement>('[data-rc-lv]')!.innerHTML = (reg ? regimeHtml(reg) : '') + (mri ? mriHtml(mri) : '') + (cw && m === 'cowen'
      ? keyRisksHtml(cw, ar.last, D.price ?? D.closes.at(-1)?.[1] ?? 0)
      : '<p class="sm" style="margin-top:8px">Tabela cen dla poziomów ryzyka jest dostępna w modelu „Cowen”.</p>');
    el.querySelectorAll<HTMLButtonElement>('[data-rcm]').forEach((b) => (b.onclick = () => apply(b.dataset.rcm as RiskModel, riskSmooth())));
    el.querySelectorAll<HTMLButtonElement>('[data-rcs]').forEach((b) => (b.onclick = () => apply(riskModel(), Number(b.dataset.rcs))));
    el.querySelectorAll<HTMLButtonElement>('[data-rct]').forEach((b) => (b.onclick = () => {
      if (b.dataset.rct === 'm') showMri = !showMri;
      else if (b.dataset.rct === 'r') { showReg = !showReg; if (showReg) showPrice = true; }
      else if (b.dataset.rct === 'p') showPrice = !showPrice || !showLine;
      else showLine = !showLine || !showPrice;
      draw();
    }));
  };
  const apply = (m: RiskModel, sm: number): void => {
    setRiskModel(m, sm);
    const D = getData();
    const ar = activeRisk(D.daily, D.weekly, D.price);
    if (ar) {
      const prev = valueAt(ar.series, Date.now() - 7 * DAY);
      setData({ risk: ar.last });
      window.__CM_APPLY__?.({ risk: ar.last, riskPrev: prev } as never, true);
    }
    window.__CM_TOAST__?.(`Model ryzyka: ${RISK_MODELS.find((x) => x[0] === m)![1]}${sm ? `, EMA ${sm} d` : ''}`);
    draw();
  };
  live(el, draw);
  ensureRealized(el);
}

/** Reżim ryzyka: składniki teraz i co BTC robił po każdym reżimie (sugestie #248.6, #248.9, #249.7). */
function regimeHtml(r: RegimeNow): string {
  const p = (v: number | null, d = 0): string => (v == null ? '—' : fx(v, d) + '%');
  const c = r.comp;
  return `<details class="rw" style="margin-top:8px;border-top:1px solid var(--d);padding-top:6px"><summary><span>Reżim ryzyka <span class="chip" style="color:${REGIME_COLORS[r.level]}">${r.level} · ${fx(r.now, 2)}</span></span></summary>
  <div class="row sm" style="min-height:32px"><span>Luka do ceny realizowanej</span><b>${(r.gap >= 0 ? '+' : '−') + fx(Math.abs(r.gap), 0)}%</b></div>
  <div class="row sm" style="min-height:32px"><span>Kompresja zmienności (30 / 90 dni)</span><b>${fx(c, 2)} · ${c < 0.8 ? 'rynek się ściska, zwykle przed większym ruchem' : c > 1.2 ? 'zmienność się rozkręca' : 'normalnie'}</b></div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:4px"><tr class="sm"><th style="text-align:left">Reżim</th><th style="text-align:right">czasu</th><th style="text-align:right">wyżej po 90 d</th><th style="text-align:right">po roku</th><th style="text-align:right">mediana roku</th></tr>
  ${r.odds.map((o) => `<tr style="border-top:1px solid var(--d);${o.level === r.level ? 'font-weight:700' : ''}"><td style="padding:5px 0;color:${REGIME_COLORS[o.level]}">${o.level}</td><td style="text-align:right">${p(o.share)}</td><td style="text-align:right">${p(o.up90)}</td><td style="text-align:right">${p(o.up365)}</td><td style="text-align:right">${o.med365 == null ? '—' : (o.med365 >= 0 ? '+' : '−') + fx(Math.abs(o.med365), 0) + '%'}</td></tr>`).join('')}</table>
  <p class="sm">Wynik 0–1: 50% ryzyko ceny, 35% luka do ceny realizowanej, 15% kompresja zmienności. Niski poniżej 0,33, wysoki od 0,60. Tabela liczy próbki co tydzień z historii od ${new Date(r.series[0][0]).getUTCFullYear()} r.; sąsiednie tygodnie są do siebie podobne, więc to tylko kilka niezależnych cykli. Przycisk „Reżim” koloruje cenę.</p></details>`;
}

/** Odczyt Mean Reversion Index pod wykresem: wartość, decyl i kotwice (sugestie #76, #105). */
function mriHtml(r: NonNullable<ReturnType<typeof mriNow>>): string {
  const tone = r.last <= r.q10 ? 'ok' : r.last >= r.q90 ? 'er' : '';
  return `<details class="rw" style="margin-top:8px;border-top:1px solid var(--d);padding-top:6px"><summary><span>Mean Reversion Index <span class="chip ${tone}">${fx(r.last, 2)} · decyl ${r.decile}/10</span></span></summary>
  <p class="sm">${esc(mriText(r))} Progi: Q10 ${fx(r.q10, 2)}, Q90 ${fx(r.q90, 2)}. Średnia z ${r.parts.length} kotwic, każda jako percentyl odchylenia ceny od kotwicy w jej własnej historii (metoda Jamesa Checka, własne wykonanie). Włącz „Mean Reversion”, by zobaczyć linię na wykresie.</p>
  ${r.parts.map((p) => `<div class="row sm" style="min-height:28px"><span>${esc(p.name)} <span style="color:var(--t2)">(cena ${p.dev >= 0 ? '+' : '−'}${fx(Math.abs(Math.exp(p.dev) - 1) * 100, 0)}%)</span></span><b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></div>`).join('')}</details>`;
}

/** Tabela „Key Risks”: cena BTC dla każdego poziomu ryzyka co 0,05 przy dzisiejszej średniej i mnożniku czasu. */
function keyRisksHtml(cw: CowenRisk, now: number, price: number): string {
  const steps = riskSteps(0.05);
  const cur = Math.round(now * 20) / 20;
  const row = (r: number): string => {
    const p = priceAtRisk(r, cw);
    const d = price > 0 ? (p / price - 1) * 100 : null;
    const here = Math.abs(r - cur) < 0.001;
    return `<tr style="${here ? 'background:rgba(255,255,255,.06);font-weight:700' : ''}"><td style="padding:5px 6px;border-left:4px solid ${riskColor(r)}">${fx(r, 2)}${here ? ' · teraz' : ''}</td><td style="text-align:right;padding:5px 6px">${usd(p)}</td><td class="sm" style="text-align:right;padding:5px 6px">${d == null ? '—' : (d >= 0 ? '+' : '') + fx(d, 1) + '%'}</td></tr>`;
  };
  return `<div class="sm" style="margin:8px 0 4px"><b>Kluczowe poziomy ryzyka</b> · cena BTC dla ryzyka co 0,05 dziś (teraz ${fx(now, 3)}). Poziomy przesuwają się z czasem, bo rośnie średnia i mnożnik czasu.</div>
  <table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr class="sm"><th style="text-align:left;padding:4px 6px">Ryzyko</th><th style="text-align:right;padding:4px 6px">Cena BTC</th><th style="text-align:right;padding:4px 6px">od ceny teraz</th></tr></thead>
  <tbody>${steps.slice().reverse().map(row).join('')}</tbody></table>`;
}
