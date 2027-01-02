import { getData } from '../../core/store';
import { dataCenters } from '../../core/extraFeeds';
import { growthByTerm, yoyDiff } from '../../math/signals0201';
import { median } from '../../math/signals2612';
import { loadPair } from '../../core/pairData';
import { assetTurn, claimsSignal, clockTrail, curveState, PHASES, sahmSeries, newHomeSalesSignal, type ClockPoint, type Phase } from '../../math/businessCycle';
import { ratioSeries, valueAt, yoy, type Point } from '../../math/stats';
import { leaderState } from '../../math/cycleMetrics';
import { dist200w } from '../../math/signals2212';
import { capexShare, smaState } from '../../math/signals2112';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { realEstatePhase, yearNow } from '../../math/cycleWaves';
import { dateUtc, esc, fx, live, navAttr, sgn } from '../ui';

/**
 * Zegar cyklu koniunktury (Macro → Gdzie jesteśmy) i kolejność dołków złoto → akcje → BTC (Macro → Korelacje).
 * Dane: FRED (UNRATE, ICSA, CPIAUCSL, T10Y2Y, SP500), złoto PAXG z Binance, BTC z magazynu aplikacji.
 */

const QUAD: Array<[Phase, number, number]> = [
  ['recovery', 1, 0], // prawo-dół: wzrost ↑, inflacja ↓
  ['overheat', 1, 1],
  ['stagflation', 0, 1],
  ['reflation', 0, 0],
];

function clockSvg(trail: ClockPoint[]): string {
  const W = 300, H = 220, cx = W / 2, cy = H / 2;
  const sx = Math.max(1, ...trail.map((p) => Math.abs(p.growth))) * 1.15;
  const sy = Math.max(0.5, ...trail.map((p) => Math.abs(p.infl))) * 1.15;
  const X = (g: number): number => cx + (g / sx) * (W / 2 - 8);
  const Y = (i: number): number => cy - (i / sy) * (H / 2 - 8);
  const now = trail[trail.length - 1];
  const quads = QUAD.map(([ph, qx, qy]) => {
    const x = qx ? cx : 0, y = qy ? 0 : cy;
    const on = now?.phase === ph;
    return `<rect x="${x}" y="${y}" width="${cx}" height="${cy}" fill="${on ? 'rgba(56,189,248,.10)' : 'transparent'}"/>
    <text x="${qx ? W - 6 : 6}" y="${qy ? 14 : H - 6}" text-anchor="${qx ? 'end' : 'start'}" font-size="11" fill="${on ? '#f2f5fa' : '#7d8799'}">${PHASES[ph].name}</text>`;
  }).join('');
  const path = trail.map((p, i) => `${i ? 'L' : 'M'}${X(p.growth).toFixed(1)},${Y(p.infl).toFixed(1)}`).join('');
  const dots = trail.map((p, i) => `<circle cx="${X(p.growth).toFixed(1)}" cy="${Y(p.infl).toFixed(1)}" r="${i === trail.length - 1 ? 6 : 2.5}" fill="${i === trail.length - 1 ? '#38bdf8' : 'rgba(56,189,248,' + (0.25 + (0.5 * i) / trail.length).toFixed(2) + ')'}"/>`).join('');
  return `<svg id="jv-business" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;max-width:420px;margin:6px auto;stroke:none" role="img" aria-label="Zegar koniunktury: ${now ? PHASES[now.phase].name : 'brak danych'}">
  ${quads}<line x1="${cx}" y1="4" x2="${cx}" y2="${H - 4}" stroke="#2a3140"/><line x1="4" y1="${cy}" x2="${W - 4}" y2="${cy}" stroke="#2a3140"/>
  <text x="${W - 6}" y="${cy - 4}" text-anchor="end" font-size="10" fill="#7d8799">wzrost →</text><text x="${cx + 4}" y="12" font-size="10" fill="#7d8799">↑ inflacja</text>
  <path d="${path}" fill="none" stroke="rgba(56,189,248,.45)" stroke-width="1.5"/>${dots}</svg>`;
}

const row = (name: string, val: string, sub: string, nav?: Record<string, unknown>): string =>
  `<${nav ? 'button ' + navAttr(nav) : 'div'} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:52px;padding:8px 0"><span>${esc(name)}<br><span class="sm">${sub}</span></span><b style="text-align:right">${val}</b></${nav ? 'button' : 'div'}>`;

/** Rozpoczęte budowy (HOUST, tys. rocznie): teraz, zmiana r/r i odległość od szczytu z 6 lat. Sugestie #34, #38, #46. */
export function housingSignal(h: Point[]): { now: number; yoy: number; fromPeak: number; peakYear: number } | null {
  if (h.length < 80) return null;
  const last = h[h.length - 1];
  const prev = h[h.length - 13];
  const win = h.filter(([t]) => t >= last[0] - 6 * 365 * 86_400_000);
  const peak = win.reduce((m, p) => (p[1] > m[1] ? p : m), win[0]);
  return { now: last[1], yoy: (last[1] / prev[1] - 1) * 100, fromPeak: (last[1] / peak[1] - 1) * 100, peakYear: new Date(peak[0]).getUTCFullYear() };
}

/** Sprzedaż domów na wtórnym rynku (EXHOSLUSM495S, sztuki rocznie): teraz w tys. i zmiana r/r. FRED daje tylko 13 miesięcy, więc bez szczytu. */
export function existingHomeSalesSignal(h: Point[]): { now: number; yoy: number | null } | null {
  if (!h.length) return null;
  const last = h[h.length - 1];
  const prev = h.find(([t]) => Math.abs(last[0] - t - 365 * 86_400_000) < 5 * 86_400_000);
  return { now: last[1] / 1000, yoy: prev ? (last[1] / prev[1] - 1) * 100 : null };
}

/** Ceny domów Case-Shiller po inflacji (CPI) i odległość od szczytu realnego (sugestia #83, Pizzino: realny szczyt 2022). */
export function realHomePrices(cs: Point[], cpi: Point[]): { series: Point[]; fromPeak: number; peakYear: number; nominalFromPeak: number } | null {
  if (cs.length < 24 || !cpi.length) return null;
  const lastCpi = cpi[cpi.length - 1][1];
  const series: Point[] = [];
  for (const [t, v] of cs) { const c = valueAt(cpi, t); if (c) series.push([t, (v * lastCpi) / c]); }
  if (!series.length) return null;
  const peak = series.reduce((m, p) => (p[1] > m[1] ? p : m), series[0]);
  const nPeak = Math.max(...cs.map((p) => p[1]));
  return { series, fromPeak: (series[series.length - 1][1] / peak[1] - 1) * 100, peakYear: new Date(peak[0]).getUTCFullYear(), nominalFromPeak: (cs[cs.length - 1][1] / nPeak - 1) * 100 };
}

/** Presja w łańcuchu cen (sugestie #123, #131): PPI (ceny producentów) r/r minus bazowa PCE r/r. PPI wyprzedza ceny konsumenta. */
export function ppiPressure(ppi: Point[], pce: Point[]): { ppi: number; pce: number; gap: number; at: number } | null {
  const a = yoy(ppi), b = yoy(pce);
  const la = a[a.length - 1], lb = b[b.length - 1];
  if (!la || !lb) return null;
  return { ppi: la[1], pce: lb[1], gap: la[1] - lb[1], at: Math.min(la[0], lb[0]) };
}

function housingRows(M: Record<string, { pts: Point[] } | undefined>): string {
  const h = housingSignal(M.HOUST?.pts ?? []);
  const hsn = newHomeSalesSignal(M.HSN1F?.pts ?? []);
  const ehs = existingHomeSalesSignal(M.EXHOSLUSM495S?.pts ?? []);
  const rh = realHomePrices(M.CSUSHPINSA?.pts ?? [], M.CPIAUCSL?.pts ?? []);
  const ph = realEstatePhase(yearNow());
  let out = h ? row('Rozpoczęte budowy (cykl nieruchomości)', `${Math.round(h.now)} tys.`, `r/r ${sgn(h.yoy, 0, '%')}, ${sgn(h.fromPeak, 0, '%')} od szczytu z ${h.peakYear}. Spadek o ponad 20% od szczytu poprzedzał recesje 2001, 2008 i 2020. ${h.fromPeak <= -20 ? '<b>Teraz ponad 20% pod szczytem.</b>' : ''}`, { page: 'analiza', feat: 'waves' }) : '';
  if (hsn) out += row('Sprzedaż nowych domów', `${Math.round(hsn.now)} tys.`, `r/r ${sgn(hsn.yoy, 0, '%')}, ${sgn(hsn.fromPeak, 0, '%')} od szczytu z ${hsn.peakYear}. Sprzedaż zwykle słabnie przed recesją.`);
  if (ehs) out += row('Sprzedaż domów na wtórnym rynku', `${Math.round(ehs.now)} tys.`, `${ehs.yoy == null ? '' : `r/r ${sgn(ehs.yoy, 0, '%')}. `}W tempie rocznym. Darmowe dane obejmują tylko ostatni rok.`);
  if (rh) out += row('Ceny domów po inflacji (Case-Shiller)', sgn(rh.fromPeak, 0, '%'), `od realnego szczytu z ${rh.peakYear}; nominalnie ${sgn(rh.nominalFromPeak, 0, '%')} od szczytu. Gdy ceny rosną tylko nominalnie, a realnie spadają, rynek jest słabszy, niż wygląda (Pizzino: realny szczyt w 2022).`);
  out += row('Cykl 18-letni: faza ' + ph.n + ' z 7', esc(ph.name), `${esc(ph.text)} Rok ${fx(ph.year, 1)} cyklu od dołka 2011. Następna faza: ${esc(ph.nextName)} za ok. ${fx(Math.max(0, ph.nextIn), 1)} roku. Model Harrisona i Pizzino, przybliżenie, nie data.`, { page: 'analiza', feat: 'waves' });
  return out;
}

/**
 * CapEx AI (sugestie #227, #239.1, #240.2): inwestycje firm w sprzęt IT (serwery, centra danych) jako % PKB, BEA przez FRED.
 * Rekordowy udział = wzrost gospodarki mocno zależy od budowy AI; jego wyhamowanie uderzało w Nasdaq i ryzyko (2000–2001).
 */
function capexRow(M: Record<string, { pts: Point[] } | undefined>): string {
  const sh = capexShare(M.Y033RC1Q027SBEA?.pts ?? [], M.GDP?.pts ?? []);
  if (sh.length < 8) return '';
  const l = sh[sh.length - 1], y = sh[sh.length - 5];
  const max = sh.reduce((a, p) => (p[1] > a[1] ? p : a), sh[0]);
  const rec = l[1] >= max[1] * 0.97;
  const it = yoy(M.Y033RC1Q027SBEA?.pts ?? []);
  const g = it.length ? it[it.length - 1][1] : null;
  return row('Inwestycje w sprzęt IT / PKB (CapEx AI)', fx(l[1], 2) + '%', `rok temu ${fx(y[1], 2)}% · r/r ${g == null ? '—' : sgn(g, 0, '%')} · szczyt ${fx(max[1], 2)}% (${new Date(max[0]).getUTCFullYear()}). ${rec ? 'Blisko rekordu: gospodarka mocno opiera się na budowie AI, a spowolnienie tych wydatków uderzało w Nasdaq i płynność dla ryzyka.' : 'Poniżej szczytu: wydatki na AI nie są dziś głównym motorem PKB.'} Dane BEA kwartalne (${dateUtc(l[0])}).`);
}

/** Budowa centrów danych (sugestie #325.2, #325.4): pierwszy, widoczny co miesiąc etap CapEx AI. Bez serwerów, sam koszt budynków. */
let dcTried = false;
function dataCenterRow(): string {
  const p = dataCenters.cached() ?? [], l = p[p.length - 1];
  if (!l || p.length < 13) return '';
  const g = yoy(p), now = g[g.length - 1], top = g.reduce((a, x) => (x[1] > a[1] ? x : a), g[0]), ago = g[g.length - 7];
  if (!now) return '';
  const txt = now[1] < 0 ? 'Budowa już maleje: wyhamowanie CapEx AI.' : ago && now[1] < ago[1] ? 'Wciąż rośnie, ale wolniej niż pół roku temu.' : 'Rośnie coraz szybciej.';
  return row('Budowa centrów danych w USA', `${fx(l[1] / 1000, 0)} mld USD`, `w tempie rocznym · r/r ${sgn(now[1], 0, '%')}, najszybciej ${sgn(top[1], 0, '%')} (${dateUtc(top[0])}). ${txt} Same budynki, bez serwerów (Census, ${dateUtc(l[0])}).`);
}

/** Konsument: raty, realny dochód i realne wydatki według roku kadencji (sugestie #326.2, #327.2, #334.6). */
function consumerRows(M: Record<string, { pts: Point[] } | undefined>): string {
  const ds = M.TDSP?.pts ?? [], d = ds[ds.length - 1], dy = yoyDiff(ds).pop();
  const inc = yoy(M.DSPIC96?.pts ?? []).pop();
  let out = '';
  if (d) {
    const below = (ds.filter((p) => p[1] < d[1]).length / Math.max(1, ds.length - 1)) * 100;
    out += row('Raty kredytów w dochodzie rodzin', `${fx(d[1], 1)}%`, `${dy ? `${sgn(dy[1], 1, ' pp')} przez rok. ` : ''}Wyżej niż w ${fx(below, 0)}% kwartałów od ${new Date(ds[0][0]).getUTCFullYear()} r. ${dy && dy[1] >= 0.3 ? 'Ciężar rat szybko rośnie, a to zwykle hamuje zakupy.' : 'Ciężar rat nie rośnie szybko.'} (${dateUtc(d[0])})`);
  }
  if (inc) out += row('Realny dochód Amerykanów r/r', sgn(inc[1], 1, '%'), `po podatkach i po inflacji. ${inc[1] < 0 ? 'Spada: konsument ma mniej do wydania.' : inc[1] < 1.5 ? 'Rośnie słabo.' : 'Rośnie i wspiera zakupy.'} (${dateUtc(inc[0])})`);
  const t = growthByTerm(M.PCECC96?.pts ?? []);
  if (t.length > 20) {
    const md = (n: number): number | null => median(t.filter((x) => x.term === n).map((x) => x.g)), all = median(t.map((x) => x.g)), y = new Date().getUTCFullYear(), term = (((y - 1) % 4) + 4) % 4 + 1, n = t.filter((x) => x.term === term).length, v = md(term), names = ['powyborczy', 'midterm', 'przedwyborczy', 'wyborczy'];
    if (v != null && all != null) out += row(`Wydatki Amerykanów: rok ${names[term - 1]}`, sgn(v, 1, '%'), `mediana realnego wzrostu w takich latach (${n} od ${t[0].year} r.), zwykły rok ${sgn(all, 1, '%')}. ${[1, 2, 3, 4].filter((k) => k !== term).map((k) => `${names[k - 1]} ${sgn(md(k) ?? 0, 1, '%')}`).join(', ')}.`);
  }
  return out;
}

/** Macierz reżimów: cztery fazy, co w nich zwykle prowadzi, i cztery potwierdzenia z rynku (sugestie #258.1, #258.3). */
let matrixOpen = false;
function matrixHtml(M: Record<string, { pts: Point[] } | undefined>, now: Phase): string {
  const ch = (id: string, d: number, pct = false): number | null => { const p = M[id]?.pts ?? []; const l = p[p.length - 1]; const a = l ? valueAt(p, l[0] - d * 86_400_000) : null; return l && a != null ? (pct ? (l[1] / a - 1) * 100 : l[1] - a) : null; };
  const ppi = yoy(M.PPIFIS?.pts ?? []), pp = ppi.length > 3 ? ppi[ppi.length - 1][1] - ppi[ppi.length - 4][1] : null;
  const y10 = ch('DGS10', 91), hy = ch('BAMLH0A0HYM2', 91), fed = ch('WALCL', 91, true);
  const inflUp = now === 'overheat' || now === 'stagflation', growUp = now === 'recovery' || now === 'overheat';
  const sig: Array<[string, string, boolean | null]> = [
    ['PPI r/r, 3 mies.', pp == null ? '—' : sgn(pp, 1, ' pp'), pp == null ? null : pp > 0 === inflUp],
    ['Rentowność 10Y, 3 mies.', y10 == null ? '—' : sgn(y10, 2, ' pp'), y10 == null ? null : y10 > 0 === inflUp],
    ['Spread HY, 3 mies.', hy == null ? '—' : sgn(hy, 2, ' pp'), hy == null ? null : hy < 0 === growUp],
    ['Bilans Fed, 3 mies.', fed == null ? '—' : sgn(fed, 1, '%'), null],
  ];
  const known = sig.filter((x) => x[2] != null), ok = known.filter((x) => x[2]).length;
  return `<details data-bc-m style="border-top:1px solid var(--d)"${matrixOpen ? ' open' : ''}><summary class="row" style="min-height:48px;cursor:pointer"><span>Macierz reżimów i potwierdzenia<br><span class="sm">rynek potwierdza fazę w ${ok} z ${known.length} odczytów</span></span><span class="chip ${ok === known.length && ok ? 'ok' : ''}">${ok}/${known.length}</span></summary>
    ${sig.map(([n, v, k]) => `<div class="row sm" style="min-height:34px"><span>${esc(n)}</span><span><b>${v}</b> · ${k == null ? 'kontekst' : k ? '<span class="ok">potwierdza</span>' : '<span class="wa">przeczy</span>'}</span></div>`).join('')}
    ${(['recovery', 'overheat', 'stagflation', 'reflation'] as Phase[]).map((p) => `<div style="padding:6px 0;border-top:1px solid var(--d)${p === now ? '' : ';opacity:.7'}"><b>${PHASES[p].name}${p === now ? ' (teraz)' : ''}</b><br><span class="sm">${esc(PHASES[p].best)}</span></div>`).join('')}
    <p class="sm">Fazy przeciwne do siebie mają przeciwnych liderów, więc niepewną fazę lepiej traktować jak mieszankę dwóch sąsiednich. To opis historii, nie porada.</p></details>`;
}

export function mountBusinessClock(el: HTMLElement): void {
  if (!dcTried) { dcTried = true; void dataCenters.load().then((p) => { if (p && el.isConnected) el.dispatchEvent(new Event('cm-redraw')); }); }
  live(el, () => {
    const M = getData().macro ?? {};
    const ur = M.UNRATE?.pts ?? [], ic = M.ICSA?.pts ?? [], cpi = M.CPIAUCSL?.pts ?? [], cv = M.T10Y2Y?.pts ?? [];
    if (!ur.length || !cpi.length) {
      el.innerHTML = `<div class="card"><h2>Zegar koniunktury</h2><p class="sm">Czekam na dane FRED (bezrobocie, CPI, wnioski o zasiłek).</p></div>`;
      return;
    }
    const trail = clockTrail(ur, ic, cpi, 12, Date.now(), M.INDPRO?.pts ?? []);
    const now = trail[trail.length - 1];
    const sahm = sahmSeries(ur);
    const sh = sahm.length ? sahm[sahm.length - 1][1] : null;
    const cl = claimsSignal(ic);
    const cs = curveState(cv);
    const warn = [sh != null && sh >= 0.5, sh != null && sh >= 0.3 && sh < 0.5, cl != null && cl.vsLow > 20, cs?.phase === 'steepening'].filter(Boolean).length;
    const verdict = sh != null && sh >= 0.5 ? 'Reguła Sahm wyzwolona: historycznie recesja już trwała.' : warn >= 2 ? 'Kilka sygnałów ostrzegawczych naraz. Rynek pracy słabnie.' : warn === 1 ? 'Jeden sygnał ostrzegawczy. Obserwuj rynek pracy.' : 'Brak sygnałów recesji w rynku pracy.';
    el.innerHTML = `<div class="card"><div class="row"><h2>Zegar koniunktury USA</h2><span class="chip">FRED</span></div>
    ${now ? `<div class="big" style="margin-top:4px">${PHASES[now.phase].name}</div><p class="sm" style="margin:2px 0 6px">${PHASES[now.phase].text} ${PHASES[now.phase].btc}</p><p class="sm" style="margin:0 0 6px">Historycznie w tej fazie najlepiej: <b>${esc(PHASES[now.phase].best)}</b>.</p>` : '<p class="sm">Za mało danych na punkt zegara.</p>'}
    ${trail.length ? clockSvg(trail) : ''}
    <p class="sm">Kropki to ostatnie 12 miesięcy, duża kropka to teraz. Oś pozioma: kierunek wzrostu (bezrobocie, wnioski o zasiłek i produkcja przemysłowa). Oś pionowa: czy inflacja r/r przyspiesza.</p>
    <div class="sm" style="margin:6px 0;color:var(--t1)"><b>${esc(verdict)}</b></div>
    ${now ? matrixHtml(M, now.phase) : ''}
    ${row('Reguła Sahm', sh == null ? '—' : fx(sh, 2) + ' pp', 'Próg 0,50 pp. Od 1970 r. przekroczenie prawie zawsze oznaczało recesję. W 2024 r. dała pierwszy fałszywy alarm.', { page: 'analiza', an: 'macro', mc: 1 })}
    ${row('Wnioski o zasiłek (4 tyg.)', cl ? Math.round(cl.avg4 / 1000) + ' tys.' : '—', cl ? `${sgn(cl.vsLow, 0, '%')} nad dołkiem z roku, trend ${cl.trend === 'up' ? 'rosnący' : cl.trend === 'down' ? 'malejący' : 'płaski'}. Ostrzeżenie powyżej +20%.` : 'brak danych')}
    ${row('Krzywa 10Y–2Y', cs ? sgn(cs.now, 2, ' pp') : '—', cs ? (cs.phase === 'inverted' ? 'Odwrócona. Klasyczny sygnał wyprzedzający.' : cs.phase === 'steepening' ? `Wróciła nad zero po odwróceniu (ostatnio pod kreską ${dateUtc(cs.lastInverted!)}). Recesje zwykle zaczynały się w tej fazie.` : 'Normalna, bez niedawnego odwrócenia.') + ` Dni odwrócenia w 2 latach: ${cs.invertedDays}. Cała krzywa i ryzyko recesji: Krzywa rentowności.` : 'brak danych', { page: 'analiza', feat: 'curve' })}
    ${(() => { const p = ppiPressure(M.PPIFIS?.pts ?? [], M.PCEPILFE?.pts ?? []); return p ? row('Presja cen: PPI a bazowa PCE', sgn(p.gap, 1, ' pp'), `PPI r/r ${sgn(p.ppi, 1, '%')}, bazowa PCE r/r ${sgn(p.pce, 1, '%')} (${dateUtc(p.at)}). PPI wyprzedza ceny w sklepach: ${p.gap > 1 ? 'producenci drożeją szybciej, inflacja może wrócić.' : p.gap < -1 ? 'producenci tanieją, inflacja powinna dalej słabnąć (McGlone: ujemne PPI = deflacja).' : 'bez dużej różnicy.'}`) : ''; })()}
    ${capexRow(M)}
    ${dataCenterRow()}
    ${consumerRows(M)}
    ${housingRows(M)}
    <details><summary class="sm">Skąd ten zegar</summary><p class="sm">To uproszczony „zegar inwestycyjny”: cztery fazy z kierunku wzrostu i inflacji. Wzrost liczymy z rynku pracy i produkcji przemysłowej, bo publikują się często (co tydzień i co miesiąc), a PKB jest kwartalny i późny. Podpis „najlepiej w tej fazie” pochodzi z „Investment Clock” Merrill Lynch (USA 1973–2004); podobnie reżimy opisuje 42 Macro. Reguła Sahm to metoda ekonomistki Claudii Sahm. To opis stanu, nie prognoza.</p></details></div>`;
    el.querySelector('[data-bc-m]')?.addEventListener('toggle', (e) => { matrixOpen = (e.currentTarget as HTMLDetailsElement).open; });
  });
}

let gold: Point[] = [];
let goldTried = false;

/** Odległość S&P 500 od średniej z 50 ostatnich sesji (ułamek, −0,1 = 10% pod). Sugestia #31. */
export function sma50Stretch(s: Point[]): number | null {
  if (s.length < 50) return null;
  const w = s.slice(-50);
  const m = w.reduce((a, p) => a + p[1], 0) / 50;
  return s[s.length - 1][1] / m - 1;
}

/**
 * Uproszczona teoria Dowa (sugestia #36): sygnał spadkowy, gdy oba indeksy Dow Jones (przemysł i transport)
 * zamknęły się poniżej najniższego zamknięcia z poprzednich 3 miesięcy; wzrostowy, gdy oba nad najwyższym.
 * Jeden indeks bez drugiego = brak potwierdzenia.
 */
export function dowSignal(a: Point[], b: Point[]): { state: 'bear' | 'bull' | 'none'; a: number; b: number } | null {
  const pos = (s: Point[]): number | null => {
    if (s.length < 70) return null;
    const ref = s.slice(-68, -5).map((p) => p[1]);
    const lo = Math.min(...ref), hi = Math.max(...ref), x = s[s.length - 1][1];
    return x < lo ? -1 : x > hi ? 1 : 0;
  };
  const pa = pos(a), pb = pos(b);
  if (pa == null || pb == null) return null;
  return { state: pa === -1 && pb === -1 ? 'bear' : pa === 1 && pb === 1 ? 'bull' : 'none', a: pa, b: pb };
}

/** BTC w uncjach złota z historycznym poziomem dna (sugestia #152, Yusko/Cowen: dna cyklu w rejonie 10 uncji). */
function btcGoldRow(btc: Point[], g: Point[]): string {
  if (!btc.length || !g.length) return '';
  const oz = btc[btc.length - 1][1] / g[g.length - 1][1];
  const r = ratioSeries(btc, g);
  let lo = r.length ? r[0] : null;
  for (const p of r) if (lo && p[1] < lo[1]) lo = p;
  const txt = oz <= 12 ? 'blisko rejonu 10 uncji, gdzie w 2022 r. wypadło dno cyklu w złocie' : `${fx((oz / 10 - 1) * 100, 0)}% nad rejonem 10 uncji (dno 2022 r. w złocie)`;
  return row('BTC w uncjach złota', `<span class="chip ${oz <= 12 ? 'ok' : ''}" style="white-space:nowrap">${fx(oz, 1)} oz</span>`, `${txt}. ${lo ? `Najniżej od 2019 r.: ${fx(lo[1], 1)} oz (${dateUtc(lo[0])}). ` : ''}Złoto dołkuje pierwsze, BTC ostatni: relacja BTC/złoto pokazuje, czy BTC już odrabia. Pełny wykres: Złoto → W złocie.`);
}

/** Półprzewodniki jako lider cyklu AI (sugestie #183, #188, #196): obsunięcie, siła do S&P 500, krzyż śmierci. */
let soxx: Point[] = cachedEquity('SOXX');
let soxxTried = false;
function soxxRow(spx: Point[]): string {
  const s = leaderState(soxx, spx);
  if (!s) return soxxTried ? row('Półprzewodniki (SOXX)', '—', 'Yahoo i Stooq nie odpowiadają. Spróbuję przy następnym otwarciu.') : '';
  const lead = s.relSpx3m == null ? '' : ` Względem S&P 500 w 3 mies.: ${sgn(s.relSpx3m, 1, '%')} (${s.relSpx3m < 0 ? 'lider słabnie' : 'lider prowadzi'}).`;
  const bad = s.deathCross || s.drawdown <= -20;
  return row('Półprzewodniki (SOXX)', `<span class="chip ${bad ? 'er' : 'ok'}" style="white-space:nowrap">${sgn(s.drawdown, 0, '%')}</span>`, `Obsunięcie od szczytu 52 tyg.${s.deathCross ? ', krzyż śmierci SMA50/200' : ''}.${lead} Cowen: krzyże śmierci na liderach hossy (chipy, tech) i na BTC potwierdzały wyczerpanie trendu; dołek SOXX bywał sygnałem powrotu płynności do technologii.`);
}

/** Caterpillar (sugestia #325.8): maszyny budowlane i kopalnie, barometr realnej budowy, dziś także centrów danych. */
let cat: Point[] = cachedEquity('CAT');
let catTried = false;
function catRow(spx: Point[]): string {
  const s = leaderState(cat, spx);
  if (!s) return '';
  return row('Caterpillar (barometr budowy)', `<span class="chip ${s.deathCross || s.drawdown <= -20 ? 'er' : 'ok'}" style="white-space:nowrap">${sgn(s.drawdown, 0, '%')}</span>`, `Obsunięcie od szczytu 52 tyg.${s.deathCross ? ', krzyż śmierci SMA50/200' : ''}.${s.relSpx3m == null ? '' : ` Względem S&P 500 w 3 mies.: ${sgn(s.relSpx3m, 1, '%')}.`} ${s.relSpx3m != null && s.relSpx3m < 0 ? 'Słabnie na tle rynku: uważaj na spowolnienie w budowie i przemyśle.' : 'Trzyma się nie gorzej niż rynek.'}`);
}

/**
 * 150-dniowa SMA (sugestie #239.2, #240.8, odcinek „Don’t Walk Into This Trap”): średnia reżimu, którą śledzą
 * instytucje na Nasdaq. Odbicia BTC, które nie wyciągnęły Nasdaq nad SMA 150, w bessie gasły („sell the rip”).
 */
function sma150Row(ndx: Point[], btc: Point[]): string {
  const n = smaState(ndx, 150), b = smaState(btc, 150);
  if (!n && !b) return '';
  const w = (x: { dist: number; streak: number } | null, unit: string) => (x ? `${sgn(x.dist, 1, '%')} (${x.streak >= 0 ? `nad od ${x.streak}` : `pod od ${-x.streak}`} ${unit})` : '—');
  const both = n && b ? (n.dist >= 0 && b.dist >= 0 ? 'Oba nad średnią: reżim risk-on.' : n.dist < 0 && b.dist < 0 ? 'Oba pod średnią: reżim risk-off, odbicia częściej były do sprzedania.' : n.dist >= 0 ? 'Nasdaq nad, BTC pod: BTC odstaje od technologii.' : 'BTC nad, Nasdaq pod: BTC prowadzi, ale bez potwierdzenia z giełdy.') : '';
  return row('SMA 150 dni: Nasdaq-100 i BTC', `<span class="chip ${n && n.dist < 0 ? 'er' : 'ok'}" style="white-space:nowrap">${n ? sgn(n.dist, 0, '%') : '—'}</span>`, `Nasdaq-100 ${w(n, 'sesji')} · BTC ${w(b, 'dni')}. ${both} Linię SMA 150 włączysz też w Chart Lab → Warstwy.`);
}

export function mountBottomOrder(el: HTMLElement): void {
  if (!soxxTried) { soxxTried = true; loadEquity('SOXX').then((p) => { soxx = p; el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined); }
  if (!catTried) { catTried = true; loadEquity('CAT').then((p) => { cat = p; el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined); }
  const draw = (): void => {
    const D = getData();
    const spx = D.macro?.SP500?.pts ?? [];
    const btc = D.closes;
    const rows: Array<[string, Point[]]> = [['Złoto (PAXG)', gold], ['S&P 500', spx], ['Bitcoin', btc]];
    const extra = btcGoldRow(btc, gold) + soxxRow(spx) + catRow(spx);
    const turns = rows.map(([n, s]) => [n, assetTurn(s)] as const);
    const have = turns.filter((t) => t[1]);
    const order = [...have].sort((a, b) => a[1]!.low[0] - b[1]!.low[0]).map((t) => t[0]);
    const nTurned = turns.filter((t) => t[1]?.turned).length;
    const verdict = have.length < 3 ? 'Ładuję dane złota, S&P 500 i BTC…' : nTurned === 3 ? 'Wszystkie trzy odbiły od dna. Klasyczna sztafeta się zakończyła.' : turns[0][1]?.turned && !turns[2][1]?.turned ? 'Złoto już odbiło, BTC jeszcze nie. W 2018 i 2022 BTC dołkował po złocie i akcjach.' : !turns[0][1]?.turned ? 'Złoto jeszcze nie potwierdziło dna. Sztafeta się nie zaczęła.' : 'Mieszany obraz.';
    el.innerHTML = `<div class="card"><div class="row"><h2>Kolejność dołków</h2><span class="chip">złoto → akcje → BTC</span></div>
    <p class="sm" style="margin:4px 0 8px">W bessach 2018 i 2022 płynność wracała najpierw do złota, potem do akcji, a na końcu do BTC. To obserwacja z kilku cykli, nie prawo.</p>
    ${turns.map(([n, t]) => row(n, t ? (t.turned ? '<span class="chip ok" style="white-space:nowrap">odbiło</span>' : '<span class="chip wa" style="white-space:nowrap">czeka</span>') : '—', t ? `Dołek 2 lat ${dateUtc(t.low[0])} (${t.daysSinceLow} dni temu), cena ${sgn(t.offLow, 0, '%')} nad nim, ${sgn(t.fromHigh, 0, '%')} od szczytu.` : 'brak danych')).join('')}
    ${sma150Row(D.macro?.NASDAQ100?.pts ?? [], D.closes)}
    ${(() => { const x = spx.length > 60 ? sma50Stretch(spx) : null; return x == null ? '' : row('S&P 500 a 50-dniowa SMA', `<span class="chip ${x <= -0.1 ? 'ok' : ''}" style="white-space:nowrap">${sgn(x * 100, 1, '%')}</span>`, x <= -0.1 ? 'Ponad 10% pod 50-dniową średnią: kapitulacja na akcjach. Takie wyciągnięcie zwykle było blisko lokalnego dna.' : 'Kapitulacja akcji zaczyna się dopiero ponad 10% pod 50-dniową średnią (sygnał z odcinka ITC 2026).'); })()}
    ${(() => {
      const s = dist200w(spx);
      if (!s.length) return '';
      const x = s[s.length - 1][1], lo = s.reduce((a, p) => (p[1] < a[1] ? p : a), s[0]);
      return row('S&P 500 a 200-tygodniowa SMA', `<span class="chip ${x <= 5 ? 'ok' : ''}" style="white-space:nowrap">${sgn(x, 0, '%')}</span>`, `${x <= 5 ? 'Przy średniej z 200 tygodni: tu zwykle kończyły się bessy bez kryzysu.' : `Do średniej z 200 tygodni brakuje spadku o ${fx((1 - 1 / (1 + x / 100)) * 100, 0)}%.`} Najniżej od ${new Date(s[0][0]).getUTCFullYear()} r.: ${sgn(lo[1], 0, '%')} (${dateUtc(lo[0])}). To też warunek w Obserwacji dna.`, { page: 'analiza', feat: 'watch' });
    })()}
    ${(() => { const M = D.macro ?? {}; const d = dowSignal(M.DJIA?.pts ?? [], M.DJTA?.pts ?? []); if (!d) return ''; const w = (v: number) => (v < 0 ? 'pod dołkiem 3 mies.' : v > 0 ? 'nad szczytem 3 mies.' : 'w zakresie'); return row('Teoria Dowa (Dow przemysł i transport)', `<span class="chip ${d.state === 'bear' ? 'er' : d.state === 'bull' ? 'ok' : ''}" style="white-space:nowrap">${d.state === 'bear' ? 'sygnał spadkowy' : d.state === 'bull' ? 'sygnał wzrostowy' : 'brak sygnału'}</span>`, `Przemysł: ${w(d.a)}, transport: ${w(d.b)}. Sygnał liczy się tylko, gdy oba indeksy potwierdzają się nawzajem. Uproszczona wersja klasycznej reguły.`); })()}
    ${extra}
    <div class="sm" style="margin-top:8px">${have.length === 3 ? `Kolejność dołków teraz: <b>${order.map(esc).join(' → ')}</b>. ` : ''}<b>${esc(verdict)}</b></div>
    <p class="sm">„Odbiło” = dołek z 2 lat jest starszy niż 60 dni i cena jest ponad 15% wyżej (albo aktywo rośnie przez całe 2 lata). „Czeka” = brak takiego potwierdzenia.</p></div>`;
  };
  if (!goldTried) {
    goldTried = true;
    loadPair('XAU/USD', '1d').then((r) => { gold = r.rows.map((k) => [k[0], k[4]] as Point); draw(); }).catch(() => undefined);
  }
  live(el, draw);
}
