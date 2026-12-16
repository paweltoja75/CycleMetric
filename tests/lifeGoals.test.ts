import { describe, expect, it } from 'vitest';
import { buyStreak, goalProgress, type LifeGoal } from '../src/math/lifeGoals';

const now = Date.parse('2026-12-16T12:00:00Z');
const g = (o: Partial<LifeGoal> = {}): LifeGoal => ({ id: 'a', name: 'Samochód', icon: '🚗', target: 20000, due: '2029-12-16', share: 50, created: '2025-12-16', ...o });

describe('cele życiowe', () => {
  it('postęp to część portfela, kamień milowy i ile miesięcznie', () => {
    const p = goalProgress(g(), 12000, now);
    expect(p.current).toBe(6000);
    expect(p.pct).toBeCloseTo(30);
    expect(p.milestone).toBe(25);
    expect(p.next).toBe(50);
    expect(p.monthlyNeeded).toBeCloseTo(14000 / 36, 0);
    expect(p.status).toBe('ontrack'); // 1/4 czasu, 30% kwoty
  });
  it('za wolno i krótki termin dają podpowiedzi', () => {
    const p = goalProgress(g({ due: '2027-06-16', created: '2025-06-16' }), 4000, now, 200);
    expect(p.status).toBe('behind');
    expect(p.tips.join(' ')).toContain('mniej niż 2 lata');
    expect(p.tips.join(' ')).toContain('przesunąć termin');
  });
  it('osiągnięty i po terminie', () => {
    expect(goalProgress(g(), 50000, now).status).toBe('done');
    expect(goalProgress(g({ due: '2026-01-01' }), 1000, now).status).toBe('overdue');
  });
  it('seria miesięcy z zakupem', () => {
    const e = ['2026-12-03', '2026-11-10', '2026-10-01', '2026-08-01'].map((d) => ({ d, side: 'buy' }));
    expect(buyStreak(e, now)).toBe(3);
    expect(buyStreak(e.slice(1), now)).toBe(2); // grudzień jeszcze trwa
    expect(buyStreak([{ d: '2026-12-01', side: 'sell' }], now)).toBe(0);
  });
});
