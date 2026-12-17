import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseYtFeed, parseGdelt, pushHistory } from '../core/streetData';
import { freshViews, titleTone, streetMood, recentVsBase, percentile } from './street';

const DAY = 86_400_000;
const xml = readFileSync(new URL('../core/__cowen_feed.xml', import.meta.url), 'utf8');

describe('ulica', () => {
  it('czyta prawdziwy kanał RSS YouTube (Benjamin Cowen, 17.12.2026)', () => {
    const v = parseYtFeed(xml, 'Benjamin Cowen');
    expect(v.length).toBe(15);
    expect(v.filter((x) => x.short).length).toBe(4);
    expect(v.every((x) => x.views > 0 && x.t > Date.UTC(2026, 0, 1))).toBe(true);
  });
  it('oglądalność świeżych odcinków pomija Shorts i filmy z ostatnich 2 dni', () => {
    const now = Date.UTC(2026, 11, 17);
    const vids = [
      { id: 'a', ch: 'A', title: 'x', t: now - 1 * DAY, views: 999999, short: false },
      { id: 'b', ch: 'A', title: 'x', t: now - 3 * DAY, views: 100, short: false },
      { id: 'c', ch: 'A', title: 'x', t: now - 4 * DAY, views: 300, short: false },
      { id: 'd', ch: 'B', title: 'x', t: now - 5 * DAY, views: 50, short: false },
      { id: 'e', ch: 'B', title: 'x', t: now - 5 * DAY, views: 99999, short: true },
    ];
    expect(freshViews(vids, now)).toEqual({ total: 250, channels: 2 });
  });
  it('ton tytułów', () => {
    const now = Date.now();
    const mk = (title: string) => ({ id: title, ch: 'A', title, t: now - DAY, views: 1, short: false });
    const t = titleTone([mk('Bitcoin CRASH warning'), mk('Bear market bottom?'), mk('Altseason is here, bullish'), mk('news'), mk('update')], now)!;
    expect(t.fear).toBe(3);
    expect(t.greed).toBe(2);
    expect(t.tone).toBeCloseTo(-1 / 5);
  });
  it('GDELT: format DOC 2.0 i porównanie 7 dni z bazą', () => {
    const data = Array.from({ length: 60 }, (_, i) => ({ date: `202610${String((i % 28) + 1).padStart(2, '0')}T000000Z`, value: i < 53 ? -1 : -3 }));
    const p = parseGdelt({ timeline: [{ series: 'Average Tone', data }] });
    expect(p.length).toBe(60);
    const sorted = p.map((x, i) => [i * DAY, x[1]] as [number, number]);
    expect(recentVsBase(sorted)!.diff).toBeCloseTo(-2);
  });
  it('werdykt, historia i percentyl', () => {
    expect(streetMood(20, 0)).toBe('apatia');
    expect(streetMood(90, 0.5)).toBe('euforia');
    expect(streetMood(60, -0.6)).toBe('strach');
    expect(streetMood(null, null)).toBeNull();
    let h = pushHistory([], 1, 5);
    h = pushHistory(h, 1, 7);
    expect(h).toEqual([[1, 7]]);
    expect(percentile(h, 9)).toBeNull();
  });
});
