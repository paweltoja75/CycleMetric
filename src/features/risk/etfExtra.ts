/** Dodatki do karty przepływów ETF: przepływ 30 dni i baza CME (sugestia #288.2), dźwignia Strategy (#294.1). */
import { cachedBasis } from '../../core/cmeBasis';
import { cachedBalance } from '../../core/strategyBalance';
import { getData } from '../../core/store';
import { rollingDays, treasuryLeverage } from '../../math/signals2612';
import type { Point } from '../../math/stats';
import type { LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, fx, sgn } from '../ui';

export const flow30Line = (f: Point[], axis: 'L' | 'R' = 'L'): LineSeries => ({ name: 'Przepływ netto 30 dni', color: '#38bdf8', axis, pts: rollingDays(f, 30), width: 1.8, fmt: (v) => sgn(v, 0, ' BTC') });
/** Baza na lewej osi, przepływ 30 dni na prawej: widać, czy fundusze kupują pod arbitraż. */
export const basisLines = (f: Point[]): LineSeries[] => {
  const p = cachedBasis()?.pts ?? [];
  return p.length ? [{ name: 'Baza CME (rocznie)', color: '#a78bfa', axis: 'L', pts: p, width: 1.8, fmt: (v) => sgn(v, 1, '%') }, flow30Line(f.filter(([t]) => t >= p[0][0] - 30 * 86_400_000), 'R')] : [];
};

export function basisHtml(f: Point[]): string {
  const p = cachedBasis()?.pts.at(-1), n = rollingDays(f, 30).at(-1), bill = getData().macro?.DGS3MO?.pts.at(-1)?.[1];
  const row = (l: string, sub: string, v: string, cls = ''): string => `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${l}<br><span class="sm">${sub}</span></span><b class="${cls}">${v}</b></div>`;
  const txt = p == null ? '' : p[1] < 0 ? 'Kontrakt jest tańszy niż BTC: rynek zabezpiecza się przed spadkiem.' : bill == null ? '' : p[1] > bill + 1 ? `Więcej niż bon 3M (${fx(bill, 1)}%): opłaca się kupić ETF i sprzedać kontrakt, więc część napływów to arbitraż, a nie wiara we wzrost.` : `Nie więcej niż bon 3M (${fx(bill, 1)}%): arbitraż się nie opłaca, a fundusze, które na nim zarabiały, wycofują BTC z ETF.`;
  return (n ? row('Przepływ netto 30 dni', 'dni kalendarzowe; tylko BTC, bo przepływów ETF na ETH nie ma w darmowym źródle', sgn(n[1], 0, ' BTC'), n[1] >= 0 ? 'up' : 'er') : '') +
    (p ? row('Baza CME (rocznie)', `o ile kontrakt jest droższy niż BTC, ${dateUtc(p[0])}. ${txt}`, sgn(p[1], 1, '%'), p[1] < 0 ? 'er' : '') : '');
}

export function strategyDebtHtml(btc: number, price: number): string {
  const c = cachedBalance(), x = c && treasuryLeverage(c.b, btc, price);
  if (!c || !x) return '';
  const cost = (c.b.interest + c.b.dividends) / 1e9;
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Strategy: dług do wartości BTC<br><span class="sm">dług ${fx(c.b.debt / 1e9, 1)} i akcje uprzywilejowane ${fx(c.b.preferred / 1e9, 1)} mld USD. BTC pokrywa je do ceny ok. ${Math.round(x.floor).toLocaleString('pl-PL')} USD.${x.runway == null ? '' : ` Gotówka ${fx(c.b.cash / 1e9, 1)} mld USD wystarcza na ok. ${fx(x.runway, 0)} mies. odsetek i dywidend (${fx(cost, 1)} mld USD rocznie).`} Sprawozdanie na ${esc(c.b.asOf.split('-').reverse().join('.'))}, Yahoo Finance.</span></span><b class="${x.ratio > 80 ? 'er' : x.ratio > 50 ? 'wa' : 'ok'}">${fx(x.ratio, 0)}%</b></div>`;
}
