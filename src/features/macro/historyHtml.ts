import { getData } from '../../core/store';
import { cachedEquity } from '../../core/equityData';
import { athRecoveries, extremeDays, overbalance } from '../../math/signals2212';
import type { Point } from '../../math/stats';
import { dateUtc, esc, fx, sgn } from '../ui';

/** Dwie tabele porównawcze pod przełącznikiem w Korelacji BTC (sugestie #251.1, #251.6, #252.1). */

const td = 'style="text-align:right;padding:6px 0"';
const mul = (v: number): string => fx(v, v < 10 ? 2 : 0) + '×';
const SINCE = Date.UTC(2012, 0, 1);

/** S&P 500: ETF SPY z dywidendami; zapas to indeks z FRED. */
const spx = (): Point[] => (cachedEquity('SPY').length ? cachedEquity('SPY') : getData().macro?.SP500?.pts ?? []);

export function extremeHtml(): string {
  const n = 10;
  const rows = ([['BTC', getData().closes], ['S&P 500', spx()], ['Złoto (GLD)', cachedEquity('GLD')]] as Array<[string, Point[]]>)
    .map(([name, p]) => ({ name, p: p.filter(([t]) => t >= SINCE) })).map((r) => ({ ...r, x: extremeDays(r.p, n) })).filter((r) => r.x);
  if (!rows.length) return '<p class="sm">Czekam na historię cen.</p>';
  const btc = rows.find((r) => r.name === 'BTC')?.x;
  return `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Aktywo</th><th style="text-align:right">cały czas</th><th style="text-align:right">bez ${n} najlepszych</th><th style="text-align:right">bez ${n} najgorszych</th></tr>
  ${rows.map((r) => `<tr style="border-top:1px solid var(--d)"><td style="padding:6px 0">${esc(r.name)}<br><span class="sm">od ${dateUtc(r.p[0][0])}</span></td><td ${td}>${mul(r.x!.all)}</td><td ${td} class="er">${mul(r.x!.noBest)}</td><td ${td} class="ok">${mul(r.x!.noWorst)}</td></tr>`).join('')}</table>
  ${btc ? `<p class="sm">Najgorsze dni BTC: ${btc.worst.slice(0, 3).map(([t, v]) => `${dateUtc(t)} ${sgn((v - 1) * 100, 0, '%')}`).join(', ')}. Najlepsze: ${btc.best.slice(0, 3).map(([t, v]) => `${dateUtc(t)} ${sgn((v - 1) * 100, 0, '%')}`).join(', ')}.</p>` : ''}
  <p class="sm">Ile razy urósł kapitał, gdyby pominąć ${n} skrajnych dni. Kilka dni robi większość wyniku, w obie strony. Skrajne dni zwykle wypadają blisko siebie, w czasie paniki, więc w praktyce nie da się ominąć samych złych.</p>`;
}

export function recoveryHtml(): string {
  const M = getData().macro ?? {};
  const src: Array<[string, Point[], number]> = [['BTC', getData().closes, 50], ['Nasdaq', M.NASDAQCOM?.pts ?? [], 30], ['Apple', cachedEquity('AAPL'), 50], ['Microsoft', cachedEquity('MSFT'), 50], ['IBM', cachedEquity('IBM'), 40]];
  const ath = src.filter(([, p]) => p.length > 300).map(([name, p, min]) => {
    const e = athRecoveries(p, min).sort((a, b) => b.years - a.years).slice(0, 3).sort((a, b) => a.peak[0] - b.peak[0]);
    return `<div style="padding:8px 0;border-top:1px solid var(--d)"><b>${esc(name)}</b> <span class="sm">spadki o ponad ${min}%, dane od ${new Date(p[0][0]).getUTCFullYear()}</span>${e.map((x) => `<div class="row sm" style="min-height:28px"><span>szczyt ${dateUtc(x.peak[0])} · ${sgn(x.depth, 0, '%')}</span><b class="${x.back == null ? 'wa' : ''}">${x.back == null ? `jeszcze pod szczytem, ${fx(x.years, 1)} roku` : `${fx(x.years, 1)} roku do nowego szczytu`}</b></div>`).join('') || '<div class="sm">brak takiego spadku w danych</div>'}</div>`;
  }).join('');
  const ob = ([['BTC', getData().closes], ['S&P 500', spx()], ['Chipy (SOXX)', cachedEquity('SOXX')]] as Array<[string, Point[]]>).map(([n, p]) => ({ n, o: overbalance(p) })).filter((x) => x.o);
  const st = { oba: 'cena i czas', cena: 'tylko cena', czas: 'tylko czas', brak: 'w normie' };
  return `${ath || '<p class="sm">Czekam na historię cen.</p>'}
  ${ob.length ? `<div class="row" style="margin-top:10px"><b>Zachwianie równowagi (overbalance)</b><span class="chip">Gann</span></div>${ob.map(({ n, o }) => `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${esc(n)}<br><span class="sm">teraz −${fx(o!.nowDd, 0)}% i ${o!.nowDays} dni od szczytu · największa wcześniejsza korekta tej fali −${fx(o!.maxDd, 0)}% i ${o!.maxDays} dni</span></span><b class="${o!.state === 'brak' ? 'ok' : o!.state === 'oba' ? 'er' : 'wa'}" style="white-space:nowrap">${st[o!.state]}</b></div>`).join('')}
  <p class="sm">Porównuję obecną korektę z największą korektą w tej samej fali wzrostu (ostatnie 4 lata). Gdy jest głębsza i dłuższa niż wszystkie poprzednie, trend zmienił charakter.</p>` : ''}
  <p class="sm">Spółki liczę po kursie, bez dywidend. Apple, Microsoft i IBM to firmy, które przetrwały; wiele innych nigdy nie wróciło do szczytu.</p>`;
}
