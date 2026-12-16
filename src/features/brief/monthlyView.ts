import { Capacitor } from '@capacitor/core';
import { getData } from '../../core/store';
import { cachedPair, loadPair } from '../../core/pairData';
import { netLiquidity } from '../../math/liquidity';
import { change, hiLo, monthRange, type Change } from '../../math/monthly';
import { powerLawRiskSeries } from '../../math/powerLaw';
import type { Point } from '../../math/stats';
import { DAY, esc, fx, live, sgn, usd } from '../ui';

/**
 * Raport miesięczny do udostępnienia: BTC, ryzyko, złoto i akcje, makro i Twoje zakupy w miesiącu.
 * Wszystko z danych w aplikacji. Tekst gotowy do wysłania (udostępnianie Androida albo schowek).
 */
let off = 1;

const pct = (c: Change, d = 1): string => (c.pct == null ? '—' : sgn(c.pct, d, '%'));
const pp = (c: Change, d = 2): string => (c.diff == null ? '—' : sgn(c.diff, d, ' pp'));

export function mountMonthly(el: HTMLElement): void {
  const draw = (): void => {
    const D = getData();
    if (!D.closes.length) {
      el.innerHTML = '';
      return;
    }
    const r = monthRange(off);
    const M = D.macro ?? {};
    const btc = change(D.closes, r);
    const hl = hiLo(D.closes, r);
    const wk = D.weekly.map((k) => [k[0] + 7 * DAY, k[4]] as [number, number]).filter(([t]) => t <= Date.now());
    const risk = change(powerLawRiskSeries(wk) as Point[], r);
    const gold = change((cachedPair('XAU/USD', '1d')?.rows ?? []).map((k) => [k[0], k[4]] as Point), r);
    const spx = change(M.SP500?.pts, r);
    const y10 = change(M.DGS10?.pts, r);
    const dxy = change(M.DTWEXBGS?.pts, r);
    const hy = change(M.BAMLH0A0HYM2?.pts, r);
    const liq = M.WALCL?.pts.length ? change(netLiquidity(M.WALCL.pts, M.WTREGEN?.pts ?? [], M.RRPONTSYD?.pts ?? []), r) : change(undefined, r);
    let buys = 0, spent = 0, qty = 0;
    try {
      for (const e of JSON.parse(localStorage.getItem('cm_ledger_v1') ?? '[]') as Array<{ d: string; a: string; side: string; q: number; p: number }>) {
        const t = Date.parse(e.d + 'T12:00:00Z');
        if (e.a === 'BTC' && e.side === 'buy' && t > r.from && t <= r.to) { buys++; spent += e.q * e.p; qty += e.q; }
      }
    } catch { /* brak rejestru */ }
    const btcVsGold = btc.pct != null && gold.pct != null ? ((1 + btc.pct / 100) / (1 + gold.pct / 100) - 1) * 100 : null;
    const rows: Array<[string, string, string]> = [
      ['BTC', btc.b != null ? usd(btc.b) : '—', `${pct(btc)}${hl ? ` · zakres ${usd(hl.lo)}–${usd(hl.hi)}` : ''}`],
      ['Ryzyko Power Law', risk.b != null ? fx(risk.b, 2) : '—', risk.a != null ? `było ${fx(risk.a, 2)}` : ''],
      ['Złoto (PAXG)', pct(gold), btcVsGold == null ? '' : `BTC w złocie ${sgn(btcVsGold, 1, '%')}`],
      ['S&P 500', pct(spx), 'FRED, zamknięcia sesji'],
      ['Rentowność 10Y', y10.b != null ? fx(y10.b, 2) + '%' : '—', pp(y10)],
      ['Dolar (szeroki indeks)', pct(dxy), 'rosnący dolar = wiatr w oczy'],
      ['Spread HY', hy.b != null ? fx(hy.b, 2) + ' pp' : '—', pp(hy)],
      ['Płynność netto Fed', liq.diff == null ? '—' : sgn(liq.diff, 0, ' mld USD'), 'bilans − TGA − RRP'],
      ['Twoje zakupy BTC', buys ? `${buys} × ${usd(spent)}` : 'brak', buys ? `${fx(qty, 6)} BTC, śr. ${usd(spent / qty)}` : 'z rejestru zakupów'],
    ];
    const head = btc.pct == null ? '' : btc.pct > 10 ? 'Mocny miesiąc dla BTC.' : btc.pct < -10 ? 'Słaby miesiąc dla BTC.' : 'Miesiąc bez dużego ruchu BTC.';
    const tide = [liq.diff != null ? (liq.diff > 0 ? 'płynność rosła' : 'płynność malała') : null, dxy.pct != null ? (dxy.pct < 0 ? 'dolar słabł' : 'dolar się umacniał') : null, hy.diff != null ? (hy.diff > 0 ? 'stres kredytowy rósł' : 'stres kredytowy malał') : null].filter(Boolean).join(', ');
    const text = `CycleMetric · raport: ${r.label}${r.partial ? ' (do dziś)' : ''}\n${head}${tide ? ` Makro: ${tide}.` : ''}\n` + rows.map(([k, v, s]) => `${k}: ${v}${s ? ` (${s})` : ''}`).join('\n') + '\nTo nie jest porada inwestycyjna.';
    el.innerHTML = `<div class="card"><div class="row"><h2>Raport miesięczny</h2><span><button class="chip ${off === 1 ? 'ok' : ''}" data-mo="1">Poprzedni</button> <button class="chip ${off === 0 ? 'ok' : ''}" data-mo="0">Bieżący</button></span></div>
    <div class="big" style="margin-top:4px;text-transform:capitalize">${esc(r.label)}</div><p class="sm" style="margin:2px 0 6px">${esc(head)}${tide ? ` Makro: ${esc(tide)}.` : ''}${r.partial ? ' Miesiąc trwa, dane do dziś.' : ''}</p>
    ${rows.map(([k, v, s]) => `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${esc(k)}<br><span class="sm">${esc(s)}</span></span><b style="text-align:right">${esc(v)}</b></div>`).join('')}
    <button class="sbtn" data-mo-share style="margin-top:10px">Udostępnij raport</button></div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-mo]').forEach((b) => (b.onclick = () => { off = Number(b.dataset.mo); draw(); }));
    el.querySelector<HTMLElement>('[data-mo-share]')!.onclick = async () => {
      try {
        if (Capacitor.isNativePlatform()) {
          const { Share } = await import('@capacitor/share');
          await Share.share({ title: `Raport ${r.label}`, text });
        } else {
          await navigator.clipboard.writeText(text);
          window.__CM_TOAST__?.('Raport skopiowany do schowka');
        }
      } catch {
        window.__CM_TOAST__?.('Nie udało się udostępnić');
      }
    };
  };
  if (!cachedPair('XAU/USD', '1d')) void loadPair('XAU/USD', '1d').then(draw).catch(() => undefined);
  live(el, draw);
}
