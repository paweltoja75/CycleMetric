import { describe, expect, it } from 'vitest';
import { QUESTIONS, perBuy, scoreProfile } from '../src/math/profile';

const all = (pick: 'min' | 'max') => Object.fromEntries(QUESTIONS.map((q) => [q.id, pick === 'max' ? Math.max(...q.options.map((o) => o.v)) : Math.min(...q.options.map((o) => o.v))]));

describe('profil inwestora', () => {
  it('skrajne odpowiedzi dają skrajne profile', () => {
    expect(scoreProfile(all('max')).kind).toBe('dynamiczny');
    expect(scoreProfile(all('min')).kind).toBe('ostrozny');
  });
  it('odwaga nie wystarczy bez poduszki finansowej', () => {
    const a = { ...all('max'), cushion: 0 };
    const r = scoreProfile(a);
    expect(r.kind).toBe('ostrozny');
    expect(r.warnings.join(' ')).toContain('poduszkę');
  });
  it('liczy się niższa oś: duża możliwość, mała skłonność', () => {
    const a = { ...all('max'), drop: 0, goal: 0, exp: 1 };
    const r = scoreProfile(a);
    expect(r.cap).toBe(1);
    expect(r.kind).toBe('ostrozny');
  });
  it('profil zrównoważony ustawia umiarkowane parametry', () => {
    const r = scoreProfile({ horizon: 3, age: 3, income: 3, cushion: 3, dependents: 2, work: 3, drop: 2, exp: 3, goal: 2 });
    expect(r.kind).toBe('zrownowazony');
    expect(r.sellPct).toBe(10);
    expect(r.smooth).toBe(7);
  });
  it('kwota na zakup z miesięcznej', () => {
    expect(perBuy(200, 'week')).toBe(46);
    expect(perBuy(200, 'month')).toBe(200);
  });
});
