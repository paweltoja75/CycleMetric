/**
 * Wiadomości od Benjamina Cowena: notatki z odcinków przygotowane przez automat
 * (GitHub Actions + Gemini, docs/cowen/feed.json w repo) oraz świeże odcinki z RSS YouTube,
 * które automat jeszcze analizuje. Bez klucza, wynik w pamięci telefonu.
 */
import { fetchWithTimeout } from './dataClient';
import { type Video } from './streetData';
import { COWEN_ID, normSugg, analyzeManual, analyzeNext, analyzingNow, creatorFeeds, creatorMode, creators, dueLinkVideo, dueRetry, geminiKey, interruptedRun, localAnalyses, notifyRun } from './creators';
import { applyLinks, linkOf, links, type QueueItem } from './videoLinks';
export { interruptedRun };

export const FEED_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/cowen/feed.json';
/** Kanały, które ogląda automat w repo (tych telefon nie analizuje sam). */
export const AUTO_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/cowen/kanaly.json';
export const AUTO_EDIT_URL = 'https://github.com/paweltoja75/CycleMetric/edit/main/docs/cowen/kanaly.json';
const KEY = 'cm_cowen_v1';
const SEEN = 'cm_cowen_seen';
const TTL = 30 * 60_000;
const PENDING_DAYS = 14;

/** Gdzie w aplikacji umieścić sugestię (bot wskazuje według docs/cowen/mapa-aplikacji.json). */
export interface Place {
  gdzie?: string; laczy_z?: string; forma?: string;
  /** nowe | rozszerza | juz_jest: czy automat znalazł to już w aplikacji (scripts/znane.py) */
  status?: string;
  /** istniejąca karta, którą sugestia rozszerza */
  istnieje?: string;
}
export interface Section extends Place { sekcja?: string; co_wyjasnia?: string; sugestia?: string }
export interface Idea extends Place { pomysl?: string; dane_darmowe?: string; priorytet?: string }
export interface Episode {
  id: string; title: string; date: string; url: string; thumb: string; note?: string;
  teza?: string; nastawienie?: string; horyzont?: string; streszczenie?: string;
  punkty?: string[]; wskazniki?: Array<{ n: string; o?: string; i?: string; nowy?: boolean }>;
  scenariusze?: string[]; sekcje?: Section[]; pomysly?: Idea[];
  /** true = odcinek jest już na YouTube, ale automat go jeszcze nie przeanalizował */
  pending?: boolean;
  /** ID kanału YouTube (UC…) */
  chId?: string;
  /** nazwa kanału (brak = Benjamin Cowen) */
  ch?: string;
  /** oś czasu z analizy na telefonie */
  oc?: string[];
  /** analiza zrobiona na tym telefonie */
  local?: boolean;
  /** szczegóły analizy usunięte, by zrobić miejsce; zostaje informacja, że odcinek jest przeanalizowany */
  skrot?: boolean;
  /** liczby twórcy vs odczyty aplikacji (analiza na telefonie) */
  porownanie?: Array<{ wskaznik?: string; u_tworcy?: string; w_cyclemetric?: string; wniosek?: string }>;
  /** dane, których aplikacji brakuje do lepszego odtworzenia analizy */
  dane?: Array<Place & { dane?: string; po_co?: string; zrodlo_darmowe?: string }>;
  /** dokładny czas publikacji (ISO z YouTube), do sortowania od najnowszych */
  pub?: string;
  /** wpis z automatu artykułów (docs/artykuly): artykuł analityka albo dzienny przegląd newsów */
  kind?: 'art' | 'digest' | 'bad';
  /** liczby wyjęte z artykułu („co: wartość”) */
  liczby?: string[];
  /** przegląd newsów: najważniejsze wiadomości doby */
  najwazniejsze?: Array<{ t: string; w?: string; u?: string }>;
  /** automat artykułów: czy tezy zgadzają się z bieżącymi danymi aplikacji */
  zgodnosc?: string;
  /** scenariusze „jeśli → to” z kierunkiem i mierzalnymi warunkami (src/math/expertScenarios.ts) */
  scen?: unknown;
  /** film dodany linkiem: kiedy (ISO), czy brak daty publikacji, czy ogląda go automat i stan jego kolejki */
  dodano?: string;
  bezDaty?: boolean;
  auto?: boolean;
  kolejka?: QueueItem;
}
export interface CowenCache { at: number; episodes: Episode[]; queue?: QueueItem[] }

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export function parseFeed(j: unknown): Episode[] {
  const eps = (j as { episodes?: unknown[] })?.episodes;
  if (!Array.isArray(eps)) return [];
  return eps.filter((e): e is Episode => !!e && typeof (e as Episode).id === 'string' && typeof (e as Episode).title === 'string')
    .map((e) => ({ ...e, thumb: e.thumb || thumb(e.id), url: e.url || `https://www.youtube.com/watch?v=${e.id}` }));
}

/** Kolejka filmów z linku, które ogląda automat. */
export function parseQueue(j: unknown): QueueItem[] {
  const q = (j as { kolejka?: unknown[] })?.kolejka;
  return Array.isArray(q) ? q.filter((x): x is QueueItem => !!x && /^[\w-]{11}$/.test((x as QueueItem).id) && typeof (x as QueueItem).dodano === 'string') : [];
}

/** Łączy przeanalizowane odcinki z RSS: nowe filmy (bez Shorts, do 14 dni) trafiają na górę jako „w analizie”. */
export function mergeEpisodes(done: Episode[], rss: Video[], now = Date.now()): Episode[] {
  const have = new Set(done.map((e) => e.id));
  // świeże (do 14 dni) oraz zawsze 2 najnowsze filmy każdego kanału, żeby rzadko nagrywający też byli widoczni
  const newest = new Set<string>();
  const byCh = new Map<string, Video[]>();
  for (const v of rss) if (!v.short) byCh.set(v.ch, [...(byCh.get(v.ch) ?? []), v]);
  for (const list of byCh.values()) list.sort((a, b) => b.t - a.t).slice(0, 2).forEach((v) => newest.add(v.id));
  const pending: Episode[] = rss
    .filter((v) => !v.short && !have.has(v.id) && (now - v.t < PENDING_DAYS * 86_400_000 || newest.has(v.id)))
    .map((v) => ({ id: v.id, title: v.title, ch: v.ch, date: new Date(v.t).toISOString().slice(0, 10), pub: new Date(v.t).toISOString(), url: `https://www.youtube.com/watch?v=${v.id}`, thumb: thumb(v.id), pending: true }));
  // zawsze od najnowszego do najstarszego według dokładnego czasu publikacji, bez względu na kanał i stan analizy
  const exact = new Map(rss.map((v) => [v.id, v.t]));
  const when = (e: Episode): number => exact.get(e.id) ?? (e.pub ? Date.parse(e.pub) : NaN);
  const ts = (e: Episode): number => { const t = when(e); return Number.isFinite(t) ? t : Date.parse(e.date + 'T12:00:00Z') || 0; };
  return [...pending, ...done].sort((a, b) => ts(b) - ts(a) || a.title.localeCompare(b.title));
}

/** Ostatnia lista w pamięci: gdy zapis do localStorage się nie zmieści, nie wracamy do starej kopii. */
let memCache: CowenCache | null = null;
export function cachedCowen(): CowenCache | null {
  let stored: CowenCache | null = null;
  try { stored = JSON.parse(localStorage.getItem(KEY) || 'null') as CowenCache | null; } catch { stored = null; }
  return memCache && (!stored || memCache.at >= stored.at) ? memCache : stored;
}

/** Zapis listy; gdy pamięć telefonu jest pełna, zapisujemy wersję bez osi czasu i długich list, a w ostateczności usuwamy starą kopię. */
export function saveCowen(out: CowenCache): void {
  memCache = out;
  const slim = (e: Episode): Episode => ({ ...e, oc: undefined, scenariusze: e.scenariusze?.slice(0, 5), punkty: e.punkty?.slice(0, 8) });
  for (const v of [out, { ...out, episodes: out.episodes.map(slim) }, { ...out, episodes: out.episodes.slice(0, 30).map(slim) }]) {
    try { localStorage.setItem(KEY, JSON.stringify(v)); return; } catch { /* za duże, próbujemy mniejszą wersję */ }
  }
  try { localStorage.removeItem(KEY); } catch { /* brak dostępu */ }
}

/** Nowe filmy kanałów, których RSS tym razem nie odpowiedział, bierzemy z poprzedniej listy (żeby „Do analizy” nie znikało). */
export function keepPending(prev: Episode[], rss: Video[], done: Episode[], now = Date.now()): Episode[] {
  const okCh = new Set(rss.map((v) => v.ch));
  const have = new Set([...done.map((e) => e.id), ...rss.map((v) => v.id)]);
  return prev.filter((e) => e.pending && !e.dodano && !okCh.has(e.ch || 'Benjamin Cowen') && !have.has(e.id) && now - Date.parse(e.pub || e.date + 'T12:00:00Z') < 30 * 86_400_000);
}

/** Odcinki z automatu pokazujemy tylko dla kanałów, które ten użytkownik obserwuje; filmy z linku temu, kto je dodał. */
export function filterRepo(eps: Episode[], followed: Array<{ id: string }>, mine: (e: Episode) => boolean = () => false): Episode[] {
  return eps.filter((e) => mine(e) || (!!e.chId || !e.dodano) && followed.some((x) => x.id === (e.chId || COWEN_ID)));
}

export async function loadCowen(force = false): Promise<CowenCache> {
  const c = cachedCowen();
  if (c && !force && Date.now() - c.at < TTL) return c;
  const list = creators();
  const bust = '?t=' + Math.floor(Date.now() / TTL);
  const [f, r, a] = await Promise.allSettled([
    fetchWithTimeout(FEED_URL + bust, 12000).then((x) => x.json()).then((j) => ({ eps: parseFeed(j), queue: parseQueue(j) })),
    creatorFeeds(list),
    fetchWithTimeout(AUTO_URL + bust, 8000).then((x) => x.json() as Promise<Array<{ id: string }>>),
  ]);
  if (f.status === 'rejected' && r.status === 'rejected' && c) return c;
  if (a.status === 'fulfilled' && Array.isArray(a.value)) autoIds = new Set(a.value.map((x) => x.id));
  const author = creatorMode();
  const repo = filterRepo(f.status === 'fulfilled' ? f.value.eps : (c?.episodes ?? []).filter((e) => !e.pending && !e.local), list, (e) => !!linkOf(e.id) || (author && !!e.dodano));
  const local = Object.values(localAnalyses()).filter((e) => list.some((x) => x.name === e.ch) || !!linkOf(e.id));
  const queue = f.status === 'fulfilled' ? f.value.queue : c?.queue ?? [];
  const done = [...repo, ...local.filter((e) => !repo.some((x) => x.id === e.id))];
  const rss = r.status === 'fulfilled' ? r.value : [];
  const kept = keepPending(c?.episodes ?? [], rss, done);
  const merged = mergeEpisodes(done, rss);
  const out: CowenCache = { at: Date.now(), queue, episodes: applyLinks([...merged, ...kept], links(), author ? queue : queue.filter((x) => linkOf(x.id))) };
  saveCowen(out);
  lastVideos = r.status === 'fulfilled' ? r.value : lastVideos;
  repoIds = new Set(repo.map((e) => e.id));
  return out;
}

let lastVideos: Video[] = [];
let repoIds = new Set<string>();
let autoIds = new Set<string>([COWEN_ID]);
let busy = false;
/** Telefon analizuje (własnym kluczem Gemini) tylko kanały, których nie ogląda automat w repo. */
export async function analyzePending(): Promise<boolean> {
  if (await retryOverloaded()) return true; // filmy z linku i ponowienia mają pierwszeństwo
  if (busy) return false;
  busy = true;
  try {
    const byName = new Map(creators().map((c) => [c.name, c.id]));
    const mine = lastVideos.filter((v) => !autoIds.has(byName.get(v.ch) ?? '') && !repoIds.has(v.id));
    const e = await analyzeNext(mine, repoIds);
    if (e) await loadCowen(true);
    return !!e;
  } catch { return false; } finally { busy = false; }
}

/** Ręczna analiza jednego odcinka (strzałka „Analizuj” na karcie). Po sukcesie odświeża listę. */
export async function analyzeNow(id: string): Promise<CowenCache> {
  const ep = cachedCowen()?.episodes.find((e) => e.id === id);
  const v: Video | undefined = lastVideos.find((x) => x.id === id) ??
    (ep ? { id, title: ep.title, ch: ep.ch || 'Benjamin Cowen', t: Date.parse(ep.date + 'T12:00:00Z'), views: 0, short: false } : undefined);
  if (!v) throw new Error('Nie znalazłem tego odcinka. Odśwież listę.');
  busy = true;
  let e: Episode;
  try { e = await analyzeManual(v); } finally { busy = false; }
  const out = await loadCowen(true).catch(() => cachedCowen() ?? { at: Date.now(), episodes: [] });
  // Gotowa analiza musi być na liście, nawet gdy RSS albo zapis zawiodły (inaczej wraca przycisk i limit przepada po cichu).
  const i = out.episodes.findIndex((x) => x.id === id);
  if (i < 0 || out.episodes[i].pending) {
    const episodes = i < 0 ? [e, ...out.episodes] : out.episodes.map((x, k) => (k === i ? e : x));
    const fixed = { ...out, episodes };
    saveCowen(fixed);
    return fixed;
  }
  return out;
}

/** Lista po dodaniu albo usunięciu filmu z linku, bez czekania na sieć. */
export function relinkCached(): CowenCache {
  const c = cachedCowen() ?? { at: 0, episodes: [] };
  const out = { ...c, episodes: applyLinks(c.episodes.filter((e) => !(e.pending && e.dodano)), links(), creatorMode() ? c.queue ?? [] : (c.queue ?? []).filter((x) => linkOf(x.id))) };
  saveCowen(out);
  return out;
}

/** Następny film z linku albo odcinek, który odbił się od przeciążenia Google (jeden naraz, gdy aplikacja jest otwarta). */
export async function retryOverloaded(): Promise<boolean> {
  const v = dueLinkVideo(repoIds) ?? dueRetry();
  if (!v || busy || analyzingNow() || !geminiKey()) return false;
  busy = true;
  try { await analyzeManual(v); } catch { return false; } finally { busy = false; notifyRun(); }
  await loadCowen(true).catch(() => null);
  notifyRun();
  return true;
}

/** Czy ten kanał ogląda automat w repo. */
export const isAuto = (id: string): boolean => autoIds.has(id);

/** Klucz „widziany” zależy też od stanu analizy, więc gotowa analiza znów zapala znaczek. */
const seenKey = (e: Episode) => e.id + (e.pending ? ':p' : ':a');

export function seenSet(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN) || '[]') as string[]); } catch { return new Set(); }
}
export function unseenCount(eps: Episode[], seen = seenSet()): number {
  return eps.filter((e) => !seen.has(seenKey(e))).length;
}
export function markSeen(eps: Episode[]): void {
  const s = seenSet();
  eps.forEach((e) => s.add(seenKey(e)));
  try { localStorage.setItem(SEEN, JSON.stringify([...s].slice(-300))); } catch { /* pełna pamięć */ }
}

/** Wszystkie sugestie usprawnień z odcinków, pogrupowane po sekcji aplikacji. */
export interface Sugg { text: string; ep: Episode; place?: Place }
const placeOf = (x: Place): Place | undefined => (x.gdzie || x.laczy_z || x.forma || x.istnieje || x.status ? { gdzie: x.gdzie, laczy_z: x.laczy_z, forma: x.forma, status: x.status, istnieje: x.istnieje } : undefined);
/** Sugestia, którą automat sam oznaczył jako już istniejącą w aplikacji. */
export const isKnown = (x: Place): boolean => /^ju[zż][ _]jest$/i.test((x.status ?? '').trim());
/**
 * Sugestie pogrupowane po sekcji. Pomijamy te, które automat oznaczył „juz_jest”, i powtórki tej samej
 * sugestii z kolejnych odcinków (zostaje najstarsza, żeby nie zgubić już podjętej decyzji).
 */
export function suggestionsBySection(eps: Episode[]): Array<[string, Sugg[]]> {
  const by = new Map<string, Sugg[]>();
  const dec = decisions();
  const seen = new Map<string, Sugg>();
  const add = (k: string, text: string, ep: Episode, place?: Place) => {
    if (!text || (place && isKnown(place))) return;
    const n = normSugg(text);
    const prev = n ? seen.get(n) : undefined;
    // powtórka: zostaje ta, o której już zdecydowano, a gdy żadna, starsza
    if (prev) {
      const keepNew = !dec[suggKey(prev.ep.id, prev.text)] && (!!dec[suggKey(ep.id, text)] || ep.date < prev.ep.date);
      if (!keepNew) return;
      for (const l of by.values()) { const i = l.indexOf(prev); if (i >= 0) l.splice(i, 1); }
    }
    const s: Sugg = { text, ep, place };
    if (n) seen.set(n, s);
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(s);
  };
  for (const e of eps) {
    for (const s of e.sekcje ?? []) add(s.sekcja || 'Inne', s.sugestia ?? '', e, placeOf(s));
    for (const x of e.dane ?? []) add('Dane do pozyskania', (x.dane ?? '') + (x.po_co ? ` · po co: ${x.po_co}` : '') + (x.zrodlo_darmowe ? ` · źródło: ${x.zrodlo_darmowe}` : ''), e, placeOf(x));
    for (const p of e.pomysly ?? []) if (!isKnown(p)) add('Nowe pomysły', (p.priorytet ? `[${p.priorytet}] ` : '') + (p.pomysl ?? '') + (p.dane_darmowe ? ` · dane: ${p.dane_darmowe}` : ''), e, placeOf(p));
  }
  return [...by.entries()].filter(([, v]) => v.length).sort((a, b) => b[1].length - a[1].length);
}

/* ---------- Akceptacja sugestii (bez AI): decyzja zostaje w telefonie, akceptacja otwiera zgłoszenie na GitHubie ---------- */
const DEC = 'cm_cowen_dec';
export type Decision = 'ok' | 'no';
export const ISSUES_NEW = 'https://github.com/paweltoja75/CycleMetric/issues/new';

export function suggKey(epId: string, text: string): string {
  let h = 0;
  for (const c of epId + '|' + text) h = (h * 31 + c.charCodeAt(0)) | 0;
  return epId + ':' + (h >>> 0).toString(36);
}
export function decisions(): Record<string, Decision> {
  try { return JSON.parse(localStorage.getItem(DEC) || '{}') as Record<string, Decision>; } catch { return {}; }
}
export function decide(key: string, d: Decision | null): void {
  const all = decisions();
  if (d) all[key] = d; else delete all[key];
  try { localStorage.setItem(DEC, JSON.stringify(all)); } catch { /* pełna pamięć */ }
}
/** Link do gotowego zgłoszenia (issue) na GitHubie: wystarczy kliknąć „Create”. */
export function issueUrl(section: string, text: string, ep: Episode, place?: Place): string {
  const title = `[Sugestia Cowen] ${section}: ${text}`.slice(0, 120);
  const where = place
    ? ['', place.gdzie ? `**Gdzie w aplikacji:** ${place.gdzie}` : '', place.laczy_z ? `**Łączy się z:** ${place.laczy_z}` : '', place.forma ? `**Forma:** ${place.forma}` : '', place.istnieje ? `**Rozszerza istniejące:** ${place.istnieje}` : '',
      '_Przy wdrożeniu sprawdź, czy to miejsce jest trafne. Jeśli lepiej pasuje gdzie indziej (obok podobnych danych), przenieś i scal._'].filter(Boolean)
    : [];
  const from = ep.kind === 'bad' ? '**Z badania zależności:**' : ep.kind ? `**Z artykułu (${ep.ch ?? ''}):**` : '**Z odcinka:**';
  const body = [`**Sekcja:** ${section}`, `**Sugestia:** ${text}`, ...where, '', `${from} [${ep.title}](${ep.url}) (${ep.date})`,
    ep.note ? `**${ep.kind ? 'Notatka' : 'Notatka i transkrypcja'}:** ${ep.note}` : '', ep.teza ? `**Teza${ep.kind ? '' : ' odcinka'}:** ${ep.teza}` : '', '',
    '_Zaakceptowane w aplikacji CycleMetric (Wiadomości → Sugestie)._'].filter((x) => x !== null).join('\n');
  return `${ISSUES_NEW}?labels=sugestia-cowen&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

/** GitHub odrzuca za długie adresy „nowego zgłoszenia”; trzymamy się bezpiecznie poniżej ~8 KB. */
export const ISSUE_URL_MAX = 7500;
export interface BulkItem { section: string; text: string; ep: Episode; place?: Place; key: string }
export interface BulkPart { url: string; keys: string[] }

const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
/** Treść zgłoszenia zbiorczego: każda sugestia rozpisana osobno (sekcja, miejsce, forma, źródło), notatki źródeł raz na dole. */
function bulkUrl(items: BulkItem[], noteMax: number): string {
  const srcs: Episode[] = [];
  for (const it of items) if (!srcs.includes(it.ep)) srcs.push(it.ep);
  const secs = [...new Set(items.map((i) => i.section))];
  const title = cut(`[Sugestia Cowen] Pakiet ${items.length} sugestii: ${secs.join(', ')}`, 120);
  const one = (it: BulkItem, i: number) => [`### ${i + 1}. ${it.section}`, `**Sugestia:** ${it.text}`,
    it.place?.gdzie ? `**Gdzie w aplikacji:** ${it.place.gdzie}` : '', it.place?.laczy_z ? `**Łączy się z:** ${it.place.laczy_z}` : '', it.place?.forma ? `**Forma:** ${it.place.forma}` : '', it.place?.istnieje ? `**Rozszerza istniejące:** ${it.place.istnieje}` : '',
    `**Źródło:** [${srcs.indexOf(it.ep) + 1}] ${it.ep.title} (${it.ep.date})`].filter(Boolean).join('\n');
  const src = (e: Episode, i: number) => [`**[${i + 1}] ${e.kind === 'bad' ? 'Badanie zależności' : e.kind ? `Artykuł (${e.ch ?? ''})` : 'Odcinek'}:** [${e.title}](${e.url}) (${e.date})`,
    e.note && noteMax ? `${e.kind ? 'Notatka' : 'Notatka i transkrypcja'}: ${e.note}` : '', e.teza && noteMax ? `Teza: ${cut(e.teza, noteMax)}` : ''].filter(Boolean).join('\n');
  const body = [`Zgłoszenie zbiorcze: ${items.length} sugestii zaakceptowanych naraz. Każdą wdrażaj osobno, jak pojedyncze zgłoszenie.`,
    '_Przy wdrożeniu sprawdź, czy wskazane miejsca są trafne. Jeśli coś lepiej pasuje gdzie indziej (obok podobnych danych), przenieś i scal._', '',
    items.map(one).join('\n\n'), '', '## Źródła', srcs.map(src).join('\n\n'), '',
    '_Zaakceptowane w aplikacji CycleMetric (Wiadomości → Sugestie → Akceptuj wszystkie)._'].join('\n');
  return `${ISSUES_NEW}?labels=sugestia-cowen&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

/**
 * „Akceptuj wszystkie”: jak najmniej zgłoszeń, każde z kompletem rozpisanych sugestii.
 * Gdy wszystko nie mieści się w jednym adresie, dzielimy na kolejne pakiety (bez obcinania sugestii).
 * Pojedyncza sugestia z bardzo długą tezą dostaje skróconą tezę (link do źródła zostaje).
 */
export function bulkIssues(items: BulkItem[], max = ISSUE_URL_MAX): BulkPart[] {
  const parts: BulkPart[] = [];
  const fit = (g: BulkItem[]) => [400, 150, 0].map((n) => bulkUrl(g, n)).find((u) => u.length <= max);
  let cur: BulkItem[] = [];
  for (const it of items) {
    if (cur.length && !fit([...cur, it])) { parts.push({ url: fit(cur)!, keys: cur.map((c) => c.key) }); cur = []; }
    cur.push(it);
  }
  if (cur.length) parts.push({ url: fit(cur) ?? bulkUrl(cur, 0).slice(0, max).replace(/%[0-9A-F]?$/i, ''), keys: cur.map((c) => c.key) });
  return parts;
}

/** Zgłoszenie, które workflow „Lista kanałów automatu” zamienia na zmianę w docs/cowen/kanaly.json. */
export function autoChannelIssue(op: '+' | '-', id: string, name: string): string {
  const title = `[kanał${op}] ${id} ${name}`.slice(0, 120);
  const body = op === '+' ? `Dodaj kanał „${name}” do automatu: każdy nowy odcinek będzie oglądany i notowany.` : `Usuń kanał „${name}” z automatu.`;
  return `https://github.com/paweltoja75/CycleMetric/issues/new?labels=kanal-automatu&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body + '\n\n_Z aplikacji CycleMetric (Wiadomości → Twórcy). Kliknij „Create”, resztę zrobi automat._')}`;
}
