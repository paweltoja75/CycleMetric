import { describe, expect, it } from 'vitest';
import { closeness, condText, outlook, parseScenarios, scenarioState, stateLabel } from '../src/math/expertScenarios';

describe('scenariusze ekspertów', () => {
  const raw = [
    { jesli: 'BTC utrzyma 40k', to: 'odbicie', kierunek: 'byczy', mierniki: [{ m: 'btc_cena', op: '>', prog: 40000 }] },
    { jesli: 'Inflacja rośnie', to: 'Fed ciaśniej', kierunek: 'niedźwiedzi', mierniki: [{ m: 'cpi_rr', op: '>', prog: 3.5 }, { m: 'nieznany', op: '>', prog: 1 }, { m: 'fng', op: '=', prog: 1 }] },
    { jesli: 'Bez warunków', to: 'x', mierniki: 'zle' },
    { jesli: '', to: '' },
  ];
  const sc = parseScenarios(raw);

  it('przepuszcza tylko znane mierniki i poprawne operatory', () => {
    expect(sc).toHaveLength(3);
    expect(sc[1].kierunek).toBe('niedzwiedzi');
    expect(sc[1].mierniki).toEqual([{ m: 'cpi_rr', op: '>', prog: 3.5 }]);
    expect(sc[2].mierniki).toEqual([]);
    expect(sc[2].kierunek).toBe('neutralny');
    expect(parseScenarios(null)).toEqual([]);
  });

  it('bliskość: spełniony = 1, liniowo do 0 w skali miernika', () => {
    expect(closeness({ m: 'cpi_rr', op: '>', prog: 3.5 }, 4)).toBe(1);
    expect(closeness({ m: 'cpi_rr', op: '>', prog: 3.5 }, 2.5)).toBeCloseTo(0.5);
    expect(closeness({ m: 'cpi_rr', op: '>', prog: 3.5 }, 0)).toBe(0);
    // cena: skala względna 30%
    expect(closeness({ m: 'btc_cena', op: '<', prog: 40000 }, 46000)).toBeCloseTo(0.5);
    expect(closeness({ m: 'cpi_rr', op: '>', prog: 3.5 }, null)).toBeNull();
  });

  it('stan scenariusza, trend i kierunek rynku', () => {
    const now = { btc_cena: 45000, cpi_rr: 3 };
    const prev = { btc_cena: 38000, cpi_rr: 2.5 };
    const a = scenarioState(sc[0], now, prev)!;
    expect(a.met).toBe(1);
    expect(stateLabel(a)).toBe('warunki spełnione');
    expect(a.trend!).toBeGreaterThan(0);
    const b = scenarioState(sc[1], now, prev)!;
    expect(b.score).toBeCloseTo(0.75);
    expect(b.trend!).toBeCloseTo(0.25);
    expect(scenarioState(sc[2], now)).toBeNull();
    const o = outlook([{ s: sc[0], st: a }, { s: sc[1], st: b }, { s: sc[2], st: null }]);
    expect(o.n).toBe(2);
    expect(o.share).toBeCloseTo(1 / 1.75);
    expect(o.label).toBe('Dane pośrodku między scenariuszami');
    expect(outlook([]).share).toBeNull();
  });

  it('opis warunku po polsku', () => {
    expect(condText({ m: 'cpi_rr', op: '>', prog: 3.5 }, 2.94)).toBe('Inflacja CPI r/r > 3,5% (teraz 2,94%)');
    expect(condText({ m: 'btc_cena', op: '<', prog: 40000 }, undefined)).toContain('(brak danych)');
  });
});
