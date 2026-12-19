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
