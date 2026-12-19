import { getData } from '../../core/store';
import { detectCycles } from '../../math/cycleStats';
import { netLiquidity } from '../../math/liquidity';
import { changeOver, rollingCorrelation } from '../../math/stats';
import { reading, upcoming } from '../macro/events';
import { riskModel } from '../../core/riskSelect';
import { RISK_MODELS } from '../../math/cowenRisk';
import { zoneColor, zoneName } from '../../math/riskZones';
import { countdown, dateStr, esc, fx, live, navAttr, sgn } from '../ui';

interface Point2 { dot: string; text: string; nav: Record<string, unknown> }

function ema(values: number[], n: number): number | null {
  if (values.length < n) return null;
  const k = 2 / (n + 1);
  let e = values.slice(0, n).reduce((a, b) => a + b, 0) / n;
  for (let i = n; i < values.length; i++) e = values[i] * k + e * (1 - k);
  return e;
}

/** Krótka nazwa wybranego modelu ryzyka, np. „Cowen”, „Power Law”. */
const modelShort = (): string => (RISK_MODELS.find(([m]) => m === riskModel())?.[1] ?? 'Cowen').replace(/ \(.*\)$/, '');

export function todayPoints(): Point2[] {
  const D = getData();
  const out: Point2[] = [];
  const wk = D.weekly.map((k) => k[4]);
  const price = D.price ?? wk[wk.length - 1];
  const e21 = ema(wk, 21);
  if (e21 && price) {
    const above = price > e21;
    out.push({ dot: above ? 'var(--ok)' : 'var(--er)', text: `Cena ${above ? 'powyżej' : 'poniżej'} 21W EMA (${Math.round(e21).toLocaleString('pl-PL')} USD, ${sgn((price / e21 - 1) * 100, 1, '%')})`, nav: { page: 'analiza', an: 'chart' } });
  }
  if (D.risk != null) out.push({ dot: zoneColor(D.risk), text: `Ryzyko (${modelShort()}) ${fx(D.risk, 2)}: ${zoneName(D.risk)}`, nav: { page: 'analiza', an: 'risk', rk: 0 } });
  const cyc = detectCycles(D.closes);
  const top = cyc[cyc.length - 1]?.top;
  if (top && price) out.push({ dot: 'var(--wa)', text: `${Math.floor((Date.now() - top.t) / 86_400_000)} dni od szczytu cyklu, cena ${sgn((price / top.p - 1) * 100, 0, '%')} od niego`, nav: { page: 'analiza', an: 'macro', mc: 0 } });
  const f = D.ext?.fng;
  if (f) out.push({ dot: f.value < 30 ? 'var(--ok)' : f.value > 70 ? 'var(--er)' : 'var(--wa)', text: `Fear & Greed ${f.value}: ${esc(f.label)}`, nav: { page: 'analiza', an: 'risk', rk: 1 } });
  const m = D.macro;
  if (m?.WALCL?.pts.length) {
    const ch = changeOver(netLiquidity(m.WALCL.pts, m.WTREGEN?.pts ?? [], m.RRPONTSYD?.pts ?? []), 91);
    if (ch != null) out.push({ dot: ch > 0 ? 'var(--ok)' : 'var(--er)', text: `Płynność netto Fed ${ch > 0 ? 'rośnie' : 'spada'} (13 tyg. ${sgn(ch, 0, ' mld USD')})`, nav: { page: 'analiza', an: 'macro', mc: 2 } });
  }
  if (m?.NASDAQCOM?.pts.length && D.closes.length) {
    const s = rollingCorrelation(D.closes, m.NASDAQCOM.pts, 90);
    const r = s.length ? s[s.length - 1][1] : null;
    if (r != null) out.push({ dot: 'var(--p)', text: `Korelacja z Nasdaq (90 sesji): ${sgn(r, 2)}`, nav: { page: 'analiza', an: 'macro', mc: 3 } });
  }
  return out;
}

export function mountToday(el: HTMLElement): void {
  live(el, () => {
    const pts = todayPoints();
    el.innerHTML = pts.length
      ? pts.map((p) => `<button class="src" style="width:100%;text-align:left" ${navAttr(p.nav)}><span class="dot" style="background:${p.dot}"></span>${p.text}</button>`).join('')
      : '<p class="sm">Czekam na dane.</p>';
  });
}

export function mountNextEvent(el: HTMLElement): void {
  live(
    el,
    () => {
      const e = upcoming(1)[0];
      if (!e) { el.innerHTML = '<span class="sm">Brak zaplanowanych wydarzeń.</span>'; return; }
      const r = reading(e, getData().macro);
      el.innerHTML = `<div class="row"><span class="eb">Najbliższe wydarzenie makro</span><span class="chip wa">${countdown(e.t)}</span></div><b style="display:block;margin-top:6px">${esc(e.title)} · ${dateStr(e.t, true)}</b><span class="sm">Poprzedni ${esc(r.prev)}${r.extra ? ' · ' + esc(r.extra) : ''}</span>`;
    },
    30_000,
  );
}
