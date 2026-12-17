/**
 * Własni twórcy z YouTube: każdy użytkownik wybiera kanały, które obserwuje.
 * Benjamin Cowen jest domyślny i ma gotowe notatki z automatu w repo.
 * Inne kanały: nowe odcinki z RSS, a analizę robi telefon własnym darmowym kluczem Gemini
 * (klucz i wyniki zostają tylko na tym telefonie).
 */
import { fetchWithTimeout } from './dataClient';
import { parseYtFeed, type Video } from './streetData';
import type { Episode } from './cowenFeed';

export const COWEN_ID = 'UCRvqjQPSeaWn-uEx-w0XOIg';
export interface Creator { id: string; name: string }
const CH_KEY = 'cm_creators_v1';
const GKEY = 'cm_gemini_key';
const AN_KEY = 'cm_yt_an_v1';
const CREATOR_MODE = 'cm_creator_mode';
const MAX_STORED = 40;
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

/** Z „@nazwa”, linku do kanału albo ID „UC…” robi adres do sprawdzenia. */
export function parseChannelInput(s: string): { id?: string; handle?: string } | null {
  const t = s.trim();
  const id = t.match(/(UC[\w-]{22})/)?.[1];
  if (id) return { id };
  const h = t.match(/@([\w.-]{3,40})/)?.[1] ?? (/^[\w.-]{3,40}$/.test(t) ? t : undefined);
  return h ? { handle: h } : null;
}

export function parseChannelPage(html: string): Creator | null {
  const id = html.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1];
  const name = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? html.match(/<title>([^<]+?)(?: - YouTube)?<\/title>/)?.[1];
  return id ? { id, name: (name ?? id).replace(/&amp;/g, '&').replace(/&#39;/g, "'") } : null;
}

export async function resolveChannel(input: string): Promise<Creator> {
  const p = parseChannelInput(input);
  if (!p) throw new Error('Wpisz @nazwę kanału albo link do kanału.');
  const url = p.id ? `https://www.youtube.com/channel/${p.id}` : `https://www.youtube.com/@${p.handle}`;
  const c = parseChannelPage(await fetchWithTimeout(url, 12000).then((r) => r.text()));
  if (!c) throw new Error('Nie znalazłem tego kanału.');
  return c;
}

export async function creatorFeeds(list = creators()): Promise<Video[]> {
  const r = await Promise.allSettled(list.map((c) =>
    fetchWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${c.id}`, 10000).then((x) => x.text()).then((x) => parseYtFeed(x, c.name))));
  return r.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
}

/* ---------- analiza na telefonie (własny klucz Gemini) ---------- */
export function localAnalyses(): Record<string, Episode> { return ls.get<Record<string, Episode>>(AN_KEY, {}); }
function saveAnalysis(e: Episode): void {
  const all = localAnalyses();
  all[e.id] = e;
  const keep = Object.values(all).sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_STORED);
  ls.set(AN_KEY, Object.fromEntries(keep.map((x) => [x.id, x])));
}

const PHONE_PROMPT = (ch: string) => `Obejrzyj CAŁY film (obraz i dźwięk) twórcy ${ch}. Zwróć WYŁĄCZNIE JSON, teksty po polsku:
{"streszczenie":"5-8 zdań","teza_glowna":"1 zdanie","nastawienie":"byczy|niedzwiedzi|neutralny|mieszany","horyzont":"...",
"kluczowe_punkty":["5-10 rzeczy, które tłumaczy"],
"wskazniki":[{"nazwa":"...","odczyt_teraz":"...","interpretacja":"...","nowy":false}],
"warunki_scenariusze":[{"jesli":"...","to":"..."}],
"os_czasu":[{"czas":"mm:ss","co_widac":"jaki wykres/wskaźnik jest na ekranie","co_mowi":"..."}],
"sekcje_aplikacji":[{"sekcja":"Pulpit|Terminal/DCA|Chart Lab|Ryzyko|Nastroje|On-chain|Makro|Cykle|Kompas|Akademia|BRIEF|Surowce|Nowa sekcja","co_wyjasnia":"...","sugestia":"..."}],
"pomysly_dla_cyclemetric":[{"pomysl":"...","dane_darmowe":"...","priorytet":"wysoki|sredni|niski"}]}
Opisuj tylko to, co naprawdę słychać i widać.
Jeśli film NIE dotyczy rynków, inwestowania, ekonomii ani krypto (np. gry, rozrywka), zwróć puste listy "sekcje_aplikacji" i "pomysly_dla_cyclemetric", a resztę wypełnij normalnie.`;

/** Wynik Gemini → karta odcinka (ta sama postać co z automatu w repo). */
export function toEpisode(v: Video, d: Record<string, unknown>): Episode {
  const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
  type W = { nazwa?: string; odczyt_teraz?: string; interpretacja?: string; nowy?: boolean };
  type S = { jesli?: string; to?: string };
  type T = { czas?: string; co_widac?: string; co_mowi?: string };
  return {
    id: v.id, title: v.title, ch: v.ch, date: new Date(v.t).toISOString().slice(0, 10), url: `https://www.youtube.com/watch?v=${v.id}`,
    thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, teza: String(d.teza_glowna ?? ''), nastawienie: String(d.nastawienie ?? ''),
    horyzont: String(d.horyzont ?? ''), streszczenie: String(d.streszczenie ?? ''), punkty: arr<string>(d.kluczowe_punkty).map(String),
    wskazniki: arr<W>(d.wskazniki).map((w) => ({ n: w.nazwa ?? '', o: w.odczyt_teraz, i: w.interpretacja, nowy: !!w.nowy })),
    scenariusze: arr<S>(d.warunki_scenariusze).map((s) => `Jeśli ${s.jesli ?? ''} → ${s.to ?? ''}`),
    oc: arr<T>(d.os_czasu).map((t) => `[${t.czas ?? ''}] Ekran: ${t.co_widac ?? ''} · Mówi: ${t.co_mowi ?? ''}`),
    sekcje: arr(d.sekcje_aplikacji), pomysly: arr(d.pomysly_dla_cyclemetric), local: true,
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
const MODEL_KEY = 'cm_gemini_models';
/** Google wyłącza stare modele, więc raz na dobę pytamy API, które są dostępne dla tego klucza. */
async function models(key: string): Promise<string[]> {
  const c = ls.get<{ at: number; list: string[] } | null>(MODEL_KEY, null);
  if (c && Date.now() - c.at < 86_400_000 && c.list.length) return c.list;
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
    const j = (await r.json()) as { models?: Array<{ name: string; supportedGenerationMethods?: string[] }> };
    const list = rankModels((j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.split('/').pop()!)).slice(0, 3);
    if (list.length) { ls.set(MODEL_KEY, { at: Date.now(), list }); return list; }
  } catch { /* zapas niżej */ }
  return ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
}

export async function analyzeOnPhone(v: Video, key = geminiKey()): Promise<Episode> {
  let last: unknown;
  for (const m of await models(key)) {
    try { return await analyzeWith(v, key, m); } catch (e) { last = e; if (!/HTTP (400|403|404|429)/.test(String(e))) break; }
  }
  throw last instanceof Error ? last : new Error('Gemini niedostępny');
}

async function analyzeWith(v: Video, key: string, model: string): Promise<Episode> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 300_000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${v.id}` } }, { text: PHONE_PROMPT(v.ch) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } }),
    });
    if (!r.ok) throw new Error(`Gemini: HTTP ${r.status}`);
    const j = (await r.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    const e = toEpisode(v, JSON.parse(text) as Record<string, unknown>);
    saveAnalysis(e);
    return e;
  } finally { clearTimeout(timer); }
}

const TRY_KEY = 'cm_yt_try';
/** Ile analiz telefon zrobił w ostatnich 24 h i ile odcinków czeka w kolejce. */
const CAP_KEY = 'cm_yt_cap';
/** Limit dopasowuje się sam: gdy Google zwróci „limit wyczerpany” (429), zapamiętujemy, ile się udało, i robimy przerwę. */
export function learnedCap(): { max: number; pauseUntil: number } { return ls.get(CAP_KEY, { max: MAX_PER_DAY, pauseUntil: 0 }); }
export function onQuotaHit(usedToday: number, now = Date.now()): void {
  ls.set(CAP_KEY, { max: Math.max(1, Math.min(MAX_PER_DAY, usedToday - 1 || 1)), pauseUntil: now + 6 * 3600_000 });
}
export function phoneBudget(videos: Video[] = []): { used: number; max: number; queue: number } {
  const tries = ls.get<Record<string, number>>(TRY_KEY, {});
  const used = Object.values(tries).filter((t) => Date.now() - t < 86_400_000).length;
  const done = localAnalyses();
  const queue = videos.filter((x) => !x.short && x.ch !== 'Benjamin Cowen' && !done[x.id] && Date.now() - x.t < 14 * 86_400_000).length;
  return { used, max: learnedCap().max, queue };
}
/** Analizuje najnowszy nieprzeanalizowany odcinek (jeden na raz, limit dzienny, błędy ponawiane po 3 h). */
export async function analyzeNext(videos: Video[], skip: Set<string>): Promise<Episode | null> {
  const key = geminiKey();
  if (!key) return null;
  const tries = ls.get<Record<string, number>>(TRY_KEY, {});
  const today = Object.values(tries).filter((t) => Date.now() - t < 86_400_000).length;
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
    // co tydzień próbujemy podnieść wyuczony limit o 1, gdyby Google go zwiększył
    if (cap.max < MAX_PER_DAY && Date.now() - cap.pauseUntil > 7 * 86_400_000) ls.set(CAP_KEY, { max: cap.max + 1, pauseUntil: 0 });
    return e;
  } catch (err) {
    if (/HTTP 429/.test(String(err))) { delete tries[v.id]; ls.set(TRY_KEY, tries); onQuotaHit(today + 1); }
    throw err;
  }
}
