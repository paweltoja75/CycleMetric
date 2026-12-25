import { getData } from '../../core/store';
import { cowenRiskSeries } from '../../math/cowenRisk';
import { addRound, EMPTY_STATS, modelChoice, scoreChoice, type Choice, type GameStats } from '../../math/replayGame';
import { valueAt, type Point } from '../../math/stats';
import { MultiChart, compactNum } from '../../ui/chart/multiChart';
import { dateUtc, fx, live, sgn } from '../ui';

const KEY = 'cm_game_v1';
const DAY = 86_400_000;
const LBL: Record<Choice, string> = { buy: 'Kupuję', hold: 'Trzymam', sell: 'Sprzedaję' };
const loadStats = (): GameStats => { try { return { ...EMPTY_STATS, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<GameStats>) }; } catch { return { ...EMPTY_STATS }; } };

/** Gra „Decyzja w ciemno” w Raporty → Market Replay. */
import { coachAdvice, pickScenarioWeek, type MarketScenario } from '../../math/replayGame';

export function mountReplayGame(el: HTMLElement): void {
  let idx: number | null = null;
  let chosen: Choice | null = null;
  let chart: MultiChart | null = null;
  let risk: Point[] = [];
  let riskKey = 0;
  let scenario: MarketScenario = 'all';
  const draw = () => {
    const D = getData();
    const wk: Point[] = D.weekly.map((k) => [k[0] + 7 * DAY, k[4]] as Point).filter(([t]) => t <= Date.now());
    if (wk.length < 200) { el.innerHTML = '<div class="card"><h2>Decyzja w ciemno</h2><p class="sm">Czekam na historię cen.</p></div>'; return; }
    if (riskKey !== D.daily.length) { risk = cowenRiskSeries(D.closes as Point[])?.series ?? []; riskKey = D.daily.length; }
    if (idx == null || idx >= wk.length - 52) idx = pickScenarioWeek(wk, scenario, Math.random);
    if (idx == null) return;
    const [t, p] = wk[idx];
    const r = valueAt(risk, t);
    const fut = wk[idx + 52][1];
    const ret = fut / p - 1;
    const st = loadStats();
    const past = wk.slice(Math.max(0, idx - 104), idx + 1);
    const hi = Math.max(...wk.slice(0, idx + 1).map((x) => x[1]));
    let res = '';
    if (chosen) {
      const you = scoreChoice(chosen, ret);
      const mc = modelChoice(r);
      const ms = mc ? scoreChoice(mc, ret) : null;
      const advice = coachAdvice(chosen, r);
      res = `<div class="card" style="border-color:${you.verdict === 'good' ? 'var(--ok)' : you.verdict === 'bad' ? 'var(--er)' : 'var(--wa)'};margin-top:10px">
      <b>${you.verdict === 'good' ? 'Dobra decyzja' : you.verdict === 'bad' ? 'Rynek poszedł w drugą stronę' : 'Bez wyraźnej przewagi'} (${you.pts > 0 ? '+' : ''}${you.pts} pkt)</b>
      <p class="sm">Po roku (${dateUtc(wk[idx + 52][0])}) BTC kosztował ${Math.round(fut).toLocaleString('pl-PL')} USD, czyli ${sgn(ret * 100, 0, '%')}.</p>
      <p class="sm">${advice}</p>
      ${mc ? `<p class="sm">Model ryzyka mówił wtedy: <b>${LBL[mc]}</b> (ryzyko ${fx(r!, 2)}), ${ms!.pts > 0 ? '+' : ''}${ms!.pts} pkt. ${ms!.pts > you.pts ? 'Tym razem model był lepszy.' : ms!.pts < you.pts ? 'Pokonałeś model!' : 'Remis z modelem.'}</p>` : ''}
      <button class="sbtn" data-gm="next">Następny tydzień</button></div>`;
    }
    el.innerHTML = `<div class="card"><div class="row"><h2>Decyzja w ciemno</h2><span class="chip">${st.rounds ? `${st.pts} pkt · ${Math.round((st.good / st.rounds) * 100)}% trafień` : 'gra'}</span></div>
    <p class="sm">Losowy tydzień z historii. Widzisz tylko to, co było wiadomo wtedy. Co robisz? Potem zobaczysz, co stało się w ciągu roku i co mówił model ryzyka.</p>
    <div class="row" style="margin-top:6px;margin-bottom:6px"><span class="sm">Scenariusz AI Coach:</span><div class="row"><button class="chip ${scenario === 'all' ? 'active' : ''}" data-gm-sc="all">Wszystkie</button><button class="chip ${scenario === 'bear' ? 'active' : ''}" data-gm-sc="bear">Trudna bessa</button></div></div>
    <div class="row"><b class="big">${chosen ? dateUtc(t) : '???'}</b><span class="sm">BTC ${Math.round(p).toLocaleString('pl-PL')} USD</span></div>
    <div class="grid"><div class="m"><span class="l">Od szczytu</span><b>${sgn((p / hi - 1) * 100, 0, '%')}</b></div><div class="m"><span class="l">Zmiana 52 tyg.</span><b>${idx >= 52 ? sgn((p / wk[idx - 52][1] - 1) * 100, 0, '%') : '—'}</b></div><div class="m"><span class="l">Ryzyko wtedy</span><b>${r != null ? fx(r, 2) : '—'}</b></div></div>
    <div data-gm-ch style="margin-top:8px"></div>
    ${chosen ? res : `<div class="grid" style="grid-template-columns:repeat(3,1fr);margin-top:8px">${(['buy', 'hold', 'sell'] as Choice[]).map((c) => `<button class="m" data-gm-c="${c}" style="text-align:center;font-weight:600">${LBL[c]}</button>`).join('')}</div>`}
    ${st.rounds ? `<p class="sm">Rund: ${st.rounds} · seria: ${st.streak} (najlepsza ${st.best}) · lepiej od modelu: ${st.beatModel}× <button class="chip" data-gm="reset">zeruj</button></p>` : ''}
    <p class="sm">Ryzyko liczone tylko z danych do tamtego dnia. Data ukryta do decyzji, żeby nie podpowiadać.</p></div>`;
    const ser = [{ name: 'BTC', color: '#f59e0b', axis: 'R' as const, pts: past, fmt: (v: number) => Math.round(v).toLocaleString('pl-PL') }];
    if (chosen) ser.push({ name: 'Rok później', color: ret >= 0 ? '#22c55e' : '#ef4444', axis: 'R' as const, pts: wk.slice(idx, idx + 53), fmt: (v: number) => Math.round(v).toLocaleString('pl-PL') });
    chart = new MultiChart(el.querySelector<HTMLElement>('[data-gm-ch]')!, ser, { height: 170, xMode: 'time', logR: true, fmtR: compactNum, view: [past[0][0], chosen ? wk[idx + 52][0] : t + 7 * DAY] });
    void chart;
    el.querySelectorAll<HTMLElement>('[data-gm-c]').forEach((b) => (b.onclick = () => {
      chosen = b.dataset.gmC as Choice;
      const you = scoreChoice(chosen, ret);
      const mc = modelChoice(r);
      localStorage.setItem(KEY, JSON.stringify(addRound(st, you, mc ? scoreChoice(mc, ret) : null)));
      draw();
    }));
    el.querySelectorAll<HTMLElement>('[data-gm-sc]').forEach((b) => (b.onclick = () => {
      scenario = b.dataset.gmSc as MarketScenario;
      chosen = null;
      idx = null;
      draw();
    }));
    const nx = el.querySelector<HTMLElement>('[data-gm=next]');
    if (nx) nx.onclick = () => { chosen = null; idx = null; draw(); };
    const rs = el.querySelector<HTMLElement>('[data-gm=reset]');
    if (rs) rs.onclick = () => { localStorage.removeItem(KEY); draw(); };
  };
  live(el, () => { if (!chosen && idx == null) draw(); else if (!el.innerHTML) draw(); });
}
