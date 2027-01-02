import { loadPair } from '../../core/pairData';
import { zoneColor } from '../../math/riskZones';
/** Ryzyko → Altcoiny: indeks sezonu altów i panel ryzyka wielu monet (Binance + CoinGecko, bez klucza). */
import { cachedAlt, loadAlt, type AltCache, type AltCoin } from '../../core/altData';
import { getData } from '../../core/store';
import { altSeasonLabel, bleeds } from '../../math/altseason';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, dateStr, esc, fx, live, sgn } from '../ui';
import { changeOver, pctOver } from '../../math/stats';
import { ethStats, type EthStats } from '../../math/signals2112';

/** Wykres karty: indeks albo szerokość rynku (sugestie #329.4, #331.2, #332.1). */
let asMode: 'index' | 'adl' = 'index';

const rc = (r: number | null): string => (r == null ? 'var(--t3)' : zoneColor(r));
const price = (p: number): string => (p >= 100 ? Math.round(p).toLocaleString('pl-PL') : p >= 1 ? fx(p, 2) : p.toPrecision(3).replace('.', ','));

/**
 * ETH: wieloletnie wsparcia (sugestia #33). Ostatnie zamknięcie tygodnia wobec najniższego zamknięcia
 * z 2 i 4 lat (bez ostatnich 8 tygodni, żeby nie porównywać ceny z nią samą) i wobec 200W SMA.
 */
export function ethSupports(w: Array<[number, number]>): { last: number; lo2: number; lo4: number; sma200: number | null } | null {
  if (w.length < 120) return null;
  const last = w[w.length - 1][1];
  const ref = (n: number) => Math.min(...w.slice(-n - 8, -8).map((p) => p[1]));
  const s = w.length >= 200 ? w.slice(-200).reduce((a, p) => a + p[1], 0) / 200 : null;
  return { last, lo2: ref(104), lo4: ref(Math.min(208, w.length - 9)), sma200: s };
}

function ethHtml(e: NonNullable<ReturnType<typeof ethSupports>>): string {
  const r = (name: string, lvl: number | null) => lvl == null ? '' : `<div class="row sm" style="min-height:30px"><span>${name}</span><span>${Math.round(lvl).toLocaleString('pl-PL')} USD · <b class="${e.last < lvl ? 'er' : 'ok'}">${e.last < lvl ? 'pod' : 'nad'}</b> (${fx((e.last / lvl - 1) * 100, 0)}%)</span></div>`;
  const broken = e.last < e.lo2;
  return `<div style="border-top:1px solid var(--d);margin-top:8px;padding-top:6px"><div class="row"><b>ETH: wsparcia wieloletnie</b><span class="chip ${broken ? 'er' : 'ok'}">${broken ? 'wsparcie złamane' : 'wsparcia trzymają'}</span></div>
  ${r('Dołek zamknięć z 2 lat', e.lo2)}${r('Dołek zamknięć z 4 lat', e.lo4)}${r('200W SMA', e.sma200)}
  <p class="sm">Zamknięcie tygodnia ${Math.round(e.last).toLocaleString('pl-PL')} USD. Złamanie wsparcia z kilku lat to sygnał słabości całego rynku altów, który zwykle traci wtedy więcej niż BTC.</p></div>`;
}

/**
 * ETH na tle BTC (sugestie #239.7, #239.8, #242.4, #243.8, #244.1; Cowen „Ethereum Letters”): zmienność 30 dni,
 * obsunięcie od szczytu i faza cyklu ETH, para ETH/BTC z poziomami do obserwacji.
 */
function ethStatsHtml(e: EthStats): string {
  const r4 = (v: number | null) => (v == null ? '—' : fx(v, 4));
  const row = (l: string, v: string, sub = '') => `<div class="row sm" style="min-height:30px"><span>${l}${sub ? `<br><span class="sm">${sub}</span>` : ''}</span><b>${v}</b></div>`;
  const rel = e.vol30 != null && e.btcVol30 ? e.vol30 / e.btcVol30 : null;
  const vsSma = e.ratio != null && e.ratioSma200w ? (e.ratio / e.ratioSma200w - 1) * 100 : null;
  return `<div style="border-top:1px solid var(--d);margin-top:8px;padding-top:6px"><div class="row"><b>ETH na tle BTC</b><span class="chip ${e.ddAth < -50 ? 'er' : e.ddAth > -15 ? 'wa' : ''}">${sgn(e.ddAth, 0, '%')} od szczytu</span></div>
  ${row('Faza cyklu ETH', esc(e.phase.split(':')[0]), `${e.daysFromAth} dni od szczytu (${dateStr(e.athT)}). ${esc(e.phase.split(':')[1]?.trim() ?? '')}`)}
  ${row('Zmienność 30 dni (roczna)', e.vol30 == null ? '—' : fx(e.vol30, 0) + '%', `BTC ${e.btcVol30 == null ? '—' : fx(e.btcVol30, 0) + '%'}${rel ? ` · ETH ma ${fx(rel, 1)}× zmienności BTC${rel < 1 ? ' (rzadko: zwykle jest bardziej zmienny)' : ''}` : ''}`)}
  ${row('ETH/BTC teraz', r4(e.ratio), vsSma == null ? '' : `${sgn(vsSma, 0, '%')} względem 200W SMA pary (${r4(e.ratioSma200w)})`)}
  ${row('Poziomy ETH/BTC do obserwacji', `${r4(e.ratioLow4y)} / ${r4(e.ratioAth)}`, 'dołek 4 lat (wsparcie) / szczyt historii pary')}
  <p class="sm">Cowen: ETH jest bardziej zmienny i mniej przewidywalny niż BTC, więc wymaga podejścia przez ryzyko i makro. Gdy ETH/BTC jest pod 200W SMA pary, pieniądz woli BTC; trwały powrót nad nią zaczynał sezony altów.</p></div>`;
}

export function mountAltSeason(el: HTMLElement): void {
  void Promise.all([loadPair('ETH/USD', '1d'), loadPair('ETH/USD', '1w').catch(() => null)]).then(([r, w]) => {
    const D = getData();
    const cl = (rows: Array<[number, number, number, number, number, number]>) => rows.map((k) => [k[0], k[4]] as [number, number]);
    const e = ethStats(cl(r.rows), D.closes, w ? cl(w.rows) : [], cl(D.weekly));
    const box = el.querySelector<HTMLElement>('[data-as-eth2]');
    if (box && e) box.innerHTML = ethStatsHtml(e);
  }).catch(() => undefined);
  void loadPair('ETH/USD', '1w').then((r) => {
    const e = ethSupports(r.rows.filter((k) => k[0] + 7 * DAY <= Date.now()).map((k) => [k[0], k[4]] as [number, number]));
    const box = el.querySelector<HTMLElement>('[data-as-eth]');
    if (box && e) box.innerHTML = ethHtml(e);
  }).catch(() => undefined);
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Sezon altów</h2><span class="chip">Binance · CoinGecko</span></div>
  <div class="pills" style="padding:0 12px">${([['index', 'Indeks'], ['adl', 'Szerokość rynku']] as const).map(([k, l]) => `<button data-asm="${k}" class="${k === asMode ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div data-as-t style="padding:0 12px"></div><div data-as-ch style="padding:0 4px"></div><div class="sm" data-as-ro style="padding:4px 12px"></div><div data-as-eth style="padding:0 12px"></div><div data-as-eth2 style="padding:0 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak czytać</summary><p class="sm">Indeks pokazuje, jaki procent z 50 największych altcoinów (bez stablecoinów, złota i tokenów opakowanych) zarobił w ostatnich 90 dniach więcej niż bitcoin. 75 i więcej to sezon altów, 25 i mniej to sezon bitcoina. W cyklach BTC sezony altów były krótkie i zwykle pod koniec hossy, a przez większość czasu alty traciły względem BTC. Lista monet z CoinGecko według kapitalizacji, ceny z Binance, więc monety spoza Binance są pomijane. Definicja publiczna (jak Blockchaincenter), liczona tutaj samodzielnie.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-as-ch]')!, [], { height: 170, xMode: 'time', fixedL: [0, 100], fmtL: (v) => fx(v, 0), hlinesL: [{ y: 75, color: '#ef4444' }, { y: 25, color: '#22c55e' }], readout: el.querySelector<HTMLElement>('[data-as-ro]'), view: [Date.now() - 365 * DAY, Date.now() + 5 * DAY] });
  el.querySelectorAll<HTMLElement>('[data-asm]').forEach((b) => (b.onclick = () => { asMode = b.dataset.asm as typeof asMode; el.querySelectorAll('[data-asm]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  let d: AltCache | null = cachedAlt();
  let prog = '';
  const draw = (): void => {
    const t = el.querySelector<HTMLElement>('[data-as-t]')!;
    d = cachedAlt() ?? d;
    if (!d) {
      t.innerHTML = `<p class="sm">${prog || 'Pobieram notowania 50 altcoinów (pierwszy raz trwa około pół minuty)…'}</p>`;
      return;
    }
    const l = altSeasonLabel(d.index);
    const s = d.series;
    const m30 = s.length > 30 ? s[s.length - 31][1] : null;
    const max = s.reduce((a, p) => (p[1] > a[1] ? p : a), s[0]);
    t.innerHTML = `<div class="row" style="min-height:44px"><span>Indeks teraz<br><span class="sm">${d.n} monet · ${dateStr(d.at, true)}</span></span><span style="text-align:right"><b class="big">${Math.round(d.index)}</b><span class="sm">/100</span><br><span class="chip ${l.cls}">${l.label}</span></span></div>
    <p class="sm" style="margin:4px 0">${m30 == null ? '' : `30 dni temu: ${Math.round(m30)}. `}Najwyżej w roku: ${Math.round(max[1])} (${dateStr(max[0])}).</p>`;
    const adl = d.adl ?? [], la = adl.at(-1), a90 = la ? changeOver(adl, 90) : null, b90 = pctOver(getData().closes, 90);
    if (la && a90 != null) t.innerHTML += `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Linia zwyżek i zniżek, 90 dni<br><span class="sm">${a90 >= 0 ? 'częściej rosła większość altów' : 'częściej spadała większość altów'}, BTC w tym czasie ${b90 == null ? '—' : sgn(b90, 0, '%')}. ${b90 != null && b90 > 0 && a90 < 0 ? 'Rozjazd: BTC rośnie prawie sam, a taki wzrost bywa kruchy.' : b90 != null && b90 < 0 && a90 > 0 ? 'Rozjazd: alty trzymają się mimo słabszego BTC.' : 'Bez rozjazdu z BTC.'}</span></span><b>${sgn(a90, 0)}</b></div>`;
    chart.setOptions(asMode === 'adl' ? { fixedL: undefined, hlinesL: [{ y: 0 }] } : { fixedL: [0, 100], hlinesL: [{ y: 75, color: '#ef4444' }, { y: 25, color: '#22c55e' }] });
    if (asMode === 'adl') {
      if (!adl.length) t.innerHTML += '<p class="sm">Szerokość rynku policzy się przy najbliższym odświeżeniu notowań.</p>';
      else t.innerHTML += `<p class="sm">Każdego dnia dodaję liczbę altów, które urosły, i odejmuję te, które spadły. Lista to dzisiejsze największe monety, więc przeszłość wygląda trochę lepiej, niż była.</p>`;
      chart.setSeries(adl.length ? [{ name: 'Zwyżki minus zniżki', color: '#a78bfa', pts: adl, axis: 'L', width: 2, fmt: (v) => sgn(v, 0) }, { name: 'BTC', color: '#f59e0b', pts: getData().closes.filter((p) => p[0] >= adl[0][0]), axis: 'R', fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' USD' }] : []);
      return;
    }
    chart.setSeries([{ name: 'Indeks altów', color: '#a78bfa', pts: s, axis: 'L', width: 2, fmt: (v) => fx(v, 0) }]);
  };
  void loadAlt(false, (n, all) => { prog = `Pobieram notowania… ${n}/${all}`; if (!d) draw(); }).then((x) => {
    if (x) d = x;
    else if (!d) prog = 'Binance albo CoinGecko nie odpowiada. Spróbuję przy następnym otwarciu.';
    draw();
    document.querySelector<HTMLElement>('[data-feat="altrisk"]')?.dispatchEvent(new Event('cm-redraw'));
  });
  live(el, draw);
}

type Sort = 'cap' | 'risk' | 'v90';

export function mountAltRisk(el: HTMLElement): void {
  let sort: Sort = 'cap';
  let all = false;
  let busy = false;
  const draw = (): void => {
    const d = cachedAlt();
    if (!d) {
      el.innerHTML = '<div class="card"><h2>Ryzyko altcoinów</h2><p class="sm">Czekam na notowania (karta wyżej).</p></div>';
      return;
    }
    const coins = [...d.coins];
    if (sort === 'risk') coins.sort((a, b) => (a.risk ?? 2) - (b.risk ?? 2));
    if (sort === 'v90') coins.sort((a, b) => (b.v90 ?? -1e9) - (a.v90 ?? -1e9));
    const list = all ? coins : coins.slice(0, 15);
    const btcR = getData().risk;
    const low = d.coins.filter((c) => c.risk != null && c.risk < 0.4).length;
    const bleed = d.coins.filter((c) => bleeds(c.v90, c.v365)).length;
    const rowHtml = (c: AltCoin): string => {
      const b = bleeds(c.v90, c.v365);
      return `<div style="display:grid;grid-template-columns:62px 1fr 64px 64px;gap:6px;align-items:center;border-top:1px solid var(--d);padding:7px 0">
      <span><b>${esc(c.sym)}</b><br><span class="sm">${price(c.price)}</span></span>
      <span>${c.risk == null ? `<span class="sm">za krótka historia (${c.weeks} tyg.)</span>` : `<span style="display:block;height:8px;border-radius:5px;background:var(--d)"><span style="display:block;width:${Math.round(c.risk * 100)}%;height:100%;border-radius:5px;background:${rc(c.risk)}"></span></span><span class="sm">${fx(c.risk, 2)}${c.riskPrev == null ? '' : ` · 4 tyg. ${sgn(c.risk - c.riskPrev, 2)}`}</span>`}</span>
      <span class="sm" style="text-align:right;color:${c.v90 == null ? 'var(--t3)' : c.v90 >= 0 ? 'var(--ok)' : 'var(--er)'}">${c.v90 == null ? '—' : sgn(c.v90, 0, '%')}</span>
      <span class="sm" style="text-align:right;color:${c.v365 == null ? 'var(--t3)' : c.v365 >= 0 ? 'var(--ok)' : 'var(--er)'}">${c.v365 == null ? '—' : sgn(c.v365, 0, '%')}${b ? ' 🩸' : ''}</span></div>`;
    };
    el.innerHTML = `<div class="card"><div class="row"><h2>Ryzyko altcoinów</h2><button class="chip" data-ar-ref style="min-height:36px">${busy ? 'Odświeżam…' : '⟳ Odśwież'}</button></div>
    <div class="grid"><div class="m"><span class="l">BTC (model główny)</span><b>${btcR == null ? '—' : fx(btcR, 2)}</b></div><div class="m"><span class="l">Alty z ryzykiem &lt; 0,30</span><b>${low}/${d.coins.length}</b></div><div class="m"><span class="l">Krwawi względem BTC</span><b>${bleed}/${d.coins.length}</b></div></div>
    <div class="pills" style="padding:6px 0">${([['cap', 'Kapitalizacja'], ['risk', 'Najniższe ryzyko'], ['v90', 'Najsilniejsze 90 dni']] as Array<[Sort, string]>).map(([k, l]) => `<button data-ar-s="${k}" class="${sort === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:62px 1fr 64px 64px;gap:6px" class="sm"><span>Moneta</span><span>Ryzyko 0–1</span><span style="text-align:right">90 dni vs BTC</span><span style="text-align:right">Rok vs BTC</span></div>
    ${list.map(rowHtml).join('')}
    ${coins.length > 15 ? `<button class="chip" data-ar-all style="min-height:38px;margin-top:6px">${all ? 'Pokaż mniej' : `Pokaż wszystkie (${coins.length})`}</button>` : ''}
    <details><summary class="sm">Jak czytać</summary><p class="sm">Ryzyko monety to jej cena względem średniej z ostatniego roku (53 tygodnie), w skali logarytmicznej, ułożona od 0 do 1 na tle całej jej historii na Binance (bez zaglądania w przyszłość). To uproszczona wersja dla altów, bez czynnika czasu, który ma model BTC, bo alty mają krótką historię. Kolumny „vs BTC” pokazują zysk albo stratę pary moneta/BTC. 🩸 oznacza „krwawi”: słabsza od BTC i w 90 dniach, i w roku. Kontekst, nie porada.</p></details></div>`;
    el.querySelectorAll<HTMLElement>('[data-ar-s]').forEach((b) => (b.onclick = () => { sort = b.dataset.arS as Sort; draw(); }));
    const a = el.querySelector<HTMLElement>('[data-ar-all]');
    if (a) a.onclick = () => { all = !all; draw(); };
    el.querySelector<HTMLElement>('[data-ar-ref]')!.onclick = () => {
      if (busy) return;
      busy = true;
      draw();
      void loadAlt(true).then(() => {
        busy = false;
        document.querySelectorAll<HTMLElement>('[data-feat="altseason"],[data-feat="altrisk"]').forEach((x) => x.dispatchEvent(new Event('cm-redraw')));
      });
    };
  };
  live(el, draw);
}
