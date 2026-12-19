import { describe, it, expect } from 'vitest';
import { parseArticles } from './articleFeed';
import { issueUrl, suggestionsBySection } from './cowenFeed';

describe('automat artykułów', () => {
  it('feed.json: odrzuca śmieci, ustawia rodzaj wpisu i brak miniaturki', () => {
    const a = parseArticles({ articles: [{ id: 'a-1', title: 'T', date: '2026-12-18', url: 'https://x', kind: 'digest' }, { id: 'a-2', title: 'U', date: '2026-12-18' }, { foo: 1 }, null] });
    expect(a).toHaveLength(2);
    expect(a[0].kind).toBe('digest');
    expect(a[1].kind).toBe('art');
    expect(a[1].url).toBe('');
    expect(parseArticles({ episodes: [] })).toEqual([]);
  });
  it('sugestie z artykułów trafiają do wspólnej listy, zgłoszenie mówi „z artykułu”', () => {
    const [e] = parseArticles({ articles: [{ id: 'a-1', title: 'Week On-chain', ch: 'Glassnode Research', date: '2026-12-18', url: 'https://g',
      sekcje: [{ sekcja: 'On-chain', sugestia: 'Dodaj STH cost basis jako serię', gdzie: 'Analiza → On-chain' }] }] });
    const g = suggestionsBySection([e]);
    expect(g[0][0]).toBe('On-chain');
    const u = decodeURIComponent(issueUrl('On-chain', g[0][1][0].text, e, g[0][1][0].place));
    expect(u).toContain('[Sugestia Cowen] On-chain');
    expect(u).toContain('Z artykułu (Glassnode Research)');
  });
});
