import { getData, subscribe } from '../../core/store';
import { globalLiquidity, globalParts, netLiquidity, tgaBn } from '../../math/liquidity';
import { changeOver, pctOver, valueAt, yoy, type Point } from '../../math/stats';
import { cagr } from '../../math/cycleMetrics';
import { QT_PERIODS, pathFrom, qtCompare } from '../../math/signals2112';
import { MultiChart, compactNum, type LineSeries } from '../../ui/chart/multiChart';
import { cachedStables, loadStables } from '../../core/chainExtra';
import { liquidityRisk } from '../../math/compass';
import { liqInput } from '../compass/compassView';
import { bnUsd, dateUtc, esc, fredWait, freshChip, fx, sgn, spark } from '../ui';

const DAY = 86_400_000;
export const OVERLAYS: Array<[string, string]> = [
  ['net', 'Płynność netto'],
  ['global', 'Świat (Fed+EBC+BoJ)'],
  ['risk', 'Ryzyko 0–1'],
  ['stab', 'Stablecoiny'],
  ['m2', 'M2 r/r'],
  ['dxy', 'Dolar'],
  ['dxyy', 'Dolar r/r'],
  ['y10', 'Rentowność 10Y'],
  ['hy', 'Spread HY'],
  ['tic', 'Depozyt zagranicy'],
  ['rrp', 'Reverse repo'],
  ['tb1', 'Bon 1M − Fed'],
  ['dealers', 'Dealerzy r/r'],
  ['qt', 'Analogia QT'],
];
let overlay = 'net';

function pts(id: string): Point[] {
  return getData().macro?.[id]?.pts ?? [];
}

function last(p: Point[]): Point | null {
  return p.length ? p[p.length - 1] : null;
}

let riskMemo: { key: string; pts: Point[] } | null = null;
/** Ryzyko płynności makro z Kompasu (0–1) miesiąc po miesiącu, liczone z danych znanych w danym dniu (#264.1, #264.5). */
export function liqRiskHistory(): Point[] {
  const key = `${getData().macro?.WALCL?.fetchedAt}|${pts('WALCL').length}`;
  if (riskMemo?.key === key) return riskMemo.pts;
  const out: Point[] = [], d = new Date();
  for (let m = 84; m >= 0; m--) {
    const t = m ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - m + 1, 1) - 1 : Date.now();
    const r = liquidityRisk(liqInput(t), t).total;
    if (r != null) out.push([t, r]);
  }
  riskMemo = { key, pts: out };
  return out;
}

/** Podaż stablecoinów obok płynności banków centralnych (#264.3, #264.10). */
function stableRow(): string {
  const s = cachedStables()?.pts ?? [], l = last(s);
  if (!l) return '';
  const c = pctOver(s, 91);
  return rowHtml('Stablecoiny (USDT, USDC i inne)', bnUsd(l[1]), `dolary już wpuszczone do krypto · 13 tyg. ${c == null ? '—' : sgn(c, 1, '%')}<br>Gdy rosną razem z płynnością Fed, to podwójne wsparcie dla BTC. Źródło: DefiLlama`, s);
}

function overlaySeries(): LineSeries | null {
  const D = getData();
  const net = netLiquidity(pts('WALCL'), pts('WTREGEN'), pts('RRPONTSYD'));
  switch (overlay) {
    case 'net': return net.length ? { name: 'Płynność netto', color: '#38bdf8', axis: 'L', pts: net, fmt: (v) => fx(v / 1000, 2) + ' bln' } : null;
    case 'global': { const g = globalLiquidity(net, pts('ECBASSETSW'), pts('DEXUSEU'), pts('JPNASSETS'), pts('DEXJPUS')); return g.length ? { name: 'Płynność globalna', color: '#22c55e', axis: 'L', pts: g, fmt: (v) => fx(v / 1000, 2) + ' bln' } : null; }
    case 'risk': { const r = liqRiskHistory(); return r.length ? { name: 'Ryzyko płynności', color: '#f87171', axis: 'L', width: 1.8, pts: r, fmt: (v) => fx(v, 2) } : null; }
    case 'stab': { const s = cachedStables()?.pts ?? []; return s.length ? { name: 'Stablecoiny', color: '#22c55e', axis: 'L', width: 1.8, pts: s, fmt: (v) => fx(v, 0) + ' mld' } : null; }
    case 'm2': { const s = yoy(pts('M2SL')); return s.length ? { name: 'M2 r/r', color: '#38bdf8', axis: 'L', pts: s, fmt: (v) => sgn(v, 1, '%') } : null; }
    case 'dxy': return pts('DTWEXBGS').length ? { name: 'Dolar', color: '#38bdf8', axis: 'L', pts: pts('DTWEXBGS') } : null;
    case 'dxyy': { const s = yoyDaily(pts('DTWEXBGS')); return s.length ? { name: 'Dolar r/r', color: '#f87171', axis: 'L', pts: s, fmt: (v) => sgn(v, 1, '%') } : null; }
    case 'y10': return pts('DGS10').length ? { name: '10Y', color: '#38bdf8', axis: 'L', pts: pts('DGS10'), fmt: (v) => fx(v, 2) + '%' } : null;
    case 'hy': return pts('BAMLH0A0HYM2').length ? { name: 'Spread HY', color: '#38bdf8', axis: 'L', pts: pts('BAMLH0A0HYM2'), fmt: (v) => fx(v, 2) + ' pp' } : null;
    case 'tic': { const s = pts('WMTSECL1'); return s.length ? { name: 'Obligacje USA zagranicy', color: '#38bdf8', axis: 'L', pts: s, fmt: (v) => fx(v / 1e6, 2) + ' bln' } : null; }
    // #326.6: aktywa brokerów i dealerów rosną, gdy rynek bierze dźwignię, a kurczą się przed kłopotami (Adrian i Shin)
    case 'dealers': { const s = yoy(pts('BOGZ1FL664090005Q')); return s.length ? { name: 'Aktywa dealerów r/r', color: '#38bdf8', axis: 'L', pts: s, fmt: (v) => sgn(v, 1, '%') } : null; }
    case 'rrp': return pts('RRPONTSYD').length ? { name: 'Reverse repo', color: '#38bdf8', axis: 'L', pts: pts('RRPONTSYD'), fmt: (v) => fx(v, 0) + ' mld' } : null;
    case 'tb1': { const s = billGap(pts('DGS1MO'), pts('DFEDTARL')); return s.length ? { name: 'Bon 1M minus dolna stopa Fed', color: '#38bdf8', axis: 'L', pts: s, fmt: (v) => sgn(v * 100, 0, ' pb') } : null; }
  }
  void D;
  return null;
}

/**
 * Zmiana r/r dla serii dziennej (sugestie #210, #211): punkty zwrotne dolara r/r wyprzedzały lokalne dołki BTC.
 * Próbkujemy co tydzień, żeby wykres był lekki.
 */
export function yoyDaily(s: Point[]): Point[] {
  const out: Point[] = [];
  let next = 0;
  for (const [t, v] of s) {
    if (t < next) continue;
    const a = valueAt(s, t - 365 * DAY);
    if (a && t - 365 * DAY >= s[0][0]) { out.push([t, (v / a - 1) * 100]); next = t + 7 * DAY; }
  }
  const l = s[s.length - 1];
  if (l && out.length && out[out.length - 1][0] !== l[0]) { const a = valueAt(s, l[0] - 365 * DAY); if (a) out.push([l[0], (l[1] / a - 1) * 100]); }
  return out;
}

/** M2 a BTC w tempie rocznym (sugestia #204, Saylor: M2 rośnie ok. 6–7% rocznie, BTC to „kapitał”, który ma bić to tempo). */
function m2BtcRow(): string {
  const m2 = pts('M2SL'), btc = getData().closes;
  const c = (p: Point[], y: number): string => { const v = cagr(p, y); return v == null ? '—' : sgn(v, 1, '%'); };
  if (!m2.length || !btc.length) return '';
  return rowHtml('M2 a BTC: tempo roczne (CAGR)', `${c(btc, 4)} / ${c(m2, 4)}`, `4 lata: BTC ${c(btc, 4)} vs M2 ${c(m2, 4)} rocznie · 10 lat: BTC ${c(btc, 10)} vs M2 ${c(m2, 10)}. Aktywo, które rośnie wolniej niż M2, w praktyce traci na rzecz dodruku. Pełne okna 4-letnie: Cykle → Porównywarka → Zwrot 4-letni.`);
}

/**
 * Analogia QT (sugestie #220, #231, #243.9): BTC i płynność netto od startu każdego zacieśniania bilansu Fed,
 * oś X w dniach od startu. Cowen: obecny cykl przypomina 2018–2019 (QT, malejące zwroty, „trawienie” po cyklu).
 */
function qtSeries(): LineSeries[] {
  const net = netLiquidity(pts('WALCL'), pts('WTREGEN'), pts('RRPONTSYD'));
  const btc = getData().closes;
  const out: LineSeries[] = [];
  for (const q of QT_PERIODS) {
    const b = pathFrom(btc, q.start, q.end);
    if (b.length) out.push({ name: 'BTC ' + q.label, color: q.color, axis: 'R', width: 2, pts: b, fmt: (v) => fx(v, 2) + '×' });
    const n = pathFrom(net, q.start, q.end);
    if (n.length) out.push({ name: 'Płynność ' + q.label, color: q.color, axis: 'L', width: 1.2, dash: [4, 3], pts: n.map(([d, v]) => [d, (v - 1) * 100] as Point), fmt: (v) => sgn(v, 1, '%') });
  }
  return out;
}

function qtHtml(): string {
  const net = netLiquidity(pts('WALCL'), pts('WTREGEN'), pts('RRPONTSYD'));
  const c = qtCompare(getData().closes, net);
  if (!c.some((x) => x.btc != null)) return '';
  const rows = c.map((x) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${esc(x.label)}<br><span class="sm">${x.days} dni · płynność netto ${x.net == null ? '—' : sgn((x.net - 1) * 100, 0, '%')} · najgłębsze obsunięcie BTC ${x.maxDd == null ? '—' : sgn(x.maxDd, 0, '%')}</span></span><b>${x.btc == null ? '—' : fx(x.btc, 2) + '×'}</b></div>`).join('');
  return `${rows}<p class="sm">Ciągłe linie: BTC jako mnożnik ceny od startu QT (prawa oś, log). Przerywane: zmiana płynności netto (bilans Fed − TGA − RRP) od startu (lewa oś). Pionowe kreski to koniec QT. Po końcu QT w 2019 r. BTC przez kilka miesięcy „trawił” poprzedni cykl, zanim płynność wróciła. Dwa przypadki to mało: to analogia, nie reguła.</p>`;
}

function series(): LineSeries[] {
  if (overlay === 'qt') return qtSeries();
  const out: LineSeries[] = [];
  const o = overlaySeries();
  if (o) out.push(o);
  const btc = getData().closes.filter(([t]) => t >= Date.UTC(2015, 0, 1));
  if (btc.length) out.push({ name: 'BTC', color: '#f59e0b', axis: 'R', pts: btc, fmt: (v) => Math.round(v).toLocaleString('pl-PL') + ' USD' });
  return out;
}

function rowHtml(name: string, val: string, sub: string, sp?: Point[]): string {
  return `<div class="row" style="min-height:48px;gap:8px;border-top:1px solid var(--d)"><span style="flex:1">${esc(name)}<br><span class="sm">${sub}</span></span><span style="text-align:right;white-space:nowrap">${spark(sp)}<b>${val}</b></span></div>`;
}

function globalRow(net: Point[]): string {
  const g = globalLiquidity(net, pts('ECBASSETSW'), pts('DEXUSEU'), pts('JPNASSETS'), pts('DEXJPUS'));
  const p = globalParts(net, pts('ECBASSETSW'), pts('DEXUSEU'), pts('JPNASSETS'), pts('DEXJPUS'));
  if (!g.length || !p) return '';
  const ch = changeOver(g, 91);
  return rowHtml('Płynność globalna (Fed + EBC + BoJ)', bnUsd(g[g.length - 1][1]), `Fed netto ${bnUsd(p.fed)} · EBC ${bnUsd(p.ecb)} · BoJ ${bnUsd(p.boj)} · 13 tyg. ${ch == null ? '—' : sgn(ch, 0, ' mld')}. Metoda Michaela Howella: ok. 5–6-letni cykl płynności świata, który dobrze tłumaczył hossy BTC. Ten składnik liczy ryzyko płynności w Kompasie.`, g);
}

/** Chiny (#264.7): bilans PBoC nie ma darmowego, bieżącego źródła, więc pokazujemy rezerwy walutowe i nie dodajemy ich do sumy. */
function chinaRow(): string {
  const s = pts('TRESEGCNM052N'), l = last(s);
  if (!l) return '';
  const c = pctOver(s, 365);
  return rowHtml('Chiny: rezerwy walutowe', bnUsd(l[1] / 1000), `r/r ${c == null ? '—' : sgn(c, 1, '%')} · ${dateUtc(l[0])}<br>Zastępczo za bilans banku centralnego Chin, którego nie ma za darmo; nie wchodzą do płynności globalnej.`, s);
}

/** Bon skarbowy 1M minus dolna granica stopy Fed (sugestia #334.5), w punktach procentowych. */
export function billGap(bill: Point[], low: Point[]): Point[] {
  return bill.flatMap(([t, v]) => { const f = low.length && t >= low[0][0] ? valueAt(low, t) : null; return f == null ? [] : [[t, v - f] as Point]; });
}
function billRow(): string {
  const s = billGap(pts('DGS1MO'), pts('DFEDTARL')), l = last(s);
  if (!l) return '';
  const w = s.slice(-20), avg = w.reduce((a, p) => a + p[1], 0) / w.length;
  const txt = l[1] < -0.05 ? 'Poniżej stopy Fed: wszyscy chcą bonów, brakuje bezpiecznego zabezpieczenia. Tak bywało przed napięciami.' : l[1] > 0.25 ? 'Wyraźnie powyżej: bonów jest dużo albo gotówki mało.' : 'W normie.';
  return rowHtml('Bon 1M minus dolna stopa Fed', sgn(l[1] * 100, 0, ' pb'), `średnio z 20 sesji ${sgn(avg * 100, 0, ' pb')} · ${dateUtc(l[0])}<br>${txt}`, s.slice(-250));
}

/** Obligacje USA, które zagraniczne banki centralne trzymają w depozycie Fed (WMTSECL1, mln USD, co tydzień). Danych TIC FRED nie ma. */
function ticRow(): string {
  const s = pts('WMTSECL1'), l = last(s);
  if (!l) return '';
  const q = changeOver(s, 91), y = changeOver(s, 365);
  return rowHtml('Obligacje USA zagranicznych banków centralnych', bnUsd(l[1] / 1000), `w depozycie Fed · 13 tyg. ${q == null ? '—' : sgn(q / 1000, 0, ' mld')} · rok ${y == null ? '—' : sgn(y / 1000, 0, ' mld')}<br>Spadek znaczy, że zagranica sprzedaje obligacje USA albo potrzebuje dolarów.`, s);
}

/** Sugestia #143: udział obligacji w portfelu Fed (SOMA) w całym długu USA, czyli skala „monetyzacji” długu. */
export function somaShare(treast: Point[], debt: Point[]): Point[] {
  const out: Point[] = [];
  for (const [t, v] of debt) { const f = valueAt(treast, t); if (f != null && v > 0) out.push([t, (f / v) * 100]); }
  const lt = treast[treast.length - 1], ld = debt[debt.length - 1];
  if (lt && ld && lt[0] > ld[0]) out.push([lt[0], (lt[1] / ld[1]) * 100]);
  return out;
}

function somaRow(): string {
  const s = somaShare(pts('TREAST'), pts('GFDEBTN'));
  const l = last(s);
  if (!l) return '';
  const y = valueAt(s, l[0] - 365 * DAY);
  return rowHtml('Fed jako właściciel długu USA (SOMA)', fx(l[1], 1) + '%', `udział obligacji w portfelu Fed w całym długu federalnym · rok temu ${y == null ? '—' : fx(y, 1) + '%'}. Rośnie, gdy Fed kupuje dług (QE, „monetyzacja”), co historycznie sprzyjało złotu i BTC; spada przy QT.`, s);
}

/** Sugestie #126, #132: presja na waluty Wschodu (juan, jen) na tle dolara. Słabnące CNY i JPY = drożejący dolar, mniej płynności dla świata. */
function eastWestRow(): string {
  const cny = pts('DEXCHUS'), jpy = pts('DEXJPUS'), dx = pts('DTWEXBGS');
  const c = pctOver(cny, 91), j = pctOver(jpy, 91), d = pctOver(dx, 91);
  if (c == null && j == null) return '';
  const weak = [c, j].filter((x) => x != null && x > 1.5).length;
  const txt = weak === 2 ? 'Juan i jen słabną naraz: dolar drenuje płynność Azji, zwykle wiatr w oczy dla ryzyka.' : weak === 1 ? 'Jedna z walut Azji pod presją.' : [c, j].every((x) => x == null || x < -1.5) ? 'Juan i jen się umacniają: luzowanie dolara, sprzyja płynności świata.' : 'Kursy Azji bez dużej presji.';
  return rowHtml('Wschód vs dolar (juan, jen)', `${weak}/2 słabnie`, `3 mies.: USD/CNY ${c == null ? '—' : sgn(c, 1, '%')} · USD/JPY ${j == null ? '—' : sgn(j, 1, '%')} · dolar szeroki ${d == null ? '—' : sgn(d, 1, '%')}. ${txt}`, jpy);
}

function summaryHtml(): string {
  const m = getData().macro ?? {};
  const net = netLiquidity(pts('WALCL'), pts('WTREGEN'), pts('RRPONTSYD'));
  const n = last(net);
  const ch = (d: number) => changeOver(net, d);
  const trend = ch(91);
  const tTxt = trend == null ? 'brak danych' : trend > 50 ? 'rośnie (sprzyja ryzyku)' : trend < -50 ? 'spada (wiatr w oczy)' : 'płasko';
  const w = last(pts('WALCL')), g = last(pts('WTREGEN')), r = last(pts('RRPONTSYD'));
  const m2 = yoy(pts('M2SL')), m2l = last(m2), m2v = last(pts('M2SL'));
  const dx = last(pts('DTWEXBGS')), y10 = last(pts('DGS10')), y2 = last(pts('DGS2')), cv = last(pts('T10Y2Y')), hy = last(pts('BAMLH0A0HYM2'));
  const fu = last(pts('DFEDTARU')), fl = last(pts('DFEDTARL'));
  const chip = freshChip(m.WALCL?.fetchedAt, m.WALCL?.ok, w?.[0], 14);
  const d = (p: Point | null) => (p ? dateUtc(p[0]) : '—');
  if (n == null && w == null && m2l == null && dx == null) return `<div class="card"><div class="row"><h2>Płynność netto Fed</h2>${chip}</div>${fredWait('bilans Fed, TGA, reverse repo, M2')}</div>`;
  return `<div class="card"><div class="row"><h2>Płynność netto Fed</h2>${chip}</div>
  <div class="big" style="margin-top:6px">${n ? bnUsd(n[1]) : '—'}</div>
  <div class="sm">4 tyg.: <b>${ch(28) == null ? '—' : sgn(ch(28)!, 0, ' mld')}</b> · 13 tyg.: <b>${trend == null ? '—' : sgn(trend, 0, ' mld')}</b> · 52 tyg.: <b>${ch(364) == null ? '—' : sgn(ch(364)!, 0, ' mld')}</b></div>
  <div class="sm" style="margin-top:4px">Trend kwartalny: <b>${tTxt}</b> · odczyt ${d(n)}</div>
  ${rowHtml('Bilans Fed (WALCL)', w ? bnUsd(w[1] / 1000) : '—', 'aktywa Fed · ' + d(w) + ' · 4 tyg. ' + (changeOver(pts('WALCL'), 28) == null ? '—' : sgn(changeOver(pts('WALCL'), 28)! / 1000, 0, ' mld')))}
  ${rowHtml('− Konto Skarbu (TGA)', g ? bnUsd(tgaBn(g[1])) : '—', 'gotówka rządu w Fed, wzrost zabiera płynność · ' + d(g))}
  ${rowHtml('− Reverse repo (ON RRP)', r ? bnUsd(r[1]) : '—', 'nadwyżka gotówki parkowana w Fed · ' + d(r))}
  ${globalRow(net)}
  ${chinaRow()}
  ${ticRow()}
  ${billRow()}
  ${stableRow()}
  ${somaRow()}
  <p class="sm">Płynność netto = bilans Fed − TGA − reverse repo. To przybliżenie płynności w systemie USA. Związek z BTC jest luźny i z opóźnieniem, nie działa liniowo.</p></div>
  <div class="card"><div class="row"><h2>Składowe makro</h2><span class="chip">FRED</span></div>
  ${rowHtml('Podaż pieniądza M2 (USA)', m2v ? bnUsd(m2v[1]) : '—', 'r/r ' + (m2l ? sgn(m2l[1], 1, '%') : '—') + ' · ' + d(m2v), m2)}
  ${m2BtcRow()}
  ${rowHtml('Stopa Fed', fl && fu ? `${fx(fl[1], 2)}–${fx(fu[1], 2)}%` : '—', 'zmiana 12 mies. ' + (changeOver(pts('DFEDTARU'), 365) == null ? '—' : sgn(changeOver(pts('DFEDTARU'), 365)!, 2, ' pp')))}
  ${rowHtml('Rentowność 10Y / 2Y', y10 && y2 ? `${fx(y10[1], 2)}% / ${fx(y2[1], 2)}%` : '—', 'koszt pieniądza · ' + d(y10), pts('DGS10'))}
  ${rowHtml('Krzywa 10Y–2Y', cv ? sgn(cv[1], 2, ' pp') : '—', cv ? (cv[1] < 0 ? 'odwrócona: historycznie sygnał przedrecesyjny' : 'dodatnia: po długim odwróceniu normalizacja bywała przed recesją') : '—')}
  ${eastWestRow()}
  ${rowHtml('Dolar (szeroki indeks)', dx ? fx(dx[1], 1) : '—', 'silny dolar zwykle ciąży BTC · 3 mies. ' + (changeOver(pts('DTWEXBGS'), 91) == null ? '—' : sgn(changeOver(pts('DTWEXBGS'), 91)!, 1)) + ' · r/r ' + (() => { const y = yoyDaily(pts('DTWEXBGS')); return y.length ? sgn(y[y.length - 1][1], 1, '%') + ' (szczyt r/r i zwrot w dół wyprzedzał dołki BTC)' : '—'; })(), pts('DTWEXBGS'))}
  ${rowHtml('Spread obligacji HY', hy ? fx(hy[1], 2) + ' pp' : '—', 'rosnący spread = stres kredytowy · 3 mies. ' + (changeOver(pts('BAMLH0A0HYM2'), 91) == null ? '—' : sgn(changeOver(pts('BAMLH0A0HYM2'), 91)!, 2, ' pp')), pts('BAMLH0A0HYM2'))}
  <p class="sm">Dane z FRED bez klucza, odświeżane co 3 godziny. Większość serii ma 1–7 dni opóźnienia publikacji.</p></div>`;
}

export function mountLiquidity(el: HTMLElement): void {
  el.innerHTML = `<div data-liq-sum></div><div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Płynność a cena BTC</h2><span class="chip">pinch-zoom</span></div>
  <div class="pills" style="padding:0 12px">${OVERLAYS.map(([k, n]) => `<button data-liqo="${k}" class="${k === overlay ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div data-liq-ch style="padding:0 4px"></div><div class="sm" data-liq-ro style="padding:4px 12px"></div><div data-liq-qt style="padding:0 12px"></div>
  <p class="sm" style="padding:0 12px">Lewa oś: wybrana seria makro, prawa: BTC (log). Przesuń palcem, dwa palce powiększają, podwójne dotknięcie resetuje widok, dotknięcie pokazuje wartości.</p></div>`;
  const sum = el.querySelector<HTMLElement>('[data-liq-sum]')!;
  const host = el.querySelector<HTMLElement>('[data-liq-ch]')!;
  const chart = new MultiChart(host, series(), { height: 260, xMode: 'time', logR: true, readout: el.querySelector<HTMLElement>('[data-liq-ro]'), fmtR: compactNum, view: [Date.now() - 4 * 365 * DAY, Date.now() + 30 * DAY] });
  void loadStables().then((s) => { if (s && el.isConnected) { sum.innerHTML = summaryHtml(); if (overlay === 'stab') chart.setSeries(series()); } });
  const qtBox = el.querySelector<HTMLElement>('[data-liq-qt]')!;
  const mode = (reset: boolean) => {
    if (overlay === 'qt') chart.setOptions({ xMode: 'number', logR: true, xLabel: (x) => `dz. ${Math.round(x)}`, vlines: QT_PERIODS.map((q) => ({ x: Math.round((q.end - q.start) / DAY), label: 'koniec ' + q.label, color: q.color })) });
    else chart.setOptions({ xMode: 'time', logR: true, vlines: [] });
    chart.setSeries(series(), !reset);
    if (reset) { if (overlay === 'qt') chart.setView(-10, 1700); else chart.setView(Date.now() - 4 * 365 * DAY, Date.now() + 30 * DAY); }
    qtBox.innerHTML = overlay === 'qt' ? qtHtml() : '';
  };
  const draw = () => { sum.innerHTML = summaryHtml(); };
  draw();
  if (overlay === 'qt') mode(true);
  el.querySelectorAll<HTMLElement>('[data-liqo]').forEach((b) => (b.onclick = () => {
    const was = overlay === 'qt';
    overlay = b.dataset.liqo!;
    el.querySelectorAll('[data-liqo]').forEach((x) => x.classList.toggle('on', x === b));
    mode(was !== (overlay === 'qt'));
  }));
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    draw();
    chart.setSeries(series());
    if (overlay === 'qt') qtBox.innerHTML = qtHtml();
  });
}
