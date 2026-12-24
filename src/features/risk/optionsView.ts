/**
 * Ryzyko → Opcje: DVOL (zmienność implikowana Deribit) na tle zmienności zrealizowanej
 * oraz najbliższe wygasania opcji z open interest, put/call i max pain. Pomysł z ITC 2026 (Cem Karsan).
 */
import { cachedDvol, cachedOptions, loadDvol, loadOptions, type Expiry } from '../../core/deribit';
import { getData } from '../../core/store';
import { percentileNow, realizedVol, dvolWord } from '../../math/vol';
import { valueAt, type Point } from '../../math/stats';
import { strikesAroundPrice } from '../../math/optionsMath';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, countdown, dateStr, fx, live, sgn } from '../ui';

/** Kwota w USD: mld od miliarda, poniżej w mln. */
const bigUsd = (v: number): string => (v >= 1e12 ? fx(v / 1e12, 2) + ' bln USD' : v >= 1e9 ? fx(v / 1e9, 1) + ' mld USD' : fx(v / 1e6, 0) + ' mln USD');

export function mountDvol(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Zmienność opcji (DVOL)</h2><span class="chip">Deribit</span></div>
  <div data-dv-t style="padding:0 12px"></div><div data-dv-ch style="padding:0 4px"></div><div class="sm" data-dv-ro style="padding:4px 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak czytać</summary><p class="sm">DVOL to oczekiwana przez rynek opcji zmienność BTC na 30 dni, w procentach rocznie (jak VIX dla akcji). Niski DVOL: opcje tanie, rynek uśpiony, a duży ruch często przychodzi po okresie ciszy. Wysoki: strach albo euforia. Zmienność zrealizowana to to, jak naprawdę ruszała się cena przez ostatnie 30 dni. Gdy DVOL jest dużo nad zrealizowaną, rynek płaci za ochronę (nerwowość). Gdy pod nią, rynek bagatelizuje ryzyko. Kontekst, nie sygnał. Źródło: publiczne API Deribit, bez klucza.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-dv-ch]')!, [], { height: 200, xMode: 'time', fmtL: (v) => fx(v, 0) + '%', readout: el.querySelector<HTMLElement>('[data-dv-ro]'), view: [Date.now() - 2 * 365 * DAY, Date.now() + 10 * DAY] });
  let pts: Point[] = cachedDvol()?.pts ?? [];
  let failed = false;
  let rvKey = 0;
  let rv: Point[] = [];
  const draw = (): void => {
    const t = el.querySelector<HTMLElement>('[data-dv-t]')!;
    if (!pts.length) {
      t.innerHTML = `<p class="sm">${failed ? 'Deribit nie odpowiada. Spróbuję przy następnym otwarciu.' : 'Pobieram historię DVOL z Deribit…'}</p>`;
      return;
    }
    const D = getData();
    if (rvKey !== D.closes.length) { rv = realizedVol(D.closes.filter((p) => p[0] >= pts[0][0] - 60 * DAY) as Point[], 30); rvKey = D.closes.length; }
    const [lt, now] = pts[pts.length - 1];
    const w = dvolWord(now);
    const m30 = valueAt(pts, lt - 30 * DAY);
    const rvNow = rv.length ? rv[rv.length - 1][1] : null;
    const prem = rvNow == null ? null : now - rvNow;
    const pct = percentileNow(pts);
    t.innerHTML = `<div class="row" style="min-height:44px"><span>DVOL teraz<br><span class="sm">${dateStr(lt)} · 30 dni temu ${m30 == null ? '—' : fx(m30, 0)}</span></span><span style="text-align:right"><b class="big">${fx(now, 0)}</b><br><span class="chip ${w.cls}">${w.label}</span></span></div>
    <div class="grid"><div class="m"><span class="l">Zrealizowana 30 dni</span><b>${rvNow == null ? '—' : fx(rvNow, 0) + '%'}</b></div><div class="m"><span class="l">Premia (DVOL − zreal.)</span><b>${prem == null ? '—' : sgn(prem, 0, ' pp')}</b></div><div class="m"><span class="l">Na tle historii</span><b>${pct == null ? '—' : `niżej niż ${100 - pct}%`}</b></div></div>
    <p class="sm" style="margin:6px 0">${pct != null && pct <= 15 ? 'DVOL blisko historycznych minimów: rynek jest bardzo spokojny. Taka cisza zwykle nie trwa długo, kierunek ruchu jest nieznany.' : pct != null && pct >= 85 ? 'DVOL wysoko na tle historii: rynek mocno się boi albo goni ruch.' : 'DVOL w typowym zakresie.'}${prem != null && prem > 10 ? ' Opcje są drogie względem faktycznych ruchów ceny.' : prem != null && prem < -5 ? ' Cena rusza się mocniej, niż wycenia rynek opcji.' : ''}</p>`;
    chart.setSeries([
      { name: 'DVOL', color: '#a78bfa', pts, axis: 'L', width: 2, fmt: (v) => fx(v, 0) + '%' },
      { name: 'Zrealizowana 30 dni', color: '#94a3b8', pts: rv, axis: 'L', fmt: (v) => fx(v, 0) + '%' },
    ]);
  };
  void loadDvol().then((d) => {
    if (d) pts = d.pts;
    else failed = true;
    draw();
  });
  live(el, draw);
}

const row = (e: Expiry, price: number | null): string => {
  const mpDist = e.maxPain && price ? (e.maxPain / price - 1) * 100 : null;
  const topStrikes = [...(e.strikes ?? [])].sort((a, b) => (b.callOi + b.putOi) - (a.callOi + a.putOi)).slice(0, 3);
  const strikesStr = topStrikes.map(s => `${s.strike.toLocaleString('pl-PL')} (${fx(s.callOi + s.putOi, 0)} BTC)`).join(', ');
  return `<div style="border-top:1px solid var(--d);padding:8px 0">
  <div class="row"><b>${new Date(e.exp).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', year: e.exp - Date.now() > 300 * DAY ? 'numeric' : undefined })}${e.quarterly ? ' <span class="chip wa">kwartalne</span>' : ''}</b><span class="sm">${countdown(e.exp)}</span></div>
  <div class="row sm"><span>Otwarte: ${fx(e.callOi + e.putOi, 0)} BTC · ${bigUsd(e.notional)}</span><span>put/call ${e.pcr == null ? '—' : fx(e.pcr, 2)}</span></div>
  <div class="row sm"><span>Max pain: <b style="color:var(--t)">${e.maxPain ? Math.round(e.maxPain).toLocaleString('pl-PL') + ' USD' : '—'}</b></span><span>${mpDist == null ? '' : `${sgn(mpDist, 1, '%')} od ceny`}</span></div>
  ${topStrikes.length ? `<div class="row sm" style="margin-top:2px"><span class="l">Kluczowe strike:</span><span style="text-align:right">${strikesStr}</span></div>` : ''}</div>`;
};

const nearestExpiryHtml = (e: Expiry, price: number | null): string => {
  const relevantStrikes = strikesAroundPrice(e.strikes, price, 11);
  return `<div style="border-top:1px solid var(--d);padding:10px 0">
  <div class="row"><b>Najbliższe wygaśnięcie: ${new Date(e.exp).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' })}${e.quarterly ? ' <span class="chip wa">kwartalne</span>' : ''}</b><span class="sm">${countdown(e.exp)}</span></div>
  <div class="row sm" style="margin:4px 0"><span>Suma OI: ${fx(e.callOi + e.putOi, 0)} BTC · Put/Call: ${e.pcr == null ? '—' : fx(e.pcr, 2)}</span><span>Max pain: <b>${e.maxPain ? Math.round(e.maxPain).toLocaleString('pl-PL') + ' USD' : '—'}</b></span></div>
  <div style="margin-top:8px">
    <div class="sm" style="margin-bottom:4px">Rozkład OI (Calls / Puts) na strike'ach:</div>
    ${relevantStrikes.map(s => {
      const total = s.callOi + s.putOi;
      const callPct = total > 0 ? Math.round((s.callOi / total) * 100) : 50;
      return `<div style="display:flex;align-items:center;font-size:11px;margin:2px 0;gap:6px">
        <span style="width:55px;text-align:right;font-weight:600">${s.strike.toLocaleString('pl-PL')}</span>
        <div style="flex:1;background:var(--d);height:10px;border-radius:2px;overflow:hidden;display:flex">
          <div style="width:${callPct}%;background:#34d399" title="Calls: ${fx(s.callOi, 1)}"></div>
          <div style="width:${100 - callPct}%;background:#f87171" title="Puts: ${fx(s.putOi, 1)}"></div>
        </div>
        <span style="width:55px;color:var(--mu);text-align:left">${fx(total, 0)}</span>
      </div>`;
    }).join('')}
  </div></div>`;
};

export function mountExpiries(el: HTMLElement): void {
  let data = cachedOptions();
  let failed = false;
  let all = false;
  const draw = (): void => {
    if (!data?.expiries.length) {
      el.innerHTML = `<div class="card"><h2>Wygasania opcji</h2><p class="sm">${failed ? 'Deribit nie odpowiada. Spróbuję przy następnym otwarciu.' : 'Pobieram opcje z Deribit…'}</p></div>`;
      return;
    }
    const price = getData().price ?? data.index;
    const ex = data.expiries.filter((e) => e.exp > Date.now());
    const total = ex.reduce((s, e) => s + e.notional, 0);
    const big = [...ex].sort((a, b) => b.notional - a.notional)[0];
    const nearest = ex[0];
    const restEx = ex.slice(1);
    const list = all ? restEx : restEx.slice(0, 4);
    el.innerHTML = `<div class="card"><div class="row"><h2>Wygasania opcji</h2><span class="chip">Deribit · ${new Date(data.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</span></div>
    <div class="grid"><div class="m"><span class="l">Otwarte łącznie</span><b>${bigUsd(total)}</b></div><div class="m"><span class="l">Największe</span><b>${big ? new Date(big.exp).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }) : '—'}</b></div><div class="m"><span class="l">Dat wygaśnięcia</span><b>${ex.length}</b></div></div>
    ${nearest ? nearestExpiryHtml(nearest, price ?? null) : ''}
    ${list.map((e) => row(e, price ?? null)).join('')}
    ${restEx.length > 4 ? `<button class="chip" data-ex-all style="min-height:38px;margin-top:6px">${all ? 'Pokaż mniej' : `Pokaż wszystkie (${restEx.length})`}</button>` : ''}
    <details><summary class="sm">Jak czytać</summary><p class="sm">Opcje na Deribit wygasają o 8:00 UTC (9:00 w Polsce zimą). Największe wygasania są kwartalne (ostatni piątek marca, czerwca, września i grudnia). Max pain to cena, przy której wygasające opcje są warte najmniej dla kupujących; przed dużym wygaśnięciem cena bywa „przyciągana” w jego stronę, po nim rynek często rusza swobodniej. Put/call powyżej 1 oznacza więcej zabezpieczeń przed spadkiem niż zakładów na wzrost. Dotyczy tylko Deribit (większość rynku opcji BTC na giełdach krypto), bez opcji na ETF. Kontekst, nie sygnał.</p></details></div>`;
    const b = el.querySelector<HTMLElement>('[data-ex-all]');
    if (b) b.onclick = () => { all = !all; draw(); };
  };
  void loadOptions().then((d) => {
    if (d) data = d;
    else failed = true;
    draw();
  });
  live(el, draw);
}
