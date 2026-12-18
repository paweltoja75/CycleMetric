import { describe, expect, it } from 'vitest';
import { ago, buildChartEvents, macroGroups, macroPopHtml, newsPopHtml } from './chartEvents';
import type { MacroEvent } from '../macro/events';

const ev = (id: string, t: number): MacroEvent => ({ id, t, kind: 'pce', date: '', time: '', ref: '2026-11', title: 'Inflacja PCE', short: 'PCE' });

describe('znaczniki zdarzeń na wykresie', () => {
  const now = new Date(2026, 11, 18, 12).getTime();
  const day23 = new Date(2026, 11, 23, 14, 30).getTime();

  it('grupuje wydarzenia makro po dniu i liczy je', () => {
    const g = macroGroups([ev('a', day23), ev('b', day23 + 60_000), ev('c', now - 2 * 86_400_000), ev('far', now + 200 * 86_400_000)], now);
    expect(g.map((x) => x.events.length)).toEqual([1, 2]);
    const list = buildChartEvents([], g, now);
    expect(list).toEqual([
      expect.objectContaining({ kind: 'macro', count: 1, past: true }),
      expect.objectContaining({ kind: 'macro', count: 2, past: false, t: day23 }),
    ]);
  });

  it('dodaje ⚡ przy najnowszej wiadomości', () => {
    const news = [{ id: 'n', title: 'Kurs bitcoina znów nurkuje', url: 'https://cryps.pl/a', t: now - 8 * 3600_000, src: 'Cryps.pl' }];
    expect(buildChartEvents(news, [], now)).toEqual([{ id: 'news', t: news[0].t, kind: 'news' }]);
    const html = newsPopHtml(news, now);
    expect(html).toContain('Najnowsze aktualizacje');
    expect(html).toContain('8 godzin temu · Cryps.pl');
  });

  it('okienko makro ma odczyt, prognozę i poprzedni', () => {
    const [g] = macroGroups([ev('pce-x', day23)], now);
    const html = macroPopHtml(g, undefined, now);
    expect(html).toContain('Rzeczywiste');
    expect(html).toContain('Prognoza');
    expect(html).toContain('Poprzednio');
    expect(html).toContain('calendar');
  });

  it('czas względny po polsku', () => {
    expect(ago(now - 30_000, now)).toBe('przed chwilą');
    expect(ago(now - 3 * 3600_000, now)).toBe('3 godziny temu');
    expect(ago(now - 22 * 3600_000, now)).toBe('22 godziny temu');
    expect(ago(now - 12 * 3600_000, now)).toBe('12 godzin temu');
  });
});
