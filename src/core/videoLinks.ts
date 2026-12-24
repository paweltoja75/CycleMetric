/**
 * Pojedyncze filmy z YouTube dodane linkiem (Wiadomości → Odcinki): kolejka do analizy.
 * - autor aplikacji: zgłoszenie „[film+] ID…” na GitHubie, film ogląda automat w repo (scripts/cowen/filmy.py),
 *   także przy zamkniętej aplikacji,
 * - pozostali: analizę robi telefon własnym kluczem Gemini.
 * Film zostaje w kolejce, aż analiza się uda; błąd tylko przesuwa kolejną próbę.
 */
import type { Episode } from './cowenFeed';

const KEY = 'cm_yt_links_v1';
const MAX = 100;
/** Ile linków naraz mieści się w tytule jednego zgłoszenia. */
export const MAX_PASTE = 10;

export interface LinkMeta { title: string; ch: string; /** publikacja (ms); brak = YouTube jej nie podał */ t?: number }
export interface VideoLink extends Partial<LinkMeta> {
  id: string;
  /** kiedy dodano (ms) */
  added: number;
  /** wysłany do automatu w repo: telefon sam go nie analizuje */
  auto?: boolean;
  /** kolejna próba na telefonie (ms) i liczba nieudanych prób */
  next?: number; n?: number;
}
/** Stan filmu w kolejce automatu (docs/cowen/feed.json → kolejka). */
export interface QueueItem { id: string; title?: string; ch?: string; dodano: string; proby: number; powod?: string; odrzucony?: boolean }

export function links(): VideoLink[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]') as VideoLink[]; return Array.isArray(v) ? v : []; } catch { return []; }
}
function save(l: VideoLink[]): void { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); } catch { /* pełna pamięć */ } }
export const linkOf = (id: string): VideoLink | undefined => links().find((x) => x.id === id);
export function removeLink(id: string): void { save(links().filter((x) => x.id !== id)); }
export function patchLink(id: string, p: Partial<VideoLink>): void { save(links().map((x) => (x.id === id ? { ...x, ...p } : x))); }
/** Dodaje filmy na początek listy; ponownie wrzucony film wraca do kolejki z nową próbą od razu. */
export function addLinks(ids: string[], meta: Record<string, LinkMeta | undefined>, auto: boolean, now = Date.now()): void {
  save([...ids.map((id, i) => ({ id, ...meta[id], added: now + i, ...(auto ? { auto } : {}) })), ...links().filter((x) => !ids.includes(x.id))]);
}

/** Wszystkie filmy z wklejonego tekstu (jeden albo kilka linków, też z udostępniania w aplikacji YouTube). */
export function parseVideoLinks(text: string): string[] {
  const re = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*?&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/gi;
  return [...new Set([...text.matchAll(re)].map((m) => m[1]))].slice(0, MAX_PASTE);
}

/** Data publikacji ze strony filmu. */
export function parsePublished(html: string, now = Date.now()): number | undefined {
  const d = html.match(/"(?:publishDate|uploadDate)":"([^"]+)"/)?.[1] ?? html.match(/itemprop="(?:datePublished|uploadDate)" content="([^"]+)"/)?.[1];
  const t = d ? Date.parse(d) : NaN;
  return Number.isFinite(t) && t <= now ? t : undefined;
}

/** Gotowe zgłoszenie dla automatu: ID w tytule, w treści data publikacji (automat jej nie widzi). */
export function filmIssue(ids: string[], meta: Record<string, LinkMeta | undefined>): string {
  const row = (id: string) => {
    const m = meta[id];
    return `- ${id}${m?.t ? ` · ${new Date(m.t).toISOString().slice(0, 10)}` : ''}${m?.title ? ` · ${m.title.slice(0, 120)}` : ''}\n  https://www.youtube.com/watch?v=${id}`;
  };
  const body = `Filmy do analizy:\n${ids.map(row).join('\n')}\n\n_Z aplikacji CycleMetric (Wiadomości → Odcinki). Kliknij „Create”. Automat ponawia, aż się uda, i sam zamknie zgłoszenie. Zamknięcie ręczne usuwa filmy z kolejki._`;
  return `https://github.com/paweltoja75/CycleMetric/issues/new?labels=film-automatu&title=${encodeURIComponent(`[film+] ${ids.join(' ')}`)}&body=${encodeURIComponent(body)}`;
}

export type FailKind = 'busy' | 'minute' | 'day' | 'refused' | 'other';
export function failKind(msg: string): FailKind {
  if (/HTTP 429/.test(msg)) return /PerMinute/.test(msg) && !/PerDay/.test(msg) ? 'minute' : 'day';
  return /HTTP 50\d/.test(msg) ? 'busy' : /HTTP 40\d/.test(msg) ? 'refused' : 'other';
}
/** Przeciążenie i inne błędy: coraz dłuższe odstępy, bez ostatniej próby. Limit dnia: po odnowieniu. Odmowa: co 6 h. */
const STEPS = [15, 30, 60, 120];
export function linkFailed(id: string, msg: string, quotaReset: number, now = Date.now()): number {
  const n = linkOf(id)?.n ?? 0, kind = failKind(msg);
  const next = kind === 'day' ? quotaReset : now + 60_000 * (kind === 'minute' ? 5 : kind === 'refused' ? 360 : STEPS[Math.min(n, STEPS.length - 1)]);
  patchLink(id, { next, n: n + 1 });
  return next;
}
/** Najdłużej czekający film dla telefonu, na który przyszła pora. */
export function dueLink(done: Set<string>, now = Date.now()): VideoLink | null {
  return links().filter((x) => !x.auto && !done.has(x.id) && (x.next ?? 0) <= now).sort((a, b) => (a.next ?? 0) - (b.next ?? 0) || a.added - b.added)[0] ?? null;
}

const iso = (t: number) => new Date(t).toISOString();
/**
 * Dokłada filmy z linku do listy odcinków: przeanalizowane dostają znacznik, reszta czeka jako „do analizy”.
 * Miejsce na liście wyznacza dzień dodania, a nie publikacji, bo dodany bywa starszy film.
 */
export function applyLinks(eps: Episode[], ls: VideoLink[], queue: QueueItem[]): Episode[] {
  const by = new Map(eps.map((e) => [e.id, e]));
  const q = new Map(queue.map((x) => [x.id, x]));
  const all: VideoLink[] = [...ls, ...queue.filter((x) => !ls.some((l) => l.id === x.id)).map((x) => ({ id: x.id, title: x.title, ch: x.ch, added: Date.parse(x.dodano) || 0, auto: true }))];
  for (const l of all) {
    const e = by.get(l.id), dodano = iso(l.added), k = q.get(l.id);
    if (e && !e.pending) { by.set(l.id, { ...e, dodano: e.dodano ?? dodano, bezDaty: e.bezDaty ?? (!!e.local && !l.t) }); continue; }
    const t = l.t ?? l.added;
    by.set(l.id, {
      ...(e ?? { id: l.id, title: l.title || k?.title || 'Film z YouTube', ch: l.ch || k?.ch || 'YouTube', date: iso(t).slice(0, 10), pub: iso(t), url: `https://www.youtube.com/watch?v=${l.id}`, thumb: `https://i.ytimg.com/vi/${l.id}/hqdefault.jpg`, pending: true }),
      dodano, bezDaty: !e && !l.t, auto: !!l.auto, kolejka: k,
    });
  }
  const ts = (e: Episode) => Date.parse(e.dodano || e.pub || e.date + 'T12:00:00Z') || 0;
  return [...by.values()].sort((a, b) => ts(b) - ts(a));
}
