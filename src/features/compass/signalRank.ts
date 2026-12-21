import { getData } from '../../core/store';
import { activeRisk } from '../../core/riskSelect';
import { chainRiskNow } from '../../core/chainRisk';
import { cachedCbbi, cachedWooCvdd } from '../../core/chainExtra';
import { premium200w } from '../../math/cycleMetrics';
import { SUM_WEIGHTS, summaryHistory } from '../../math/riskTools';
import { backtest, baseline, freshAt, rank, type SignalKind, type SignalResult } from '../../math/signalBacktest';
import type { CheckItem } from '../../math/compass';
import type { Point } from '../../math/stats';
import { socialSeries } from '../sentiment/crowdSignals';
import { esc, sgn } from '../ui';

/**
 * Trafność sygnałów (Kompas → Dno i szczyt). Każdy warunek z list Obserwacji, który da się policzyć
 * dla przeszłości, sprawdzamy tydzień po tygodniu od 2012 r. Etykiety są te same co na listach,
 * więc wynik dopisuje się do wiersza („w historii 6 z 7”) i trafia do rankingu.
 */

const DAY = 86_400_000;
const chain = (id: string): Point[] => getData().onchain?.series[id] ?? [];

interface Def { key: string; label: string; kind: SignalKind; fire: (t: number, i: number) => boolean | null }

let fngHist: Point[] = [];
export const setFngHistory = (p: Point[]): void => { fngHist = p; memo = null; };

let memo: { key: string; res: SignalResult[] } | null = null;

function defs(): { weeks: number[]; list: Def[]; closes: Point[] } {
  const D = getData();
  const closes = D.closes;
  const wk = D.weekly.filter((k) => k[0] + 7 * DAY <= Date.now());
  const weeks = wk.map((k) => k[0] + 7 * DAY - 1);
  const wc = wk.map((k) => k[4]);
  const wpts: Point[] = wc.map((c, i) => [weeks[i], c]);
  const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price)?.series ?? [] : [];
  const ch = chainRiskNow();
  const soc = socialSeries();
  const sum = ar.length ? summaryHistory(ar, ch?.series ?? [], fngHist, SUM_WEIGHTS, soc.parts === 3 ? soc.s : []) : [];
  const prem = premium200w(wpts).series;
  const z = chain('mvrv-zscore'), nupl = chain('nupl');
  const cvdd = cachedWooCvdd()?.pts ?? [], cbbi = cachedCbbi()?.pts ?? [];
  // serie tygodniowych zamknięć względem 50W i 20W SMA (potwierdzenia z list)
  const streak = (n: number): Array<number | null> => {
    const out: Array<number | null> = [];
    let s = 0, run = 0;
    for (let i = 0; i < wc.length; i++) {
      s += wc[i];
      if (i >= n) s -= wc[i - n];
      if (i < n - 1) { out.push(null); continue; }
      const above = wc[i] > s / n ? 1 : -1;
      run = Math.sign(run) === above ? run + above : above;
      out.push(run);
    }
    return out;
  };
  const s50 = streak(50), s20 = streak(20);
  const at = (p: Point[], t: number, age = 10) => freshAt(p, t, age);
  const lt = (v: number | null, x: number) => (v == null ? null : v < x);
  const gt = (v: number | null, x: number) => (v == null ? null : v > x);
  const px = (t: number) => at(closes, t, 5);
  const list: Def[] = [
    { key: 'sum-lo', kind: 'dno', label: 'Ryzyko łączne poniżej 0,2', fire: (t) => lt(at(sum, t), 0.2) },
    { key: 'risk-lo', kind: 'dno', label: 'Ryzyko ceny poniżej 0,3', fire: (t) => lt(at(ar, t), 0.3) },
    { key: 'mvrv-lo', kind: 'dno', label: 'MVRV Z poniżej 0 (cena pod realizowaną)', fire: (t) => lt(at(z, t), 0) },
    { key: 'cvdd', kind: 'dno', label: 'Cena blisko CVDD (najwyżej 20% nad nią)', fire: (t) => { const c = at(cvdd, t), p = px(t); return c == null || p == null ? null : p <= c * 1.2; } },
    { key: 'nupl-lo', kind: 'dno', label: 'NUPL poniżej 0 (więcej monet na stracie)', fire: (t) => lt(at(nupl, t), 0) },
    { key: 'cbbi-lo', kind: 'dno', label: 'CBBI poniżej 20 (indeks 9 wskaźników)', fire: (t) => lt(at(cbbi, t), 20) },
    { key: 'prem-lo', kind: 'dno', label: 'Cena najwyżej 5% nad 200W SMA (strefa okazji)', fire: (t) => lt(at(prem, t, 8), 5) },
    { key: 'fng-lo', kind: 'dno', label: 'Skrajny strach (F&G poniżej 25)', fire: (t) => lt(at(fngHist, t, 3), 25) },
    { key: 'soc-lo', kind: 'dno', label: 'Apatia tłumu (ryzyko społeczne poniżej 0,10)', fire: (t) => (soc.parts === 3 ? lt(at(soc.s, t, 62), 0.1) : null) },
    { key: 'season-lo', kind: 'dno', label: 'Pora roku: IV kw. roku midterm albo I kw. po nim', fire: (t) => { const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth(); return (y % 4 === 2 && m >= 8) || (y % 4 === 3 && m <= 2); } },
    { key: 'conf-50w', kind: 'dno', label: 'Potwierdzenie: 2 tygodniowe zamknięcia z rzędu nad 50W SMA', fire: (_t, i) => (i < 0 || s50[i] == null ? null : s50[i]! >= 2) },
    { key: 'sum-hi', kind: 'szczyt', label: 'Ryzyko łączne powyżej 0,8', fire: (t) => gt(at(sum, t), 0.8) },
    { key: 'risk-hi', kind: 'szczyt', label: 'Ryzyko ceny powyżej 0,8', fire: (t) => gt(at(ar, t), 0.8) },
    { key: 'mvrv-hi', kind: 'szczyt', label: 'MVRV Z powyżej 5', fire: (t) => gt(at(z, t), 5) },
    { key: 'nupl-hi', kind: 'szczyt', label: 'NUPL powyżej 0,6 (wiara/euforia)', fire: (t) => gt(at(nupl, t), 0.6) },
    { key: 'cbbi-hi', kind: 'szczyt', label: 'CBBI powyżej 85 (indeks 9 wskaźników)', fire: (t) => gt(at(cbbi, t), 85) },
    { key: 'prem-hi', kind: 'szczyt', label: 'Cena co najmniej 3× 200W SMA (strefa euforii)', fire: (t) => { const v = at(prem, t, 8); return v == null ? null : v >= 200; } },
    { key: 'fng-hi', kind: 'szczyt', label: 'Skrajna chciwość (F&G powyżej 80)', fire: (t) => gt(at(fngHist, t, 3), 80) },
    { key: 'soc-hi', kind: 'szczyt', label: 'Euforia uwagi tłumu (ryzyko społeczne powyżej 0,8)', fire: (t) => (soc.parts === 3 ? gt(at(soc.s, t, 62), 0.8) : null) },
    { key: 'season-hi', kind: 'szczyt', label: 'Pora roku: IV kw. roku po wyborach prezydenckich', fire: (t) => { const d = new Date(t); return d.getUTCFullYear() % 4 === 1 && d.getUTCMonth() >= 8; } },
    { key: 'conf-bmsb', kind: 'szczyt', label: 'Potwierdzenie: 2 tygodniowe zamknięcia z rzędu pod wstęgą BMSB', fire: (_t, i) => (i < 0 || s20[i] == null ? null : s20[i]! <= -2) },
  ];
  return { weeks, list, closes };
}

/** Wyniki wszystkich sygnałów (liczone raz na nową świecę albo nowe dane). */
export function signalResults(): SignalResult[] {
  const D = getData();
  const key = `${D.closes.length}|${D.weekly.length}|${D.onchain?.fetchedAt}|${fngHist.length}|${cachedCbbi()?.at}|${cachedWooCvdd()?.at}|${socialSeries().parts}`;
  if (memo?.key === key) return memo.res;
  const { weeks, list, closes } = defs();
  if (weeks.length < 60 || !closes.length) return [];
  const base = baseline(closes, weeks, Date.UTC(2012, 0, 1));
  const from = weeks.findIndex((t) => t >= Date.UTC(2012, 0, 1));
  const res = list.map((d) => {
    const fires: Array<[number, boolean | null]> = [];
    for (let i = Math.max(0, from); i < weeks.length; i++) fires.push([weeks[i], d.fire(weeks[i], i)]);
    return backtest(d.key, d.label, d.kind, fires, closes, base);
  });
  memo = { key, res };
  return res;
}

const hitTxt = (r: SignalResult): string => (r.n ? `${r.hits} z ${r.n}` : 'za mało historii');

/** Dopisuje trafność do wierszy list Obserwacji dna i szczytu. */
export function annotate(items: CheckItem[]): CheckItem[] {
  const res = signalResults();
  if (!res.length) return items;
  return items.map((it) => {
    const r = res.find((x) => x.label === it.label);
    if (!r || !r.n) return it;
    return { ...it, detail: `${it.detail} · w historii ${hitTxt(r)}${r.med365 != null ? `, po roku mediana ${sgn(r.med365, 0, '%')}` : ''}` };
  });
}

/** Ranking trafności: zwinięta tabela pod listami, z kolumną „teraz” z bieżących list. */
export function rankHtml(now: CheckItem[]): string {
  const res = rank(signalResults().filter((r) => r.entries.length));
  if (!res.length) return '';
  const nowOk = new Map(now.map((x) => [x.label, x.ok]));
  const base = res[0].base365;
  const row = (r: SignalResult) => {
    const ok = nowOk.get(r.label);
    const pct = r.n ? Math.round((r.hits / r.n) * 100) : null;
    const when = [...new Set(r.entries.map(([t]) => new Date(t).getUTCFullYear()))].slice(-4).join(', ');
    return `<tr style="border-top:1px solid var(--d)"><td style="padding:6px 4px">${esc(r.label.replace(/^Potwierdzenie: /, ''))}<br><span class="sm">${r.kind} · ostatnio ${when || '—'}${r.entries.some(([, x]) => x == null) ? ' · w toku' : ''}</span></td>
      <td style="text-align:right;padding:6px 4px"><b class="${pct == null ? '' : pct >= 75 ? 'ok' : pct < 50 ? 'er' : 'wa'}">${pct == null ? '—' : pct + '%'}</b><br><span class="sm">${hitTxt(r)}</span></td>
      <td style="text-align:right;padding:6px 4px">${r.med365 == null ? '—' : sgn(r.med365, 0, '%')}<br><span class="sm">90 d ${r.med90 == null ? '—' : sgn(r.med90, 0, '%')}</span></td>
      <td style="text-align:center;padding:6px 4px">${ok == null ? '<span class="sm">—</span>' : ok ? '<b class="ok">✓</b>' : '<span class="sm">✗</span>'}</td></tr>`;
  };
  const live = res.filter((r) => nowOk.get(r.label) && r.n >= 2);
  const sumTxt = live.length ? `Teraz spełnione: ${live.map((r) => `${esc(r.label.replace(/^Potwierdzenie: /, '').split(' (')[0])} (${r.kind}, ${hitTxt(r)})`).join(', ')}.` : 'Teraz żaden sygnał z co najmniej dwoma epizodami nie jest spełniony.';
  return `<div class="card" style="overflow-x:auto"><details data-rank-d><summary class="row" style="min-height:44px;cursor:pointer"><span><b>Ranking trafności sygnałów</b><br><span class="sm">jak często warunek trafiał w historii i czy jest spełniony teraz</span></span><span class="chip">${res.filter((r) => r.n >= 2).length} sygn.</span></summary>
    <p class="sm" style="margin:6px 0">${sumTxt}</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left;padding:4px">Sygnał</th><th style="text-align:right;padding:4px">Trafność</th><th style="text-align:right;padding:4px">BTC po roku</th><th style="text-align:center;padding:4px">Teraz</th></tr>${res.map(row).join('')}</table>
    <p class="sm">Epizod = pierwszy tydzień, w którym warunek się spełnił (przerwa krótsza niż 90 dni to ten sam epizod). Trafienie przy dnie: BTC rok później wyżej; przy szczycie: niżej. Kolejność według trafności wygładzonej (1 z 1 nie wygrywa z 7 z 8). Dla porównania: z dowolnego tygodnia od 2012 r. BTC po roku dawał medianę ${base == null ? '—' : sgn(base, 0, '%')}. Historia od 2012 r. (on-chain i CBBI od kiedy są dane, F&amp;G od 2018, uwaga tłumu od 2015). Mało epizodów = mało dowodu: to opis historii, nie gwarancja.</p></details></div>`;
}


/** Krótko do Memo dnia: najtrafniejszy z warunków spełnionych teraz (co najmniej 2 epizody w historii). */
export function bestNowLine(now: CheckItem[]): string {
  const ok = new Set(now.filter((x) => x.ok).map((x) => x.label));
  const r = rank(signalResults().filter((x) => ok.has(x.label) && x.n >= 2))[0];
  return r ? ` Najtrafniejszy spełniony: ${r.label.split(' (')[0].toLowerCase()} (w historii ${hitTxt(r)}).` : '';
}
