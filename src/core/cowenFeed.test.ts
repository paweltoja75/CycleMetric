import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseYtFeed } from './streetData';
import { mergeEpisodes, parseFeed, unseenCount, markSeen, suggestionsBySection, type Episode } from './cowenFeed';

const xml = readFileSync(new URL('./__cowen_feed.xml', import.meta.url), 'utf8');
const rss = parseYtFeed(xml, 'Benjamin Cowen');
const now = Math.max(...rss.map((v) => v.t)) + 3600_000;

const mem: Record<string, string> = {};
beforeEach(() => {
  for (const k of Object.keys(mem)) delete mem[k];
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; },
    removeItem: (k: string) => { delete mem[k]; }, clear: () => {}, key: () => null, length: 0,
  } as Storage;
});

describe('wiadomości Cowena', () => {
  it('feed.json: odrzuca śmieci, uzupełnia miniaturkę i link', () => {
    const e = parseFeed({ episodes: [{ id: 'abc', title: 'T', date: '2026-12-01' }, { foo: 1 }, null] });
    expect(e).toHaveLength(1);
    expect(e[0].thumb).toBe('https://i.ytimg.com/vi/abc/hqdefault.jpg');
    expect(e[0].url).toBe('https://www.youtube.com/watch?v=abc');
    expect(parseFeed({})).toEqual([]);
  });
  it('nowe odcinki z RSS (bez Shorts) są na górze jako „w analizie”, gotowe nie dublują się', () => {
    const long = rss.filter((v) => !v.short);
    const done: Episode[] = [{ id: long[0].id, title: long[0].title, date: '2026-12-16', url: '', thumb: '', teza: 'x' }];
    const m = mergeEpisodes(done, rss, now);
    expect(m.filter((e) => e.id === long[0].id)).toHaveLength(1);
    expect(m.find((e) => e.id === long[0].id)!.pending).toBeUndefined();
    expect(m.some((e) => rss.find((v) => v.id === e.id)?.short)).toBe(false);
    expect(m.filter((e) => e.pending).length).toBeGreaterThan(0);
    for (let i = 1; i < m.length; i++) expect(m[i - 1].date >= m[i].date).toBe(true);
  });
  it('stare filmy: zawsze 2 najnowsze z kanału', () => {
    const D = 86_400_000;
    const v = (id: string, d: number) => ({ id, ch: 'X', title: id, t: now - d * D, views: 0, short: false });
    const m = mergeEpisodes([], [v('a', 40), v('b', 50), v('c', 60)], now);
    expect(m.map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('kolejność: dokładny czas publikacji, bez faworyzowania kanału', () => {
    const H = 3600_000;
    const v = (id: string, ch: string, h: number) => ({ id, ch, title: id, t: now - h * H, views: 0, short: false });
    const done: Episode[] = [{ id: 'old', title: 'old', date: new Date(now - 5 * H).toISOString().slice(0, 10), pub: new Date(now - 5 * H).toISOString(), url: '', thumb: '' }];
    const m = mergeEpisodes(done, [v('b', 'B', 2), v('a', 'A', 1), v('c', 'Benjamin Cowen', 3)], now);
    expect(m.map((e) => e.id)).toEqual(['a', 'b', 'c', 'old']);
  });
  it('pending zostaje, gdy RSS kanału nie odpowiedział', async () => {
    const { keepPending } = await import('./cowenFeed');
    const t = new Date(now - 86_400_000).toISOString();
    const prev: Episode[] = [{ id: 'p1', title: 'P', ch: 'X', date: t.slice(0, 10), pub: t, url: '', thumb: '', pending: true },
      { id: 'p2', title: 'Q', ch: 'Y', date: t.slice(0, 10), pub: t, url: '', thumb: '', pending: true }];
    const rss = [{ id: 'n', ch: 'Y', title: 'n', t: now, views: 0, short: false }];
    expect(keepPending(prev, rss, [], now).map((e) => e.id)).toEqual(['p1']);
    expect(keepPending(prev, rss, [{ ...prev[0], pending: undefined }], now)).toEqual([]);
  });
  it('pełna pamięć: lista z pamięci, nie stara kopia', async () => {
    const { saveCowen, cachedCowen } = await import('./cowenFeed');
    localStorage.setItem('cm_cowen_v1', JSON.stringify({ at: 1, episodes: [] }));
    const real = localStorage.setItem;
    localStorage.setItem = () => { throw new Error('QuotaExceeded'); };
    const ep: Episode = { id: 'a', title: 'A', date: '2026-12-19', url: '', thumb: '', pending: true };
    saveCowen({ at: 2, episodes: [ep] });
    localStorage.setItem = real;
    expect(cachedCowen()?.episodes.map((e) => e.id)).toEqual(['a']);
  });
  it('znaczek: po obejrzeniu zero, gotowa analiza zapala go znowu', () => {
    const p: Episode[] = [{ id: 'a', title: 'A', date: '2026-12-17', url: '', thumb: '', pending: true }];
    expect(unseenCount(p)).toBe(1);
    markSeen(p);
    expect(unseenCount(p)).toBe(0);
    expect(unseenCount([{ ...p[0], pending: undefined }])).toBe(1);
  });
  it('sugestie zbierane po sekcjach aplikacji', () => {
    const e: Episode = { id: 'a', title: 'A', date: '2026-12-17', url: '', thumb: '',
      sekcje: [{ sekcja: 'Ryzyko', sugestia: 'pokaż 20W SMA' }, { sekcja: 'Ryzyko', sugestia: 'pasma' }, { sekcja: 'Makro', sugestia: '' }],
      pomysly: [{ pomysl: 'nowy wskaźnik', priorytet: 'wysoki', dane_darmowe: 'FRED' }] };
    const g = suggestionsBySection([e]);
    expect(g[0][0]).toBe('Ryzyko');
    expect(g[0][1]).toHaveLength(2);
    expect(g.find((x) => x[0] === 'Makro')).toBeUndefined();
    expect(g.find((x) => x[0] === 'Nowe pomysły')![1][0].text).toContain('[wysoki] nowy wskaźnik');
  });
});

describe('akceptacja sugestii', () => {
  it('decyzje zapisują się i cofają, link do zgłoszenia ma etykietę i treść', async () => {
    const { decide, decisions, suggKey, issueUrl } = await import('./cowenFeed');
    const k = suggKey('abc', 'Dodać realized price');
    expect(k).toBe(suggKey('abc', 'Dodać realized price'));
    expect(k).not.toBe(suggKey('abc', 'inna'));
    decide(k, 'ok'); expect(decisions()[k]).toBe('ok');
    decide(k, null); expect(decisions()[k]).toBeUndefined();
    const u = issueUrl('Ryzyko', 'Dodać realized price', { id: 'abc', title: 'Bitcoin: X', date: '2026-12-17', url: 'https://www.youtube.com/watch?v=abc', thumb: '' });
    expect(u.startsWith('https://github.com/paweltoja75/CycleMetric/issues/new?labels=sugestia-cowen&title=')).toBe(true);
    expect(decodeURIComponent(u)).toContain('Z odcinka:** [Bitcoin: X]');
  });
});

describe('automat dla wielu twórców', () => {
  it('pokazuje z repo tylko obserwowane kanały; stare wpisy bez chId to Cowen', async () => {
    const { filterRepo } = await import('./cowenFeed');
    const eps = [
      { id: '1', title: 'a', date: '2026-12-17', url: '', thumb: '' },
      { id: '2', title: 'b', date: '2026-12-17', url: '', thumb: '', chId: 'UCqK_GSMbpiV8spgD3ZGloSw' },
    ];
    expect(filterRepo(eps, [{ id: 'UCRvqjQPSeaWn-uEx-w0XOIg' }]).map((e) => e.id)).toEqual(['1']);
    expect(filterRepo(eps, [{ id: 'UCqK_GSMbpiV8spgD3ZGloSw' }]).map((e) => e.id)).toEqual(['2']);
  });
});

describe('kanał do automatu z aplikacji', () => {
  it('tytuł zgłoszenia pasuje do formatu workflow', async () => {
    const { autoChannelIssue } = await import('./cowenFeed');
    const u = new URL(autoChannelIssue('+', 'UCqK_GSMbpiV8spgD3ZGloSw', 'Coin Bureau'));
    expect(u.searchParams.get('labels')).toBe('kanal-automatu');
    expect(u.searchParams.get('title')).toMatch(/^\[kanał\+\] UC[\w-]{22} Coin Bureau$/);
  });
});

describe('akceptuj wszystkie', () => {
  it('jedno zgłoszenie rozpisuje każdą sugestię, a za długie dzieli na pakiety bez gubienia sugestii', async () => {
    const { bulkIssues } = await import('./cowenFeed');
    const ep = { id: 'abc', title: 'Bitcoin: X', date: '2026-12-17', url: 'https://www.youtube.com/watch?v=abc', thumb: '', teza: 'Teza '.repeat(50) };
    const items = Array.from({ length: 3 }, (_, i) => ({ section: 'Ryzyko', text: `Sugestia ${i}`, ep, place: { gdzie: 'Analiza → Ryzyko' }, key: 'k' + i }));
    const one = bulkIssues(items);
    expect(one).toHaveLength(1);
    const b = decodeURIComponent(one[0].url);
    expect(one[0].url).toContain('labels=sugestia-cowen');
    expect(b).toContain('[Sugestia Cowen] Pakiet 3 sugestii: Ryzyko');
    for (let i = 0; i < 3; i++) expect(b).toContain(`### ${i + 1}. Ryzyko\n**Sugestia:** Sugestia ${i}`);
    expect(b).toContain('**Gdzie w aplikacji:** Analiza → Ryzyko');
    expect(b.match(/\[Bitcoin: X\]\(/g)).toHaveLength(1); // źródło raz
    const many = Array.from({ length: 60 }, (_, i) => ({ ...items[0], text: `Dłuższa sugestia numer ${i} `.repeat(4), key: 'm' + i }));
    const parts = bulkIssues(many);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.url.length <= 7500)).toBe(true);
    expect(parts.flatMap((p) => p.keys)).toEqual(many.map((m) => m.key));
  });
});
