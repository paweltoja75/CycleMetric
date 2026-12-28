import { lotSplit, openLots, type LedgerEntry } from '../../math/ledger';
import { esc, fx, sgn, usd } from '../ui';
import { DOTS, isPriv } from './kulaPriv';

/**
 * Lista zakupów z wynikiem każdego z osobna: po ile kupione, ile zostało, ile jest dziś na plusie lub minusie.
 * Na górze podział: jaka część portfela (z rejestru) jest w zysku, a jaka pod kreską.
 */
export function lotsHtml(list: LedgerEntry[], price: (a: string) => number | null, opts: { asset?: string; limit?: number } = {}): string {
  let lots = openLots(list);
  if (opts.asset) lots = lots.filter((l) => l.a === opts.asset);
  if (!lots.length) return '';
  if (isPriv()) return `<div class="eb" style="margin-top:14px">Twoje zakupy</div><p class="sm">${DOTS}</p>`;
  const s = lotSplit(lots, price);
  const rows = [...lots].sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : 0));
  const shown = opts.limit ? rows.slice(0, opts.limit) : rows;
  const head =
    s.upShare == null
      ? ''
      : `<div style="height:10px;border-radius:6px;background:var(--er,#ef4444);display:flex;overflow:hidden;margin:8px 0 6px"><span style="width:${s.upShare}%;background:var(--ok,#22c55e)"></span></div>
    <div class="row sm"><span><b class="ok">W zysku ${fx(s.upShare, 0)}%</b> · ${s.upCount} zak. · ${usd(s.upVal)} (${s.upPnl >= 0 ? '+' : '−'}${usd(Math.abs(s.upPnl))})</span></div>
    <div class="row sm"><span><b class="er">Pod kreską ${fx(100 - s.upShare, 0)}%</b> · ${s.downCount} zak. · ${usd(s.downVal)} (${s.downPnl >= 0 ? '+' : '−'}${usd(Math.abs(s.downPnl))})</span></div>`;
  const body = shown
    .map((l) => {
      const px = price(l.a);
      const pct = px != null && l.p > 0 ? (px / l.p - 1) * 100 : null;
      const pnl = px != null ? l.q * (px - l.p) : null;
      return `<div class="row sm" style="min-height:46px;border-top:1px solid var(--d)"><span>${esc(l.d)} · <b style="color:var(--t)">${fx(l.q, l.q < 10 ? 6 : 2)} ${esc(l.a)}</b><br>po ${usd(l.p)}${l.note ? ' · ' + esc(l.note) : ''}</span><span style="text-align:right"><b class="${pct == null ? '' : pct >= 0 ? 'ok' : 'er'}">${pct == null ? 'brak wyceny' : sgn(pct, 1, '%')}</b><br>${pnl == null ? '' : (pnl >= 0 ? '+' : '−') + usd(Math.abs(pnl))}</span></div>`;
    })
    .join('');
  return `<div class="eb" style="margin-top:14px">Twoje zakupy</div>${head}${body}${opts.limit && rows.length > opts.limit ? `<p class="sm">Pokazano ${opts.limit} z ${rows.length}. Wszystkie w Rejestrze zakupów.</p>` : ''}<p class="sm">Każdy zakup osobno, po dzisiejszej cenie. Sprzedaż zdejmuje najpierw najstarsze zakupy. Przy wychodzeniu widać od razu, które części portfela są na plusie.</p>`;
}
