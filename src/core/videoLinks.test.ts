import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addLinks, applyLinks, dueLink, filmIssue, linkFailed, links, parsePublished, parseVideoLinks } from './videoLinks';
import { analyzeManual, dueLinkVideo } from './creators';
import { filterRepo, parseQueue, type Episode } from './cowenFeed';
import { expertTheses } from '../math/expertTheses';

const A = 'N9aNyK85_mA', B = 'M8SuPxnk5Cw';
const mem: Record<string, string> = {};
beforeEach(() => {
  Object.keys(mem).forEach((k) => delete mem[k]);
  (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } } as Storage;
});
const ep = (id: string, p: Partial<Episode> = {}): Episode => ({ id, title: id, date: '2026-12-20', url: '', thumb: '', ...p });

describe('filmy z linku', () => {
  it('czyta różne postacie linków, kilka naraz i bez powtórek', () => {
    expect(parseVideoLinks(`https://youtu.be/${A}?si=xyz https://www.youtube.com/watch?app=desktop&v=${B}&t=5s\nhttps://m.youtube.com/watch?v=${A}`)).toEqual([A, B]);
    expect(parseVideoLinks(`https://youtube.com/shorts/${A} https://www.youtube.com/live/${B}?feature=share`)).toEqual([A, B]);
    expect(parseVideoLinks('https://www.youtube.com/@CoinBureau oraz https://example.com/watch?v=N9aNyK85_mA')).toEqual([]);
  });
  it('zgłoszenie niesie ID w tytule i datę publikacji w treści', () => {
    const u = new URL(filmIssue([A, B], { [A]: { title: 'Tytuł & x', ch: 'K', t: Date.UTC(2026, 11, 1) } }));
    expect(u.searchParams.get('title')).toBe(`[film+] ${A} ${B}`);
    expect(u.searchParams.get('body')).toContain(`- ${A} · 2026-12-01 · Tytuł & x`);
  });
  it('data publikacji ze strony filmu', () => {
    expect(parsePublished('"publishDate":"2026-12-01T08:00:00-08:00"')).toBe(Date.UTC(2026, 11, 1, 16));
    expect(parsePublished('<html>')).toBeUndefined();
  });
  it('telefon ponawia bez końca, a filmów z automatu nie rusza', () => {
    addLinks([A], {}, false, 0);
    addLinks([B], {}, true, 0);
    let t = 0;
    for (let i = 0; i < 50; i++) { t = linkFailed(A, 'Gemini: HTTP 503', 0, t); expect(dueLink(new Set(), t - 1)).toBeNull(); expect(dueLink(new Set(), t)?.id).toBe(A); }
    expect(linkFailed(A, 'Gemini: HTTP 429 PerDay', 12345, 0)).toBe(12345);
    expect(dueLink(new Set([A]), 1e15)).toBeNull();
  });
  it('analiza odrzucona przez limit zostawia film w kolejce do odnowienia limitu', async () => {
    mem.cm_gemini_key = JSON.stringify('k');
    addLinks([A], { [A]: { title: 'T', ch: 'K' } }, false);
    vi.stubGlobal('fetch', async (u: string) => (/models\?/.test(u) ? new Response('{"models":[]}') : new Response('PerDay', { status: 429 })));
    const v = dueLinkVideo(new Set())!;
    await expect(analyzeManual(v)).rejects.toThrow('Film zostaje w kolejce');
    vi.unstubAllGlobals();
    expect(dueLinkVideo(new Set())).toBeNull();
    expect(dueLinkVideo(new Set(), links()[0].next! + 1)?.id).toBe(A);
  });
  it('na liście: nowy na górze jako „do analizy”, gotowy ze znacznikiem, stan automatu przy karcie', () => {
    addLinks([A, B], { [A]: { title: 'Stary film', ch: 'K', t: Date.UTC(2024, 0, 1) } }, true, Date.UTC(2026, 11, 24));
    const out = applyLinks([ep('x'), ep(B)], links(), parseQueue({ kolejka: [{ id: A, dodano: '2026-12-24T10:00:00Z', proby: 3, powod: 'przeciazenie' }, { id: 'zły' }] }));
    expect(out.map((e) => e.id)).toEqual([B, A, 'x']);
    expect(out[1]).toMatchObject({ pending: true, title: 'Stary film', date: '2024-01-01', auto: true, kolejka: { proby: 3 } });
    expect(out[0].pending).toBeUndefined();
  });
  it('cudzych filmów z linku nie pokazuje; bez daty publikacji nie udają świeżej tezy', () => {
    const e = ep(A, { dodano: '2026-12-24T10:00:00Z', chId: '' });
    expect(filterRepo([e], [{ id: 'UCRvqjQPSeaWn-uEx-w0XOIg' }])).toEqual([]);
    expect(filterRepo([e], [], () => true)).toHaveLength(1);
    expect(expertTheses([ep(A, { teza: 'x', bezDaty: true })], [])[0].t).toBe(0);
  });
});
