import { describe, it, expect } from 'vitest';
import { parseChannelInput, parseChannelPage, toEpisode } from './creators';

describe('własni twórcy', () => {
  it('rozpoznaje @nazwę, link i ID kanału', () => {
    expect(parseChannelInput('@benjaminjcowen')).toEqual({ handle: 'benjaminjcowen' });
    expect(parseChannelInput('https://www.youtube.com/@CoinBureau/videos')).toEqual({ handle: 'CoinBureau' });
    expect(parseChannelInput('https://youtube.com/channel/UCRvqjQPSeaWn-uEx-w0XOIg')).toEqual({ id: 'UCRvqjQPSeaWn-uEx-w0XOIg' });
    expect(parseChannelInput('  ')).toBeNull();
  });
  it('czyta ID i nazwę ze strony kanału', () => {
    const c = parseChannelPage('<meta property="og:title" content="Coin Bureau">..."externalId":"UCqK_GSMbpiV8spgD3ZGloSw",...');
    expect(c).toEqual({ id: 'UCqK_GSMbpiV8spgD3ZGloSw', name: 'Coin Bureau' });
    expect(parseChannelPage('<html></html>')).toBeNull();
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
