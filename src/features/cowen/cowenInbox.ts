/**
 * Ikonka wiadomości na górnym pasku: nowe odcinki Benjamina Cowena z miniaturką (link do YouTube),
 * rozwijanym podsumowaniem, analizą i sugestiami usprawnień aplikacji.
 */
import { bulkIssues, cachedCowen, decide, decisions, issueUrl, loadCowen, markSeen, suggKey, suggestionsBySection, unseenCount, type Episode, type Sugg } from '../../core/cowenFeed';
import { esc } from '../ui';
import { AUTOMAT_URL, automatInfo, cachedStan, cachedWybor, dostawcyText, issueLink, loadStan, loadWybor } from '../../core/automatStan';
import { COWEN_ID, MAX_CREATORS, MAX_PER_DAY, analyzingNow, isAnalyzing, onRunChange, onRunStatus, retryInfo, runStatus, learnedCap, phoneBudget, creatorMode, creators, geminiKey, unlockAuthor, resolveChannel, videoMeta, setCreatorMode, setCreators, setGeminiKey } from '../../core/creators';
import { analyzeNow, analyzePending, interruptedRun, relinkCached, retryOverloaded, AUTO_EDIT_URL, autoChannelIssue, isAuto } from '../../core/cowenFeed';
import { addLinks, filmIssue, linkOf, parseVideoLinks, patchLink, removeLink, type LinkMeta } from '../../core/videoLinks';
import { cachedOdds, loadOdds } from '../../core/cowenOdds';
import { KIND } from '../brief/oddsView';
import { cachedArticles, cachedSources, loadArticles, loadSources, sourceIssue, SRC_EDIT_URL } from '../../core/articleFeed';
import { cachedResearch, loadResearch } from '../../core/researchFeed';
import { researchHtml } from './researchView';

const ICON = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>';
const MOOD: Record<string, string> = { byczy: '🟢 byczy', niedzwiedzi: '🔴 niedźwiedzi', neutralny: '⚪ neutralny', mieszany: '🟡 mieszany' };

function setBadge(n: number): void {
  const b = document.getElementById('cowenBtn');
  if (!b) return;
  let s = b.querySelector<HTMLElement>('.badge');
  if (!n) { s?.remove(); return; }
  if (!s) { s = document.createElement('span'); s.className = 'badge'; b.appendChild(s); }
  s.textContent = n > 9 ? '9+' : String(n);
}

const list = (a: string[] | undefined) => (a?.length ? `<ul class="cw-ul">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

/** Karta artykułu analityka albo dziennego przeglądu newsów (automat artykułów, bez miniaturki). */
export function articleCard(e: Episode): string {
  const head = `<div class="cw-h"><b>${esc(e.title)}</b><span class="sm">${esc(e.ch ?? '')} · ${esc(e.date)}${e.nastawienie ? ' · ' + esc(MOOD[e.nastawienie] ?? e.nastawienie) : ''}</span></div>`;
  const top = (e.najwazniejsze ?? []).map((x) => `<li>${/^https:\/\//.test(x.u ?? '') ? `<a href="${esc(x.u!)}" target="_blank" rel="noopener">${esc(x.t)}</a>` : esc(x.t)}${x.w ? `<br><span class="sm">${esc(x.w)}</span>` : ''}</li>`).join('');
  const ind = (e.wskazniki ?? []).map((w) => `<li><b>${esc(w.n)}</b>${w.o ? ` · ${esc(w.o)}` : ''}${w.i ? `<br><span class="sm">${esc(w.i)}</span>` : ''}</li>`).join('');
  const data = list(e.liczby) + (ind ? `<ul class="cw-ul">${ind}</ul>` : '') + list(e.scenariusze);
  const sec = (e.sekcje ?? []).map((s) => `<li><b>${esc(s.sekcja ?? '')}</b>: ${esc(s.co_wyjasnia ?? '')}${s.sugestia ? `<br><span class="sm">Sugestia: ${esc(s.sugestia)}</span>` : ''}</li>`).join('');
  const src = e.kind !== 'digest' && /^https:\/\//.test(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">Oryginał →</a> · ` : '';
  return `<article class="card cw">${head}
${e.teza ? `<p><b>Teza:</b> ${esc(e.teza)}</p>` : ''}
${e.zgodnosc ? `<p class="sm"><b>Na tle naszych danych:</b> ${esc(e.zgodnosc)}</p>` : ''}
${top ? `<details open><summary>Najważniejsze z doby</summary><ul class="cw-ul">${top}</ul></details>` : ''}
<details><summary>Podsumowanie</summary><p>${esc(e.streszczenie ?? '')}</p>${list(e.punkty)}</details>
${data ? `<details><summary>Dane: liczby i wskaźniki</summary>${data}</details>` : ''}
${sec ? `<details><summary>Co to znaczy dla CycleMetric</summary><ul class="cw-ul">${sec}</ul></details>` : ''}
${e.porownanie?.length ? `<details><summary>Porównanie z odczytami CycleMetric</summary><ul class="cw-ul">${e.porownanie.map((p) => `<li><b>${esc(p.wskaznik ?? '')}</b>: u twórcy ${esc(p.u_tworcy ?? '—')} · u nas ${esc(p.w_cyclemetric ?? '—')}${p.wniosek ? `<br><span class="sm">${esc(p.wniosek)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
${e.dane?.length ? `<details><summary>Jakich danych brakuje aplikacji</summary><ul class="cw-ul">${e.dane.map((x) => `<li>${esc(x.dane ?? '')}${x.po_co ? `<br><span class="sm">Po co: ${esc(x.po_co)}${x.zrodlo_darmowe ? ` · źródło: ${esc(x.zrodlo_darmowe)}` : ''}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
<p class="sm">${src}${e.note ? `<a href="${esc(e.note)}" target="_blank" rel="noopener">Pełna notatka →</a>` : ''}</p>
</article>`;
}

/** Lista źródeł automatu; w trybie twórcy można dodać stronę/RSS albo usunąć źródło (zgłoszenie na GitHubie). */
function sourcesHtml(): string {
  const src = cachedSources(), gh = creatorMode();
  const row = (s: { name: string; typ: string }) => `<li class="row" style="min-height:44px"><span>${esc(s.name)} <span class="sm">· ${s.typ === 'news' ? 'newsy' : 'analizy'}</span></span>${gh ? `<a class="cw-b" href="${esc(sourceIssue('-', s.name))}" target="_blank" rel="noopener">Usuń</a>` : ''}</li>`;
  const add = gh ? `<div class="cw-act"><input class="fld" id="srcUrl" placeholder="Link do bloga, newslettera albo RSS" style="flex:1;min-height:44px" aria-label="Link do źródła"></div>
<div class="cw-act"><select class="fld" id="srcTyp" style="min-height:44px" aria-label="Rodzaj źródła"><option value="analiza">Analizy: każdy tekst osobno</option><option value="news">Newsy: do przeglądu dnia</option></select><a class="cw-b ok" id="srcGo" href="#" target="_blank" rel="noopener">Do automatu</a></div>
<p class="sm">„Do automatu” otwiera gotowe zgłoszenie na GitHubie. Kliknij tam „Create”: automat sam znajdzie RSS strony, doda ją i zamknie zgłoszenie. <a href="${SRC_EDIT_URL}" target="_blank" rel="noopener">Edytuj listę na GitHubie →</a></p>`
    : '<p class="sm">Źródła dodaje autor aplikacji (tryb twórcy w zakładce Obserwowani).</p>';
  return `<details><summary>Źródła automatu <span class="sm">(${src.length})</span></summary><ul class="cw-ul" style="list-style:none;padding:0">${src.map(row).join('') || '<li class="sm">Lista się wczytuje.</li>'}</ul>${add}</details>`;
}

function articlesHtml(arts: Episode[]): string {
  const intro = '<p class="sm">Automat co 3 godziny czyta artykuły analityków i raz na dobę robi przegląd newsów z serwisów, które publikują na X. Sugestie trafiają do zakładki Sugestie.</p>';
  const bar = `<div class="row" style="margin-bottom:8px"><span class="sm">${artRefresh ? `Sprawdzone ${new Date(artRefresh).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}` : ''}</span><button class="cw-b" id="artRefresh" aria-label="Sprawdź nowe artykuły">⟳ Odśwież</button></div>`;
  return bar + intro + sourcesHtml() + (arts.length ? arts.map(articleCard).join('') : '<p class="sm">Pierwsze notatki pojawią się po najbliższym przebiegu automatu.</p>');
}

const at = (t: number) => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });

/** Opis filmu z linku, który czeka na analizę. */
export function linkInfo(e: Episode): string {
  const k = e.kolejka, l = linkOf(e.id);
  if (k?.odrzucony) return 'Automat próbował przez 14 dni, ale Google nie udostępnia tego filmu (np. prywatny albo „Members first”).';
  if (k) {
    if (!k.proby) return 'W kolejce automatu. Obejrzy go też przy zamkniętej aplikacji.';
    const why = k.powod === 'limit' ? 'dzienny limit Gemini był wyczerpany' : k.powod === 'przeciazenie' ? 'serwery Google były przeciążone' : 'Google nie udostępnił filmu';
    return `W kolejce automatu, ponawia aż do skutku. Próby: ${k.proby}. Ostatnio ${why}.`;
  }
  if (e.auto) return 'Wysłane do automatu. Jeśli na GitHubie nie było kliknięcia „Create”, wyślij jeszcze raz.';
  if (!geminiKey()) return 'Czeka w kolejce. Do analizy potrzebny jest darmowy klucz Gemini.';
  return l?.next && l.next > Date.now() ? `Czeka w kolejce. Następna próba ok. ${at(l.next)}, gdy aplikacja będzie otwarta.` : 'Czeka w kolejce. Telefon analizuje filmy po kolei, gdy aplikacja jest otwarta.';
}

/** Po co Cowen nagrał odcinek (główna teza, druga strona medalu, spekulacja…), z automatu szans. */
function kindLine(id: string): string {
  const k = cachedOdds()?.typy[id];
  return k ? `<p class="sm"><span class="chip">${esc(KIND[k.typ] ?? k.typ)}</span> ${esc(k.dlaczego)}</p>` : '';
}

export function episodeCard(e: Episode): string {
  const thumb = `<a class="cw-th" href="${esc(e.url)}" target="_blank" rel="noopener" aria-label="Obejrzyj na YouTube: ${esc(e.title)}"><img src="${esc(e.thumb)}" alt="" loading="lazy"><span class="cw-play">▶</span></a>`;
  const head = `<div class="cw-h"><b>${esc(e.title)}</b><span class="sm">${e.ch && e.ch !== 'Benjamin Cowen' ? esc(e.ch) + ' · ' : ''}${e.bezDaty ? '' : esc(e.date)}${e.dodano ? `${e.bezDaty ? '' : ' · '}<span>🔗 z linku</span>` : ''}${e.nastawienie ? ' · ' + esc(MOOD[e.nastawienie] ?? e.nastawienie) : ''}</span></div>`;
  if (e.pending) {
    const auto = !e.ch || e.ch === 'Benjamin Cowen' || isAuto(creators().find((c) => c.name === e.ch)?.id ?? '');
    const run = busyIds.has(e.id) || isAnalyzing(e.id);
    const rt = retryInfo(e.id);
    const info = run && runStatus(e.id) ? runStatus(e.id) : run ? 'Analizuję cały film (obraz i dźwięk), to trwa do 5 minut. Możesz zamknąć to okno, ale nie zamykaj aplikacji i nie przełączaj się na inną.'
      : errs.get(e.id) ?? (e.dodano ? linkInfo(e) : null) ?? (rt ? `Serwery Google były przeciążone. Spróbuję sam ponownie ok. ${new Date(rt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}, gdy aplikacja będzie otwarta. Możesz też kliknąć teraz.` : null) ?? (interruptedRun(e.id) ? 'Poprzednia analiza została przerwana, bo aplikacja była zamknięta albo w tle. Kliknij, aby spróbować jeszcze raz.' : null) ?? (auto ? 'Nowy odcinek. Automat sprawdza co godzinę; możesz też przeanalizować go od razu na telefonie.' : geminiKey() ? 'Nowy odcinek, jeszcze bez analizy.' : 'Nowy odcinek. Do analizy potrzebny jest darmowy klucz Gemini.');
    const btn = run ? '<button class="cw-b" disabled>⏳ Analizuję…</button>'
      : busyIds.size || analyzingNow() ? '<button class="cw-b" disabled title="Analizujemy jeden odcinek naraz">⏸ Czeka na poprzedni</button>' : `<button class="cw-b ok" data-an="${esc(e.id)}" aria-label="Analizuj ten odcinek teraz">⬇ Analizuj teraz</button>`;
    return `<article class="card cw">${thumb}${head}<p class="sm" data-st="${esc(e.id)}">${esc(info)}</p><div class="cw-act">${btn}${run || !e.dodano || e.kolejka || !linkOf(e.id) ? '' : `${e.auto ? `<a class="cw-b" href="${esc(filmIssue([e.id], { [e.id]: linkOf(e.id) as LinkMeta }))}" target="_blank" rel="noopener">Wyślij jeszcze raz</a>` : ''}<button class="cw-b" data-unlink="${esc(e.id)}">Usuń</button>`}</div></article>`;
  }
  if (e.skrot) return `<article class="card cw">${thumb}${head}${e.teza ? `<p><b>Teza:</b> ${esc(e.teza)}</p>` : ''}<p class="sm">✓ Przeanalizowane i wprowadzone. Szczegóły usunięte, żeby zrobić miejsce na nowe analizy.</p></article>`;
  const ind = (e.wskazniki ?? []).map((w) => `<li><b>${esc(w.n)}</b>${w.nowy ? ' 🆕' : ''}${w.o ? ` · teraz: ${esc(w.o)}` : ''}${w.i ? `<br><span class="sm">${esc(w.i)}</span>` : ''}</li>`).join('');
  const sec = (e.sekcje ?? []).map((s) => `<li><b>${esc(s.sekcja ?? '')}</b>: ${esc(s.co_wyjasnia ?? '')}${s.sugestia ? `<br><span class="sm">Sugestia: ${esc(s.sugestia)}</span>` : ''}</li>`).join('');
  return `<article class="card cw">${thumb}${head}
${kindLine(e.id)}${e.teza ? `<p><b>Teza:</b> ${esc(e.teza)}</p>` : ''}
<details><summary>Podsumowanie</summary><p>${esc(e.streszczenie ?? '')}</p>${list(e.punkty)}</details>
<details><summary>Analiza: wskaźniki i scenariusze</summary>${ind ? `<ul class="cw-ul">${ind}</ul>` : '<p class="sm">Brak wskaźników.</p>'}${list(e.scenariusze)}${e.oc?.length ? `<p class="sm" style="margin-top:6px"><b>Oś czasu (co widać i co mówi)</b></p>${list(e.oc)}` : ''}</details>
${sec ? `<details><summary>Co to znaczy dla CycleMetric</summary><ul class="cw-ul">${sec}</ul></details>` : ''}
${e.porownanie?.length ? `<details><summary>Porównanie z odczytami CycleMetric</summary><ul class="cw-ul">${e.porownanie.map((p) => `<li><b>${esc(p.wskaznik ?? '')}</b>: u twórcy ${esc(p.u_tworcy ?? '—')} · u nas ${esc(p.w_cyclemetric ?? '—')}${p.wniosek ? `<br><span class="sm">${esc(p.wniosek)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
${e.dane?.length ? `<details><summary>Jakich danych brakuje aplikacji</summary><ul class="cw-ul">${e.dane.map((x) => `<li>${esc(x.dane ?? '')}${x.po_co ? `<br><span class="sm">Po co: ${esc(x.po_co)}${x.zrodlo_darmowe ? ` · źródło: ${esc(x.zrodlo_darmowe)}` : ''}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
${e.note ? `<p class="sm"><a href="${esc(e.note)}" target="_blank" rel="noopener">Pełna notatka i transkrypcja słowo po słowie →</a></p>` : ''}
</article>`;
}

/** Odcinki analizowane teraz na żądanie i ostatnie błędy (pokazywane na karcie). */
const busyIds = new Set<string>();
const errs = new Map<string, string>();
let lastRefresh = 0;
let artRefresh = 0;

/** Filtry list: odcinki (wszystkie / przeanalizowane / do analizy) i sugestie (wszystkie / zaakceptowane / niezaakceptowane). Wybór zostaje w telefonie. */
type EpF = 'all' | 'done' | 'todo';
type SgF = 'all' | 'ok' | 'todo';
const EPF = 'cm_cw_epf', SGF = 'cm_cw_sgf';
const readF = <T extends string>(k: string, ok: readonly T[]): T => {
  try { const v = localStorage.getItem(k) as T | null; return v && ok.includes(v) ? v : ok[0]; } catch { return ok[0]; }
};
let epF: EpF = readF<EpF>(EPF, ['all', 'done', 'todo']);
let sgF: SgF = readF<SgF>(SGF, ['all', 'ok', 'todo']);
const saveF = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* pełna pamięć */ } };

/** Rząd przycisków filtra; liczba w osobnym elemencie, żeby etykieta tłumaczyła się słownikiem. */
function filterRow(attr: string, cur: string, opts: Array<[string, string, number]>): string {
  return `<div class="cw-f" role="group" aria-label="Filtr">${opts.map(([v, l, n]) => `<button ${attr}="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}"><span>${l}</span> <span class="n">${n}</span></button>`).join('')}</div>`;
}

/** Odcinki zostają w kolejności od najnowszych; filtr tylko je przesiewa. */
export function filterEpisodes(eps: Episode[], f: EpF): Episode[] {
  return f === 'all' ? eps : eps.filter((e) => (f === 'todo' ? !!e.pending : !e.pending));
}

/** Wklejony tekst i dane filmów z linku; zostają przy przerysowaniu listy. */
let linkDraft = '';
let linkMsg = '';
const linkMeta: Record<string, LinkMeta | undefined> = {};

/** Okienko na link do filmu: u autora trafia do automatu (zgłoszenie na GitHubie), u innych do kolejki telefonu. */
function linkBox(): string {
  const gh = creatorMode(), ids = parseVideoLinks(linkDraft);
  const btn = gh ? `<a class="cw-b ok" id="lnkGo" href="${ids.length ? esc(filmIssue(ids, linkMeta)) : '#'}" target="_blank" rel="noopener">Do kolejki</a>` : '<button class="cw-b ok" id="lnkGo">Do kolejki</button>';
  return `<div class="cw-act"><input class="fld" id="lnkUrl" value="${esc(linkDraft)}" placeholder="Wklej link do filmu z YouTube" autocomplete="off" style="flex:1;min-height:44px" aria-label="Link do filmu z YouTube">${btn}</div>
<p class="sm" id="lnkMsg" aria-live="polite">${esc(linkMsg || linkHint())}</p>`;
}
const linkHint = () => (creatorMode() ? 'Otworzy się GitHub: kliknij tam „Create”. Automat ponawia, aż film zostanie przeanalizowany. Możesz wkleić kilka linków naraz.'
  : 'Film trafi do kolejki i telefon będzie ponawiał, aż go przeanalizuje. Możesz wkleić kilka linków naraz.');

function episodesHtml(eps: Episode[]): string {
  if (!eps.length) return '<p class="sm">Brak odcinków. Sprawdź połączenie z internetem.</p>';
  const todo = eps.filter((e) => e.pending).length;
  const shown = filterEpisodes(eps, epF);
  const row = filterRow('data-ef', epF, [['all', 'Wszystkie', eps.length], ['done', 'Przeanalizowane', eps.length - todo], ['todo', 'Do analizy', todo]]);
  const empty = epF === 'todo' ? 'Wszystkie odcinki są już przeanalizowane.' : 'Żaden odcinek nie ma jeszcze analizy.';
  return row + (shown.length ? shown.map(episodeCard).join('') : `<p class="sm">${empty}</p>`);
}

/** Pasek automatu nad sugestiami (tylko autor): czy ma darmowy limit i ile sugestii czeka. */
function automatHtml(): string {
  const s = cachedStan();
  if (!s) return '';
  const i = automatInfo(s);
  return `<details class="card" style="padding:0 12px;margin:8px 0"><summary class="row" style="min-height:44px;cursor:pointer"><span>Automat sugestii${s.kolejka ? ` <span class="sm">w kolejce: ${s.kolejka}</span>` : ''}${s.propozycje ? ` <span class="sm">do sprawdzenia: ${s.propozycje}</span>` : ''}</span><span class="chip ${i.cls}">${i.label}</span></summary>
<p class="sm">${i.text}</p>${dostawcyText(s).map(([n, t]) => `<div class="row sm" style="min-height:28px"><span>${n}</span><b>${t}</b></div>`).join('')}<div class="cw-act"><a class="cw-b" href="${AUTOMAT_URL}" target="_blank" rel="noopener">Przebiegi na GitHubie</a></div></details>`;
}

/** Sugestie przyjęte przez automat są u autora zaakceptowane, chyba że autor zdecydował inaczej. */
function applyWybor(w: Record<string, number>): void {
  const dec = decisions();
  for (const k of Object.keys(w)) if (!dec[k]) decide(k, 'ok');
}

function suggestionsHtml(eps: Episode[]): string {
  const auto = creatorMode() ? cachedWybor() : {};
  const g = suggestionsBySection(eps);
  if (!g.length) return '<p class="sm">Sugestie pojawią się po pierwszej analizie odcinka.</p>';
  const dec = decisions();
  const all = g.flatMap(([, v]) => v.map((s) => dec[suggKey(s.ep.id, s.text)]));
  const nOk = all.filter((d) => d === 'ok').length;
  const row = filterRow('data-sf', sgF, [['all', 'Wszystkie', all.length], ['ok', 'Zaakceptowane', nOk], ['todo', 'Niezaakceptowane', all.length - nOk]]);
  const gh = creatorMode();
  const item = (sec: string, s: Sugg) => {
    const k = suggKey(s.ep.id, s.text), d = dec[k];
    const btns = auto[k]   // cofnąć można tylko na GitHubie, więc przycisków decyzji tu nie ma
      ? `<span class="chip ok">Wybrana przez automat</span> <a class="cw-b" href="${issueLink(auto[k])}" target="_blank" rel="noopener">Zgłoszenie na GitHubie</a>`
      : d === 'ok'
      ? `<span class="chip ok">Zaakceptowana</span> ${gh ? `<a class="cw-b" href="${esc(issueUrl(sec, s.text, s.ep, s.place))}" target="_blank" rel="noopener">Zgłoszenie na GitHubie</a> ` : ''}<button class="cw-b" data-dec="" data-k="${esc(k)}">Cofnij</button>`
      : d === 'no'
        ? `<button class="cw-b" data-dec="" data-k="${esc(k)}">Przywróć</button>`
        : (gh ? `<a class="cw-b ok" data-dec="ok" data-k="${esc(k)}" href="${esc(issueUrl(sec, s.text, s.ep, s.place))}" target="_blank" rel="noopener">Akceptuj</a>` : `<button class="cw-b ok" data-dec="ok" data-k="${esc(k)}">Akceptuj</button>`) + ` <button class="cw-b" data-dec="no" data-k="${esc(k)}">Odrzuć</button>`;
    const pl = s.place ? `<br><span class="sm">📍 ${esc(s.place.gdzie || '')}${s.place.forma ? ` · ${esc(s.place.forma)}` : ''}${s.place.laczy_z ? ` · łączy z: ${esc(s.place.laczy_z)}` : ''}</span>${s.place.status === 'rozszerza' && s.place.istnieje ? ` <span class="chip">rozszerza: ${esc(s.place.istnieje)}</span>` : ''}` : '';
    return `<li>${esc(s.text)} <span class="sm">· ${esc(s.ep.date)}</span>${pl}<div class="cw-act">${btns}</div></li>`;
  };
  const open = g.map(([k, v]) => {
    const todo = sgF === 'ok' ? [] : v.filter((s) => !dec[suggKey(s.ep.id, s.text)]);
    const ok = sgF === 'todo' ? [] : v.filter((s) => dec[suggKey(s.ep.id, s.text)] === 'ok');
    if (!todo.length && !ok.length) return '';
    const cnt = sgF === 'ok' ? `<span class="sm">(${ok.length})</span>` : `<span class="sm">(${todo.length} do decyzji)</span>`;
    return `<details open><summary>${esc(k)} ${cnt}</summary><ul class="cw-ul">${todo.map((s) => item(k, s)).join('')}${ok.map((s) => item(k, s)).join('')}</ul></details>`;
  }).join('');
  const pend = sgF === 'ok' ? [] : g.flatMap(([sec, v]) => v.filter((s) => !dec[suggKey(s.ep.id, s.text)]).map((s) => ({ section: sec, text: s.text, ep: s.ep, place: s.place, key: suggKey(s.ep.id, s.text) })));
  let bulk = '';
  if (pend.length > 1) {
    const keys = (k: string[]) => esc(JSON.stringify(k));
    if (!gh) bulk = `<div class="cw-act"><button class="cw-b ok" data-all="${keys(pend.map((p) => p.key))}">Akceptuj wszystkie (${pend.length})</button></div>`;
    else {
      const parts = bulkIssues(pend);
      bulk = `<div class="cw-act">${parts.map((p, i) => `<a class="cw-b ok" data-all="${keys(p.keys)}" href="${esc(p.url)}" target="_blank" rel="noopener">${parts.length > 1 ? `Akceptuj pakiet ${i + 1} z ${parts.length} (${p.keys.length})` : `Akceptuj wszystkie (${pend.length})`}</a>`).join('')}</div>` +
        `<p class="sm">${parts.length > 1 ? 'Wszystkie naraz nie mieszczą się w jednym zgłoszeniu, więc są pakiety. Kliknij każdy po kolei i za każdym razem „Create”.' : 'Jedno zgłoszenie z całą listą: każda sugestia rozpisana osobno, ze źródłem i miejscem w aplikacji. Na GitHubie kliknij „Create”.'}</p>`;
    }
  }
  const rej = sgF === 'ok' ? [] : g.flatMap(([k, v]) => v.filter((s) => dec[suggKey(s.ep.id, s.text)] === 'no').map((s) => item(k, s)));
  const none = !open && !rej.length ? `<p class="sm">${sgF === 'ok' ? 'Nie ma jeszcze zaakceptowanych sugestii.' : 'Wszystkie sugestie są zaakceptowane.'}</p>` : '';
  return row + (gh ? automatHtml() : '') + `<p class="sm">${gh ? 'Akceptuj otwiera gotowe zgłoszenie na GitHubie (kliknij tam „Create”). Resztę robi automat: darmowe AI pisze kod, testy go sprawdzają i powstaje nowa wersja aplikacji. Najlepsze nowe sugestie automat wybiera sam, do 3 na dobę. Gdy którejś nie chcesz, zamknij jej zgłoszenie.' : 'Akceptuj zapisuje sugestię na Twojej liście. Nic nie zmienia się w aplikacji samo.'}</p>` + bulk + open + none +
    (rej.length ? `<details><summary>Odrzucone <span class="sm">(${rej.length})</span></summary><ul class="cw-ul">${rej.join('')}</ul></details>` : '');
}

/** Ile sugestii czeka na decyzję. */
export function pendingSuggestions(eps: Episode[]): number {
  const dec = decisions();
  return suggestionsBySection(eps).reduce((n, [, v]) => n + v.filter((s) => !dec[suggKey(s.ep.id, s.text)]).length, 0);
}

type Tab = 'odc' | 'art' | 'bad' | 'sug' | 'tw';
/** Artykuły z automatu artykułów (osobny feed, ta sama skrzynka i lista sugestii). */
let arts: Episode[] = cachedArticles()?.items ?? [];
/** Przyczyny zależności i nowe badania z automatu badań (docs/badania). */
let res = cachedResearch()?.items ?? [];

function creatorsHtml(): string {
  const list = creators();
  return `<p class="sm">Wybierz twórców z YouTube, których chcesz obserwować. Benjamin Cowen ma gotowe notatki z automatu. Dla innych kanałów analizę robi ten telefon Twoim darmowym kluczem Gemini.</p>
<ul class="cw-ul" style="list-style:none;padding:0">${list.map((c) => `<li class="row" style="min-height:44px"><span>${esc(c.name)}${isAuto(c.id) || c.id === COWEN_ID ? ' <span class="sm">· notatki z automatu</span>' : ' <span class="sm">· analiza na telefonie</span>'}</span><span class="cw-act" style="margin:0">${creatorMode() ? `<a class="cw-b${isAuto(c.id) ? '' : ' ok'}" href="${esc(autoChannelIssue(isAuto(c.id) ? '-' : '+', c.id, c.name))}" target="_blank" rel="noopener">${isAuto(c.id) ? 'Z automatu' : 'Do automatu'}</a>` : ''}<button class="cw-b" data-rm="${esc(c.id)}">Usuń</button></span></li>`).join('') || '<li class="sm">Nikogo nie obserwujesz.</li>'}</ul>
${list.length >= MAX_CREATORS ? `<p class="sm">Masz już ${MAX_CREATORS} kanałów, to maksimum. Usuń któryś, aby dodać nowy.</p>` : `<div class="cw-act"><input class="fld" id="cwAdd" placeholder="@kanał, nazwa albo link" style="flex:1;min-height:44px" aria-label="Dodaj kanał"><button class="cw-b ok" id="cwAddB">Dodaj</button></div>`}
${list.some((c) => c.id === COWEN_ID) ? '' : '<div class="cw-act"><button class="cw-b" id="cwCowen">Przywróć Benjamina Cowena</button></div>'}
<p class="sm" id="cwMsg"></p>
<div class="eb">Klucz Gemini (darmowy)</div>
<p class="sm">Limit: do ${MAX_PER_DAY} analiz na dobę (darmowy Gemini ogląda do 8 godzin filmów dziennie). Dziś: ${phoneBudget().used} z ${phoneBudget().max}.${learnedCap().pauseUntil ? ` Limit Google wyczerpany, odnowi się o ${new Date(learnedCap().pauseUntil).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}.` : ' Limit Google odnawia się codziennie ok. 9:00.'} Najnowsze odcinki idą pierwsze, reszta czeka w kolejce do 14 dni.</p>
<p class="sm">Załóż go na aistudio.google.com/apikey. Zostaje tylko na tym telefonie. Bez klucza zobaczysz nowe odcinki, ale bez analizy.</p>
<div class="cw-act"><input class="fld" id="cwKey" type="password" autocomplete="off" placeholder="${geminiKey() ? 'Klucz zapisany' : 'Wklej klucz'}" style="flex:1;min-height:44px" aria-label="Klucz Gemini"><button class="cw-b ok" id="cwKeyB">Zapisz</button>${geminiKey() ? '<button class="cw-b" id="cwKeyX">Usuń klucz</button>' : ''}</div>
${creatorMode() ? `<p class="sm" style="margin-top:8px">„Do automatu” otwiera gotowe zgłoszenie na GitHubie. Kliknij tam „Create”, a od następnej godziny bot ogląda każdy nowy odcinek tego kanału (Twój klucz, do 12 analiz na dobę, zmiana widoczna w aplikacji po ok. 30 min). <a href="${AUTO_EDIT_URL}" target="_blank" rel="noopener">Edytuj listę automatu na GitHubie →</a></p>` : ''}
${creatorMode()
  ? '<div class="row" style="min-height:48px;margin-top:8px"><span>Zalogowano jako autor</span><button class="cw-b" id="cwDevOff">Wyloguj</button></div>'
  : '<details style="margin-top:8px"><summary class="sm">Jestem autorem aplikacji</summary><div class="cw-act"><input class="fld" id="cwCode" type="password" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Kod autora" aria-label="Kod autora"><button class="cw-b ok" id="cwCodeB">Odblokuj</button></div><p class="sm" id="cwCodeMsg"></p></details>'}`;
}

function render(eps: Episode[], tab: Tab): string {
  const all = [...eps, ...arts, ...res], nSug = pendingSuggestions(all);
  const seg = `<div class="seg" id="cwSeg"><button data-cw="odc" class="${tab === 'odc' ? 'on' : ''}">Odcinki</button><button data-cw="art" class="${tab === 'art' ? 'on' : ''}">Artykuły</button><button data-cw="bad" class="${tab === 'bad' ? 'on' : ''}">Badania</button><button data-cw="sug" class="${tab === 'sug' ? 'on' : ''}">Sugestie${nSug ? ` (${nSug})` : ''}</button><button data-cw="tw" class="${tab === 'tw' ? 'on' : ''}">Obserwowani</button></div>`;
  const body = tab === 'tw' ? creatorsHtml() : tab === 'art' ? articlesHtml(arts) : tab === 'bad' ? researchHtml(res) : tab === 'odc'
    ? `<div class="row" style="margin-bottom:8px"><span class="sm" id="cwUpd">${lastRefresh ? `Sprawdzone ${new Date(lastRefresh).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}` : ''}</span><button class="cw-b" id="cwRefresh" aria-label="Sprawdź nowe odcinki">⟳ Odśwież</button></div>` +
      linkBox() + episodesHtml(eps)
    : suggestionsHtml(all);
  const foot = tab === 'art' ? 'Notatki robi darmowe AI (Groq) z tekstu artykułu. Liczby warto sprawdzić w oryginale.' : tab === 'bad' ? 'Przyczyny wymyśla i badania dobiera darmowe AI, czasem Claude. Skrypt sprawdza, czy cytat naprawdę jest w streszczeniu pracy.' : tab === 'sug' ? 'Sugestie robi AI z filmów, artykułów i badań. Liczby warto sprawdzić w źródle.' : 'Notatki robi AI, które ogląda cały film (obraz i dźwięk). Liczby z wykresów warto sprawdzić w odcinku.';
  return seg + `<div id="cwBody" style="margin-top:10px">${body}</div><p class="sm" style="margin-top:10px">${foot}</p>`;
}

/** Okienko: jak założyć własny darmowy klucz Gemini (zostaje tylko na tym telefonie). */
export function keyPopup(channel: string, after: () => void): void {
  window.__CM_SHEET2__?.('Twój klucz Gemini', `<p>Aby AI oglądało i notowało odcinki kanału <b>${esc(channel)}</b>, potrzebny jest Twój własny, darmowy klucz Gemini od Google.</p>
<ol class="cw-ul">
<li>Otwórz <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> i zaloguj się kontem Google.</li>
<li>Kliknij „Create API key”.</li>
<li>Skopiuj cały klucz i wklej go poniżej. Google zmienia wygląd kluczy, więc może zaczynać się różnie.</li>
</ol>
<div class="cw-act"><input class="fld" id="kpKey" type="password" autocomplete="off" placeholder="Wklej klucz" aria-label="Klucz Gemini"><button class="cw-b ok" id="kpSave">Zapisz</button></div>
<p class="sm" id="kpMsg">Klucz zostaje tylko na tym telefonie i liczy się do Twojego darmowego limitu. Nikt inny go nie używa.</p>
<div class="cw-act"><button class="cw-b" id="kpLater">Później</button></div>`);
  const $ = (id: string) => document.getElementById(id);
  $('kpLater')!.onclick = after;
  $('kpSave')!.onclick = () => {
    const k = ($('kpKey') as HTMLInputElement).value.trim(), msg = $('kpMsg')!;
    // Google zmienia format kluczy (dawniej „AIza…”), więc sprawdzamy tylko długość, a resztę mówi samo API
    if (k.length < 20 || /\s/.test(k)) { msg.textContent = 'To nie wygląda na cały klucz. Skopiuj go jeszcze raz w całości.'; return; }
    msg.textContent = 'Sprawdzam klucz…';
    fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': k } })
      .then((r) => {
        if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error('bad');
        setGeminiKey(k); after();
      })
      .catch((e: Error) => { msg.textContent = e.message === 'bad' ? 'Google nie przyjął tego klucza. Sprawdź, czy skopiowałeś cały.' : 'Brak połączenia. Spróbuj za chwilę.'; });
  };
}

let curTab: Tab = 'odc';
let srcTried = false;
const live = (): boolean => !!document.getElementById('cwSeg') && !!document.getElementById('sheet2')?.classList.contains('on');
let stopRun: (() => void) | null = null;
const RUN_TXT = 'Analizuję cały film (obraz i dźwięk), to trwa do 5 minut. Możesz zamknąć to okno, ale nie zamykaj aplikacji i nie przełączaj się na inną.';
onRunStatus((id, t) => { const el = document.querySelector<HTMLElement>(`[data-st="${CSS.escape(id)}"]`); if (el) el.textContent = t || RUN_TXT; });
/** Otwiera Wiadomości na wybranej zakładce (np. z alertu na Starcie). */
export function openInbox(tab: Tab): void { curTab = tab; open(); }

function open(): void {
  let shown: Episode[] = [];
  const show = (eps: Episode[], tab: Tab = curTab) => {
    curTab = tab; shown = eps;
    window.__CM_SHEET2__?.('Wiadomości', render(eps, tab));
    const $ = (id: string) => document.getElementById(id);
    document.querySelectorAll<HTMLElement>('#cwSeg [data-cw]').forEach((b) => (b.onclick = () => show(eps, b.dataset.cw as Tab)));
    const go = $('srcGo') as HTMLAnchorElement | null;
    if (go) {
      const url = $('srcUrl') as HTMLInputElement, typ = $('srcTyp') as HTMLSelectElement;
      const upd = () => { const v = url.value.trim(); go.href = /^https?:\/\/\S+\.\S+/.test(v) ? sourceIssue('+', v, typ.value as 'analiza' | 'news') : '#'; };
      url.oninput = upd; typ.onchange = upd;
      go.onclick = (ev) => { if (go.getAttribute('href') === '#') { ev.preventDefault(); window.__CM_TOAST__?.('Wklej link zaczynający się od https://'); } };
    }
    if (tab === 'art' && !cachedSources().length && !srcTried) (srcTried = true, loadSources()).then(() => { if (live() && curTab === 'art') show(eps, 'art'); }).catch(() => { /* offline */ });
    document.querySelectorAll<HTMLElement>('#cwBody [data-ef]').forEach((b) => (b.onclick = () => { epF = b.dataset.ef as EpF; saveF(EPF, epF); show(eps, 'odc'); }));
    document.querySelectorAll<HTMLElement>('#cwBody [data-sf]').forEach((b) => (b.onclick = () => { sgF = b.dataset.sf as SgF; saveF(SGF, sgF); show(eps, 'sug'); }));
    document.querySelectorAll<HTMLElement>('#cwBody [data-all]').forEach((b) => b.addEventListener('click', () => {
      (JSON.parse(b.dataset.all!) as string[]).forEach((k) => decide(k, 'ok'));
      setTimeout(() => show(eps, 'sug'), 50);
    }));
    document.querySelectorAll<HTMLElement>('#cwBody [data-dec]').forEach((b) => b.addEventListener('click', () => {
      decide(b.dataset.k!, (b.dataset.dec || null) as 'ok' | 'no' | null);
      setTimeout(() => show(eps, 'sug'), 50); // link „Akceptuj” zdąży otworzyć GitHuba
    }));
    const ar = $('artRefresh');
    if (ar) ar.onclick = () => {
      ar.textContent = '⟳ Sprawdzam…';
      const before = new Set(arts.map((e) => e.id));
      Promise.all([loadArticles(true), loadSources().catch(() => cachedSources())]).then(([a]) => {
        artRefresh = Date.now();
        arts = a.items; markSeen(arts);
        const n = arts.filter((e) => !before.has(e.id)).length;
        if (live()) show(cachedCowen()?.episodes ?? eps, 'art');
        window.__CM_TOAST__?.(n ? `Nowe artykuły: ${n}` : 'Brak nowych artykułów');
      }).catch(() => { ar.textContent = '⟳ Odśwież'; window.__CM_TOAST__?.('Brak połączenia z internetem'); });
    };
    const rf = $('cwRefresh');
    if (rf) rf.onclick = () => {
      rf.textContent = '⟳ Sprawdzam…';
      const before = new Set(eps.map((e) => e.id));
      loadCowen(true).then((x) => {
        lastRefresh = Date.now();
        const n = x.episodes.filter((e) => !before.has(e.id)).length;
        if (live()) show(x.episodes, 'odc');
        window.__CM_TOAST__?.(n ? `Nowe odcinki: ${n}` : 'Brak nowych odcinków');
      }).catch(() => { rf.textContent = '⟳ Odśwież'; window.__CM_TOAST__?.('Brak połączenia z internetem'); });
    };
    document.querySelectorAll<HTMLElement>('#cwBody [data-an]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.an!;
      const ep = eps.find((e) => e.id === id);
      const go = () => {
        if (!geminiKey()) { show(eps, 'odc'); return; }
        if ((busyIds.size || analyzingNow()) && !busyIds.has(id)) { window.__CM_TOAST__?.('Analizujemy jeden odcinek naraz. Poczekaj na poprzedni.'); return; }
        busyIds.add(id); errs.delete(id);
        show(eps, 'odc'); // ta sama lista co na ekranie, tylko karta dostaje „Analizuję…”
        analyzeNow(id).then((x) => {
          busyIds.delete(id);
          window.__CM_TOAST__?.('Analiza gotowa');
          if (live() && curTab === 'odc') show(x.episodes, 'odc');
        }).catch((er: Error) => {
          busyIds.delete(id); errs.set(id, er.message);
          if (live() && curTab === 'odc') show(cachedCowen()?.episodes ?? eps, 'odc');
        });
      };
      if (!geminiKey()) keyPopup(ep?.ch || 'Benjamin Cowen', () => { if (geminiKey()) go(); else open(); });
      else go();
    }));
    const lnk = $('lnkUrl') as HTMLInputElement | null, lnkGo = $('lnkGo');
    if (lnk && lnkGo) {
      const say = (t: string) => { linkMsg = t; const m = $('lnkMsg'); if (m) m.textContent = t || linkHint(); };
      const href = () => { const a = $('lnkGo'), ids = parseVideoLinks(linkDraft); if (a instanceof HTMLAnchorElement) a.href = ids.length ? filmIssue(ids, linkMeta) : '#'; };
      lnk.oninput = () => {
        linkDraft = lnk.value; say(''); href();
        for (const id of parseVideoLinks(linkDraft)) {
          if (id in linkMeta) continue;
          linkMeta[id] = undefined;
          videoMeta(id).then((m) => {
            if (m) linkMeta[id] = m; else delete linkMeta[id];
            if (m && linkOf(id)) { patchLink(id, m); if (live() && curTab === 'odc' && !busyIds.size) show(relinkCached().episodes, 'odc'); }
            if (!parseVideoLinks(linkDraft).includes(id)) return;
            href(); if (m) say(parseVideoLinks(linkDraft).map((x) => linkMeta[x]?.title).filter(Boolean).join(' · '));
          }).catch((e: Error) => { delete linkMeta[id]; if (parseVideoLinks(linkDraft).includes(id)) say(e.message); });
        }
      };
      lnkGo.onclick = (ev) => {
        const gh = creatorMode(), all = parseVideoLinks(linkDraft);
        const ids = all.filter((id) => !eps.some((e) => e.id === id && !e.pending));
        if (!ids.length) { ev.preventDefault(); window.__CM_TOAST__?.(all.length ? 'Ten film jest już przeanalizowany' : 'Wklej link do filmu z YouTube'); return; }
        if (gh) (lnkGo as HTMLAnchorElement).href = filmIssue(ids, linkMeta);
        addLinks(ids, linkMeta, gh);
        linkDraft = ''; linkMsg = '';
        // odsłaniamy dodane filmy, gdy filtr by je ukrył; link zdąży otworzyć GitHuba
        if (epF === 'done') { epF = 'all'; saveF(EPF, epF); }
        const next = relinkCached().episodes;
        const go = () => { show(next, 'odc'); if (!gh && geminiKey()) analyzePending().then((ok) => { if (ok && live() && curTab === 'odc') show(cachedCowen()?.episodes ?? next, 'odc'); }); };
        if (!gh && !geminiKey()) keyPopup(linkMeta[ids[0]]?.ch ?? 'YouTube', () => { open(); if (geminiKey()) go(); });
        else setTimeout(go, 50);
      };
    }
    document.querySelectorAll<HTMLElement>('#cwBody [data-unlink]').forEach((b) => (b.onclick = () => { removeLink(b.dataset.unlink!); errs.delete(b.dataset.unlink!); show(relinkCached().episodes, 'odc'); }));
    const reload = () => loadCowen(true).then((x) => show(x.episodes, 'tw')).catch(() => show(eps, 'tw'));
    document.querySelectorAll<HTMLElement>('#cwBody [data-rm]').forEach((b) => (b.onclick = () => { setCreators(creators().filter((c) => c.id !== b.dataset.rm)); reload(); }));
    const add = $('cwAddB');
    if (add) add.onclick = () => {
      const inp = $('cwAdd') as HTMLInputElement, msg = $('cwMsg')!;
      msg.textContent = 'Szukam kanału…';
      resolveChannel(inp.value).then((c) => {
        if (creators().some((x) => x.id === c.id)) { msg.textContent = 'Ten kanał już jest na liście.'; return; }
        setCreators([...creators(), c]);
        // Kanał spoza automatu i brak klucza: okienko z instrukcją, bez klucza nie będzie analiz
        if (!geminiKey() && !isAuto(c.id)) keyPopup(c.name, reload); else reload();
      }).catch((e: Error) => { msg.textContent = e.message || 'Nie udało się dodać kanału.'; });
    };
    const cw = $('cwCowen');
    if (cw) cw.onclick = () => { setCreators([{ id: COWEN_ID, name: 'Benjamin Cowen' }, ...creators()]); reload(); };
    const kb = $('cwKeyB');
    if (kb) kb.onclick = () => { const v = ($('cwKey') as HTMLInputElement).value; if (v.trim()) { setGeminiKey(v); show(eps, 'tw'); } };
    const kx = $('cwKeyX');
    if (kx) kx.onclick = () => { setGeminiKey(''); show(eps, 'tw'); };
    const off = $('cwDevOff');
    if (off) off.onclick = () => { setCreatorMode(false); show(eps, 'tw'); };
    const cb = $('cwCodeB');
    if (cb) cb.onclick = () => {
      const inp = $('cwCode') as HTMLInputElement;
      const code = inp.value;
      inp.value = ''; // kod nie zostaje w polu ani nigdzie w pamięci telefonu
      unlockAuthor(code).then((ok) => {
        if (ok) show(eps, 'tw'); else $('cwCodeMsg')!.textContent = 'Nieprawidłowy kod.';
      });
    };
  };
  const c = cachedCowen();
  show(c?.episodes ?? []);
  // Start i koniec analizy (też automatycznej) przełączają przyciski „Analizuj” na tej samej liście.
  stopRun?.(); stopRun = onRunChange(() => { if (live() && curTab === 'odc') show(busyIds.size ? shown : cachedCowen()?.episodes ?? shown, 'odc'); });
  if (c) { markSeen(c.episodes); setBadge(0); }
  markSeen(arts); markSeen(res);
  loadResearch().then((r) => {
    const fresh = r.items.some((x) => !res.some((y) => y.id === x.id));
    res = r.items; markSeen(res);
    if (fresh && live() && curTab !== 'tw') show(cachedCowen()?.episodes ?? c?.episodes ?? []);
  }).catch(() => { /* zostaje pamięć */ });
  loadSources().catch(() => { /* offline */ });
  loadArticles().then((a) => {
    const fresh = a.items.some((x) => !arts.some((y) => y.id === x.id));
    arts = a.items; markSeen(arts);
    if (fresh && live() && curTab !== 'tw') show(cachedCowen()?.episodes ?? c?.episodes ?? []);
  }).catch(() => { /* zostaje pamięć */ });
  loadCowen().then((x) => {
    if (live() && curTab !== 'tw' && (!c || x.at !== c.at)) show(x.episodes);
    markSeen(x.episodes); setBadge(0);
    return analyzePending().then((done) => {
      if (done && live() && curTab !== 'tw') { const n = cachedCowen(); if (n) { show(n.episodes); markSeen(n.episodes); } }
    });
  }).catch(() => { /* zostaje pamięć */ });
}

declare global { interface Window { __CM_SHEET2__?: (t: string, h: string) => void } }

/** Dodaje ikonkę wiadomości obok lupy i co 30 min odświeża znaczek nowych odcinków. */
export function mountCowenButton(): void {
  const brief = document.getElementById('briefBtn');
  if (!brief || document.getElementById('cowenBtn')) return;
  const b = document.createElement('button');
  b.className = 'ib';
  b.id = 'cowenBtn';
  b.setAttribute('aria-label', 'Wiadomości: odcinki obserwowanych twórców');
  b.innerHTML = ICON;
  brief.before(b);
  b.onclick = open;
  const badge = (eps: Episode[]) => setBadge(unseenCount(eps) + unseenCount(arts) + unseenCount(res));
  const tick = () => Promise.allSettled([loadOdds(), loadArticles().then((a) => { arts = a.items; }), loadResearch().then((r) => { res = r.items; })])
    .then(() => { if (creatorMode()) { loadStan().catch(() => { /* offline */ }); loadWybor().then(applyWybor).catch(() => { /* offline */ }); } return loadCowen(); })
    .then((x) => { badge(x.episodes); return analyzePending(); })
    .then((done) => { const n = done ? cachedCowen() : null; if (n) badge(n.episodes); })
    .catch(() => { /* offline */ });
  const c = cachedCowen();
  if (c) badge(c.episodes);
  setTimeout(tick, 4000);
  setInterval(tick, 30 * 60_000);
  // odcinki odrzucone przez przeciążenie Google: sprawdzamy co 5 min, czy minął termin ponowienia
  setInterval(() => { retryOverloaded().then((ok) => { const n = ok ? cachedCowen() : null; if (n) badge(n.episodes); }).catch(() => { /* offline */ }); }, 5 * 60_000);
}
