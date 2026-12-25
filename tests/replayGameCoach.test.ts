import { describe, it, expect } from 'vitest';
import { coachAdvice, pickScenarioWeek } from '../src/math/replayGame';

describe('Replay Game AI Coach', () => {
  it('gives proper advice on low risk', () => {
    const adv = coachAdvice('buy', 0.2);
    expect(adv).toContain('Świetna alokacja');
  });

  it('picks scenario week', () => {
    const wk: [number, number][] = Array.from({ length: 300 }, (_, i) => [i * 86400000 * 7, 100 + Math.sin(i / 10) * 50]);
    const idx = pickScenarioWeek(wk, 'bear', () => 0.5);
    expect(idx).toBeTypeOf('number');
  });
});
