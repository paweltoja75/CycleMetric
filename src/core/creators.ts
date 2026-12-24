/**
 * Własni twórcy z YouTube: każdy użytkownik wybiera kanały, które obserwuje.
 * Benjamin Cowen jest domyślny i ma gotowe notatki z automatu w repo.
 * Inne kanały: nowe odcinki z RSS, a analizę robi telefon własnym darmowym kluczem Gemini
 * (klucz i wyniki zostają tylko na tym telefonie).
 */
import { fetchWithTimeout } from './dataClient';
import { appSnapshotText } from './appSnapshot';
import { parseYtFeed, type Video } from './streetData';
import type { Episode } from './cowenFeed';
import { dueLink, failKind, linkFailed, linkOf, parsePublished, type LinkMeta } from './videoLinks';

export const COWEN_ID = 'UCRvqjQPSeaWn-uEx-w0XOIg';
export interface Creator { id: string; name: string }
const CH_KEY = 'cm_creators_v1';
const GKEY = 'cm_gemini_key';
const AN_KEY = 'cm_yt_an_v1';
const CREATOR_MODE = 'cm_creator_mode';
const MAX_STORED = 80; // krótkie wpisy „przeanalizowane” zajmują mało miejsca
/** Darmowy Gemini: najwyżej 8 godzin filmów z YouTube na dobę na klucz. 8 odcinków (zwykle 15–40 min) zostawia zapas. */
export const MAX_PER_DAY = 8;
/** Więcej kanałów = dłuższa kolejka; przy 10 nowe odcinki zwykle mieszczą się w dobowym limicie. */
export const MAX_CREATORS = 10;

const ls = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v == null ? d : (JSON.parse(v) as T); } catch { return d; } },
  set(k: string, v: unknown): void { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* pełna pamięć */ } },
};

export function creators(): Creator[] { return ls.get<Creator[]>(CH_KEY, [{ id: COWEN_ID, name: 'Benjamin Cowen' }]); }
export function setCreators(c: Creator[]): void { ls.set(CH_KEY, c); }
export function geminiKey(): string { return ls.get(GKEY, ''); }
export function setGeminiKey(k: string): void { ls.set(GKEY, k.trim()); }
/** Tryb twórcy aplikacji: przycisk Akceptuj otwiera zgłoszenie na GitHubie repozytorium CycleMetric. */
export function creatorMode(): boolean { return ls.get(CREATOR_MODE, false); }
export function setCreatorMode(on: boolean): void { ls.set(CREATOR_MODE, on); }
/**
 * Kod autora: w aplikacji jest tylko skrót SHA-256 kodu, nie sam kod.
 * Prawdziwą ochroną jest GitHub: zmiany automatu przyjmuje tylko konto właściciela repo,
 * więc kod odblokowuje jedynie przyciski, które otwierają zgłoszenia.
 */
const AUTHOR_HASH = '6cad5ae2de1de9c88023bf42f2fadbafd5c4e49c1e6c18ed7d0c400d9e72a670';
export async function sha256hex(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function unlockAuthor(code: string): Promise<boolean> {
  const ok = (await sha256hex(code.trim().toUpperCase())) === AUTHOR_HASH;
  if (ok) setCreatorMode(true);
  return ok;
}

export type ChannelQuery = { id?: string; handle?: string; video?: string; name?: string };

/** Rozpoznaje: ID „UC…”, link do kanału, @nazwę, link do filmu albo zwykłą nazwę (szukanie). */
export function parseChannelInput(s: string): ChannelQuery | null {
  const t = s.trim();
  if (!t) return null;
  const id = t.match(/(UC[\w-]{22})/)?.[1];
  if (id) return { id };
  const h = t.match(/@([\w.\-]{3,40})/)?.[1];
  if (h) return { handle: h };
  const v = t.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/)([\w-]{11})/)?.[1];
  if (v) return { video: v };
  const c = t.match(/youtube\.com\/(?:c|user)\/([^/?#\s]+)/)?.[1];
  if (c) return { handle: decodeURIComponent(c) };
  if (/^[\w.\-]{3,40}$/.test(t)) return { handle: t };
  return t.length >= 2 && t.length <= 80 && !/^https?:/i.test(t) ? { name: t } : null;
}

const unhtml = (x: string) => x.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\\u0026/g, '&');

export function parseChannelPage(html: string): Creator | null {
  const id = html.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1]
    ?? html.match(/<link rel="canonical" href="https:\/\/(?:www|m)\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1]
    ?? html.match(/itemprop="(?:identifier|channelId)" content="(UC[\w-]{22})"/)?.[1]
    ?? html.match(/"browseId":"(UC[\w-]{22})"/)?.[1];
  const name = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? html.match(/<title>([^<]+?)(?: - YouTube)?<\/title>/)?.[1];
  return id ? { id, name: unhtml(name ?? id) } : null;
}

/** Pierwszy kanał z wyników wyszukiwania YouTube (filtr „Kanały”). */
export function parseSearchPage(html: string): Creator | null {
  const m = html.match(/"(?:compactChannelRenderer|channelRenderer)":\{"channelId":"(UC[\w-]{22})"(?:,"title":\{(?:"simpleText":"([^"]+)"|"runs":\[\{"text":"([^"]+)"))?/);
  return m ? { id: m[1], name: unhtml(m[2] ?? m[3] ?? m[1]) } : null;
}

export const isConsentPage = (html: string): boolean => /consent\.youtube\.com|consent\.google\.com|before you continue to youtube/i.test(html);

/** YouTube w UE najpierw pokazuje stronę zgody na ciasteczka; te ciasteczka ją pomijają (odmowa zgody na śledzenie). */
const YT_HEADERS = { Cookie: 'SOCS=CAI; CONSENT=PENDING+987', 'Accept-Language': 'en-US,en;q=0.8' };

async function ytPage(url: string): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { headers: YT_HEADERS, signal: ctl.signal });
    if (r.status === 404) throw new Error('404');
    return await r.text();
  } finally { clearTimeout(t); }
}

/** Nazwa kanału z RSS (to źródło działa zawsze, bez strony zgody). */
async function rssName(id: string): Promise<string | null> {
  try {
    const x = await fetchWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 10000).then((r) => r.text());
    return unhtml(x.match(/<title>([^<]+)<\/title>/)?.[1] ?? '') || null;
  } catch { return null; }
}

export async function resolveChannel(input: string): Promise<Creator> {
  const p = parseChannelInput(input);
  if (!p) throw new Error('Wpisz @nazwę kanału, link do kanału albo link do filmu.');
  if (p.id) {
    const name = await rssName(p.id);
    if (!name) throw new Error('Nie znalazłem kanału o tym ID.');
    return { id: p.id, name };
  }
  let handle = p.handle;
  if (p.video) {
    // link do filmu: autora podaje oEmbed (bez strony zgody)
    const o = await fetchWithTimeout(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${p.video}`, 10000)
      .then((r) => r.json() as Promise<{ author_url?: string; author_name?: string }>).catch(() => null);
    handle = o?.author_url?.match(/@([^/?#]+)/)?.[1] ?? undefined;
    if (!handle && o?.author_name) p.name = o.author_name;
  }
  const tries: string[] = [];
  if (handle) tries.push(`https://www.youtube.com/@${encodeURIComponent(handle)}`, `https://m.youtube.com/@${encodeURIComponent(handle)}`, `https://www.youtube.com/c/${encodeURIComponent(handle)}`);
  let consent = false;
  for (const u of tries) {
    try {
      const html = await ytPage(u);
      const c = parseChannelPage(html);
      if (c) return { id: c.id, name: (await rssName(c.id)) ?? c.name };
      consent ||= isConsentPage(html);
    } catch { /* następny adres */ }
  }
  const q = p.name ?? handle;
  if (q) {
    try {
      const html = await ytPage(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAg%253D%253D`);
      const c = parseSearchPage(html) ?? parseChannelPage(html);
      if (c) return { id: c.id, name: (await rssName(c.id)) ?? c.name };
      consent ||= isConsentPage(html);
    } catch { /* brak wyniku */ }
  }
  throw new Error(consent
    ? 'YouTube zasłania kanał stroną zgody. Wklej link do dowolnego filmu z tego kanału albo ID kanału (UC…).'
    : 'Nie znalazłem tego kanału. Spróbuj @nazwy z adresu kanału albo wklej link do jego filmu.');
}

/** Tytuł, kanał i data publikacji filmu z linku. Rzuca, gdy YouTube mówi, że takiego filmu nie ma. */
export async function videoMeta(id: string): Promise<LinkMeta | undefined> {
  const url = `https://www.youtube.com/watch?v=${id}`;
  const [o, page] = await Promise.allSettled([
    fetchWithTimeout(`https://www.youtube.com/oembed?format=json&url=${url}`, 10000).then((r) => r.json() as Promise<{ title?: string; author_name?: string }>),
    ytPage(url),
  ]);
  if (o.status === 'rejected') {
    if ([400, 404].includes((o.reason as { status?: number })?.status ?? 0)) throw new Error('YouTube nie zna takiego filmu. Sprawdź link.');
    return undefined; // brak sieci albo film z ograniczeniami: i tak może czekać w kolejce
  }
  return o.value.title ? { title: o.value.title, ch: o.value.author_name || 'YouTube', t: page.status === 'fulfilled' ? parsePublished(page.value) : undefined } : undefined;
}

export async function creatorFeeds(list = creators()): Promise<Video[]> {
  const r = await Promise.allSettled(list.map((c) =>
    fetchWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${c.id}`, 10000).then((x) => x.text()).then((x) => parseYtFeed(x, c.name))));
  return r.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
}

/* ---------- analiza na telefonie (własny klucz Gemini) ---------- */
/** Gotowe analizy z tej sesji: gdy pamięć telefonu jest pełna, wynik i tak zostaje widoczny do zamknięcia aplikacji. */
const memAn: Record<string, Episode> = {};
export function localAnalyses(): Record<string, Episode> { return { ...memAn, ...ls.get<Record<string, Episode>>(AN_KEY, {}) }; }
/** Pamięć podręczna, którą aplikacja i tak odbuduje z sieci; zwalniamy ją, gdy brakuje miejsca na analizę. */
const REBUILDABLE = ['cm_cowen_v1', 'cm_app_map', 'cm_gemini_models'];
/** Ile pełnych analiz innych twórców trzymamy; starsze zostają jako krótki wpis „przeanalizowane” (Saz, 19.12). */
export const KEEP_FULL_OTHER = 10;
/** Zapas wolnego miejsca po zapisie (znaki), żeby następna analiza na pewno się zmieściła. */
const HEADROOM = 300_000;
const isCowenEp = (e: Episode) => !e.ch || e.ch === 'Benjamin Cowen';
/** Krótki wpis po nadpisaniu: tytuł, teza i informacja, że odcinek jest już przeanalizowany (nie trzeba go analizować drugi raz). */
export function compactEpisode(e: Episode): Episode {
  return { id: e.id, title: e.title, date: e.date, url: e.url, thumb: e.thumb, ch: e.ch, chId: e.chId, pub: e.pub, local: e.local, teza: e.teza, nastawienie: e.nastawienie, skrot: true };
}
/**
 * Zapis analizy. Analiza kosztuje dzienny limit Gemini, więc nie może zniknąć po cichu.
 * Kolejność zwalniania miejsca: najpierw starsze analizy innych twórców (po 2 naraz) stają się krótkim wpisem,
 * potem odtwarzalne kopie z sieci, a analizy Benjamina Cowena skracamy na samym końcu.
 * Po zapisie zostawiamy zapas miejsca na kolejną analizę. Zwraca false tylko wtedy, gdy nic nie pomogło
 * (wynik i tak zostaje w pamięci sesji).
 */
export function saveAnalysis(e: Episode, store: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): boolean {
  memAn[e.id] = e;
  const all = { ...localAnalyses(), [e.id]: e }; // zapisane mają pierwszeństwo przed pamięcią sesji, więc skrócone wpisy się nie odtwarzają
  const ts = (x: Episode) => x.pub || x.date;
  let list = Object.values(all).sort((x, y) => ts(y).localeCompare(ts(x))).slice(0, MAX_STORED);
  let others = 0;
  list = list.map((x) => (x.id === e.id || isCowenEp(x) || x.skrot ? x : ++others > KEEP_FULL_OTHER ? compactEpisode(x) : x));
  /** Skraca 2 najstarsze pełne analizy (najpierw innych twórców, Cowena na końcu). */
  const shrink = (cowen: boolean): boolean => {
    const idx = list.map((x, i) => [x, i] as const).filter(([x]) => x.id !== e.id && !x.skrot && isCowenEp(x) === cowen).map(([, i]) => i).slice(-2);
    idx.forEach((i) => { list[i] = compactEpisode(list[i]); });
    return idx.length > 0;
  };
  const put = (): boolean => { try { store.setItem(AN_KEY, JSON.stringify(Object.fromEntries(list.map((x) => [x.id, x])))); return true; } catch { return false; } };
  const roomy = (): boolean => { try { store.setItem('cm_probe', 'x'.repeat(HEADROOM)); store.removeItem('cm_probe'); return true; } catch { return false; } };
  let freed = false;
  const free = (): boolean => (shrink(false) ? true : !freed ? (freed = true, REBUILDABLE.forEach((k) => { try { store.removeItem(k); } catch { /* brak dostępu */ } }), true) : shrink(true));
  let ok = put();
  while (!ok && free()) ok = put();
  if (!ok) { list = list.filter((x) => x.id === e.id || !x.skrot).slice(0, 8); ok = put(); }
  if (!ok) return false;
  // zapas na następną analizę: skracamy kolejne analizy innych twórców (po 2), Cowena i bieżącej nie ruszamy
  for (let i = 0; i < 20 && !roomy() && shrink(false); i++) put();
  return true;
}

/** Trwająca analiza jest zapisana, żeby po zamknięciu aplikacji było wiadomo, że została przerwana (zamiast cichego powrotu przycisku). */
const RUN_KEY = 'cm_yt_running';
export function interruptedRun(id: string): boolean {
  const r = ls.get<{ id: string; at: number } | null>(RUN_KEY, null);
  return !!r && r.id === id && !inflight.has(id) && !localAnalyses()[id];
}
const inflight = new Map<string, Promise<Episode>>();
/** Czy telefon analizuje teraz jakiś odcinek (ręcznie albo automatem). Naraz tylko jeden. */
export const analyzingNow = (): boolean => inflight.size > 0;
export const isAnalyzing = (id: string): boolean => inflight.has(id);
/** Ekran wiadomości odświeża przyciski, gdy analiza startuje lub kończy się (także automatyczna). */
const runListeners = new Set<() => void>();
export function onRunChange(f: () => void): () => void { runListeners.add(f); return () => runListeners.delete(f); }
const emitRun = () => runListeners.forEach((f) => { try { f(); } catch { /* widok zamknięty */ } });
export const notifyRun = emitRun;
/** Co się teraz dzieje z analizą (np. odliczanie do ponowienia przy przeciążeniu Google). */
const statusMap = new Map<string, string>();
export const runStatus = (id: string): string => statusMap.get(id) ?? '';
const statusListeners = new Set<(id: string, t: string) => void>();
/** Zmiana samego napisu (odliczanie) bez przerysowania całej listy. */
export function onRunStatus(f: (id: string, t: string) => void): () => void { statusListeners.add(f); return () => statusListeners.delete(f); }
function setStatus(id: string, t: string): void {
  if (t) statusMap.set(id, t); else statusMap.delete(id);
  statusListeners.forEach((f) => { try { f(id, t); } catch { /* widok zamknięty */ } });
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Odcinki, których nie dało się przeanalizować przez przeciążenie Google: telefon sam ponawia później (15, 30, 60, 120 min). */
const RETRY_KEY = 'cm_yt_retry';
type Retry = { at: number; n: number; v: Video };
const RETRY_STEPS = [15, 30, 60, 120];
export function retryInfo(id: string): number { return ls.get<Record<string, Retry>>(RETRY_KEY, {})[id]?.at ?? 0; }
export function scheduleRetry(v: Video, now = Date.now()): number | null {
  const all = ls.get<Record<string, Retry>>(RETRY_KEY, {});
  const n = (all[v.id]?.n ?? -1) + 1;
  if (n >= RETRY_STEPS.length) { delete all[v.id]; ls.set(RETRY_KEY, all); return null; }
  all[v.id] = { at: now + RETRY_STEPS[n] * 60_000, n, v };
  ls.set(RETRY_KEY, all);
  return all[v.id].at;
}
function dropRetry(id: string): void { const all = ls.get<Record<string, Retry>>(RETRY_KEY, {}); if (all[id]) { delete all[id]; ls.set(RETRY_KEY, all); } }
/** Pierwszy odcinek, którego ponowienie już minęło (najstarszy termin). */
export function dueRetry(now = Date.now()): Video | null {
  const r = Object.values(ls.get<Record<string, Retry>>(RETRY_KEY, {})).filter((x) => x.at <= now).sort((a, b) => a.at - b.at)[0];
  return r?.v ?? null;
}
/** Film z linku, na który przyszła pora (gdy limit Google jest wyczerpany, czeka na odnowienie). */
export function dueLinkVideo(skip: Set<string>, now = Date.now()): Video | null {
  if (now < learnedCap(now).pauseUntil) return null;
  const l = dueLink(new Set([...skip, ...Object.keys(localAnalyses())]), now);
  return l ? { id: l.id, title: l.title || 'Film z YouTube', ch: l.ch || 'YouTube', t: l.t ?? l.added, views: 0, short: false } : null;
}
/** Ekran nie gaśnie w trakcie analizy (Android usypia aplikację w tle i zrywa połączenie). */
async function keepAwake(): Promise<() => void> {
  try {
    const wl = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen');
    return () => { wl?.release().catch(() => undefined); };
  } catch { return () => undefined; }
}

const PHONE_PROMPT = (ch: string, mapa = '', odczyty = '', znane = '') => `Obejrzyj CAŁY film (obraz i dźwięk) twórcy ${ch}. Zwróć WYŁĄCZNIE JSON, teksty po polsku:
{"streszczenie":"5-8 zdań","teza_glowna":"1 zdanie","nastawienie":"byczy|niedzwiedzi|neutralny|mieszany","horyzont":"...",
"kluczowe_punkty":["5-10 rzeczy, które tłumaczy"],
"wskazniki":[{"nazwa":"...","odczyt_teraz":"...","interpretacja":"...","nowy":false}],
"warunki_scenariusze":[{"jesli":"...","to":"..."}],
"os_czasu":[{"czas":"mm:ss","co_widac":"jaki wykres/wskaźnik jest na ekranie","co_mowi":"..."}],
"sekcje_aplikacji":[{"sekcja":"Pulpit|Terminal/DCA|Chart Lab|Ryzyko|Nastroje|On-chain|Makro|Cykle|Kompas|Akademia|BRIEF|Surowce|Nowa sekcja","co_wyjasnia":"...","sugestia":"...","gdzie":"dokładna ścieżka z MAPY: zakładka → podzakładka → karta","laczy_z":"istniejąca karta/wskaźnik, który to wspiera lub dubluje","forma":"rozbudowa karty|przełącznik w karcie|seria na wykresie|scalenie/średnia z istniejącym|nowa karta obok|nowa sekcja","status":"nowe|rozszerza|juz_jest","istnieje":"istniejąca karta/funkcja, którą to dubluje lub rozszerza"}],
"pomysly_dla_cyclemetric":[{"pomysl":"...","dane_darmowe":"...","priorytet":"wysoki|sredni|niski","gdzie":"...","laczy_z":"...","forma":"...","status":"nowe|rozszerza|juz_jest","istnieje":"..."}],
"porownanie_z_aplikacja":[{"wskaznik":"...","u_tworcy":"odczyt/teza w filmie","w_cyclemetric":"nasz odczyt z listy AKTUALNE ODCZYTY albo 'brak'","wniosek":"zgodne / rozbieżne i dlaczego"}],
"potrzebne_dane":[{"dane":"jakich danych brakuje aplikacji, żeby lepiej odtworzyć analizę z filmu","po_co":"co by to poprawiło","zrodlo_darmowe":"skąd wziąć za darmo albo 'brak'","gdzie":"miejsce z MAPY"}]}
Opisuj tylko to, co naprawdę słychać i widać.
Porównaj liczby z filmu z AKTUALNYMI ODCZYTAMI CYCLEMETRIC (jeśli są poniżej). Gdy twórca używa danych, których aplikacja nie ma, wpisz je do "potrzebne_dane".
Każdą sugestię przypisz do miejsca z MAPY. Najpierw szukaj istniejącej karty i proponuj rozbudowę, przełącznik albo scalenie obok podobnych danych; nową kartę tylko, gdy nic nie pasuje.
Sugestia ma działać w każdym cyklu BTC: zamiast stałej kwoty (np. 45–50 tys. USD) podaj miarę względną (od szczytu cyklu, wielokrotność ceny realizowanej, percentyl). Nie proponuj usuwania wskaźników ani danych.
Jeśli film NIE dotyczy rynków, inwestowania, ekonomii ani krypto (np. gry, rozrywka), zwróć puste listy "sekcje_aplikacji" i "pomysly_dla_cyclemetric", a resztę wypełnij normalnie (wtedy też puste "porownanie_z_aplikacja" i "potrzebne_dane").
${mapa}
${znane}
${odczyty}`;

/** Zasada statusu sugestii: ta sama, której używają automaty w repo (scripts/znane.py). */
const STATUS_RULE = `Zanim zaproponujesz cokolwiek, sprawdź MAPĘ APLIKACJI, JUŻ W APLIKACJI i JUŻ ZGŁOSZONE.
- Jeśli aplikacja to już ma albo to już zgłoszono: NIE dodawaj tej sugestii (gdy mimo to ją wpiszesz, "status":"juz_jest").
- Rozbudowa czegoś, co istnieje: "status":"rozszerza", w "istnieje" nazwa karty, w sugestii tylko to, co dochodzi.
- "status":"nowe" tylko dla rzeczy, których w aplikacji naprawdę nie ma. Lepiej zero sugestii niż powtórka.`;

/** Co już jest (ostatnie wydania z „Co nowego”) i co już zgłoszono (sugestie z odcinków i artykułów w skrzynce). */
export function knownTextFrom(rel: Array<{ version: string; date: string; title: string; items: string[] }>, asked: string[]): string {
  const built = rel.slice(0, 6).map((r) => `- ${r.version} (${r.date}) ${r.title}: ${r.items.map((i) => i.slice(0, 200)).join(' ')}`).join('\n').slice(0, 3000);
  const seen = new Set<string>();
  const uniq = asked.filter((t) => { const k = normSugg(t); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 35);
  return [STATUS_RULE, built && `JUŻ W APLIKACJI (ostatnie wydania; tego nie proponuj ponownie):\n${built}`,
    uniq.length ? `JUŻ ZGŁOSZONE SUGESTIE (nie powtarzaj):\n${uniq.map((t) => `- ${t.slice(0, 150)}`).join('\n')}` : ''].filter(Boolean).join('\n');
}
/** Tekst sugestii do porównań: małe litery, bez nawiasów i znaków, pierwsze 80 znaków. */
export const normSugg = (t: string): string => t.toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[^a-ząćęłńóśźż0-9]+/g, ' ').trim().slice(0, 80);
async function knownText(): Promise<string> {
  try {
    const [{ CHANGELOG }, feed] = await Promise.all([import('../data/changelog'), import('./cowenFeed')]);
    const eps = feed.cachedCowen()?.episodes ?? [];
    const asked = eps.flatMap((e) => [...(e.sekcje ?? []).map((x) => x.sugestia ?? ''), ...(e.pomysly ?? []).map((x) => x.pomysl ?? '')]).filter(Boolean);
    return knownTextFrom(CHANGELOG, asked);
  } catch { return STATUS_RULE; }
}

/** Wynik Gemini → karta odcinka (ta sama postać co z automatu w repo). */
export function toEpisode(v: Video, d: Record<string, unknown>): Episode {
  const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
  type W = { nazwa?: string; odczyt_teraz?: string; interpretacja?: string; nowy?: boolean };
  type S = { jesli?: string; to?: string };
  type T = { czas?: string; co_widac?: string; co_mowi?: string };
  return {
    id: v.id, title: v.title, ch: v.ch, date: new Date(v.t).toISOString().slice(0, 10), pub: new Date(v.t).toISOString(), url: `https://www.youtube.com/watch?v=${v.id}`,
    thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, teza: String(d.teza_glowna ?? ''), nastawienie: String(d.nastawienie ?? ''),
    horyzont: String(d.horyzont ?? ''), streszczenie: String(d.streszczenie ?? ''), punkty: arr<string>(d.kluczowe_punkty).map(String),
    wskazniki: arr<W>(d.wskazniki).map((w) => ({ n: w.nazwa ?? '', o: w.odczyt_teraz, i: w.interpretacja, nowy: !!w.nowy })),
    scenariusze: arr<S>(d.warunki_scenariusze).map((s) => `Jeśli ${s.jesli ?? ''} → ${s.to ?? ''}`),
    oc: arr<T>(d.os_czasu).map((t) => `[${t.czas ?? ''}] Ekran: ${t.co_widac ?? ''} · Mówi: ${t.co_mowi ?? ''}`),
    sekcje: arr(d.sekcje_aplikacji), pomysly: arr(d.pomysly_dla_cyclemetric),
    porownanie: arr(d.porownanie_z_aplikacja), dane: arr(d.potrzebne_dane), local: true,
  };
}

/** Kolejność modeli: najnowsza wersja; przy tej samej flash > pro > flash-lite. Inne warianty (tts, embedding…) odpadają. */
export function modelRank(name: string): [number, number, number] | null {
  const m = name.match(/^gemini-(\d+(?:\.\d+)?)-(flash-lite|flash|pro)(?:-(.+))?$/);
  if (!m || (m[3] && !m[3].startsWith('preview'))) return null;
  return [-Number(m[1]), { flash: 0, pro: 1, 'flash-lite': 2 }[m[2] as 'flash' | 'pro' | 'flash-lite'], m[3] ? 1 : 0];
}
export function rankModels(names: string[]): string[] {
  const cmp = (a: [number, number, number], b: [number, number, number]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  return names.filter((n) => modelRank(n)).sort((a, b) => cmp(modelRank(a)!, modelRank(b)!));
}
/** Mapa zakładek i kart aplikacji z repo (ta sama, której używa bot), cache 24 h. */
export const APP_MAP_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/cowen/mapa-aplikacji.json';
export function appMapToText(raw: unknown, limit = 9000): string {
  const secs = (Array.isArray(raw) ? raw : (raw as { sekcje?: unknown })?.sekcje) as Array<{ sciezka?: string; karty?: Array<{ id?: string; nazwa?: string; co_pokazuje?: string; opis?: string }> }> | undefined;
  if (!Array.isArray(secs) || !secs.length) return '';
  const lines = secs.map((s) => `- ${s.sciezka ?? '?'}: ` + (s.karty ?? []).map((k) => (k.nazwa || k.id || '') + ((k.co_pokazuje || k.opis) ? ` (${(k.co_pokazuje || k.opis)!.slice(0, 90)})` : '')).join('; '));
  return ('MAPA APLIKACJI (zakładka → podzakładka: karty):\n' + lines.join('\n')).slice(0, limit);
}
async function appMapText(): Promise<string> {
  const c = ls.get<{ at: number; txt: string } | null>('cm_app_map', null);
  if (c && Date.now() - c.at < 86_400_000) return c.txt;
  try {
    const txt = appMapToText(await fetchWithTimeout(APP_MAP_URL, 8000).then((r) => r.json()));
    ls.set('cm_app_map', { at: Date.now(), txt });
    return txt;
  } catch { return c?.txt ?? ''; }
}
const MODEL_KEY = 'cm_gemini_models';
/** Google wyłącza stare modele, więc raz na dobę pytamy API, które są dostępne dla tego klucza. */
async function models(key: string): Promise<string[]> {
  const c = ls.get<{ at: number; list: string[] } | null>(MODEL_KEY, null);
  if (c && Date.now() - c.at < 86_400_000 && c.list.length) return c.list;
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
    const j = (await r.json()) as { models?: Array<{ name: string; supportedGenerationMethods?: string[] }> };
    const all = rankModels((j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.split('/').pop()!));
    // lżejszy model „flash-lite” zwykle jest mniej obciążony, więc zawsze jest na końcu listy jako zapas
    const lite = all.find((n) => n.includes('flash-lite'));
    const list = [...all.slice(0, 3).filter((n) => n !== lite), ...(lite ? [lite] : [])];
    if (list.length) { ls.set(MODEL_KEY, { at: Date.now(), list }); return list; }
  } catch { /* zapas niżej */ }
  return ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
}

/** Krótkie pytanie tekstowe do Gemini (np. Zakres AI w Chart Lab). Próbuje kolejnych dostępnych modeli. */
export async function askGemini(prompt: string, key = geminiKey()): Promise<string> {
  if (!key) throw new Error('Brak klucza Gemini');
  let last: unknown;
  for (const m of await models(key)) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } }),
      });
      if (!r.ok) throw new Error(`Gemini: HTTP ${r.status}`);
      const j = (await r.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
      if (text) return text;
      throw new Error('Gemini: pusta odpowiedź');
    } catch (e) {
      last = e;
      if (!/HTTP (404|429|500|503)|pusta/.test(String(e))) break;
    }
  }
  throw last instanceof Error ? last : new Error('Gemini niedostępny');
}

export function analyzeOnPhone(v: Video, key = geminiKey()): Promise<Episode> {
  // Ten sam odcinek analizowany drugi raz (automat + przycisk albo podwójne kliknięcie) zużyłby limit dwa razy.
  const cur = inflight.get(v.id);
  if (cur) return cur;
  const p = (async () => {
    ls.set(RUN_KEY, { id: v.id, at: Date.now() });
    const release = await keepAwake();
    try {
      // Przeciążenie Google (500/503) zwykle mija w ciągu minuty: 3 rundy po wszystkich modelach, z przerwą 20 s i 60 s.
      let last: unknown;
      const list = await models(key);
      for (const [round, wait] of [0, 20, 60].entries()) {
        if (wait) {
          for (let t = wait; t > 0; t -= 5) { setStatus(v.id, `Serwery Google są przeciążone. Ponawiam za ${t} s (próba ${round + 1} z 3)…`); await sleep(5000); }
          setStatus(v.id, '');
        }
        let busyOnly = true;
        for (const m of list) {
          try {
            // film dłuższy niż ok. godzina nie mieści się w limicie: druga próba z mniejszym obrazem
            return await analyzeWith(v, key, m).catch((e) => { if (/token count/i.test(String(e))) return analyzeWith(v, key, m, true); throw e; });
          } catch (e) {
            last = e;
            if (!/HTTP (500|503)/.test(String(e))) busyOnly = false;
            if (!/HTTP (400|403|404|429|500|503)/.test(String(e))) break;
          }
        }
        if (!busyOnly) break; // inny błąd niż przeciążenie: czekanie nic nie da
      }
      throw last instanceof Error ? last : new Error('Gemini niedostępny');
    } finally {
      release();
      inflight.delete(v.id);
      setStatus(v.id, '');
      try { localStorage.removeItem(RUN_KEY); } catch { /* brak dostępu */ }
    }
  })();
  inflight.set(v.id, p);
  emitRun();
  p.then(emitRun, emitRun);
  return p;
}

async function analyzeWith(v: Video, key: string, model: string, lowRes = false): Promise<Episode> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 300_000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${v.id}` } }, { text: PHONE_PROMPT(v.ch, await appMapText(), appSnapshotText(), await knownText()) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2, ...(lowRes ? { mediaResolution: 'MEDIA_RESOLUTION_LOW' } : {}) } }),
    });
    if (!r.ok) {
      // Treść błędu mówi, który limit się skończył (na minutę czy na dobę); bez niej każde 429 wyglądało jak koniec dnia.
      const why = (await r.text().catch(() => '')).match(/PerMinute|PerDay|RESOURCE_EXHAUSTED|UNAVAILABLE|token count/g)?.join(' ') ?? '';
      throw new Error(`Gemini: HTTP ${r.status} ${why}`.trim());
    }
    const j = (await r.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    const e = toEpisode(v, JSON.parse(text) as Record<string, unknown>);
    if (!saveAnalysis(e)) console.warn('Analiza gotowa, ale pamięć telefonu jest pełna: widoczna do zamknięcia aplikacji.');
    return e;
  } finally { clearTimeout(timer); }
}

const TRY_KEY = 'cm_yt_try';
/** Ile analiz telefon zrobił od ostatniego odnowienia limitu Google i ile odcinków czeka w kolejce. */
const CAP_KEY = 'cm_yt_cap';
/**
 * Limit Google odnawia się codziennie o północy czasu pacyficznego (ok. 9:00 w Polsce zimą, 8:00 latem).
 * Gdy Google zwróci „limit wyczerpany” (429), czekamy do najbliższego odnowienia, a potem wracamy do pełnego limitu.
 * Ten sam klucz może zużywać też bot w repo, więc dzisiejszy wynik nie obniża limitu na kolejne dni.
 */
export function nextQuotaReset(now = Date.now()): number {
  const d = new Date(now);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8, 5); // 00:05 PST
  if (t <= now) t += 86_400_000;
  return t;
}
export function learnedCap(now = Date.now()): { max: number; pauseUntil: number } {
  const c = ls.get(CAP_KEY, { max: MAX_PER_DAY, pauseUntil: 0 });
  return now >= c.pauseUntil ? { max: MAX_PER_DAY, pauseUntil: 0 } : c;
}
export function onQuotaHit(usedToday: number, now = Date.now()): void {
  ls.set(CAP_KEY, { max: Math.max(1, Math.min(MAX_PER_DAY, usedToday)), pauseUntil: nextQuotaReset(now) });
}
export function phoneBudget(videos: Video[] = []): { used: number; max: number; queue: number } {
  const tries = ls.get<Record<string, number>>(TRY_KEY, {});
  const used = Object.values(tries).filter((t) => t >= nextQuotaReset() - 86_400_000).length;
  const done = localAnalyses();
  const queue = videos.filter((x) => !x.short && x.ch !== 'Benjamin Cowen' && !done[x.id] && Date.now() - x.t < 14 * 86_400_000).length;
  return { used, max: learnedCap().max, queue };
}
/** Analizuje najnowszy nieprzeanalizowany odcinek (jeden na raz, limit dzienny, błędy ponawiane po 3 h). */
export async function analyzeNext(videos: Video[], skip: Set<string>): Promise<Episode | null> {
  const key = geminiKey();
  if (!key || analyzingNow()) return null;
  const tries = ls.get<Record<string, number>>(TRY_KEY, {});
  const today = Object.values(tries).filter((t) => t >= nextQuotaReset() - 86_400_000).length;
  const cap = learnedCap();
  if (today >= cap.max || Date.now() < cap.pauseUntil) return null;
  const done = localAnalyses();
  const v = videos.filter((x) => !x.short && !done[x.id] && !skip.has(x.id) && Date.now() - (tries[x.id] ?? 0) > 3 * 3600_000 && Date.now() - x.t < 14 * 86_400_000)
    .sort((a, b) => b.t - a.t)[0];
  if (!v) return null;
  tries[v.id] = Date.now();
  ls.set(TRY_KEY, Object.fromEntries(Object.entries(tries).filter(([, t]) => Date.now() - t < 7 * 86_400_000)));
  try {
    const e = await analyzeOnPhone(v, key);
    return e;
  } catch (err) {
    if (/HTTP 429/.test(String(err))) { delete tries[v.id]; ls.set(TRY_KEY, tries); if (!/PerMinute/.test(String(err)) || /PerDay/.test(String(err))) onQuotaHit(today + 1); }
    throw err;
  }
}

/**
 * Analiza na żądanie (przycisk na karcie odcinka): bez kolejki i odstępu 3 h, ale liczy się do limitu dnia,
 * a po „limit wyczerpany” (429) robi przerwę jak analiza automatyczna. Błędy po polsku dla użytkownika.
 */
const hhmm = (t: number) => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
export async function analyzeManual(v: Video): Promise<Episode> {
  const key = geminiKey();
  if (!key) throw new Error('Najpierw dodaj darmowy klucz Gemini w zakładce Obserwowani.');
  const cap = learnedCap();
  const tries = ls.get<Record<string, number>>(TRY_KEY, {});
  const today = Object.values(tries).filter((t) => t >= nextQuotaReset() - 86_400_000).length;
  if (analyzingNow() && !inflight.has(v.id)) throw new Error('Telefon analizuje już inny odcinek. Poczekaj, aż skończy (analizujemy jeden naraz).');
  if (Date.now() < cap.pauseUntil) throw new Error(`Google chwilowo ogranicza Twój darmowy limit. Spróbuj po ${new Date(cap.pauseUntil).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}.`);
  tries[v.id] = Date.now();
  ls.set(TRY_KEY, tries);
  try {
    const e = await analyzeOnPhone(v, key);
    dropRetry(v.id);
    return e;
  } catch (err) {
    const m = String(err);
    if (linkOf(v.id)) { // film z linku zostaje w kolejce po każdym błędzie
      if (/HTTP (429|50\d)/.test(m)) { delete tries[v.id]; ls.set(TRY_KEY, tries); }
      const kind = failKind(m);
      if (kind === 'day') onQuotaHit(today + 1);
      const at = linkFailed(v.id, m, nextQuotaReset());
      const why = kind === 'day' ? 'Dzienny limit Gemini jest wyczerpany.' : kind === 'minute' ? 'Google ogranicza liczbę analiz na minutę.' : kind === 'busy' ? 'Serwery Google są przeciążone.'
        : kind === 'refused' ? 'Google nie przyjął klucza albo tego filmu (np. prywatny, „Members first” lub transmisja na żywo).' : 'Analiza się nie udała.';
      throw new Error(`${why} Film zostaje w kolejce. Następna próba ok. ${hhmm(at)}, gdy aplikacja będzie otwarta.`);
    }
    if (!/HTTP 50[03]/.test(m)) dropRetry(v.id);
    if (/HTTP 429/.test(m) && /PerMinute/.test(m) && !/PerDay/.test(m)) { delete tries[v.id]; ls.set(TRY_KEY, tries); throw new Error('Google ogranicza liczbę analiz na minutę (długi film zużywa dużo). Poczekaj 1–2 minuty i kliknij ponownie.'); }
    if (/HTTP 429/.test(m)) { delete tries[v.id]; ls.set(TRY_KEY, tries); onQuotaHit(today + 1); throw new Error('Wyczerpany dzienny limit Gemini. Spróbuj jutro.'); }
    if (/HTTP 40[03]/.test(m)) throw new Error('Google nie przyjął klucza albo tego filmu (np. prywatny, „Members first” lub transmisja na żywo).');
    if (/abort/i.test(m)) throw new Error('Analiza trwała za długo (ponad 5 min). Spróbuj ponownie.');
    if (/HTTP 50[03]/.test(m)) {
      delete tries[v.id]; ls.set(TRY_KEY, tries); // odrzucone przez przeciążenie nie liczymy do dziennego limitu telefonu
      const at = scheduleRetry(v);
      throw new Error(at ? `Serwery Google są przeciążone mimo 3 prób. Spróbuję sam ponownie ok. ${hhmm(at)}, gdy aplikacja będzie otwarta.` : 'Serwery Google są przeciążone od kilku godzin. Spróbuj ręcznie później.');
    }
    if (/JSON/i.test(m)) throw new Error('Gemini zwrócił niepełną odpowiedź. Spróbuj ponownie.');
    throw new Error('Nie udało się przeanalizować. Sprawdź internet i spróbuj ponownie.');
  }
}
