import { describe, expect, it } from 'vitest';
import { mergeNews, parseGdeltArticles, parseRss } from './newsData';

describe('wiadomości do znacznika ⚡', () => {
  it('czyta listę artykułów GDELT', () => {
    const j = { articles: [
      { url: 'https://cryps.pl/a', title: 'Kurs bitcoina znów nurkuje', seendate: '20261218T143000Z', domain: 'cryps.pl', language: 'Polish' },
      { url: 'zly', title: 'x', seendate: '20261218T143000Z' },
    ] };
    const r = parseGdeltArticles(j);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ title: 'Kurs bitcoina znów nurkuje', src: 'Cryps.pl', t: Date.UTC(2026, 11, 18, 14, 30) });
    expect(parseGdeltArticles(null)).toEqual([]);
  });

  it('czyta RSS i Atom z CDATA i encjami', () => {
    const rss = `<rss><channel><item><title><![CDATA[BTC &amp; ETF: napływy]]></title><link>https://x.pl/1</link><pubDate>Fri, 18 Dec 2026 10:00:00 +0000</pubDate></item>
<item><title>Bez daty</title><link>https://x.pl/2</link></item></channel></rss>`;
    const atom = `<feed><entry><title>Atom news</title><link href="https://y.com/a"/><published>2026-12-18T09:00:00Z</published></entry></feed>`;
    expect(parseRss(rss, 'X')).toEqual([{ id: 'https://x.pl/1', title: 'BTC & ETF: napływy', url: 'https://x.pl/1', t: Date.UTC(2026, 11, 18, 10), src: 'X' }]);
    expect(parseRss(atom, 'Y')[0]).toMatchObject({ url: 'https://y.com/a', title: 'Atom news' });
  });

  it('łączy źródła bez powtórek, od najnowszych, bez starych', () => {
    const now = Date.UTC(2026, 11, 18, 12);
    const a = { id: 'a', title: 'Bitcoin spada!', url: 'https://a', t: now - 3600_000, src: 'A' };
    const b = { id: 'b', title: 'bitcoin spada', url: 'https://b', t: now - 7200_000, src: 'B' };
    const c = { id: 'c', title: 'Nowsze', url: 'https://c', t: now - 60_000, src: 'C' };
    const old = { id: 'o', title: 'Stare', url: 'https://o', t: now - 10 * 86_400_000, src: 'O' };
    expect(mergeNews([[a, old], [b, c, a]], now).map((n) => n.id)).toEqual(['c', 'a']);
  });
});
