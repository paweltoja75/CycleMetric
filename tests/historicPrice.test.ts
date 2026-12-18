import { describe, expect, it } from 'vitest';
import { closeOnDay } from '../src/core/historicPrice';

const D = 86_400_000;
const pts: Array<[number, number]> = [[0, 10], [D, 11], [2 * D, 12], [5 * D, 15]];

describe('closeOnDay', () => {
  it('bierze zamknięcie wybranego dnia', () => expect(closeOnDay(pts, D)).toBe(11));
  it('w dziurze bierze najbliższy wcześniejszy dzień', () => expect(closeOnDay(pts, 4 * D)).toBe(12));
  it('przed początkiem historii zwraca null', () => expect(closeOnDay(pts, -3 * D)).toBeNull());
  it('za daleko od danych zwraca null', () => expect(closeOnDay(pts, 20 * D)).toBeNull());
});
