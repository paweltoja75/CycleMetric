import { policyLine } from './policyView';
import { linksLine, refreshLinks } from '../macro/linksNow';
import { regDays, regsSoon } from '../../data/cryptoRegs';
import { summaryNow } from '../risk/summaryNow';
import { zoneName } from '../../math/riskZones';
import { Capacitor } from '@capacitor/core';
import { mriNow } from '../risk/mriNow';
import { stressRows } from '../../math/macroStress';
import { getData } from '../../core/store';
import { cachedInterest, interestScore } from '../../core/interestData';
import { bottomWatch, liquidityRisk, tideBoat, topWatch } from '../../math/compass';
import { dcaBand } from '../../math/dcaPlan';
import { liqInput, liqMover, watchInput } from '../compass/compassView';
import { loadCycleGauges } from '../../core/chainExtra';
import { upcoming } from '../macro/events';
import { cachedStableYield, loadStableYield } from '../../core/stableYield';
import { bondSentence } from '../../math/yieldCurve';
import { clockTrail, PHASES } from '../../math/businessCycle';
import { esc, fx, live, navAttr, sgn } from '../ui';
import { cachedPair } from '../../core/pairData';
import { ratioSeries, type Point } from '../../math/stats';
import { bestNowLine } from '../compass/signalRank';
import { analogLine } from '../cycles/analogView';
import { aggregate30dAgo, aggregateNowValue } from './aggregateView';
import { pulseTrend, pulseZone } from '../../math/marketAggregate';
import { oddsLine } from '../../core/cowenOdds';
import { consensusSentence, expertConsensus } from '../../math/expertTheses';
import { allExperts, expertScenarioRows } from '../brief/briefView';

/**
 * Memo dnia (Analiza → Terminal): podsumowanie jak krótki raport analityka, liczone z danych,
 * z sekcją „co się zmieniło od wczoraj” (dzienna migawka w `cm_memo_hist`, 90 dni).
 */

const KEY = 'cm_memo_hist';
const DAY = 86_400_000;

export interface Day { price: number; risk: number | null; sum: number | null; liq: number | null; fng: number | null; z: number | null }

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

export function hist(): Record<string, Day> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, Day>;
  } catch {
    return {};
  }
}

function lastV(id: string): number | null {
  const s = getData().onchain?.series[id];
  return s && s.length ? s[s.length - 1][1] : null;
}

export function current(): Day | null {
  const D = getData();
  if (!D.price) return null;
  const fng = D.ext?.fng?.value ?? null;
  const z = lastV('mvrv-zscore');
  return { price: D.price, risk: D.risk ?? null, sum: summaryNow().total, liq: liquidityRisk(liqInput()).total, fng, z };
}

function remember(d: Day): Day | null {
  const h = hist();
  const today = dayKey(Date.now());
  h[today] = d;
  const keys = Object.keys(h).sort();
  while (keys.length > 90) delete h[keys.shift()!];
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    /* brak miejsca */
  }
  const prev = keys.filter((k) => k < today).pop();
  return prev ? h[prev] : null;
}

export function changes(now: Day, prev: Day | null): string[] {
  if (!prev) return [];
  const out: string[] = [];
  const pc = (now.price / prev.price - 1) * 100;
  if (Math.abs(pc) >= 3) out.push(`Cena ${sgn(pc, 1, '%')} od poprzedniego odczytu.`);
  const d = (a: number | null, b: number | null) => (a == null || b == null ? null : a - b);
  const dr = d(now.risk, prev.risk);
  if (dr != null && Math.abs(dr) >= 0.03) out.push(`Ryzyko ceny ${dr > 0 ? 'wzrosło' : 'spadło'} o ${fx(Math.abs(dr), 2)} (do ${fx(now.risk, 2)}).`);
  const ds = d(now.sum, prev.sum);
  if (ds != null && Math.abs(ds) >= 0.03) out.push(`Ryzyko łączne ${ds > 0 ? 'w górę' : 'w dół'} o ${fx(Math.abs(ds), 2)}.`);
  const dl = d(now.liq, prev.liq);
  if (dl != null && Math.abs(dl) >= 0.03) out.push(`Płynność ${dl > 0 ? 'ciaśniej' : 'luźniej'} (${fx(prev.liq, 2)} → ${fx(now.liq, 2)}).`);
  const df = d(now.fng, prev.fng);
  if (df != null && Math.abs(df) >= 8) out.push(`Fear & Greed ${df > 0 ? '+' : ''}${df} pkt (${now.fng}).`);
  const dz = d(now.z, prev.z);
  if (dz != null && Math.abs(dz) >= 0.2) out.push(`MVRV Z ${dz > 0 ? '+' : ''}${fx(dz, 2)} (${fx(now.z, 2)}).`);
  return out;
}

/** Koszt alternatywny stablecoinów (sugestia #305.3): ta sama różnica co w karcie Stopy procentowe. */
export function stableSentence(bill?: number, usdc?: number): string {
  if (bill == null || usdc == null) return '';
  const p = usdc - bill;
  return ` Stablecoiny: USDC ${fx(usdc, 1)}% wobec ${fx(bill, 1)}% z bonu 3M (${p < 0 ? 'bon płaci więcej' : p < 1 ? 'mała premia za ryzyko' : 'wyraźna premia za ryzyko'}).`;
}

/** BTC liczony w złocie wobec swojego dołka (sugestia #328.4). PAXG z karty złota, więc bez własnego pobierania. */
export function goldSentence(): string {
  const g = cachedPair('XAU/USD', '1w') ?? cachedPair('XAU/USD', '1d');
  // stary zapis złota liczyłby się do dzisiejszej ceny BTC, więc zdanie znika, gdy jest starszy niż 10 dni
  if (!g || Date.now() - g.at > 10 * DAY) return '';
  const r = ratioSeries(getData().closes, g.rows.map((k) => [k[0], k[4]] as Point)), l = r[r.length - 1];
  const w = l ? r.filter(([t]) => t >= l[0] - 2 * 365 * DAY) : [];
  if (!l || w.length < 30 || r[0][0] > l[0] - 2 * 365 * DAY) return '';
  const lo = w.reduce((a, p) => (p[1] < a[1] ? p : a), w[0]), off = (l[1] / lo[1] - 1) * 100;
  return ` BTC w złocie: ${fx(l[1], 1)} uncji, ${off < 1 ? 'najniżej od 2 lat' : `${sgn(off, 0, '%')} od dołka z 2 lat`}.`;
}

export function memoLines(): { head: string; cls: string; rows: Array<[string, string, Record<string, unknown>]>; diff: string[]; text: string } | null {
  const D = getData();
  const cur = current();
  if (!cur) return null;
  const prev = remember(cur);
  const c = D.closes;
  const at = (days: number) => {
    const t = c.length ? c[c.length - 1][0] - days * DAY : 0;
    const p = [...c].reverse().find(([x]) => x <= t);
    return p ? p[1] : null;
  };
  const p7 = at(7);
  // Pasmo hossy 20W SMA / 21W EMA (dawniej osobna karta „Radar strukturalny” na Starcie).
  const wk = D.weekly.map((k) => k[4]);
  const band = (() => {
    if (wk.length < 21) return '';
    const sma = wk.slice(-20).reduce((a, b) => a + b, 0) / 20;
    let e = wk.slice(0, 21).reduce((a, b) => a + b, 0) / 21;
    for (let i = 21; i < wk.length; i++) e = wk[i] * (2 / 22) + e * (1 - 2 / 22);
    const hi = Math.max(sma, e), lo = Math.min(sma, e);
    return cur.price > hi ? ', nad pasmem 20W/21W' : cur.price < lo ? ', pod pasmem 20W/21W' : ', w paśmie 20W/21W';
  })();
  const ath = c.length ? Math.max(...c.map((x) => x[1])) : null;
  const w = watchInput();
  const tb = tideBoat(cur.liq, cur.sum);
  const b = bottomWatch(w);
  const t = topWatch(w);
  const ev = upcoming(6).filter((e) => e.t < Date.now() + 7 * DAY);
  const dcaB = cur.risk == null ? null : dcaBand(cur.risk);
  const wi = cachedInterest();
  const is = wi ? interestScore(wi.pts) : null;
  const zone = zoneName;
  const rows: Array<[string, string, Record<string, unknown>]> = [
    ['Agregat', (() => { const a = aggregateNowValue(); if (a.total == null) return 'Czekam na co najmniej 3 filary.'; const tr = pulseTrend(a.total, aggregate30dAgo()); return `${pulseZone(a.total).name} (${fx(a.total, 2)} rynek światowy: kryzys 0 – dodruk i pompowanie 1)${tr === 'up' ? ', od 30 dni dalej od kryzysu' : tr === 'down' ? ', od 30 dni bliżej kryzysu' : ''}.`; })(), { page: 'start', sheet: 'agg' }],
    ['Cena', `${Math.round(cur.price).toLocaleString('pl-PL')} USD${p7 ? `, 7 dni ${sgn((cur.price / p7 - 1) * 100, 1, '%')}` : ''}${ath ? `, ${sgn((cur.price / ath - 1) * 100, 0, '%')} od ATH` : ''}${band}.`, { page: 'analiza', an: 'chart' }],
    ['Łódka', cur.risk == null ? 'Brak ryzyka ceny.' : `Ryzyko ceny ${fx(cur.risk, 2)} (${zone(cur.risk)})${cur.sum == null ? '' : `, łączne ${fx(cur.sum, 2)}`}${cur.z == null ? '' : `, MVRV Z ${fx(cur.z, 2)}`}${(() => { const m = mriNow(); return m ? `, Mean Reversion decyl ${m.decile}/10` : ''; })()}${w.cbbi == null ? '' : `, CBBI ${Math.round(w.cbbi)}/100`}${w.cvdd == null ? '' : `, ${sgn((cur.price / w.cvdd - 1) * 100, 0, '%')} nad CVDD`}.`, { page: 'analiza', an: 'kompas' }],
    ['Przypływ', cur.liq == null ? 'Czekam na dane FRED.' : `Ryzyko płynności ${fx(cur.liq, 2)}${w.liquidity3mAgo != null ? `, 3 mies. temu ${fx(w.liquidity3mAgo, 2)}` : ''}: ${cur.liq < 0.45 ? 'warunki sprzyjają' : cur.liq > 0.6 ? 'warunki ciasne' : 'warunki mieszane'}.${(() => { const m = liqMover(); return m ? ' ' + m : ''; })()}${goldSentence()}`, { page: 'analiza', an: 'kompas' }],
    ['Cykl', w.daysFromTop == null ? '—' : `Dzień ${w.daysFromTop} od szczytu cyklu${w.bottomWindow ? `, dna poprzednich cykli w dniach ${w.bottomWindow[0]}–${w.bottomWindow[1]}` : ''}. Lista dna: ${b.met}/${b.known}, szczytu: ${t.met}/${t.known}.${bestNowLine([...b.items, b.confirm, ...t.items, t.confirm])}`, { page: 'analiza', feat: 'watch' }],
    ...((): Array<[string, string, Record<string, unknown>]> => { const l = analogLine(); return l ? [['Przypomina', l, { page: 'analiza', feat: 'analog' }]] : []; })(),
    ['Obligacje', (bondSentence((id) => D.macro?.[id]?.pts) ?? 'Czekam na dane FRED.') + (() => {
      const M = D.macro ?? {};
      if (!M.UNRATE?.pts?.length || !M.CPIAUCSL?.pts?.length) return '';
      const ph = clockTrail(M.UNRATE.pts, M.ICSA?.pts ?? [], M.CPIAUCSL.pts, 0, Date.now(), M.INDPRO?.pts ?? []).at(-1)?.phase;
      return ph ? ` Zegar koniunktury: ${PHASES[ph].name.toLowerCase()} (najlepiej: ${PHASES[ph].best.split(';')[0]}).` : '';
    })() + (() => {
      const st = stressRows((id) => D.macro?.[id]?.pts);
      if (st.total == null) return '';
      const top = st.rows.filter((r) => r.score != null).sort((x, y) => y.score! - x.score!)[0];
      return ` Stres makro ${fx(st.total, 2)}${top ? ` (najwyżej: ${top.d.name.split(' (')[0].toLowerCase()})` : ''}.`;
    })() + stableSentence(D.macro?.DGS3MO?.pts.at(-1)?.[1], cachedStableYield().USDC?.at(-1)?.[1]), { page: 'analiza', feat: 'curve' }],
    ['Nastroje', `${cur.fng == null ? 'F&G —' : `Fear & Greed ${cur.fng}`}${is ? `, zainteresowanie (Wikipedia) ${is.score}/100` : ''}.`, { page: 'analiza', an: 'risk', rk: 1 }],
    ['Eksperci', consensusSentence(expertConsensus(allExperts())) + (() => { const o = expertScenarioRows().out; return o.share == null ? '' : ` Scenariusze: ${o.label.toLowerCase()} (bycze ${Math.round(o.share * 100)}%).`; })() + (() => { const c = oddsLine(); return c ? ` ${c}` : ''; })(), { page: 'raporty', feat: 'scenarios' }],
    ...((): Array<[string, string, Record<string, unknown>]> => { const l = policyLine(); return l ? [['Polityka Fed', l, { page: 'start', find: 'w:macro' }]] : []; })(),
    ...((): Array<[string, string, Record<string, unknown>]> => { const l = linksLine(); return l ? [['Powiązania', l, { page: 'analiza', feat: 'correlation' }]] : []; })(),
    ['Makro 7 dni', ev.length ? ev.map((e) => `${e.short} ${new Date(e.t).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric' })}`).join(', ') + '.' : 'Brak ważnych publikacji w tym tygodniu.', { page: 'analiza', an: 'macro', mc: 1 }],
    ...regsSoon(30).slice(0, 1).map((r): [string, string, Record<string, unknown>] => ['Regulacje', `${r.title} (${r.region}) za ${regDays(r)} dni.`, { page: 'analiza', feat: 'calendar' }]),
    ['Plan DCA', dcaB == null ? '—' : `${dcaB > 0 ? `Kup ${dcaB}x` : dcaB < 0 ? `Sprzedaj ${-dcaB}y` : 'Trzymaj: dziś bez transakcji'}. Plan wykonujesz bez względu na nastrój.`, { page: 'start', find: 'w:dca' }],
  ];
  const diff = changes(cur, prev);
  const head = tb ? tb.title : 'Czekam na komplet danych';
  const date = new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  const text = `CycleMetric · memo ${date}\n${head}\n` + rows.map(([k, v]) => `${k}: ${v}`).join('\n') + (diff.length ? `\nOd wczoraj: ${diff.join(' ')}` : '') + '\nTo nie jest porada inwestycyjna.';
  return { head, cls: tb?.cls ?? '', rows, diff, text };
}

async function share(text: string): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: 'Memo dnia', text });
      return;
    }
    await navigator.clipboard.writeText(text);
    window.__CM_TOAST__?.('Memo skopiowane do schowka');
  } catch {
    window.__CM_TOAST__?.('Nie udało się udostępnić');
  }
}

export function mountMemo(el: HTMLElement): void {
  live(el, () => {
    refreshLinks(() => el.dispatchEvent(new Event('cm-redraw')));
    const m = memoLines();
    if (!m) {
      el.innerHTML = '<div class="card"><h2>Memo dnia</h2><p class="sm">Czekam na cenę i ryzyko.</p></div>';
      return;
    }
    el.innerHTML = `<div class="card"><div class="row"><h2>Memo dnia</h2><span class="chip">${new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}</span></div>
      <div class="big ${m.cls}" style="font-size:19px;margin-top:6px">${esc(m.head)}</div>
      ${m.rows.map(([k, v, nav]) => `<button class="row" ${navAttr(nav)} style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;padding:8px 0;gap:10px;align-items:flex-start"><span class="sm" style="width:78px;flex:none">${esc(k)}</span><span style="flex:1;font-size:14px">${esc(v)}</span></button>`).join('')}
      <div style="margin-top:8px;padding:10px;border:1px solid var(--b);border-radius:12px"><b>Od wczoraj</b><div class="sm" style="margin-top:4px">${m.diff.length ? m.diff.map(esc).join('<br>') : 'Bez istotnych zmian albo pierwszy dzień zapisu (porównanie pojawi się jutro).'}</div></div>
      <button class="sbtn" data-memo-share style="margin-top:10px">Udostępnij memo</button>
      <p class="sm">Liczone z danych na żywo. Kontekst do decyzji, nie porada inwestycyjna.</p></div>`;
    el.querySelector<HTMLElement>('[data-memo-share]')!.onclick = () => void share(m.text);
  });
  void loadStableYield().then((y) => y.USDC?.length && el.dispatchEvent(new Event('cm-redraw')));
  void loadCycleGauges().then((got) => got && el.dispatchEvent(new Event('cm-redraw')));
}
