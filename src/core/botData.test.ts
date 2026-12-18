import { describe, expect, it } from 'vitest';
import { botSummary, loadBot, typeColor, type BotDecision } from './botData';

const d = (data: string, typ: string, wartosc: number, wplaty: number, zrodlo = 'symulacja'): BotDecision =>
  ({ zrodlo, data, cena: 1, ryzyko: null, faza: null, typ, akcja: '', zasady: '', uzasadnienie: '', wartosc, wplaty });

describe('dane bota', () => {
  it('bez adresu publicznych danych nic nie pobiera', async () => {
    expect(await loadBot('', true, '')).toBeNull();
  });
  it('podsumowanie liczy typy, ostatnią decyzję i wynik', () => {
    const s = botSummary([d('2024-01-08', 'kupno', 210, 200), d('2024-01-01', 'kupno', 100, 100), d('2024-01-15', 'czekaj', 220, 200), d('2024-01-02', 'kupno', 5, 5, 'swing')], 'symulacja');
    expect(s.counts).toEqual({ kupno: 2, czekaj: 1 });
    expect(s.last?.data).toBe('2024-01-15');
    expect(s.gainPct).toBeCloseTo(10, 6);
    expect(typeColor('sprzedaż ze stratą')).toBe('#ef4444');
  });
});
