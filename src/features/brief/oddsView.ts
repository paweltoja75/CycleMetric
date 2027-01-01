/**
 * Karta „Szanse według Cowena” (Raporty → Notatki → Scenariusze). Cztery widoki jednego wyniku:
 * Szanse (pytania tak/nie i nastrój), Prognozy (z datą, sprawdzane z ceną), Trafność, Wzorce (co się powtarza).
 */
import { cachedOdds, loadOdds, moodWord, ODDS_DOC, type EpisodeKind, type Odds, type OddsForecast, type OddsGroup } from '../../core/cowenOdds';
import { bar, esc, fx, spark } from '../ui';

type Tab = 'szanse' | 'prognozy' | 'trafnosc' | 'wzorce';
const TABS: Array<[Tab, string]> = [['szanse', 'Szanse'], ['prognozy', 'Prognozy'], ['trafnosc', 'Trafność'], ['wzorce', 'Wzorce']];
let tab: Tab = 'szanse';

export const KIND: Record<EpisodeKind, string> = { glowna_teza: 'główna teza', aktualizacja: 'aktualizacja', spekulacja: 'luźna spekulacja', druga_strona: 'druga strona medalu', rozliczenie: 'rozliczenie prognoz', edukacja: 'nauka' };
const pc = (x: number | null | undefined): string => (x == null ? '—' : `${Math.round(x * 100)}%`);
const day = (s: string): string => new Date(s + 'T12:00:00Z').toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });
const t = (s: string): number => Date.parse(s + 'T00:00:00Z');
/** Link do chwili w filmie, w której to powiedział. */
export function videoAt(vid: string, czas?: string): string {
  const p = (czas ?? '').split(':').map(Number);
  const s = p.length > 1 && p.every(Number.isFinite) ? p.reduce((a, b) => a * 60 + b, 0) : 0;
  return `https://youtu.be/${encodeURIComponent(vid)}${s ? `?t=${s}` : ''}`;
}
const quote = (x: { cytat: string; vid: string; czas: string; tytul: string }, date: string): string =>
  `<p class="sm" style="margin-top:4px">„${esc(x.cytat)}” <a href="${esc(videoAt(x.vid, x.czas))}" target="_blank" rel="noopener">${esc(x.tytul)}, ${esc(day(date))} ›</a></p>`;
const line = 'border-top:1px solid var(--d);padding:8px 0';

/** Pasek od bessy do hossy z zerem pośrodku; jasna kreska = 30 dni temu. */
function moodBar(name: string, v: number | null, was: number | null): string {
  if (v == null) return '';
  const w = Math.abs(v) / 2;
  const d = was == null ? 0 : v - was;
  return `<div style="margin-top:10px"><div class="row"><span class="sm">${esc(name)}</span><b>${esc(moodWord(v))}</b></div>
    <div style="position:relative;height:8px;border-radius:5px;background:var(--d);margin:6px 0 4px" role="img" aria-label="${esc(name)}: ${Math.round(v)}">
      <span style="position:absolute;top:0;height:100%;border-radius:5px;left:${v < 0 ? 50 - w : 50}%;width:${w}%;background:var(--${v < 0 ? 'er' : 'ok'})"></span>
      <span style="position:absolute;top:-2px;left:50%;width:1px;height:12px;background:var(--t3)"></span>
      ${was == null ? '' : `<span style="position:absolute;top:-2px;left:calc(${50 + was / 2}% - 1px);width:2px;height:12px;background:var(--t2)"></span>`}</div>
    <div class="row sm"><span>bessa</span><span>${was == null ? '' : Math.abs(d) < 8 ? 'bez zmian od 30 dni' : d > 0 ? 'od 30 dni bliżej hossy' : 'od 30 dni bliżej bessy'}</span><span>hossa</span></div></div>`;
}

function moodChart(o: Odds): string {
  const L = o.nastroj.linia.filter((r) => r[1] != null || r[2] != null);
  if (L.length < 4) return '';
  const W = 320, H = 96, x0 = t(L[0][0]), x1 = t(L[L.length - 1][0]);
  const X = (d: string) => 4 + ((t(d) - x0) / (x1 - x0)) * (W - 8), Y = (v: number) => H / 2 - (v / 100) * (H / 2 - 6);
  const path = (i: 1 | 2) => L.filter((r) => r[i] != null).map((r, k) => `${k ? 'L' : 'M'}${X(r[0]).toFixed(1)},${Y(r[i]!).toFixed(1)}`).join('');
  return `<svg id="jv-scenarios-2" viewBox="0 0 ${W} ${H}" style="display:block;width:100%;height:auto;margin:8px 0 2px;stroke:none" role="img" aria-label="Nastrój Cowena w czasie">
      <line x1="4" x2="${W - 4}" y1="${H / 2}" y2="${H / 2}" stroke="var(--d)"/>
      <path d="${path(2)}" fill="none" stroke="var(--t3)" stroke-width="2" stroke-dasharray="4 3"/><path d="${path(1)}" fill="none" stroke="var(--p)" stroke-width="2"/></svg>
    <div class="row sm" data-odread><span>${esc(day(L[0][0]))}</span><span>━ tygodnie ┅ cały cykl</span><span>${esc(day(L[L.length - 1][0]))}</span></div>`;
}

function oddsTab(o: Odds): string {
  return `${moodBar('Najbliższe tygodnie', o.nastroj.tygodnie, o.nastroj.bylo.tygodnie)}${moodBar('Cały cykl', o.nastroj.cykl, o.nastroj.bylo.cykl)}${moodChart(o)}
    <div style="margin-top:10px">${o.scenariusze.map((s) => {
    const d = s.bylo == null ? null : Math.round((s.p - s.bylo) * 100);
    return `<details class="rw"><summary><div style="flex:1;min-width:0;padding:8px 0"><div class="row" style="gap:8px"><span style="flex:1">${esc(s.n)}</span>${spark(s.linia.filter((x) => x[1] != null).map((x) => [t(x[0]), x[1]!]), 200, 'var(--p)')}<b style="font-size:18px">${pc(s.p)}</b></div>
        ${bar(s.p)}<div class="sm">${d == null ? 'nowy temat' : Math.abs(d) < 3 ? 'bez zmian od 30 dni' : d > 0 ? `↑ ${d} pkt od 30 dni` : `↓ ${-d} pkt od 30 dni`} · ${esc(s.odc)} odc. z 90 dni</div></div></summary>
        <p class="sm">Ostatnio mówił, że raczej <b>${s.strona === 'tak' ? 'tak' : 'nie'}</b>. Wypowiedzi na „tak”: ${esc(s.tak)}, na „nie”: ${esc(s.nie)}.</p>${quote(s, s.ost)}</details>`;
  }).join('') || '<p class="sm">Brak świeżych wypowiedzi.</p>'}</div>`;
}

function forecastRow(f: OddsForecast): string {
  const done = f.wynik != null;
  return `<details class="rw"><summary><div style="flex:1;min-width:0;padding:8px 0"><div class="row" style="gap:8px"><span style="flex:1">${esc(f.co)}</span><b class="${done ? (f.wynik ? 'ok' : 'er') : ''}" style="font-size:${done ? 14 : 18}px">${done ? (f.wynik ? '✓ tak' : '✗ nie') : pc(f.p)}</b></div>
    <div class="sm">${done ? `${esc(day(f.kiedy!))} · dawał ${pc(f.slowa)}, rynek ${pc(f.rynek)}` : `do ${esc(day(f.do))} · Cowen ${pc(f.cowen)}, rynek ${pc(f.rynek)}${f.strona2 ? ' · druga strona medalu' : ''}`}</div></div></summary>
    <p class="sm">${f.liczba ? 'Szansę podał sam.' : 'Szansa policzona z jego słów.'}${(f.razy ?? 1) > 1 ? ` Powtórzył to w ${esc(f.razy)} odcinkach.` : ''}</p>${quote(f, f.pub)}</details>`;
}

function forecastsTab(o: Odds): string {
  return `<h3 style="margin-top:10px">Czekają na wynik</h3><p class="sm">„Rynek” to jak często podobny ruch zdarzał się w ostatnich 4 latach. Procent po prawej łączy oba głosy.</p>
    ${o.otwarte.map(forecastRow).join('') || '<p class="sm">Brak prognoz z datą i progiem.</p>'}
    <h3 style="margin-top:12px">Rozliczone</h3>${o.rozliczone.map(forecastRow).join('') || '<p class="sm">Jeszcze żadna nie dobiegła końca.</p>'}`;
}

/** Werdykt tylko wtedy, gdy jest z czego: poniżej 15 rozliczonych prognoz mówimy, że za wcześnie. */
export function verdict(o: Odds['ocena']): string {
  const { rynek, razem } = o.brier;
  if (o.n < 15 || rynek == null || razem == null) return `Za wcześnie na ocenę: rozliczonych prognoz jest ${fx(o.n, 0)}, potrzeba co najmniej 15.`;
  const d = (rynek - razem) / rynek;
  return d > 0.05 ? `Słuchanie Cowena pomaga: błąd prognoz jest o ${Math.round(d * 100)}% mniejszy niż przy samym rynku.`
    : d < -0.05 ? `Na razie sam rynek przewiduje lepiej: z Cowenem błąd rośnie o ${Math.round(-d * 100)}%.`
      : 'Na razie Cowen i sam rynek przewidują podobnie dobrze.';
}

const groups = (title: string, g: OddsGroup[]): string => (g.length ? `<h3 style="margin-top:12px">${esc(title)}</h3><table class="sm" style="width:100%;text-align:right;border-spacing:0 6px"><tr><th style="text-align:left">Grupa</th><th>Ile</th><th>Dawał</th><th>Spełniło się</th><th>Rynek</th></tr>
  ${g.map((x) => `<tr><td style="text-align:left">${esc(x.n)}</td><td>${fx(x.ile, 0)}</td><td>${pc(x.mowil)}</td><td><b>${pc(x.trafione)}</b></td><td>${pc(x.rynek)}</td></tr>`).join('')}</table>` : '');
const RES = { trafione: ['ok', '✓ trafione'], czesciowo: ['wa', '≈ częściowo'], chybione: ['er', '✗ chybione'], czeka: ['', '… czeka'] } as const;

function recordTab(o: Odds): string {
  const e = o.ocena;
  return `<div class="big" style="font-size:18px;margin-top:10px">${esc(verdict(e))}</div>
    <p class="sm">${e.trafione == null ? '' : `Spełniło się ${pc(e.trafione)} prognoz, a z jego słów wychodziło ${pc(e.mowil)}. `}Waga Cowena obok rynku: ${pc(e.waga)}; zmienia się sama po każdej rozliczonej prognozie. Ta sama prognoza z kilku odcinków liczy się raz.</p>
    ${groups('Czy mocne słowa znaczą więcej', e.grupy)}${groups('Czy „Speculation” w tytule coś zmienia', e.tytul)}${groups('Na czym zna się najlepiej', e.aktywa)}
    ${o.lekcje.length ? `<h3 style="margin-top:12px">Jak sam się ocenia</h3>${o.lekcje.map((l) => `<div style="${line}"><div class="row" style="gap:8px"><span style="flex:1">${esc(l.co)}</span><b class="sm ${RES[l.wynik][0]}">${RES[l.wynik][1]}</b></div>${l.lekcja ? `<p class="sm">${esc(l.lekcja)}</p>` : ''}<p class="sm"><a href="${esc(videoAt(l.vid))}" target="_blank" rel="noopener">${esc(l.tytul)}, ${esc(day(l.data))} ›</a></p></div>`).join('')}` : ''}`;
}

function patternsTab(o: Odds): string {
  return `<p class="sm" style="margin-top:10px">Lata, które Cowen sam podaje jako przykłady. Procent jest ostrożny: 3 razy na 3 to 80%, a nie 100%, bo cykli było mało.</p>
    ${o.wzorce.map((w) => `<div style="${line}"><div class="row" style="gap:8px"><span style="flex:1">${esc(w.n)}</span><b style="font-size:18px">${pc(w.p)}</b></div><div class="sm">${w.tak.length ? `tak: ${esc(w.tak.join(', '))}` : ''}${w.nie.length ? `${w.tak.length ? ' · ' : ''}nie: ${esc(w.nie.join(', '))}` : ''}</div></div>`).join('') || '<p class="sm">Jeszcze żaden wzorzec nie ma dwóch lat.</p>'}
    ${o.analogie.length ? `<h3 style="margin-top:12px">Do którego roku porównuje dziś</h3>${o.analogie.map((a) => `<div class="row sm" style="gap:8px"><b>${esc(a.rok)}</b><span style="flex:1">${bar(a.udzial)}</span><span>${pc(a.udzial)}</span></div>`).join('')}` : ''}
    ${o.zmieni.length ? `<h3 style="margin-top:12px">Co zmieniłoby jego zdanie</h3>${o.zmieni.map((z) => `<div style="${line}">${esc(z.co)}<p class="sm"><a href="${esc(videoAt(z.vid))}" target="_blank" rel="noopener">${esc(z.tytul)}, ${esc(day(z.data))} ›</a></p></div>`).join('')}` : ''}`;
}

const VIEW: Record<Tab, (o: Odds) => string> = { szanse: oddsTab, prognozy: forecastsTab, trafnosc: recordTab, wzorce: patternsTab };

export function oddsHtml(o: Odds | null, which: Tab = tab): string {
  const head = `<div class="row"><h2>Szanse według Cowena</h2><span class="chip">${o ? `${esc(o.odcinki)} odc.` : 'czekam'}</span></div>`;
  if (!o) return `<div class="card" data-odds>${head}<p class="sm">Automat jeszcze nie policzył szans. Pojawią się same.</p></div>`;
  const last = Object.values(o.typy).at(-1);
  return `<div class="card" data-odds>${head}<div class="pills" style="margin-top:6px">${TABS.map(([k, n]) => `<button data-odt="${k}" class="${k === which ? 'on' : ''}" style="min-height:36px">${n}</button>`).join('')}</div>
    ${VIEW[which](o)}
    <p class="sm" style="margin-top:10px">${last ? `Ostatni odcinek: ${esc(KIND[last.typ] ?? last.typ)}. ` : ''}To przypuszczenie, nie pewność. <a href="${ODDS_DOC}" target="_blank" rel="noopener">Wszystko w jednym pliku ›</a></p></div>`;
}

/** Wstawia kartę do `host`, pobiera świeży wynik i obsługuje przełącznik widoków. */
export function mountOdds(host: HTMLElement): void {
  const draw = () => {
    host.innerHTML = oddsHtml(cachedOdds());
    host.querySelectorAll<HTMLElement>('[data-odt]').forEach((b) => (b.onclick = () => { tab = b.dataset.odt as Tab; draw(); }));
  };
  draw();
  void loadOdds().then(() => { if (host.isConnected) draw(); });
}
