/** Dodatki do karty przepływów ETF: przepływ 30 dni i baza CME (sugestia #288.2), dźwignia Strategy (#294.1). */
import { cachedBasis } from '../../core/cmeBasis';
import { cot } from '../../core/extraFeeds';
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

/** Kto trzyma kontrakty BTC na CME (sugestia #330.3). CFTC, stan na wtorek, publikacja w piątek. */
const cotPts = (k: 'am' | 'lev'): Point[] => (cot.cached() ?? []).map((r) => [r.t, r[k]] as Point);
export const cotLines = (btc: Point[]): LineSeries[] => {
  const a = cotPts('am');
  return a.length ? [
    { name: 'Zarządzający aktywami', color: '#22c55e', axis: 'L', pts: a, width: 1.8, fmt: (v) => sgn(v, 0, ' BTC') },
    { name: 'Fundusze lewarowane', color: '#f87171', axis: 'L', pts: cotPts('lev'), width: 1.8, fmt: (v) => sgn(v, 0, ' BTC') },
    { name: 'BTC', color: '#f59e0b', axis: 'R', pts: btc.filter(([t]) => t >= a[0][0]), fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' USD' },
  ] : [];
};
export function cotHtml(): string {
  const r = cot.cached() ?? [], l = r[r.length - 1], p = r[r.length - 5];
  if (!l) return '';
  const txt = l.am > 0 && l.lev < 0 ? 'Fundusze lewarowane sprzedają kontrakty głównie jako drugą nogę arbitrażu z ETF, więc ich minus nie znaczy, że grają na spadek.' : l.lev > 0 ? 'Fundusze lewarowane grają na wzrost, co zdarza się rzadko.' : 'Duzi inwestorzy wycofują się z kontraktów.';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Kto gra na CME<br><span class="sm">zarządzający aktywami ${sgn(l.am, 0, ' BTC')}${p ? ` (4 tyg. ${sgn(l.am - p.am, 0)})` : ''}, fundusze lewarowane ${sgn(l.lev, 0, ' BTC')}${p ? ` (4 tyg. ${sgn(l.lev - p.lev, 0)})` : ''}. ${txt} CFTC, ${dateUtc(l.t)}.</span></span><b class="${l.am >= 0 ? 'up' : 'er'}">${sgn(l.am, 0, ' BTC')}</b></div>`;
}
/** Baza CME wokół Świąt (sugestia #336): średnia z 5 sesji przed 25 XII i z 27 XII–10 I. */
export function basisXmas(p: Point[], now = Date.now()): Array<{ year: number; before: number; after: number | null }> {
  const avg = (a: Point[]): number | null => (a.length >= 3 ? a.reduce((s, x) => s + x[1], 0) / a.length : null), out: Array<{ year: number; before: number; after: number | null }> = [];
  if (!p.length) return out;
  for (let y = new Date(p[0][0]).getUTCFullYear(); y <= new Date(now).getUTCFullYear(); y++) {
    const b = avg(p.filter(([t]) => t >= Date.UTC(y, 11, 10) && t < Date.UTC(y, 11, 25)).slice(-5));
    if (b != null && now >= Date.UTC(y, 11, 25)) out.push({ year: y, before: b, after: avg(p.filter(([t]) => t >= Date.UTC(y, 11, 27) && t < Date.UTC(y + 1, 0, 11))) });
  }
  return out;
}
export function basisXmasHtml(): string {
  const r = basisXmas(cachedBasis()?.pts ?? []);
  return r.length ? `<div style="border-top:1px solid var(--d);margin-top:6px;padding-top:6px"><div class="sm"><b>Baza CME wokół Świąt</b> (rocznie): ${r.map((x) => `${x.year} przed ${sgn(x.before, 1, '%')}, po ${x.after == null ? '—' : sgn(x.after, 1, '%')}`).join(' · ')}.</div><p class="sm">Spadek bazy po Świętach oznacza mniejszy apetyt na dźwignię. Darmowe dane sięgają tylko 2 lat wstecz.</p></div>` : '';
}
