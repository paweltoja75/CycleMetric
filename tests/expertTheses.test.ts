import { describe, expect, it } from 'vitest';
import { consensusSentence, expertConsensus, expertTheses, reviewMonths, whoTag } from '../src/math/expertTheses';
import type { Episode } from '../src/core/cowenFeed';

const now = Date.parse('2026-12-19T12:00:00Z');
const ep = (o: Partial<Episode>): Episode => ({ id: 'x', title: 't', date: '2026-12-18', url: 'https://youtu.be/x', thumb: '', ...o });

describe('tezy ekspertów', () => {
  const vids = [
    ep({ id: 'v1', teza: 'Dno w Q4', nastawienie: 'byczy', horyzont: 'cykl', punkty: ['a', 'b', 'c', 'd', 'e'] }),
    ep({ id: 'v2', teza: '', nastawienie: 'byczy' }),
    ep({ id: 'v3', teza: 'X', pending: true }),
    ep({ id: 'v4', teza: 'Stara', nastawienie: 'niedzwiedzi', date: '2026-10-01', ch: 'Lyn Alden' }),
  ];
  const arts = [
    ep({ id: 'a1', kind: 'art', ch: 'Glassnode', teza: 'Słabo', nastawienie: 'niedźwiedzi', date: '2026-12-17', url: 'javascript:alert(1)' }),
    ep({ id: 'd1', kind: 'digest', ch: 'Przegląd newsów', teza: 'Mieszanka', nastawienie: 'mieszany', date: '2026-12-19' }),
  ];
  const list = expertTheses(vids, arts);

  it('pomija filmy w analizie i wpisy bez tezy, sortuje od najnowszej', () => {
    expect(list.map((x) => x.id)).toEqual(['d1', 'v1', 'a1', 'v4']);
    expect(list.find((x) => x.id === 'v1')!.points).toHaveLength(4);
    expect(list.find((x) => x.id === 'v1')!.who).toBe('Benjamin Cowen');
    expect(list.find((x) => x.id === 'a1')!.mood).toBe('niedzwiedzi');
    expect(list.find((x) => x.id === 'a1')!.url).toBeUndefined();
  });

  it('temperatura z 30 dni bez przeglądów newsów', () => {
    const c = expertConsensus(list, 30, now);
    expect(c.n).toBe(2);
    expect(c.counts.byczy).toBe(1);
    expect(c.counts.niedzwiedzi).toBe(1);
    expect(c.label).toBe('Eksperci podzieleni');
    expect(consensusSentence(c)).toContain('z 2 tez, 2 autorów');
    expect(expertConsensus([], 30, now).label).toBe('Brak tez z ostatnich tygodni');
  });

  it('termin oceny z horyzontu i tag autora', () => {
    expect(reviewMonths('cykl / wieloletni (2024–2027)')).toBe(12);
    expect(reviewMonths('tygodnie do miesięcy (koniec roku / Q4 roku midterm)')).toBe(3);
    expect(reviewMonths('miesiące')).toBe(6);
    expect(reviewMonths(undefined)).toBe(6);
    expect(whoTag('Benjamin Cowen')).toBe('benjamincowen');
    expect(whoTag('Łukasz Żółć')).toBe('lukaszzolc');
  });
});
