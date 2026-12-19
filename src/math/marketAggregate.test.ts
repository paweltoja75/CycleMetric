import { describe, expect, it } from 'vitest';
import { expandingPercentile, meanOn, pulseLesson, pulseTrend, pulseZone, sampleOn, timeGrid } from './marketAggregate';
import type { Point } from './stats';

const DAY = 86_400_000;

describe('klocki agregatu rynku', () => {
  it('percentyl w czasie liczy tylko z przeszłości', () => {
    const s: Point[] = Array.from({ length: 60 }, (_, i) => [i * DAY, i] as Point);
    expect(expandingPercentile(s, true, 10).at(-1)![1]).toBe(1);
    expect(expandingPercentile(s, false, 10).at(-1)![1]).toBe(0);
  });

  it('próbkowanie i średnia na siatce', () => {
    const g = timeGrid(0, 10 * DAY, 1);
    const a = sampleOn([[0, 0.2], [5 * DAY, 0.6]], g);
    expect(a[3][1]).toBe(0.2);
    expect(a[6][1]).toBe(0.6);
    const m = meanOn([a, sampleOn([[0, 0.4]], g)], g, 2);
    expect(m[0][1]).toBeCloseTo(0.3);
  });

  it('strefy, kierunek i lekcja', () => {
    expect(pulseZone(0.1).name).toBe('Blisko kryzysu');
    expect(pulseZone(0.95).name).toBe('Pompowanie');
    expect(pulseTrend(0.5, 0.4)).toBe('up');
    expect(pulseTrend(0.5, 0.49)).toBe('flat');
    expect(pulseTrend(0.3, 0.4)).toBe('down');
    expect(pulseTrend(null, 0.4)).toBeNull();
    expect(pulseLesson(0.1)).toContain('2008');
    expect(pulseLesson(null)).toContain('trzy');
  });
});
