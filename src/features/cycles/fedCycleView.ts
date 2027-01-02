import { getData } from '../../core/store';
import { fedTurns, trajAt, trajectory } from '../../math/fedCycles';
import type { Point } from '../../math/stats';
import { hikePaths, medianPath, type HikePath } from '../../math/signals0201';
import { median } from '../../math/signals2612';
import type { LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, fx, sgn } from '../ui';

/**
 * Tryb „Od cyklu Fed” w Porównywarce cykli (sugestia z odcinka Cowena): trajektorie BTC
 * znormalizowane do dnia pierwszej obniżki albo podwyżki stóp, na tym samym wykresie co cykle halvingowe.
 */
export type FedKind = 'cut' | 'hike' | 'each';
const COLORS = ['#38bdf8', '#a78bfa', '#22c55e', '#f472b6', '#facc15', '#f59e0b'];
const H = [30, 90, 180, 365];

export function buildFed(kind: FedKind, fmt: (v: number) => string): { lines: LineSeries[]; html: string; today: number | null } {
  if (kind === 'each') return buildEach(fmt);
  const D = getData();
  const turns = fedTurns(D.macro?.DFEDTARU?.pts ?? []).filter((t) => t.kind === kind);
  if (!turns.length || !D.closes.length) return { lines: [], html: '<p class="sm">Czekam na dane FRED (stopa Fed) i ceny BTC.</p>', today: null };
  const tr = turns.map((t) => ({ t, pts: trajectory(D.closes, t.t, 90, 720) as Point[] })).filter((x) => x.pts.length);
  const lines = tr.map((x, i): LineSeries => ({ name: dateUtc(x.t.t), color: COLORS[i % COLORS.length], width: i === tr.length - 1 ? 2.4 : 1.4, axis: 'R', pts: x.pts, fmt }));
  const last = tr[tr.length - 1];
  const today = last ? Math.round((Date.now() - last.t.t) / 86_400_000) : null;
  const html = `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px" class="ctab"><thead><tr class="sm"><th align="left">Start</th>${H.map((h) => `<th align="right">${h} d</th>`).join('')}</tr></thead><tbody>` +
    tr.map((x) => `<tr><td>${dateUtc(x.t.t)}<br><span class="sm">${fx(x.t.from, 2)} → ${fx(x.t.to, 2)}%</span></td>${H.map((h) => { const v = trajAt(x.pts, h); return `<td align="right">${v == null ? '—' : sgn((v - 1) * 100, 0, '%')}</td>`; }).join('')}</tr>`).join('') +
    `</tbody></table><p class="sm">Dzień 0 = pierwszy ruch stopy Fed w nowym kierunku albo po co najmniej 9 miesiącach przerwy (FRED, od 2015). Mało cykli, więc to kontekst, nie reguła.</p>`;
  return { lines, html, today };
}

/** Po każdej podwyżce z osobna, 90 dni (sugestie #329.1, #331.7, #335.6). Filtry, bo średnia z różnych sytuacji niewiele mówi. */
type HikeFilter = 'all' | 'mid' | 'sep' | 'unsure';
export const HIKE_FILTERS: Array<[HikeFilter, string]> = [['all', 'Wszystkie'], ['mid', 'Rok midterm'], ['sep', 'Wrzesień'], ['unsure', 'Duża niepewność']];
export let hikeFilter: HikeFilter = 'all';
export const setHikeFilter = (f: string): void => { hikeFilter = f as HikeFilter; };
const HE = [7, 30, 60, 90];

export const allHikes = (): HikePath[] => { const M = getData().macro ?? {}; return hikePaths(M.DFEDTARU?.pts ?? [], getData().closes, M.EPUMONETARY?.pts ?? [], M.T10Y2Y?.pts ?? []); };

function buildEach(fmt: (v: number) => string): { lines: LineSeries[]; html: string; today: number | null } {
  const all = allHikes();
  if (!all.length) return { lines: [], html: '<p class="sm">Czekam na dane FRED (stopa Fed) i ceny BTC.</p>', today: null };
  const sel = all.filter((h) => (hikeFilter === 'mid' ? h.term === 2 : hikeFilter === 'sep' ? h.month === 8 : hikeFilter === 'unsure' ? h.unsure === true : true));
  const md = medianPath(sel.map((h) => h.pts)), yr = [...new Set(sel.map((h) => new Date(h.t).getUTCFullYear()))];
  const lines: LineSeries[] = sel.map((h): LineSeries => ({ name: dateUtc(h.t), color: COLORS[yr.indexOf(new Date(h.t).getUTCFullYear()) % COLORS.length], width: h === all[all.length - 1] ? 2 : 1, axis: 'R', pts: h.pts, fmt }));
  if (md.length) lines.push({ name: 'Mediana', color: '#ffffff', width: 2.6, axis: 'R', pts: md, fmt });
  const c = (v: number | null): string => `<td align="right">${v == null ? '—' : sgn(v, 0, '%')}</td>`, at = (h: HikePath, d: number): number | null => { const v = trajAt(h.pts, d); return v == null ? null : (v - 1) * 100; };
  const sum = HE.map((d) => { const v = sel.map((h) => at(h, d)).filter((x): x is number => x != null); return { m: median(v), up: v.filter((x) => x > 0).length, n: v.length }; });
  const last = all[all.length - 1], today = Math.round((Date.now() - last.t) / 86_400_000);
  const html = sel.length ? `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px" class="ctab"><thead><tr class="sm"><th align="left">Decyzja</th>${HE.map((h) => `<th align="right">${h} d</th>`).join('')}<th align="right">Krzywa*</th></tr></thead><tbody>
    <tr style="font-weight:700"><td>Mediana</td>${sum.map((s) => c(s.m)).join('')}<td></td></tr><tr class="sm"><td>W górę</td>${sum.map((s) => `<td align="right">${s.n ? `${s.up} z ${s.n}` : '—'}</td>`).join('')}<td></td></tr>
    ${[...sel].reverse().map((h) => `<tr><td>${dateUtc(h.t)}<br><span class="sm">${fx(h.from, 2)} → ${fx(h.to, 2)}%</span></td>${HE.map((d) => c(at(h, d))).join('')}<td align="right">${h.steep == null ? '—' : sgn(h.steep, 2)}</td></tr>`).join('')}</tbody></table>
    <p class="sm">Dzień 0 to zamknięcie BTC w dniu decyzji. Podwyżki idą seriami, więc okna nachodzą na siebie i jedna bessa liczy się wiele razy: liczba podwyżek: ${sel.length}, ale różnych lat tylko ${yr.length}. Duża niepewność = indeks niepewności polityki Fed wyższy niż jego mediana do tamtej pory. * zmiana 10Y−2Y w 30 dni przed decyzją, w punktach procentowych; plus = krzywa się stromi.</p>` : '<p class="sm">Od 2015 r. nie było takiej podwyżki.</p>';
  return { lines, html, today };
}
