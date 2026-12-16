import { describe, expect, it } from 'vitest';
import { btc24Path, BTC24, costBasisState } from '../src/math/costBasis';
import { addRound, EMPTY_STATS, modelChoice, pickWeek, scoreChoice } from '../src/math/replayGame';
import { buildAlerts } from '../src/features/start/alertsView';

describe('koszt nabycia holderów', () => {
  it('rozpoznaje strukturę hossy, bessy, przegrzanie i strefę den', () => {
    expect(costBasisState({ price: 110, sth: 100, lth: 40 }).regime).toBe('bull');
    expect(costBasisState({ price: 140, sth: 100, lth: 40 }).label).toContain('przegrzanie');
    expect(costBasisState({ price: 90, sth: 100, lth: 40 }).regime).toBe('bear');
    expect(costBasisState({ price: 80, sth: 100, lth: 40 }).label).toBe('kapitulacja nowych');
    expect(costBasisState({ price: 41, sth: 100, lth: 40, realized: 30 }).regime).toBe('deep');
  });
  it('alert przy cenie pod kosztem STH i przy przegrzaniu', () => {
    expect(buildAlerts({ sthRatio: 0.95 })[0].text).toContain('pod kosztem');
    expect(buildAlerts({ sthRatio: 1.4 })[0].cls).toBe('er');
    expect(buildAlerts({ sthRatio: 1.1 })).toEqual([]);
  });
});

describe('Saylor Bitcoin24', () => {
  it('ścieżki trafiają w 3 / 13 / 49 mln USD w 2045', () => {
    const t = Date.UTC(2045, 6, 26);
    expect(btc24Path(t, BTC24.bear) / 1e6).toBeGreaterThan(2.5);
    expect(btc24Path(t, BTC24.bear) / 1e6).toBeLessThan(3.6);
    expect(btc24Path(t, BTC24.base) / 1e6).toBeGreaterThan(11);
    expect(btc24Path(t, BTC24.base) / 1e6).toBeLessThan(14.5);
    expect(btc24Path(t, BTC24.bull) / 1e6).toBeGreaterThan(44);
    expect(btc24Path(t, BTC24.bull) / 1e6).toBeLessThan(56);
  });
});

describe('gra Decyzja w ciemno', () => {
  it('punktuje kierunek i wielkość ruchu', () => {
    expect(scoreChoice('buy', 1.0)).toEqual({ pts: 3, verdict: 'good' });
    expect(scoreChoice('buy', -0.6).verdict).toBe('bad');
    expect(scoreChoice('sell', -0.5).pts).toBe(2);
    expect(scoreChoice('hold', 0.05).verdict).toBe('good');
    expect(scoreChoice('hold', 0.8).pts).toBe(0);
  });
  it('model, losowanie i statystyki', () => {
    expect(modelChoice(0.2)).toBe('buy');
    expect(modelChoice(0.5)).toBe('hold');
    expect(modelChoice(0.9)).toBe('sell');
    expect(pickWeek(100, () => 0.5)).toBeNull();
    const i = pickWeek(500, () => 0.999)!;
    expect(i + 52).toBeLessThan(500);
    let s = addRound(EMPTY_STATS, { pts: 2, verdict: 'good' }, { pts: 1 });
    s = addRound(s, { pts: -1, verdict: 'bad' }, { pts: 1 });
    expect(s).toEqual({ rounds: 2, pts: 1, good: 1, streak: 0, best: 1, beatModel: 1 });
  });
});
