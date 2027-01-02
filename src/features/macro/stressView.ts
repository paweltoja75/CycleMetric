import { getData } from '../../core/store';
import { lateCycle, stressRows } from '../../math/macroStress';
import { stressHeat, viscosity } from '../../math/signals2212';
import { refiPressure, reservesGdp, reservesZone } from '../../math/signals2412';
import { icor, sincePeak } from '../../math/signals2612';
import { creditStrain, loanBreadth } from '../../math/signals0201';
import { cachedEquity, loadEquity } from '../../core/equityData';
import type { Point } from '../../math/stats';
import { dateStr, dateUtc, esc, fredWait, fx, live, sgn, spark } from '../ui';
import { riskColor } from '../risk/riskChartView';

let lateOpen = false;
let heatOpen = false;
let viscOpen = false;
let refiOpen = false;
let asiaOpen = false;
let loanOpen = false;
let privOpen = false;
let privTried = false;

/** Mapa cieplna: te same oceny na koniec każdego z 12 miesięcy (sugestia #258.2). */
function heatHtml(get: (id: string) => Point[] | undefined): string {
  const h = stressHeat(get);
  if (!h.rows.length) return '';
  return `<details data-st-h style="border-top:1px solid var(--d);padding:6px 0"${heatOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Mapa cieplna 12 miesięcy<br><span class="sm">gdzie napięcie narasta, a gdzie schodzi</span></span><span class="chip">0–1</span></summary>
    <div style="display:grid;grid-template-columns:minmax(96px,1.6fr) repeat(${h.ends.length},1fr);gap:2px;font-size:10px;align-items:center"><span></span>${h.ends.map((e) => `<span class="sm" style="text-align:center;font-size:10px">${new Date(e).getUTCMonth() + 1}</span>`).join('')}
    ${h.rows.map((r) => `<span class="sm" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}</span>${r.cells.map((c, i) => `<span title="${new Date(h.ends[i]).toISOString().slice(0, 7)}: ${c == null ? '—' : fx(c, 2)}" style="height:20px;border-radius:3px;background:${c == null ? 'var(--d)' : riskColor(c)}"></span>`).join('')}`).join('')}</div>
    <p class="sm">Kolumny to miesiące (ostatnia: dziś), kolor to ocena z listy poniżej: niebieski i zielony to spokój, czerwony napięcie. Kilka wierszy czerwieniejących naraz znaczy więcej niż jeden mocny kolor. Liczę z danych, które były znane do końca danego miesiąca; późniejszych korekt nie widać.</p></details>`;
}

/** Lepkość rynku pieniężnego (sugestia #258.4). */
function viscHtml(get: (id: string) => Point[] | undefined): string {
  const v = viscosity(get);
  if (!v) return '';
  const txt = v.score > 0.75 ? 'gotówka płynie ciężko, banki dopłacają za finansowanie' : v.score > 0.5 ? 'trochę ciaśniej niż zwykle' : 'gotówka płynie swobodnie';
  return `<details data-st-vi style="border-top:1px solid var(--d);padding:6px 0"${viscOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Lepkość rynku pieniężnego<br><span class="sm">${txt}</span></span><b style="color:${riskColor(v.score)}">${fx(v.score, 2)}</b></summary>
    ${v.parts.map((p) => `<div class="row sm" style="min-height:34px"><span>${esc(p.name)}</span><span>${sgn(p.value, 0, ' pb')} · <b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></span></div>`).join('')}
    <p class="sm">Własny, jawny odpowiednik indeksu „viscosity” z Eurodollar University (ich wzór nie jest publiczny). Każdy składnik to średnia z 5 sesji na tle ostatnich 3 lat, 1 = najciaśniej. Skoki na koniec miesiąca i kwartału są normalne. pb = setna część punktu procentowego.</p></details>`;
}

/** Rezerwy banków do PKB z progami 10% i 8% (sugestie #268.1, #268.4, #268.7). */
function reservesHtml(get: (id: string) => Point[] | undefined): string {
  const s = reservesGdp(get('TOTRESNS') ?? [], get('GDP') ?? []), l = s[s.length - 1];
  if (!l) return '';
  return `<div class="row" style="min-height:52px;gap:8px;border-top:1px solid var(--d)"><span style="flex:1">Rezerwy banków do PKB<br><span class="sm">${reservesZone(l[1])} · ${dateUtc(l[0])}<br>Im bliżej 8%, tym bliżej końca zacieśniania i powrotu Fed do dodruku.</span></span><span style="text-align:right;white-space:nowrap">${spark(s)}<b>${fx(l[1], 1)}%</b></span></div>`;
}

/** Presja refinansowania długu firm (sugestie #164, #217, #228). */
function refiHtml(get: (id: string) => Point[] | undefined): string {
  const r = refiPressure(get);
  if (!r) return '';
  const txt = r.score > 0.66 ? 'dużo długu do odnowienia przy małym zapasie zysków' : r.score > 0.4 ? 'umiarkowana' : 'firmy mają zapas';
  return `<details data-st-re style="border-top:1px solid var(--d);padding:6px 0"${refiOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Presja refinansowania długu firm<br><span class="sm">${txt}</span></span><b style="color:${riskColor(r.score)}">${fx(r.score, 2)}</b></summary>
    ${r.parts.map((p) => `<div class="row sm" style="min-height:34px"><span>${esc(p.name)} · ${dateUtc(p.at)}</span><span>${fx(p.value, p.unit === '×' ? 1 : 2)}${p.unit} · <b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></span></div>`).join('')}
    <p class="sm">Ocena 0–1 na tle danych od 1990 r. Pokrycie odsetek pokazuje, ile razy zysk firm USA przewyższa odsetki; dla pojedynczej firmy „zombie” byłoby poniżej 1. Dane o długu prywatnym (KBRA, Moody’s) i osobno o spółkach technologicznych są płatne, więc to średnia z całej gospodarki USA (Fed i BEA przez FRED, raz na kwartał).</p></details>`;
}

/** Ankieta Fed wśród banków: w ilu sektorach naraz zaostrzają kredyt (sugestia #326.3). */
function loanHtml(get: (id: string) => Point[] | undefined): string {
  const b = loanBreadth(get);
  if (!b || b.rows.length < 3) return '';
  const n = b.rows.length, txt = b.tight === 0 ? 'żaden sektor nie jest wyraźnie zaostrzany' : b.tight === n ? 'zaostrzają wszędzie naraz, to już szeroki problem' : b.tight > n / 2 ? 'zaostrzają w większości sektorów' : 'zaostrzają tylko w części sektorów';
  return `<details data-st-lo style="border-top:1px solid var(--d);padding:6px 0"${loanOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Banki zaostrzają kredyt: w ilu sektorach<br><span class="sm">${txt}</span></span><b class="${b.tight > n / 2 ? 'er' : b.tight ? 'wa' : 'ok'}">${b.tight} z ${n}</b></summary>
    ${b.rows.map((r) => `<div class="row sm" style="min-height:34px"><span>${esc(r.name)} · ${dateUtc(r.at)}</span><span>${r.prev == null ? '' : `poprzednio ${sgn(r.prev, 0, '%')} · `}<b class="${r.now >= 20 ? 'er' : r.now >= 5 ? 'wa' : ''}">${sgn(r.now, 0, '%')}</b></span></div>`).join('')}
    <p class="sm">Procent banków, które zaostrzają warunki, minus tych, które je łagodzą (ankieta Fed, raz na kwartał). Liczę sektor, gdy przewaga wynosi co najmniej 5 punktów. Kłopot jednego sektora zwykle mija; zaostrzanie wszędzie naraz poprzedzało recesje.</p></details>`;
}

/** Kredyt prywatny i banki na giełdzie (sugestie #340, #326.1). Wycena BDC do majątku (NAV) nie ma darmowego źródła, więc patrzymy na kurs. */
const PRIV = [['FLBL', 'SHV', 'Pożyczki lewarowane do bonów'], ['BIZD', 'SPY', 'Spółki BDC do S&P 500'], ['BKX', 'SPY', 'Banki USA do S&P 500']] as const;
function privHtml(): string {
  const c = creditStrain(PRIV.map(([a, b, name]) => ({ id: a, name, a: cachedEquity(a), b: cachedEquity(b) })));
  if (!c) return '';
  const w = Math.min(...c.parts.map((p) => p.z)), txt = w <= -3 ? 'skrajna słabość, tak wygląda początek kłopotów' : w <= -2 ? 'wyraźna słabość przynajmniej w jednym miejscu' : w <= -1 ? 'lekko słabiej niż zwykle' : 'bez oznak kłopotów';
  return `<details data-st-pr style="border-top:1px solid var(--d);padding:6px 0"${privOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Kredyt prywatny i banki<br><span class="sm">${txt}</span></span><b style="color:${riskColor(c.score)}">${fx(c.score, 2)}</b></summary>
    ${c.parts.map((p) => `<div class="row sm" style="min-height:40px"><span>${esc(p.name)}<br>${p.ch3m == null ? '' : `3 mies.: ${sgn(p.ch3m, 1, '%')}`}</span><span style="white-space:nowrap">${spark(p.ratio.slice(-250))}<b style="color:${riskColor(p.score)}">${sgn(p.z, 1, 'σ')}</b></span></div>`).join('')}
    <p class="sm">σ mówi, jak daleko proporcja odeszła od swojej średniej z 250 sesji: −1σ to lekka słabość, −2σ ostrzeżenie, −3σ zdarza się rzadko. Ocena 0–1: 0 przy średniej, 1 przy −3σ. Kredyt prywatny nie ma dziennych cen, więc zastępują go fundusze giełdowe FLBL (pożyczki firm zadłużonych) i BIZD (spółki, które takich pożyczek udzielają). Kursy bez dywidend, dlatego oba z czasem lekko opadają.</p></details>`;
}

/** Nieruchomości Chin na tle Japonii po 1991 r. i wydajność inwestycji (sugestie #306.3, #306.4, #306.7). */
const EM: Array<[string, string, string]> = [['Chiny', 'CSHICPCNA156NRUG', 'RGDPNACNA666NRUG'], ['Indie', 'CSHICPINA156NRUG', 'RGDPNAINA666NRUG'], ['Brazylia', 'CSHICPBRA156NRUG', 'RGDPNABRA666NRUG']];
function asiaHtml(get: (id: string) => Point[] | undefined): string {
  const cn = sincePeak(get('QCNR628BIS') ?? []), jp = sincePeak(get('QJPR628BIS') ?? []);
  if (!cn || !jp) return '';
  const jpNow = jp.at(cn.years), d = jpNow == null ? null : cn.now - jpNow, y = (t: number): number => new Date(t).getUTCFullYear();
  const txt = cn.years < 0.5 ? 'ceny w Chinach są przy szczycie' : d == null ? `ceny w Chinach ${sgn(cn.now, 0, '%')} od szczytu` : d < -3 ? 'Chiny spadają szybciej niż Japonia po 1991 r.' : d > 3 ? 'Chiny spadają wolniej niż Japonia po 1991 r.' : 'Chiny idą śladem Japonii po 1991 r.';
  const cell = (v: number | null): string => `<td style="text-align:right">${v == null ? '—' : sgn(v, 0, '%')}</td>`;
  const steps = [1, 3, 5, 10, 15].map((n) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 0">${n} ${n === 1 ? 'rok' : n < 5 ? 'lata' : 'lat'}</td>${cell(cn.at(n))}${cell(jp.at(n))}</tr>`).join('');
  const cr = (id: string): string => { const p = get(id), l = p?.[p.length - 1]; return l ? `${fx(l[1], 0)}% PKB` : '—'; };
  const em = EM.flatMap(([n, s, g]) => { const r = icor(get(s) ?? [], get(g) ?? []); return r ? [`<div class="row sm" style="min-height:34px"><span>${n} (do ${r.year})</span><span>inwestycje ${fx(r.share, 0)}% PKB · wzrost ${fx(r.growth, 1)}% · <b>${r.icor == null ? '—' : fx(r.icor, 1)}</b></span></div>`] : []; }).join('');
  return `<details data-st-as style="border-top:1px solid var(--d);padding:6px 0"${asiaOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Nieruchomości Chin na tle Japonii<br><span class="sm">${txt}</span></span><b class="${cn.now < -10 ? 'er' : cn.now < -3 ? 'wa' : ''}">${sgn(cn.now, 0, '%')}</b></summary>
    <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Od szczytu</th><th style="text-align:right">Chiny (${y(cn.peakT)})</th><th style="text-align:right">Japonia (${y(jp.peakT)})</th></tr>${steps}</table>
    <div class="row sm" style="min-height:34px;border-top:1px solid var(--d)"><span>Kredyt firm i gospodarstw</span><span>Chiny ${cr('QCNPAM770A')} · Japonia ${cr('QJPPAM770A')}</span></div>
    <p class="sm">Ceny mieszkań po odjęciu inflacji, ze średniej krajowej (BIS przez FRED, raz na kwartał). W Japonii po szczycie ceny spadały kilkanaście lat, a gospodarka stała w miejscu. Danych o pustostanach w Chinach nikt nie publikuje za darmo, więc nadwyżkę mieszkań widać tu tylko pośrednio, po cenach.</p>
    ${em ? `<div class="sm" style="border-top:1px solid var(--d);padding-top:6px"><b>Wydajność inwestycji</b>: ile punktów PKB inwestycji daje punkt wzrostu</div>${em}<p class="sm">Średnia z 5 lat; im wyższa liczba, tym mniej wzrostu z tych samych pieniędzy. To wszystkie inwestycje, publiczne i prywatne razem, bo samych publicznych nie ma w darmowym źródle. Penn World Table przez FRED, dane roczne z kilkuletnim opóźnieniem.</p>` : ''}</details>`;
}

/** Panel stresu finansowego i ryzyka recesji: serie FRED, każda z oceną 0–1 względem własnej historii. */
export function mountStress(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Stres finansowy i recesja</h2><span class="chip" data-st-v>…</span></div>
  <div style="margin:6px 0;height:10px;border-radius:5px;background:var(--d);position:relative"><div data-st-bar style="height:10px;border-radius:5px"></div></div>
  <div data-st-late></div><div data-st-x></div>
  <div data-st-list></div>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Każdy wiersz pokazuje ostatni odczyt i ocenę 0–1: jak wysoko jest dziś ta wartość na tle całej jej historii (dla krzywej i nastrojów odwrotnie, bo kłopot to niska wartość). Zielony to spokój, czerwony to napięcie. Podobny zestaw śledzi Cowen w memo makro i ITC w „Macro Recession Risk Dashboard”: najpierw pękają najsłabsze firmy (spread CCC), potem rynek pracy (Sahm, zasiłki). Dane: FRED, bez klucza.</p></details></div>`;
  const draw = (): void => {
    const D = getData();
    const { rows, total } = stressRows((id) => D.macro?.[id]?.pts);
    el.querySelector<HTMLElement>('[data-st-v]')!.textContent = total == null ? '—' : `łącznie ${fx(total, 2)}`;
    const bar = el.querySelector<HTMLElement>('[data-st-bar]')!;
    bar.style.width = `${(total ?? 0) * 100}%`;
    bar.style.background = riskColor(total ?? 0);
    const lc = lateCycle((id) => D.macro?.[id]?.pts);
    el.querySelector<HTMLElement>('[data-st-late]')!.innerHTML = lc.score == null ? '' : `<details data-st-ld style="border-top:1px solid var(--d);padding:6px 0"${lateOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span>Kruchość późnego cyklu<br><span class="sm">${esc(lc.label)} · inflacja (CPI, bazowa, energia) i rynek pracy (zasiłki, bezrobocie)</span></span><b style="color:${riskColor(lc.score)}">${fx(lc.score, 2)}</b></summary>
      ${lc.parts.map((p) => `<div class="row sm" style="min-height:34px"><span>${esc(p.name)}</span><span>${esc(p.value)} · <b style="color:${riskColor(p.score)}">${fx(p.score, 2)}</b></span></div>`).join('')}
      <p class="sm">Memo Cowena (maj 2026): gospodarka jest odporna, ale gdy inflacja znów przyspiesza, a praca słabnie, Fed musi wybrać między cenami a zatrudnieniem. Obie grupy naraz powyżej 0,5 to „pułapka Fed”. Inflacja energii pochodzi z CPI (BLS przez FRED), bo dane EIA wymagają klucza. Ten sam wynik widać w Cykle → Gdzie jesteśmy.</p></details>`;
    el.querySelector('[data-st-ld]')?.addEventListener('toggle', (e) => { lateOpen = (e.currentTarget as HTMLDetailsElement).open; });
    const get = (id: string): Point[] | undefined => D.macro?.[id]?.pts;
    const x = el.querySelector<HTMLElement>('[data-st-x]')!;
    x.innerHTML = reservesHtml(get) + loanHtml(get) + privHtml() + refiHtml(get) + asiaHtml(get) + viscHtml(get) + heatHtml(get);
    x.querySelector('[data-st-lo]')?.addEventListener('toggle', (e) => { loanOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-pr]')?.addEventListener('toggle', (e) => { privOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-re]')?.addEventListener('toggle', (e) => { refiOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-as]')?.addEventListener('toggle', (e) => { asiaOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-h]')?.addEventListener('toggle', (e) => { heatOpen = (e.currentTarget as HTMLDetailsElement).open; });
    x.querySelector('[data-st-vi]')?.addEventListener('toggle', (e) => { viscOpen = (e.currentTarget as HTMLDetailsElement).open; });
    el.querySelector<HTMLElement>('[data-st-list]')!.innerHTML = rows.every((r) => r.value == null) ? fredWait('stres, spready, recesja') : rows.map((r) => `<div style="padding:6px 0;border-top:1px solid var(--d)"><div class="row"><span>${esc(r.d.name)}</span><span><b>${r.value == null ? '—' : fx(r.value, r.d.dec) + (r.d.unit ? ' ' + r.d.unit : '')}</b></span></div>
      <div style="height:6px;background:var(--d);border-radius:3px;margin:4px 0"><div style="height:6px;width:${(r.score ?? 0) * 100}%;background:${riskColor(r.score ?? 0)};border-radius:3px"></div></div>
      <div class="sm">${esc(r.d.note)}${r.at ? ' · ' + dateStr(r.at) : ''}${r.score == null ? ' · brak danych' : ' · ocena ' + fx(r.score, 2)}</div></div>`).join('');
  };
  if (!privTried) { privTried = true; void Promise.all((['FLBL', 'SHV', 'BIZD', 'BKX', 'SPY'] as const).map((x) => loadEquity(x))).then(() => { if (el.isConnected) draw(); }).catch(() => undefined); }
  live(el, draw);
}
