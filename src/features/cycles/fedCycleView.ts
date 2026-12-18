import { getData } from '../../core/store';
import { fedTurns, trajAt, trajectory } from '../../math/fedCycles';
import type { Point } from '../../math/stats';
import type { LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, fx, sgn } from '../ui';

/**
 * Tryb „Od cyklu Fed” w Porównywarce cykli (sugestia z odcinka Cowena): trajektorie BTC
 * znormalizowane do dnia pierwszej obniżki albo podwyżki stóp, na tym samym wykresie co cykle halvingowe.
 */
export type FedKind = 'cut' | 'hike';
const COLORS = ['#38bdf8', '#a78bfa', '#22c55e', '#f472b6', '#facc15', '#f59e0b'];
const H = [30, 90, 180, 365];

export function buildFed(kind: FedKind, fmt: (v: number) => string): { lines: LineSeries[]; html: string; today: number | null } {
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
