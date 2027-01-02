import { getData } from '../../core/store';
import { cachedInterest, interestScore, loadInterest } from '../../core/interestData';
import { cachedStreet, CHANNELS, loadStreet, pushHistory, streetHistory, type StreetRaw } from '../../core/streetData';
import { freshViews, percentile, recentVsBase, streetMood, titleTone, type StreetMood } from '../../math/street';
import { appRank, panic } from '../../core/extraFeeds';
import { apathyGauge, volumeRank } from '../../math/signals0201';
import type { Point } from '../../math/stats';
import { crowdInputs } from './crowdSignals';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, dateUtc, esc, fx, live, sgn, usd } from '../ui';

const MOOD: Record<StreetMood, [string, string, string]> = {
  apatia: ['Apatia', 'var(--ok)', 'Ulica się nie interesuje. Historycznie tak wyglądały okolice den: mało kto ogląda, mało kto szuka.'],
  spokój: ['Spokój', 'var(--t2)', 'Zwykłe zainteresowanie, bez paniki i bez gorączki.'],
  ożywienie: ['Ożywienie', 'var(--wa)', 'Ulica wraca: więcej wyszukiwań i oglądania niż zwykle.'],
  euforia: ['Euforia', 'var(--er)', 'Tłum się nakręca: rekordowa uwaga i optymistyczne tytuły. Tak bywało blisko szczytów.'],
  strach: ['Strach', 'var(--er)', 'Przewaga negatywnych treści: tytuły o krachu, ostrzeżenia i kapitulacji. Strach tłumu często był okazją dla cierpliwych.'],
};

const fmtK = (v: number): string => (v >= 1e6 ? fx(v / 1e6, 2) + ' mln' : v >= 1e3 ? fx(v / 1e3, 0) + ' tys.' : fx(v, 0));

/** Ciche dno: kapitulacja z apatii (sugestia #329.3). Ryzyko społeczne to to samo co w „Uwaga i apatia”. */
function apathyHtml(): string {
  const D = getData(), a = apathyGauge({ social: crowdInputs().social, fng: D.ext?.fng?.value ?? null, volPct: volumeRank(D.daily.map((k) => [k[0], k[5] * k[4]] as Point)) });
  if (a.known < 2) return '';
  return `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Kapitulacja z apatii<br><span class="sm">${a.items.map((i) => `${i.ok == null ? '–' : i.ok ? '✓' : '✗'} ${i.label} (${i.value})`).join('<br>')}<br>${a.met === 3 ? 'Ciche dno: nikt nie patrzy i nikt nie panikuje. Tak bywało pod koniec bess, ale może trwać miesiącami.' : 'Ciche dno wymaga wszystkich trzech naraz.'}</span></span><b class="${a.met === 3 ? 'ok' : ''}">${a.met} z ${a.known}</b></div>`;
}

/** Słowa paniki w prasie na przełomie roku (sugestia #319.2), zamiast Google Trends, które nie mają darmowego API. */
export function panicSeason(p: Point[]): { now: number; base: number; winter: number | null; rest: number | null } | null {
  if (p.length < 120) return null;
  const avg = (x: Point[]): number => x.reduce((a, b) => a + b[1], 0) / x.length, w = p.filter(([t]) => [10, 11, 0].includes(new Date(t).getUTCMonth())), r = p.filter(([t]) => ![10, 11, 0].includes(new Date(t).getUTCMonth()));
  const base = avg(p.slice(-365));
  return base > 0 ? { now: avg(p.slice(-7)), base, winter: w.length > 60 ? avg(w) : null, rest: r.length > 180 ? avg(r) : null } : null;
}

/**
 * „Ulica”: uwaga zwykłych ludzi (Wikipedia, YouTube) i ton (tytuły filmów, prasa światowa z GDELT).
 * Pokazuje też rozjazd: cena rośnie, a ulica śpi = ruch napędzany przez instytucje lub wieloryby.
 */
export function mountStreet(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Nastrój ulicy</h2><span class="chip">YouTube · prasa · Wikipedia</span></div>
  <div data-st-v style="padding:0 12px"></div><div data-st-ch style="padding:0 4px"></div><div class="sm" data-st-ro style="padding:2px 12px"></div>
  <div data-st-top style="padding:0 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak to liczymy</summary><p class="sm">Uwaga: percentyl wyświetleń artykułu „Bitcoin” w Wikipedii (historia od 2015) i oglądalność świeżych odcinków (2–14 dni, bez Shorts) na ${CHANNELS.length} największych kanałach krypto na YouTube: ${CHANNELS.map((c) => c.name).join(', ')}. YouTube nie podaje historii wyświetleń za darmo, więc aplikacja zapisuje odczyt raz dziennie i porównanie z przeszłością pojawia się po tygodniu. Ton: słowa strachu i chciwości w tytułach filmów z 7 dni oraz średni ton artykułów prasowych o Bitcoinie z całego świata (GDELT, tysiące serwisów, m.in. BBC, CNBC, Reuters, Bloomberg). Google Trends, X i Reddit nie mają darmowego API bez klucza, dlatego ich tu nie ma. To kontekst, nie sygnał.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-st-ch]')!, [], { height: 170, xMode: 'time', logR: true, fmtL: (v) => fx(v, 1), readout: el.querySelector<HTMLElement>('[data-st-ro]') });
  let raw: StreetRaw | null = cachedStreet();
  let hist = streetHistory();

  const draw = (): void => {
    const box = el.querySelector<HTMLElement>('[data-st-v]')!;
    const wiki = cachedInterest();
    const ws = wiki ? interestScore(wiki.pts) : null;
    const fv = raw ? freshViews(raw.videos) : null;
    const fvP = fv ? percentile(hist, fv.total) : null;
    const tt = raw ? titleTone(raw.videos) : null;
    const tone = raw?.tone ? recentVsBase(raw.tone) : null;
    const vol = raw?.vol ? recentVsBase(raw.vol) : null;
    const att = [ws?.score, fvP].filter((x): x is number => x != null);
    const attention = att.length ? att.reduce((a, b) => a + b, 0) / att.length : null;
    const tones = [tt && tt.n >= 5 && tt.fear + tt.greed >= 3 ? tt.tone : null, tone ? Math.max(-1, Math.min(1, tone.diff / 1.5)) : null].filter((x): x is number => x != null);
    const toneAll = tones.length ? tones.reduce((a, b) => a + b, 0) / tones.length : null;
    const mood = streetMood(attention, toneAll);
    const risk = getData().risk;
    const gap = risk != null && attention != null && risk >= 0.6 && attention <= 40
      ? '<p class="sm" style="color:var(--wa)">Cena wysoko w cyklu, a ulica śpi: wzrost napędzają raczej instytucje i wieloryby niż zwykli ludzie.</p>'
      : risk != null && attention != null && risk <= 0.3 && attention >= 70
        ? '<p class="sm" style="color:var(--wa)">Cena nisko w cyklu, a uwaga duża: tłum się boi albo panikuje. Tak bywało przy kapitulacji.</p>'
        : '';
    // Źródło chwilowo milczy: pokazujemy ostatni zapis z jego datą zamiast „brak danych” (sugestia #305.2).
    const old = (t?: number): string => (t && Date.now() - t > DAY ? ` · ostatni odczyt ${dateUtc(t)}` : '');
    const row = (a: string, b: string, sub = ''): string => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>${a}${sub ? `<br><span class="sm">${sub}</span>` : ''}</span><b style="white-space:nowrap">${b}</b></div>`;
    box.innerHTML = (mood
      ? `<div class="row" style="min-height:52px"><span class="sm">Werdykt</span><b style="font-size:22px;color:${MOOD[mood][1]}">${MOOD[mood][0]}</b></div><p class="sm">${MOOD[mood][2]}</p>${gap}`
      : '<p class="sm">Pobieram dane…</p>')
      + row('Wikipedia: wyszukiwania', ws ? `${ws.score}/100` : '—', ws ? `percentyl od 2015 · ${sgn(ws.vsYear, 0, '%')} vs rok` : 'brak danych')
      + row('YouTube: oglądalność nowych odcinków', fv ? fmtK(fv.total) : '—', fv ? (fvP != null ? `percentyl ${fvP}/100 z ${hist.length} dni${old(raw?.ytAt)}` : `suma median z ${fv.channels} kanałów · porównanie po 7 dniach zapisu (${hist.length}/7)${old(raw?.ytAt)}`) : hist.length ? `YouTube chwilowo nie odpowiada. Ostatni odczyt ${dateUtc(hist[hist.length - 1][0])}: ${fmtK(hist[hist.length - 1][1])}` : 'YouTube chwilowo nie odpowiada, spróbuję później')
      + row('Tytuły filmów (7 dni)', tt ? (tt.fear + tt.greed ? `${tt.fear} strach · ${tt.greed} chciwość` : 'neutralne') : '—', tt ? `${tt.n} filmów${old(raw?.ytAt)}` : 'brak filmów z ostatnich 7 dni')
      + row('Prasa światowa: ton', tone ? `${sgn(tone.diff, 2)}` : '—', tone ? `7 dni ${fx(tone.recent, 2)} vs 3 mies. ${fx(tone.base, 2)} (GDELT, ujemny = negatywnie)${old(raw?.gdeltAt)}` : 'GDELT chwilowo nie odpowiada, spróbuję później')
      + row('Prasa światowa: ilość tekstów', vol ? `${sgn((vol.recent / vol.base - 1) * 100, 0, '%')}` : '—', vol ? 'udział artykułów o Bitcoinie, 7 dni vs 3 mies.' : '')
      + (() => { const x = panicSeason(panic.cached() ?? []); return x ? row('Słowa paniki w prasie', `${fx(x.now / x.base, 1)}×`, `„bitcoin crash” i podobne, 7 dni do średniej z roku${x.winter && x.rest ? `. Listopad–styczeń: ${fx(x.winter / x.rest, 1)}× tyle co w innych miesiącach` : ''}. GDELT zamiast Google Trends`) : ''; })()
      + (() => { const r = appRank.cached() ?? [], l = r.at(-1), a = r.length > 7 ? r[Math.max(0, r.length - 31)] : null; return l ? row('Coinbase w App Store (USA)', l[1] > 100 ? 'poza 100' : `${l[1]}. miejsce`, `darmowe aplikacje finansowe, ${dateUtc(l[0])}${a ? ` · ${dateUtc(a[0])}: ${a[1] > 100 ? 'poza 100' : a[1] + '.'}` : ''}. Wejście na szczyt listy bywało blisko szczytów ceny. Historia zbiera się od pierwszego otwarcia`) : ''; })()
      + apathyHtml();
    const top = raw ? raw.videos.filter((v) => !v.short && Date.now() - v.t <= 7 * DAY).sort((a, b) => b.views - a.views).filter((v, i, a) => a.findIndex((x) => x.ch === v.ch && x.title === v.title) === i).slice(0, 5) : [];
    el.querySelector<HTMLElement>('[data-st-top]')!.innerHTML = top.length
      ? `<div class="eb" style="margin-top:10px">Czym karmi się ulica (najpopularniejsze z 7 dni)</div>${top.map((v) => `<div class="row sm" style="min-height:36px;gap:8px"><span data-noi18n>${esc(v.title)}<br><span class="mut">${esc(v.ch)}</span></span><b>${fmtK(v.views)}</b></div>`).join('')}`
      : '';
    const chEl = el.querySelector<HTMLElement>('[data-st-ch]')!, roEl = el.querySelector<HTMLElement>('[data-st-ro]')!;
    const hasChart = !!raw?.tone?.length || hist.length >= 2;
    chEl.style.display = roEl.style.display = hasChart ? '' : 'none';
    if (raw?.tone?.length) {
      const btc = getData().closes.filter((p) => p[0] >= raw!.tone![0][0]);
      chart.setSeries([
        { name: 'Ton prasy', color: '#a78bfa', pts: raw.tone, axis: 'L', width: 2, fmt: (v) => fx(v, 2) },
        { name: 'BTC', color: '#f59e0b', pts: btc, axis: 'R', fmt: (v) => usd(v) },
      ]);
    } else if (hist.length >= 2) {
      chart.setSeries([{ name: 'Oglądalność YouTube', color: '#a78bfa', pts: hist, axis: 'L', width: 2, fmt: fmtK }]);
    } else chart.setSeries([]);
  };
  void loadInterest().then(draw);
  void appRank.load().then((x) => { if (x && el.isConnected) draw(); });
  void loadStreet().then((d) => {
    if (!d) return;
    raw = d;
    // GDELT przyjmuje jedno pytanie na 5 s, więc to idzie po tonie i ilości tekstów
    setTimeout(() => { void panic.load().then((x) => { if (x && el.isConnected) draw(); }); }, 7000);
    const fv = freshViews(d.videos);
    if (fv && d.okCh >= CHANNELS.length / 2) {
      const day = Math.floor(Date.now() / DAY) * DAY;
      hist = pushHistory(hist, day, fv.total);
      try { localStorage.setItem('cm_street_hist_v1', JSON.stringify(hist)); } catch { /* brak miejsca */ }
    }
    draw();
  });
  live(el, draw);
}
