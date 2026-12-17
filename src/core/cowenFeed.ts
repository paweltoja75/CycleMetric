/**
 * Wiadomości od Benjamina Cowena: notatki z odcinków przygotowane przez automat
 * (GitHub Actions + Gemini, docs/cowen/feed.json w repo) oraz świeże odcinki z RSS YouTube,
 * które automat jeszcze analizuje. Bez klucza, wynik w pamięci telefonu.
 */
import { fetchWithTimeout } from './dataClient';
import { type Video } from './streetData';
import { COWEN_ID, analyzeNext, creatorFeeds, creators, localAnalyses } from './creators';

export const FEED_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/cowen/feed.json';
const KEY = 'cm_cowen_v1';
const SEEN = 'cm_cowen_seen';
const TTL = 30 * 60_000;
const PENDING_DAYS = 14;

export interface Section { sekcja?: string; co_wyjasnia?: string; sugestia?: string }
export interface Idea { pomysl?: string; dane_darmowe?: string; priorytet?: string }
export interface Episode {
  id: string; title: string; date: string; url: string; thumb: string; note?: string;
  teza?: string; nastawienie?: string; horyzont?: string; streszczenie?: string;
  punkty?: string[]; wskazniki?: Array<{ n: string; o?: string; i?: string; nowy?: boolean }>;
  scenariusze?: string[]; sekcje?: Section[]; pomysly?: Idea[];
  /** true = odcinek jest już na YouTube, ale automat go jeszcze nie przeanalizował */
  pending?: boolean;
  /** nazwa kanału (brak = Benjamin Cowen) */
  ch?: string;
  /** oś czasu z analizy na telefonie */
  oc?: string[];
  /** analiza zrobiona na tym telefonie */
  local?: boolean;
}
export interface CowenCache { at: number; episodes: Episode[] }

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export function parseFeed(j: unknown): Episode[] {
  const eps = (j as { episodes?: unknown[] })?.episodes;
  if (!Array.isArray(eps)) return [];
  return eps.filter((e): e is Episode => !!e && typeof (e as Episode).id === 'string' && typeof (e as Episode).title === 'string')
    .map((e) => ({ ...e, thumb: e.thumb || thumb(e.id), url: e.url || `https://www.youtube.com/watch?v=${e.id}` }));
}

/** Łączy przeanalizowane odcinki z RSS: nowe filmy (bez Shorts, do 14 dni) trafiają na górę jako „w analizie”. */
export function mergeEpisodes(done: Episode[], rss: Video[], now = Date.now()): Episode[] {
  const have = new Set(done.map((e) => e.id));
  const pending: Episode[] = rss
    .filter((v) => !v.short && !have.has(v.id) && now - v.t < PENDING_DAYS * 86_400_000)
    .map((v) => ({ id: v.id, title: v.title, ch: v.ch, date: new Date(v.t).toISOString().slice(0, 10), url: `https://www.youtube.com/watch?v=${v.id}`, thumb: thumb(v.id), pending: true }));
  return [...pending, ...done].sort((a, b) => b.date.localeCompare(a.date));
}

export function cachedCowen(): CowenCache | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as CowenCache | null; } catch { return null; }
}

export async function loadCowen(force = false): Promise<CowenCache> {
  const c = cachedCowen();
  if (c && !force && Date.now() - c.at < TTL) return c;
  const list = creators();
  const withCowen = list.some((x) => x.id === COWEN_ID);
  const [f, r] = await Promise.allSettled([
    withCowen ? fetchWithTimeout(FEED_URL + '?t=' + Math.floor(Date.now() / TTL), 12000).then((x) => x.json()).then(parseFeed) : Promise.resolve([] as Episode[]),
    creatorFeeds(list),
  ]);
  if (f.status === 'rejected' && r.status === 'rejected' && c) return c;
  const repo = f.status === 'fulfilled' ? f.value : (c?.episodes ?? []).filter((e) => !e.pending && !e.local);
  const local = Object.values(localAnalyses()).filter((e) => list.some((x) => x.name === e.ch));
  const done = [...repo, ...local.filter((e) => !repo.some((x) => x.id === e.id))];
  const out = { at: Date.now(), episodes: mergeEpisodes(done, r.status === 'fulfilled' ? r.value : []) };
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* pełna pamięć */ }
  lastVideos = r.status === 'fulfilled' ? r.value : lastVideos;
  return out;
}

let lastVideos: Video[] = [];
let busy = false;
/** Odcinki innych twórców niż Cowen analizuje telefon (własny klucz Gemini). Cowena robi automat w repo. */
export async function analyzePending(): Promise<boolean> {
  if (busy) return false;
  busy = true;
  try {
    const cowenVids = new Set(lastVideos.filter((v) => v.ch === 'Benjamin Cowen').map((v) => v.id));
    const e = await analyzeNext(lastVideos.filter((v) => !cowenVids.has(v.id)), new Set());
    if (e) await loadCowen(true);
    return !!e;
  } catch { return false; } finally { busy = false; }
}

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
export function suggestionsBySection(eps: Episode[]): Array<[string, Array<{ text: string; ep: Episode }>]> {
  const by = new Map<string, Array<{ text: string; ep: Episode }>>();
  const add = (k: string, text: string, ep: Episode) => { if (!text) return; if (!by.has(k)) by.set(k, []); by.get(k)!.push({ text, ep }); };
  for (const e of eps) {
    for (const s of e.sekcje ?? []) add(s.sekcja || 'Inne', s.sugestia ?? '', e);
    for (const p of e.pomysly ?? []) add('Nowe pomysły', (p.priorytet ? `[${p.priorytet}] ` : '') + (p.pomysl ?? '') + (p.dane_darmowe ? ` · dane: ${p.dane_darmowe}` : ''), e);
  }
  return [...by.entries()].sort((a, b) => b[1].length - a[1].length);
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
export function issueUrl(section: string, text: string, ep: Episode): string {
  const title = `[Sugestia Cowen] ${section}: ${text}`.slice(0, 120);
  const body = [`**Sekcja:** ${section}`, `**Sugestia:** ${text}`, '', `**Z odcinka:** [${ep.title}](${ep.url}) (${ep.date})`,
    ep.note ? `**Notatka i transkrypcja:** ${ep.note}` : '', ep.teza ? `**Teza odcinka:** ${ep.teza}` : '', '',
    '_Zaakceptowane w aplikacji CycleMetric (Wiadomości → Sugestie)._'].filter((x) => x !== null).join('\n');
  return `${ISSUES_NEW}?labels=sugestia-cowen&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}
