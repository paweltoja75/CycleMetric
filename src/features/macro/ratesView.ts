import { getData } from '../../core/store';
import { changeOver, pctOver, type Point } from '../../math/stats';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { rateExpectations, postFomcPaths, medianTrajectory, summarizePaths } from '../../math/fedCycles';
import { disinflationRegime, fedVsNeutral, percentileLast } from '../../math/macroStress';
import { cachedSofr, loadSofr } from '../../core/sofrFutures';
import { aiDebtIndex, sofrShape } from '../../math/signals2212';
import { cachedStableYield, loadStableYield } from '../../core/stableYield';
import { cachedBigTech, loadBigTech } from '../../core/bigTechCapex';
import { DXY_RESIST, dxyState, opportunitySeries } from '../../math/signals2112';
import { cachedEquity, loadEquity } from '../../core/equityData';
import { cagr } from '../../math/cycleMetrics';
import { TWO_Y_PEAKS, peakToCutMonths, twoYearPeak } from '../../math/cycleMetrics';
import { loadPair } from '../../core/pairData';
import { DAY, dateUtc, esc, fredWait, fx, live, navAttr, sgn, spark } from '../ui';

/**
 * Stopy i kredyt. Fed zwykle podąża za rentownością 2Y (rynek wycenia przyszłą stopę),
 * a 10Y wyznacza „cenę pieniądza” dla wszystkich aktywów. Spready HY i CCC pokazują stres kredytowy.
 */

const last = (s: Point[] | undefined): number | null => (s && s.length ? s[s.length - 1][1] : null);

function gapText(gap: number | null): string {
  if (gap == null) return 'brak danych';
  if (gap > 0.25) return 'rynek wycenia podwyżki albo dłużej wysokie stopy';
  if (gap < -0.25) return 'rynek wycenia obniżki stóp';
  return 'rynek nie oczekuje dużych zmian stóp';
}

/** Jedno zdanie „co to znaczy dla BTC” z 3-mies. zmiany realnej 10Y (albo nominalnej, gdy brak TIPS). */
function btcLine(M: Record<string, { pts: Point[] } | undefined>): string {
  const real = M.DFII10?.pts, nom = M.DGS10?.pts;
  const s = real?.length ? real : nom;
  const ch = s?.length ? changeOver(s, 91) : null;
  if (ch == null) return '';
  const what = real?.length ? 'Realna 10Y' : 'Rentowność 10Y';
  const txt = ch <= -0.25 ? 'spada: tańszy pieniądz zwykle pomaga BTC i złotu.' : ch >= 0.25 ? 'rośnie: droższy pieniądz zwykle ciąży BTC.' : 'stoi w miejscu: obligacje nie wysyłają dziś mocnego sygnału.';
  return `<p class="sm" style="margin-top:8px"><b>Dla BTC:</b> ${what} w 3 mies. ${sgn(ch, 2, ' pp')}, ${txt}</p>`;
}

/** Serie dokładane na wykres stóp (pomysł 18.12.2026: realne stopy i premia terminowa). */
export const EXTRA: Array<[string, string, string]> = [['gap', '2Y − Fed', '#e879f9'], ['real', 'Realna 10Y', '#22c55e'], ['tp', 'Premia terminowa', '#f472b6'], ['be', 'Inflacja oczek.', '#eab308'], ['bill', 'Bon 3M', '#94a3b8'], ['usdc', 'USDC w Aave', '#2dd4bf'], ['ai', 'Presja długu AI', '#fb7185']];
const extra = new Set<string>(['real']);

export function extraPts(k: string, M: Record<string, { pts: Point[] } | undefined>): Point[] {
  if (k === 'real') return M.DFII10?.pts ?? [];
  if (k === 'tp') return M.THREEFYTP10?.pts ?? [];
  if (k === 'bill') return M.DGS3MO?.pts ?? [];
  if (k === 'usdc') return cachedStableYield().USDC ?? [];
  if (k === 'ai') return aiDebtIndex(M.Y033RC1Q027SBEA?.pts ?? [], M.NCBCBLQ027S?.pts ?? [], M.GDP?.pts ?? [])?.idx ?? [];
  if (k === 'gap') return spreadOf(M.DGS2?.pts ?? [], M.DFEDTARU?.pts ?? []);
  return M.T10YIE?.pts ?? [];
}

/** 2Y minus stopa Fed (górna granica), dzień po dniu (sugestia #212). */
export function spreadOf(a: Point[], b: Point[]): Point[] {
  if (!a.length || !b.length) return [];
  const out: Point[] = [];
  let j = 0;
  for (const [t, v] of a) {
    while (j + 1 < b.length && b[j + 1][0] <= t) j++;
    if (b[j][0] <= t) out.push([t, v - b[j][1]]);
  }
  return out;
}

/**
 * Szczyt rentowności 2Y a pierwsza obniżka Fed (sugestie #202, #212, odcinek „The Fed Just Hiked Rates”):
 * Fed historycznie ciął 8–15 mies. po szczycie 2Y, a BTC dołkował zanim przyszła pierwsza obniżka.
 */
function peakHtml(M: Record<string, { pts: Point[] } | undefined>): string {
  const p = twoYearPeak(M.DGS2?.pts ?? [], M.DFEDTARU?.pts ?? []);
  if (!p) return '';
  const m = peakToCutMonths();
  const state = p.cutSince ? 'Fed już obniżył stopę po tym szczycie.' : p.confirmed && p.cutWindow ? `Szczyt wygląda na potwierdzony. Historyczne okno pierwszej obniżki: ${dateUtc(p.cutWindow[0])} – ${dateUtc(p.cutWindow[1])}.` : 'Szczytu jeszcze nie potwierdzono (potrzeba 60 dni i 2Y co najmniej 0,25 pp niżej). 2Y wciąż blisko maksimum: rynek nie wycenia cięć.';
  const hist = TWO_Y_PEAKS.map((h, i) => `${h.peak.slice(0, 4)}: ${m[i]} mies.${h.btcLow ? ` (dno BTC ${h.btcLow.slice(5)}.${h.btcLow.slice(0, 4)})` : ''}`).join(' · ');
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Szczyt 2Y → pierwsza obniżka<br><span class="sm">szczyt 2 lat ${fx(p.peak[1], 2)}% (${dateUtc(p.peak[0])}, ${p.daysSince} dni temu), dziś ${sgn(-p.offPeak, 2, ' pp')}. ${state} Historia: ${hist}. BTC dołkował przed pierwszą obniżką.</span></span><b>${p.cutSince ? 'cięcia' : p.confirmed ? 'za szczytem' : 'przy szczycie'}</b></div>`;
}

/** Percentyl spreadu w całej pobranej historii: wysoko = stres (okolice den), nisko = beztroska (Cowen, #203, #209, #213). */
function creditCycleHtml(hy: Point[] | undefined, ccc: Point[] | undefined): string {
  const ph = hy ? percentileLast(hy) : null, pc = ccc ? percentileLast(ccc) : null;
  if (ph == null && pc == null) return '';
  const p = pc ?? ph!;
  const txt = p >= 0.8 ? 'stres kredytowy: w takich miejscach wypadały dołki płynności i BTC (2020, 2022)' : p <= 0.2 ? 'beztroska kredytowa: tani kredyt dla najsłabszych, typowe dla późnej hossy; ryzyko rośnie, gdy spread zaczyna się podnosić' : 'środek historii: kredyt nie wysyła mocnego sygnału';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Percentyl cyklu kredytowego<br><span class="sm">HY ${ph == null ? '—' : Math.round(ph * 100) + '%'} · CCC ${pc == null ? '—' : Math.round(pc * 100) + '%'} historii niżej. ${txt}. Ten sam odczyt liczy się w panelu Stres i recesja.</span></span><b>${Math.round(p * 100)}%</b></div>`;
}

let gold: Point[] = [];
let goldTried = false;

/**
 * Stopy względem neutralnej (sugestie #118, #128): Fed względem mediany „longer run” z projekcji FOMC,
 * EBC względem przedziału neutralnej z szacunków EBC (1,75–2,25%, publikacje 2024–2025).
 */
export const ECB_NEUTRAL: [number, number] = [1.75, 2.25];
function neutralHtml(M: Record<string, { pts: Point[] } | undefined>): string {
  const gap = fedVsNeutral(M.DFEDTARU?.pts ?? [], M.FEDTARMDLR?.pts ?? []);
  const n = last(M.FEDTARMDLR?.pts), g = gap.length ? gap[gap.length - 1][1] : null;
  const ecb = last(M.ECBDFR?.pts);
  const word = (x: number): string => (x > 0.5 ? 'hamuje gospodarkę' : x < -0.5 ? 'luzuje, pobudza' : 'blisko neutralnej');
  const ecbGap = ecb == null ? null : ecb > ECB_NEUTRAL[1] ? ecb - ECB_NEUTRAL[1] : ecb < ECB_NEUTRAL[0] ? ecb - ECB_NEUTRAL[0] : 0;
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Fed względem neutralnej<br><span class="sm">${n == null ? 'brak projekcji FOMC' : `neutralna wg FOMC ${fx(n, 2)}% · ${g == null ? '' : word(g)}`}</span></span><b>${g == null ? '—' : sgn(g, 2, ' pp')}</b></div>
  <div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>EBC względem neutralnej<br><span class="sm">depozytowa ${ecb == null ? '—' : fx(ecb, 2) + '%'} · neutralna wg EBC ${fx(ECB_NEUTRAL[0], 2)}–${fx(ECB_NEUTRAL[1], 2)}%${ecbGap == null ? '' : ' · ' + word(ecbGap)}</span></span><b>${ecbGap == null ? '—' : sgn(ecbGap, 2, ' pp')}</b></div>`;
}

/** Sugestia #92 (McGlone): czy obligacje płacą więcej niż dały BTC i złoto w ostatnim roku. */
function riskFreeHtml(M: Record<string, { pts: Point[] } | undefined>, btc: Point[]): string {
  const y5 = last(M.DGS5?.pts), y10 = last(M.DGS10?.pts);
  const r = (s: Point[]): number | null => pctOver(s, 365);
  const b = r(btc), g = gold.length ? r(gold) : null;
  if (y10 == null || b == null) return '';
  const beat = [b, g].filter((x): x is number => x != null && x < y10).length;
  const txt = beat === 2 ? 'Obligacje dały więcej niż BTC i złoto: kapitał nie musi ryzykować, żeby zarobić. Tak wyglądały okresy odpływu z BTC.' : beat === 1 ? 'Obligacje wygrały z jednym z twardych aktywów.' : 'BTC i złoto wyprzedzają obligacje: premia za ryzyko się opłaca.';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Obligacje a BTC i złoto (12 mies.)<br><span class="sm">5Y ${y5 == null ? '—' : fx(y5, 2) + '%'} · 10Y ${fx(y10, 2)}% · BTC ${sgn(b, 0, '%')} · złoto ${g == null ? '—' : sgn(g, 0, '%')}. ${txt}</span></span><b>${beat}/2</b></div>`;
}

/**
 * Koszt alternatywy (sugestie #226, #242.7, #244.3; Ecoinometrics „Bitcoin Is Losing the Competition for Capital”):
 * zwrot BTC z 12 mies. i tempo 4-letnie wobec bonu 1-letniego, który płaci bez ryzyka.
 */
function opportunityHtml(M: Record<string, { pts: Point[] } | undefined>, btc: Point[]): string {
  const y1 = M.DGS1?.pts ?? [];
  const s = opportunitySeries(btc, y1);
  if (!s.length) return '';
  const now = s[s.length - 1][1];
  const neg = s.filter((p) => p[1] < 0).length / s.length;
  const c4 = cagr(btc, 4), y = last(y1)!;
  const txt = now < 0 ? 'Bon 1-letni dał w ostatnim roku więcej niż BTC: kapitał nie musi ryzykować. Tak było w bessach 2018 i 2022, ale też tuż przed nowymi hossami.' : 'BTC wyprzedza bon 1-letni: premia za ryzyko się opłaca.';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Koszt alternatywy: BTC a bon 1-letni<br><span class="sm">BTC 12 mies. minus rentowność 1Y (${fx(y, 2)}%). 4 lata: BTC ${c4 == null ? '—' : sgn(c4, 0, '%')} rocznie vs bon ${fx(y, 2)}%. ${txt} Od 2016 r. BTC przegrywał z bonem w ${Math.round(neg * 100)}% tygodni.</span></span><b class="${now < 0 ? 'er' : 'ok'}">${sgn(now, 0, ' pp')}</b></div>`;
}

/** Reżim dezinflacji przy TIPS (sugestia #230): dobra (podażowa) czy zła (popytowa). */
function disinflationHtml(): string {
  const d = disinflationRegime((id) => getData().macro?.[id]?.pts);
  if (!d) return '';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Reżim inflacji (przy realnej 10Y)<br><span class="sm">CPI r/r ${fx(d.cpiNow, 1)}%, 6 mies. ${sgn(d.cpiCh, 1, ' pp')} · bezrobocie 6 mies. ${d.unCh == null ? '—' : sgn(d.unCh, 1, ' pp')}. ${esc(d.text)}</span></span><b class="${d.tone}">${esc(d.label.split(' (')[0])}</b></div>`;
}

let dxyTried = false;
/** DXY a 2Y i Fed (sugestia #240.1): dolar podąża za różnicą stóp; strefa 106–107 to opór z odcinka „DXY Faces Resistance”. */
function dxyHtml(el: HTMLElement): string {
  const d = dxyState(cachedEquity('DXY'));
  if (!d) {
    if (!dxyTried) { dxyTried = true; void loadEquity('DXY').then((p) => { if (p.length) el.dispatchEvent(new Event('cm-redraw')); }); }
    return '';
  }
  const z = d.zone === 'opór' ? 'w strefie oporu: stąd dolar historycznie zawracał' : d.zone === 'nad' ? 'nad oporem: dolar dalej zaciska płynność' : 'pod strefą oporu';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Indeks dolara DXY<br><span class="sm">${z} (${DXY_RESIST[0]}–${DXY_RESIST[1]}) · 3 mies. ${d.ch3m == null ? '—' : sgn(d.ch3m, 1, '%')}. Dolar zwykle idzie za 2Y: gdy 2Y spada pod stopę Fed, rynek wycenia cięcia i dolar słabnie, co luzuje płynność dla BTC. Flaga dolara jest też w Kompasie.</span></span><b class="${d.zone === 'pod' ? '' : 'wa'}">${fx(d.now, 1)}</b></div>`;
}

/** Ścieżka stóp z kontraktów SOFR, kwartał po kwartale (sugestie #248.2, #248.8, #249.2, #256.6). */
let sofrTried = false;
function sofrHtml(el: HTMLElement): string {
  if (!sofrTried) { sofrTried = true; void loadSofr().then((c) => { if (c) el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined); }
  const c = cachedSofr(), s = c ? sofrShape(c.pts) : null;
  if (!c || !s) return '';
  const lo = Math.min(...c.pts.map((p) => p.rate)), hi = Math.max(...c.pts.map((p) => p.rate)), base = lo - Math.max(0.1, (hi - lo) * 0.4);
  return `<div class="row" style="margin-top:8px;border-top:1px solid var(--d);min-height:44px"><span>Kontrakty SOFR kwartał po kwartale<br><span class="sm">kształt: ${esc(s.shape)}. ${esc(s.text)}</span></span><span class="chip">CME, opóźnione</span></div>
  <div style="display:flex;gap:4px;align-items:flex-end;height:110px;margin:4px 0">${c.pts.map((p) => `<div style="flex:1;text-align:center;font-size:10px"><b>${fx(p.rate, 2)}</b><div style="height:${Math.round(((p.rate - base) / (hi - base || 1)) * 64)}px;border-radius:3px 3px 0 0;background:${p === s.peak ? '#ef4444' : p === s.low ? '#22c55e' : '#38bdf8'}"></div><span class="sm" style="font-size:9px">${esc(p.label.replace(/ 20/, ' '))}</span></div>`).join('')}</div>
  <p class="sm">Szczyt ${fx(s.peak.rate, 2)}% (${esc(s.peak.label)}), dołek ${fx(s.low.rate, 2)}% (${esc(s.low.label)}). ${s.inverted.length ? `Odwrócone kwartały: ${s.inverted.map(([a, b]) => `${esc(a)} → ${esc(b)}`).join(', ')}.` : 'Żaden kwartał nie jest odwrócony.'} Stopa = 100 minus cena kontraktu na 3-miesięczny SOFR. Gdy dalsze kontrakty płacą mniej niż bliższe, rynek obstawia cięcia. Dane z ${dateUtc(c.at)}.</p>`;
}

/** Bon 3M a stablecoiny (sugestie #263.3, #263.5): ile rynek dopłaca za ryzyko emitenta i protokołu. */
let stableTried = false;
function stableHtml(M: Record<string, { pts: Point[] } | undefined>, el: HTMLElement): string {
  if (!stableTried) { stableTried = true; void loadStableYield().then((y) => { if (y.USDC?.length || y.USDT?.length) el.dispatchEvent(new Event('cm-redraw')); }); }
  const y = cachedStableYield(), b = last(M.DGS3MO?.pts), c = last(y.USDC), t = last(y.USDT);
  if (b == null || c == null) return '';
  const p = c - b;
  const txt = p < 0 ? 'Bon płaci więcej i nie ma ryzyka emitenta ani kodu: trzymanie stablecoinów dla odsetek się dziś nie opłaca.' : p < 1 ? 'Premia jest mała jak na ryzyko emitenta, giełdy i kodu.' : 'Premia jest wyraźna: rynek chce pożyczać dolary pod krypto, a to zwykle znak rosnącego apetytu na dźwignię.';
  return `<button ${navAttr({ page: 'analiza', feat: 'kalkulator' })} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:48px;padding:0"><span>Bon 3M a stablecoiny<br><span class="sm">bon ${fx(b, 2)}% · USDC ${fx(c, 2)}% · USDT ${t == null ? '—' : fx(t, 2) + '%'} (Aave, średnia 7 dni). ${txt}</span></span><b class="${p < 0 ? 'er' : p < 1 ? 'wa' : 'ok'}" style="white-space:nowrap">${sgn(p, 2, ' pp')} ›</b></button>`;
}

/** Presja długu AI na rentowności (sugestie #262.1–#262.3): indeks z FRED, CapEx i dług Big Tech, prognoza podaży obligacji. */
let techTried = false;
let aiOpen = false;
function aiDebtHtml(M: Record<string, { pts: Point[] } | undefined>, el: HTMLElement): string {
  if (!techTried) { techTried = true; void loadBigTech().then((d) => { if (d) el.dispatchEvent(new Event('cm-redraw')); }); }
  const x = aiDebtIndex(M.Y033RC1Q027SBEA?.pts ?? [], M.NCBCBLQ027S?.pts ?? [], M.GDP?.pts ?? []);
  if (!x) return '';
  const now = x.idx[x.idx.length - 1][1], tp = M.THREEFYTP10?.pts, ch = tp?.length ? changeOver(tp, 91) : null;
  const txt = now < 60 ? 'Podaż długu nie jest dziś wyjątkowa.' : ch == null ? 'Dużo nowego długu szuka kupców.' : ch > 0.1 ? 'Dużo nowego długu i rosnąca premia terminowa: podaż prawdopodobnie podbija 10Y, co ciąży BTC.' : 'Dużo nowego długu, ale premia terminowa nie rośnie: rynek na razie go wchłania.';
  const t = cachedBigTech()?.rows ?? [], mx = Math.max(1, ...t.map((r) => Math.max(r.capex, r.debt)));
  const bars = t.length ? `<div class="sm" style="margin-top:6px">Amazon, Microsoft, Alphabet, Meta i Oracle razem, mld USD: <b style="color:#38bdf8">CapEx</b> i <b style="color:#fb7185">nowy dług</b></div>${t.map((r) => `<div class="row" style="min-height:36px;gap:8px"><span class="sm" style="width:64px">${r.y === 'ttm' ? '12 mies.' : esc(r.y)}</span><span style="flex:1"><span style="display:block;height:7px;border-radius:3px;background:#38bdf8;width:${(r.capex / mx) * 100}%"></span><span style="display:block;height:7px;margin-top:3px;border-radius:3px;background:#fb7185;width:${(r.debt / mx) * 100}%"></span></span><b style="font-size:13px">${fx(r.capex, 0)} / ${fx(r.debt, 0)}</b></div>`).join('')}<p class="sm">Lata obrotowe spółek, ze sprawozdań (Yahoo Finance). Nowy dług to kwota brutto, bez odejmowania spłat.</p>` : '';
  return `<details data-r-ai${aiOpen ? ' open' : ''} style="border-top:1px solid var(--d)"><summary class="row" style="min-height:48px;cursor:pointer"><span>Presja długu AI na 10Y<br><span class="sm">${txt}</span></span><b class="${now >= 80 ? 'er' : now >= 60 ? 'wa' : ''}" style="white-space:nowrap">${fx(now, 0)}/100</b></summary>
  <p class="sm">Średnia z dwóch percentyli liczonych tylko z przeszłości: inwestycje w sprzęt IT (${fx(x.itShare, 2)}% PKB) i nowe obligacje firm netto (${fx(x.bondShare, 2)}% PKB, średnia 4 kwartałów). Obligacje obejmują wszystkie firmy niefinansowe, bo darmowej serii samego długu AI nie ma. Stan na kwartał od ${dateUtc(x.at)}.</p>${bars}
  <p class="sm">Prognoza JPMorgan z 13.11.2026: w 2027 r. rekordowe ok. 2,1 bln USD nowych obligacji firm o dobrym ratingu, w tym ok. 450 mld USD na AI. To prognoza banku, wpisana na stałe.</p></details>`;
}

function fomcTighteningRow(M: Record<string, { pts: Point[] } | undefined>, closes: Point[]): string {
  const fed = M.DFEDTARU?.pts;
  if (!fed?.length || !closes.length) return '';
  const paths = postFomcPaths(fed, closes);
  const polPaths = paths.filter((p) => p.cycleType === 'midterm' || p.cycleType === 'election');
  const target = polPaths.length ? polPaths : paths;
  const s = summarizePaths(target);
  if (!s.count || s.medianRet90 == null) return '';
  const win = s.winRate90 != null ? ` · zysk po 90 d: ${Math.round(s.winRate90)}%` : '';
  const txt = s.medianRet90 < 0
    ? 'w latach wyborczych i midterm zacieśnienie Fed zwykle ciążyło BTC w horyzoncie 90 dni'
    : 'w latach wyborczych i midterm BTC radził sobie stabilnie po decyzjach Fed';
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Ścieżka po zacieśnieniu Fed (90 d)<br><span class="sm">mediana w latach wyborczych i midterm (${target.length} podwyżek): 30 d ${s.medianRet30 == null ? '—' : sgn(s.medianRet30, 1, '%')} · 90 d ${sgn(s.medianRet90, 1, '%')}${win}. ${txt}.</span></span><b class="${s.medianRet90 < 0 ? 'er' : 'ok'}">${sgn(s.medianRet90, 1, '%')}</b></div>`;
}

export function mountRates(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Stopy procentowe</h2><span class="chip">FRED</span></div><div data-r-tiles></div>
  <details><summary class="row" style="min-height:44px;cursor:pointer"><span>Czego rynek oczekuje od Fed<br><span class="sm" data-r-exs>3, 6, 12 i 24 mies.</span></span><span class="chip">bony</span></summary><div data-r-exp></div>
  <p class="sm">Rentowność bonu na 3, 6, 12 i 24 miesiące to mniej więcej średnia stopa, jakiej rynek oczekuje do tego terminu. Porównuję ją z dzisiejszą efektywną stopą Fed (EFFR). Zakładam, że stopa zmienia się równomiernie, więc stopa na końcu terminu ≈ EFFR + 2 × różnica. Liczba ruchów to ta zmiana w krokach po 0,25 pp (minus = obniżki). To przybliżenie z darmowych danych FRED, nie CME FedWatch (ono jest płatne), i nie uwzględnia premii terminowej.</p></details>
  <details><summary class="sm">Jak czytać</summary><p class="sm">Rentowność 2-letnich obligacji to dobre przybliżenie, gdzie rynek widzi stopę Fed za rok. Gdy 2Y jest wyraźnie nad stopą Fed, rynek wycenia podwyżki. Fed historycznie podąża za 2Y. Wysoka i rosnąca 10Y dyskontuje przyszłe zyski wszystkich aktywów, co zwykle szkodzi BTC i akcjom wzrostowym. Szczyt jastrzębiego tonu Fed często zbiegał się z dołkiem BTC.</p></details></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2 data-r-ch1-title>Fed, 2Y i 10Y</h2><span class="chip">pinch-zoom</span></div><div class="pills" style="padding:6px 12px 0" data-r-mode></div><div class="pills" style="padding:4px 12px 0" data-r-extra></div><div class="pills" style="padding:4px 12px 0;display:none" data-r-fomc-filter></div><div data-r-ch1 style="padding:0 4px"></div><div class="sm" data-r-ro1 style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px" data-r-desc>Dodatkowe serie: <b>2Y − Fed</b>: ujemne = rynek wycenia obniżki; zwrot w dół po szczycie 2Y wyprzedzał pierwsze cięcie. <b>realna 10Y</b> (rentowność obligacji chronionych przed inflacją, TIPS) to prawdziwy koszt pieniądza: złoto i BTC zwykle rosną, gdy spada. <b>Premia terminowa</b> (model Kim–Wright, Fed) to dopłata za ryzyko trzymania długu przez 10 lat: rośnie, gdy rynek boi się deficytów i inflacji. <b>Inflacja oczekiwana</b> = 10Y − realna 10Y. <b>USDC w Aave</b> to stawka za pożyczanie dolarów pod krypto: gdy rośnie wysoko nad bon 3M, rynek bierze dźwignię. <b>Presja długu AI</b> (lewa oś, 0–100) pokazuje, ile nowego długu i inwestycji w sprzęt musi wchłonąć rynek.</p></div>
  <div class="card"><div class="row"><h2>Stres kredytowy</h2><span class="chip">spready</span></div><div data-r-cr></div>
  <p class="sm">Różnica oprocentowania obligacji śmieciowych i rządowych. Rosnący spread = rynek boi się bankructw, ryzyko ucieka. Najpierw zwykle rośnie CCC (najsłabsze firmy).</p></div>
  <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Spready HY i CCC</h2><span class="chip">pinch-zoom</span></div><div data-r-ch2 style="padding:0 4px"></div><div class="sm" data-r-ro2 style="padding:4px 12px"></div></div>`;
  const view: [number, number] = [Date.now() - 5 * 365 * DAY, Date.now() + 20 * DAY];
  let chartMode: 'rates' | 'fomc' = 'rates';
  let prevChartMode: 'rates' | 'fomc' = 'rates';
  let fomcFilter: 'election_midterm' | 'all' | 'midterm' | 'election' = 'election_midterm';
  const c1 = new MultiChart(el.querySelector<HTMLElement>('[data-r-ch1]')!, [], { height: 220, xMode: 'time', fixedL: [0, 100], fmtL: (v) => fx(v, 0), fmtR: (v) => fx(v, 1) + '%', readout: el.querySelector<HTMLElement>('[data-r-ro1]'), view });
  const c2 = new MultiChart(el.querySelector<HTMLElement>('[data-r-ch2]')!, [], { height: 200, xMode: 'time', fmtR: (v) => fx(v, 1), readout: el.querySelector<HTMLElement>('[data-r-ro2]'), view });
  const tile = (name: string, v: number | null, ch: number | null, suf: string, d = 2, sp?: Array<[number, number]>): string =>
    `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>${esc(name)}</span><span style="text-align:right;white-space:nowrap">${spark(sp)}<span style="display:inline-block;vertical-align:middle"><b>${v == null ? '—' : fx(v, d) + suf}</b><br><span class="sm">3 mies.: ${ch == null ? '—' : sgn(ch, 2, ' pp')}</span></span></span></div>`;
  if (!goldTried) {
    goldTried = true;
    loadPair('XAU/USD', '1d').then((r) => { gold = r.rows.map((k) => [k[0], k[4]] as Point); el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined);
  }
  const draw = (): void => {
    const M = getData().macro ?? {};
    const fed = M.DFEDTARU?.pts;
    const y2 = M.DGS2?.pts;
    const y10 = M.DGS10?.pts;
    const y1 = M.DGS1?.pts;
    const hy = M.BAMLH0A0HYM2?.pts;
    const ccc = M.BAMLH0A3HYC?.pts;
    const gap = last(y2) != null && last(fed) != null ? (last(y2) as number) - (last(fed) as number) : null;
    el.querySelector<HTMLElement>('[data-r-tiles]')!.innerHTML = last(fed) == null && last(y2) == null && last(y10) == null ? fredWait('stopa Fed, rentowności') :
      tile('Stopa Fed (górna granica)', last(fed), fed ? changeOver(fed, 91) : null, '%', 2, fed) +
      tile('Rentowność 2Y', last(y2), y2 ? changeOver(y2, 91) : null, '%', 2, y2) +
      tile('Rentowność 10Y', last(y10), y10 ? changeOver(y10, 91) : null, '%', 2, y10) +
      tile('Realna 10Y (TIPS)', last(M.DFII10?.pts), M.DFII10?.pts ? changeOver(M.DFII10.pts, 91) : null, '%', 2, M.DFII10?.pts) +
      tile('Premia terminowa 10Y', last(M.THREEFYTP10?.pts), M.THREEFYTP10?.pts ? changeOver(M.THREEFYTP10.pts, 91) : null, ' pp', 2, M.THREEFYTP10?.pts) +
      `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>2Y minus Fed<br><span class="sm">${gapText(gap)}</span></span><b>${gap == null ? '—' : sgn(gap, 2, ' pp')}</b></div>` + peakHtml(M) + fomcTighteningRow(M, getData().closes) + dxyHtml(el) + neutralHtml(M) + riskFreeHtml(M, getData().closes) + opportunityHtml(M, getData().closes) + stableHtml(M, el) + aiDebtHtml(M, el) + disinflationHtml() + btcLine(M) +
      `<p class="sm" style="margin-top:6px">Wynik płynności liczbowo (0–1, Liquidity Risk Score): <a href="#" ${navAttr({ page: 'analiza', feat: 'compass' })}>Kompas → Ryzyko płynności</a>. Wpływ zwrotów Fed na BTC: <a href="#" ${navAttr({ page: 'analiza', feat: 'cycles' })}>Porównywarka → Od cyklu Fed</a>.</p>`;
    el.querySelector('[data-r-ai]')?.addEventListener('toggle', (e) => { aiOpen = (e.currentTarget as HTMLDetailsElement).open; });
    const effr = last(M.DFF?.pts) ?? (last(fed) != null && last(M.DFEDTARL?.pts) != null ? ((last(fed) as number) + (last(M.DFEDTARL?.pts) as number)) / 2 : null);
    const ex = effr == null ? [] : rateExpectations(effr, [
      { label: '3 mies.', months: 3, v: last(M.DGS3MO?.pts) },
      { label: '6 mies.', months: 6, v: last(M.DGS6MO?.pts) },
      { label: '12 mies.', months: 12, v: last(y1) },
      { label: '24 mies.', months: 24, v: last(y2) },
    ]);
    const mv = (n: number): string => (Math.abs(n) < 0.5 ? 'bez zmian' : `${n < 0 ? 'obniżki' : 'podwyżki'}: ok. ${fx(Math.abs(n), Math.abs(n) % 1 ? 1 : 0)}`);
    const y12 = ex.find((e) => e.months === 12);
    el.querySelector<HTMLElement>('[data-r-exs]')!.textContent = y12 ? `za rok: ${mv(y12.moves)} (≈ ${fx(effr! + 2 * y12.diff, 2)}%)` : '3, 6, 12 i 24 mies.';
    el.querySelector<HTMLElement>('[data-r-exp]')!.innerHTML = effr == null || !ex.length ? '<p class="sm">Czekam na dane FRED.</p>' :
      `<div class="row sm" style="min-height:32px"><span>EFFR dziś: <b>${fx(effr, 2)}%</b></span></div>` +
      ex.map((e) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Za ${esc(e.label)}<br><span class="sm">bon ${fx(e.yield, 2)}% · ${sgn(e.diff, 2, ' pp')} vs EFFR</span></span><span style="text-align:right"><b>≈ ${fx(effr + 2 * e.diff, 2)}%</b><br><span class="sm">${mv(e.moves)}</span></span></div>`).join('') + sofrHtml(el);
    el.querySelector<HTMLElement>('[data-r-cr]')!.innerHTML =
      tile('Spread HY', last(hy), hy ? changeOver(hy, 91) : null, ' pp', 2, hy) + tile('Spread CCC i niżej', last(ccc), ccc ? changeOver(ccc, 91) : null, ' pp', 2, ccc) + creditCycleHtml(hy, ccc);
    const modeBtns = [
      { id: 'rates', label: 'Krzywa stóp' },
      { id: 'fomc', label: 'Ścieżka po zacieśnieniu (90 d)' },
    ];
    el.querySelector<HTMLElement>('[data-r-mode]')!.innerHTML = modeBtns
      .map((b) => `<button data-rm="${b.id}" class="${chartMode === b.id ? 'on' : ''}">${b.label}</button>`)
      .join('');
    el.querySelectorAll<HTMLElement>('[data-rm]').forEach((b) => {
      b.onclick = () => {
        const next = b.dataset.rm as 'rates' | 'fomc';
        if (next !== chartMode) {
          chartMode = next;
          draw();
        }
      };
    });

    if (chartMode === 'rates') {
      el.querySelector<HTMLElement>('[data-r-ch1-title]')!.textContent = 'Fed, 2Y i 10Y';
      el.querySelector<HTMLElement>('[data-r-extra]')!.style.display = '';
      el.querySelector<HTMLElement>('[data-r-fomc-filter]')!.style.display = 'none';
      el.querySelector<HTMLElement>('[data-r-desc]')!.innerHTML =
        'Dodatkowe serie: <b>2Y − Fed</b>: ujemne = rynek wycenia obniżki; zwrot w dół po szczycie 2Y wyprzedzał pierwsze cięcie. <b>realna 10Y</b> (rentowność obligacji chronionych przed inflacją, TIPS) to prawdziwy koszt pieniądza: złoto i BTC zwykle rosną, gdy spada. <b>Premia terminowa</b> (model Kim–Wright, Fed) to dopłata za ryzyko trzymania długu przez 10 lat: rośnie, gdy rynek boi się deficytów i inflacji. <b>Inflacja oczekiwana</b> = 10Y − realna 10Y. <b>USDC w Aave</b> to stawka za pożyczanie dolarów pod krypto: gdy rośnie wysoko nad bon 3M, rynek bierze dźwignię. <b>Presja długu AI</b> (lewa oś, 0–100) pokazuje, ile nowego długu i inwestycji w sprzęt musi wchłonąć rynek.';
      if (prevChartMode !== 'rates') {
        c1.setOptions({
          xMode: 'time',
          fixedL: [0, 100],
          fmtL: (v) => fx(v, 0),
          fmtR: (v) => fx(v, 1) + '%',
          hlinesR: [],
          xLabel: undefined,
          xReadout: undefined,
          view,
        });
        prevChartMode = 'rates';
        c1.setView(view[0], view[1]);
      }
      const l1: LineSeries[] = [
        { name: 'Fed', color: '#f2f5fa', pts: fed ?? [], axis: 'R', width: 2, fmt: (v) => fx(v, 2) + '%' },
        { name: '2Y', color: '#f59e0b', pts: y2 ?? [], axis: 'R', fmt: (v) => fx(v, 2) + '%' },
        { name: '10Y', color: '#38bdf8', pts: y10 ?? [], axis: 'R', fmt: (v) => fx(v, 2) + '%' },
        ...EXTRA.filter(([k]) => extra.has(k)).map(([k, n, c]): LineSeries => ({ name: n, color: c, pts: extraPts(k, M), axis: k === 'ai' ? 'L' : 'R', dash: [4, 3], fmt: (v) => k === 'ai' ? fx(v, 0) + '/100' : fx(v, 2) + (k === 'tp' || k === 'gap' ? ' pp' : '%') })),
      ];
      el.querySelector<HTMLElement>('[data-r-extra]')!.innerHTML = EXTRA.map(([k, n]) => `<button data-rx="${k}" class="${extra.has(k) ? 'on' : ''}">${n}</button>`).join('');
      el.querySelectorAll<HTMLElement>('[data-rx]').forEach((b) => (b.onclick = () => { const k = b.dataset.rx!; if (extra.has(k)) extra.delete(k); else extra.add(k); draw(); }));
      c1.setSeries(l1.filter((l) => l.pts.length));
    } else {
      el.querySelector<HTMLElement>('[data-r-ch1-title]')!.textContent = 'Ścieżka po zacieśnieniu Fed (90 dni)';
      el.querySelector<HTMLElement>('[data-r-extra]')!.style.display = 'none';
      el.querySelector<HTMLElement>('[data-r-fomc-filter]')!.style.display = '';
      const fomcFilters: Array<{ id: typeof fomcFilter; label: string }> = [
        { id: 'election_midterm', label: 'Midterm i wybory' },
        { id: 'all', label: 'Wszystkie podwyżki' },
        { id: 'midterm', label: 'Tylko midterm' },
        { id: 'election', label: 'Lata wyborcze' },
      ];
      el.querySelector<HTMLElement>('[data-r-fomc-filter]')!.innerHTML = fomcFilters
        .map((f) => `<button data-rf="${f.id}" class="${fomcFilter === f.id ? 'on' : ''}">${f.label}</button>`)
        .join('');
      el.querySelectorAll<HTMLElement>('[data-rf]').forEach((b) => {
        b.onclick = () => {
          const next = b.dataset.rf as typeof fomcFilter;
          if (next !== fomcFilter) {
            fomcFilter = next;
            draw();
          }
        };
      });

      if (prevChartMode !== 'fomc') {
        c1.setOptions({
          xMode: 'number',
          fixedL: undefined,
          fmtL: undefined,
          fmtR: (v) => sgn(v, 1, '%'),
          hlinesR: [{ y: 0, color: 'rgba(148,163,184,.6)' }],
          xLabel: (x) => '+' + Math.round(x) + ' d',
          xReadout: (x) => `Dzień +${Math.round(x)}`,
          view: [0, 90],
        });
        prevChartMode = 'fomc';
        c1.setView(0, 90);
      }

      const allPaths = postFomcPaths(fed ?? [], getData().closes);
      const activePaths = fomcFilter === 'all'
        ? allPaths
        : fomcFilter === 'midterm'
          ? allPaths.filter((p) => p.cycleType === 'midterm')
          : fomcFilter === 'election'
            ? allPaths.filter((p) => p.cycleType === 'election')
            : allPaths.filter((p) => p.cycleType === 'midterm' || p.cycleType === 'election');

      const sum = summarizePaths(activePaths);
      const winTxt = sum.winRate90 != null ? ` · zysk po 90 d: <b>${Math.round(sum.winRate90)}%</b>` : '';
      el.querySelector<HTMLElement>('[data-r-desc]')!.innerHTML = activePaths.length
        ? `Ścieżka BTC przez 90 dni od podwyżki stóp Fed (DFEDTARU). Liczba decyzji: <b>${activePaths.length}</b>. Mediana: 30 d <b>${sum.medianRet30 == null ? '—' : sgn(sum.medianRet30, 1, '%')}</b> · 60 d <b>${sum.medianRet60 == null ? '—' : sgn(sum.medianRet60, 1, '%')}</b> · 90 d <b>${sum.medianRet90 == null ? '—' : sgn(sum.medianRet90, 1, '%')}</b>${winTxt}. <b style="color:#facc15">— Mediana</b>, poszczególne podwyżki (<span style="color:#38bdf8">błękit</span> = midterm, <span style="color:#c084fc">fiolet</span> = wybory, <span style="color:#64748b">szary</span> = inne).`
        : 'Brak danych podwyżek stóp Fed w wybranym filtrze.';

      const pathSeries: LineSeries[] = activePaths.map((p) => {
        const d = new Date(p.t);
        const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        const col = p.cycleType === 'midterm' ? '#38bdf8' : p.cycleType === 'election' ? '#c084fc' : '#64748b';
        return {
          name: `${ym} (+${Math.round(p.diff * 100)} pb)`,
          color: col,
          pts: p.pts,
          axis: 'R',
          width: 1.2,
          fmt: (v) => sgn(v, 1, '%'),
        };
      });
      const medPts = medianTrajectory(activePaths, 90);
      const medSeries: LineSeries = {
        name: 'Mediana',
        color: '#facc15',
        pts: medPts,
        axis: 'R',
        width: 2.8,
        fmt: (v) => sgn(v, 1, '%'),
      };
      c1.setSeries([...pathSeries, ...(medPts.length ? [medSeries] : [])]);
    }
    const l2: LineSeries[] = [
      { name: 'HY', color: '#a78bfa', pts: hy ?? [], axis: 'R', fmt: (v) => fx(v, 2) },
      { name: 'CCC', color: '#ef4444', pts: ccc ?? [], axis: 'R', fmt: (v) => fx(v, 2) },
    ];
    c2.setSeries(l2.filter((l) => l.pts.length));
  };
  live(el, draw);
}
