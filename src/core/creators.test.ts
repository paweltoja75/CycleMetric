import { describe, it, expect } from 'vitest';
import { parseChannelInput, parseChannelPage, toEpisode } from './creators';

describe('własni twórcy', () => {
  it('rozpoznaje @nazwę, link i ID kanału', () => {
    expect(parseChannelInput('@benjaminjcowen')).toEqual({ handle: 'benjaminjcowen' });
    expect(parseChannelInput('https://www.youtube.com/@CoinBureau/videos')).toEqual({ handle: 'CoinBureau' });
    expect(parseChannelInput('https://youtube.com/channel/UCRvqjQPSeaWn-uEx-w0XOIg')).toEqual({ id: 'UCRvqjQPSeaWn-uEx-w0XOIg' });
    expect(parseChannelInput('  ')).toBeNull();
    expect(parseChannelInput('https://www.youtube.com/watch?v=oGzMA9J2Qr0&t=10')).toEqual({ video: 'oGzMA9J2Qr0' });
    expect(parseChannelInput('https://youtu.be/oGzMA9J2Qr0')).toEqual({ video: 'oGzMA9J2Qr0' });
    expect(parseChannelInput('https://www.youtube.com/shorts/QV67wHPTy2s')).toEqual({ video: 'QV67wHPTy2s' });
    expect(parseChannelInput('https://m.youtube.com/@benjaminjcowen?si=x')).toEqual({ handle: 'benjaminjcowen' });
    expect(parseChannelInput('Benjamin Cowen')).toEqual({ name: 'Benjamin Cowen' });
  });
  it('czyta ID i nazwę ze strony kanału', () => {
    const c = parseChannelPage('<meta property="og:title" content="Coin Bureau">..."externalId":"UCqK_GSMbpiV8spgD3ZGloSw",...');
    expect(c).toEqual({ id: 'UCqK_GSMbpiV8spgD3ZGloSw', name: 'Coin Bureau' });
    expect(parseChannelPage('<html></html>')).toBeNull();
    expect(parseChannelPage('<link rel="canonical" href="https://m.youtube.com/channel/UCRvqjQPSeaWn-uEx-w0XOIg">')?.id).toBe('UCRvqjQPSeaWn-uEx-w0XOIg');
  });
  it('wyniki wyszukiwania i strona zgody', async () => {
    const { parseSearchPage, isConsentPage } = await import('./creators');
    expect(parseSearchPage('..."channelRenderer":{"channelId":"UCRvqjQPSeaWn-uEx-w0XOIg","title":{"simpleText":"Benjamin Cowen"}...'))
      .toEqual({ id: 'UCRvqjQPSeaWn-uEx-w0XOIg', name: 'Benjamin Cowen' });
    expect(isConsentPage('<form action="https://consent.youtube.com/save">')).toBe(true);
    expect(isConsentPage('<html>ok</html>')).toBe(false);
  });
  it('wynik Gemini zamienia na kartę odcinka i znosi braki', () => {
    const v = { id: 'abc', ch: 'Coin Bureau', title: 'T', t: Date.UTC(2026, 11, 16), views: 1, short: false };
    const e = toEpisode(v, { teza_glowna: 'X', wskazniki: [{ nazwa: 'RSI', odczyt_teraz: '30' }], os_czasu: [{ czas: '01:00', co_widac: 'BTC 1D', co_mowi: 'wsparcie' }], sekcje_aplikacji: 'zły typ' });
    expect(e.date).toBe('2026-12-16');
    expect(e.ch).toBe('Coin Bureau');
    expect(e.wskazniki).toEqual([{ n: 'RSI', o: '30', i: undefined, nowy: false }]);
    expect(e.oc![0]).toContain('BTC 1D');
    expect(e.sekcje).toEqual([]);
    expect(e.local).toBe(true);
  });
});

describe('wybór modelu Gemini', () => {
  it('najnowszy flash najpierw, odrzuca tts/embedding/stare warianty', async () => {
    const { rankModels } = await import('./creators');
    expect(rankModels(['gemini-2.5-flash', 'gemini-3.5-pro', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-flash-tts', 'gemini-embedding-001', 'gemini-2.0-flash-001']))
      .toEqual(['gemini-3.5-flash', 'gemini-3.5-pro', 'gemini-3.5-flash-lite', 'gemini-2.5-flash']);
  });
});

describe('limit dopasowuje się sam', () => {
  it('po błędzie 429 czeka do odnowienia limitu Google, potem pełny limit', async () => {
    const mem: Record<string, string> = {};
    (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } } as Storage;
    const { learnedCap, onQuotaHit, nextQuotaReset, MAX_PER_DAY } = await import('./creators');
    const t = Date.UTC(2026, 11, 18, 20, 0);
    expect(nextQuotaReset(t)).toBe(Date.UTC(2026, 11, 19, 8, 5));
    expect(nextQuotaReset(Date.UTC(2026, 11, 19, 6, 0))).toBe(Date.UTC(2026, 11, 19, 8, 5));
    expect(learnedCap(t).max).toBe(MAX_PER_DAY);
    onQuotaHit(4, t);
    expect(learnedCap(t + 3600_000)).toEqual({ max: 4, pauseUntil: Date.UTC(2026, 11, 19, 8, 5) });
    expect(learnedCap(Date.UTC(2026, 11, 19, 9, 0))).toEqual({ max: MAX_PER_DAY, pauseUntil: 0 });
  });
});

describe('kod autora', () => {
  it('zły kod nie odblokowuje, skrót liczy się poprawnie', async () => {
    const mem: Record<string, string> = {};
    (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } } as Storage;
    const { unlockAuthor, creatorMode, sha256hex } = await import('./creators');
    expect(await sha256hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await unlockAuthor('ZLY-KOD')).toBe(false);
    expect(creatorMode()).toBe(false);
  });
});

describe('mapa aplikacji i miejsce sugestii', () => {
  it('mapa → tekst do promptu', async () => {
    const { appMapToText } = await import('./creators');
    const t = appMapToText([{ sciezka: 'Analiza → Ryzyko', karty: [{ id: 'riskchart', nazwa: 'Wykres ryzyka', co_pokazuje: 'cena kolorem ryzyka' }] }]);
    expect(t).toContain('Analiza → Ryzyko: Wykres ryzyka (cena kolorem ryzyka)');
    expect(appMapToText({ sekcje: [{ sciezka: 'Start', karty: [{ nazwa: 'A', opis: 'b' }] }] })).toContain('Start: A (b)');
    expect(appMapToText(null)).toBe('');
  });
  it('miejsce trafia do sugestii i zgłoszenia', async () => {
    const { suggestionsBySection, issueUrl } = await import('./cowenFeed');
    const ep = { id: 'x', title: 'T', date: '2026-12-17', url: 'u', thumb: '', sekcje: [{ sekcja: 'Ryzyko', sugestia: 'S', gdzie: 'Analiza → Ryzyko → Wykres ryzyka', forma: 'przełącznik w karcie', laczy_z: 'Ryzyko on-chain' }] };
    const g = suggestionsBySection([ep]);
    expect(g[0][1][0].place?.gdzie).toBe('Analiza → Ryzyko → Wykres ryzyka');
    const u = decodeURIComponent(issueUrl('Ryzyko', 'S', ep, g[0][1][0].place));
    expect(u).toContain('**Gdzie w aplikacji:** Analiza → Ryzyko → Wykres ryzyka');
    expect(u).toContain('**Forma:** przełącznik w karcie');
    expect(u).toContain('**Łączy się z:** Ryzyko on-chain');
  });
});

describe('porównanie i brakujące dane', () => {
  it('toEpisode przenosi porównanie i potrzebne dane, a sugestie dostają sekcję „Dane do pozyskania”', async () => {
    const { toEpisode } = await import('./creators');
    const { suggestionsBySection } = await import('./cowenFeed');
    const e = toEpisode({ id: 'v', ch: 'X', title: 'T', t: Date.UTC(2026, 11, 19), views: 0, short: false }, {
      porownanie_z_aplikacja: [{ wskaznik: 'MVRV Z', u_tworcy: '0,1', w_cyclemetric: '0,2', wniosek: 'zgodne' }],
      potrzebne_dane: [{ dane: 'Exchange netflow', po_co: 'kapitulacja', zrodlo_darmowe: 'brak' }],
    });
    expect(e.porownanie?.[0].wskaznik).toBe('MVRV Z');
    const g = suggestionsBySection([e]);
    expect(g.find(([k]) => k === 'Dane do pozyskania')?.[1][0].text).toContain('Exchange netflow');
  });
});

describe('analiza na telefonie nie przepada', () => {
  const ep = (id: string, date: string, big = 0) => ({ id, title: id, date, url: '', thumb: '', ch: 'X', oc: big ? ['x'.repeat(big)] : undefined }) as unknown as import('./cowenFeed').Episode;
  /** Pamięć jak w telefonie: limit znaków, po przekroczeniu wyjątek QuotaExceeded. */
  const store = (cap: number, init: Record<string, string> = {}) => {
    const m = new Map(Object.entries(init));
    const used = () => [...m.values()].reduce((a, v) => a + v.length, 0);
    return { m, setItem(k: string, v: string) { const old = m.get(k)?.length ?? 0; if (used() - old + v.length > cap) throw new Error('QuotaExceededError'); m.set(k, v); }, removeItem(k: string) { m.delete(k); } };
  };
  it('przy pełnej pamięci zwalnia odtwarzalną kopię listy i zapisuje analizę', async () => {
    const { saveAnalysis, localAnalyses } = await import('./creators');
    const s = store(4520, { cm_cowen_v1: 'x'.repeat(4500) });
    expect(saveAnalysis(ep('a1', '2026-12-19'), s)).toBe(true);
    expect(s.m.has('cm_cowen_v1')).toBe(false);
    expect(JSON.parse(s.m.get('cm_yt_an_v1')!).a1.id).toBe('a1');
    expect(localAnalyses().a1).toBeTruthy(); // zostaje też w pamięci sesji
  });
  it('gdy nic nie pomaga, zwraca false, ale wynik zostaje widoczny w tej sesji', async () => {
    const { saveAnalysis, localAnalyses } = await import('./creators');
    expect(saveAnalysis(ep('a2', '2026-12-19', 900), store(100))).toBe(false);
    expect(localAnalyses().a2?.id).toBe('a2');
  });
  it('ten sam odcinek naraz idzie do Google tylko raz', async () => {
    const { analyzeOnPhone, analyzingNow } = await import('./creators');
    let calls = 0;
    const json = { streszczenie: 's', teza_glowna: 't' };
    const orig = globalThis.fetch;
    globalThis.fetch = (async (u: string) => {
      if (String(u).includes('/models?')) return { ok: true, json: async () => ({ models: [{ name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] }] }) };
      if (String(u).includes(':generateContent')) { calls++; await new Promise((r) => setTimeout(r, 20)); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }) }; }
      throw new Error('offline');
    }) as unknown as typeof fetch;
    try {
      const v = { id: 'vid1', title: 't', ch: 'X', t: Date.now(), views: 0, short: false };
      const [a, b] = [analyzeOnPhone(v, 'k'), analyzeOnPhone(v, 'k')];
      expect(analyzingNow()).toBe(true);
      expect((await a).id).toBe('vid1');
      expect(await b).toBe(await a);
      expect(calls).toBe(1);
      expect(analyzingNow()).toBe(false);
    } finally { globalThis.fetch = orig; }
  });
});

describe('nadpisywanie analiz innych twórców (Cowen ma pierwszeństwo)', () => {
  const big = 'x'.repeat(2000);
  const ep = (id: string, ch: string, day: number) => ({ id, title: id, date: `2026-11-${String(day).padStart(2, '0')}`, url: '', thumb: '', ch, teza: 't-' + id, streszczenie: big }) as unknown as import('./cowenFeed').Episode;
  const store = (cap: number) => {
    const m = new Map<string, string>();
    const used = () => [...m.values()].reduce((a, v) => a + v.length, 0);
    return { m, setItem(k: string, v: string) { const old = m.get(k)?.length ?? 0; if (used() - old + v.length > cap) throw new Error('QuotaExceededError'); m.set(k, v); }, removeItem(k: string) { m.delete(k); } };
  };
  const saved = (s: ReturnType<typeof store>) => JSON.parse(s.m.get('cm_yt_an_v1')!) as Record<string, import('./cowenFeed').Episode>;
  it('krótki wpis zostawia tytuł, tezę i znak „przeanalizowane”', async () => {
    const { compactEpisode } = await import('./creators');
    const c = compactEpisode(ep('z1', 'Inny', 1));
    expect(c).toMatchObject({ id: 'z1', teza: 't-z1', skrot: true });
    expect(c.streszczenie).toBeUndefined();
  });
  it('przy braku miejsca skraca najpierw najstarsze analizy innych twórców, Cowen zostaje pełny', async () => {
    const { saveAnalysis } = await import('./creators');
    const s = store(1_000_000);
    saveAnalysis(ep('cow1', 'Benjamin Cowen', 1), s);
    for (let d = 2; d <= 6; d++) saveAnalysis(ep('o' + d, 'Inny', d), s);
    const small = store(JSON.stringify(saved(s)).length + 1000); // zmieści się tylko po skróceniu
    small.m.set('cm_yt_an_v1', s.m.get('cm_yt_an_v1')!);
    expect(saveAnalysis(ep('o7', 'Inny', 7), small)).toBe(true);
    const r = saved(small);
    expect(r.o7.streszczenie).toBe(big);
    expect(r.cow1.skrot).toBeUndefined();
    expect(r.o2.skrot && r.o3.skrot).toBe(true); // dwie najstarsze innych twórców
  });
});

describe('przeciążenie Google: telefon sam ponawia później', () => {
  it('kolejne terminy 15, 30, 60, 120 min, potem rezygnuje; dueRetry zwraca odcinek po terminie', async () => {
    const m = new Map<string, string>();
    const g = globalThis as unknown as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
    try {
      const { scheduleRetry, dueRetry, retryInfo } = await import('./creators');
      const v = { id: 'r1', title: 't', ch: 'X', t: 0, views: 0, short: false };
      const t0 = 1_000_000;
      expect(scheduleRetry(v, t0)).toBe(t0 + 15 * 60_000);
      expect(dueRetry(t0 + 60_000)).toBeNull();
      expect(dueRetry(t0 + 15 * 60_000)?.id).toBe('r1');
      expect(scheduleRetry(v, t0)).toBe(t0 + 30 * 60_000);
      expect(scheduleRetry(v, t0)).toBe(t0 + 60 * 60_000);
      expect(scheduleRetry(v, t0)).toBe(t0 + 120 * 60_000);
      expect(scheduleRetry(v, t0)).toBeNull();
      expect(retryInfo('r1')).toBe(0);
    } finally { g.localStorage = prev; }
  });
});
