import { describe, expect, it } from 'vitest';
import { zoneCls, zoneLabel, zoneName, zoneOf } from './riskZones';

describe('jedna skala stref ryzyka', () => {
  it('progi 0,2 / 0,4 / 0,6 / 0,8, także dokładnie na granicy', () => {
    expect([0, 0.19, 0.2, 0.39, 0.4, 0.6, 0.8, 1].map(zoneOf)).toEqual([0, 0, 1, 1, 2, 3, 4, 4]);
  });
  it('nazwy i kolory', () => {
    expect(zoneName(0.13)).toBe('głęboka akumulacja');
    expect(zoneName(0.7, 'en')).toBe('elevated');
    expect(zoneLabel(0.3)).toBe('Akumulacja');
    expect([0.1, 0.3, 0.5, 0.7, 0.9].map(zoneCls)).toEqual(['ok', 'ok', 'wa', 'er', 'er']);
  });
});
