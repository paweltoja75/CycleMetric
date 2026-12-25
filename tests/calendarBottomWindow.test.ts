import { describe, expect, it } from 'vitest';
import { bottomWatch, isInCalendarBottomWindow } from '../src/math/compass';

describe('isInCalendarBottomWindow', () => {
  it('returns true during 21 Nov - 14 Jan window', () => {
    expect(isInCalendarBottomWindow(Date.UTC(2022, 10, 21))).toBe(true);
    expect(isInCalendarBottomWindow(Date.UTC(2022, 11, 25))).toBe(true);
    expect(isInCalendarBottomWindow(Date.UTC(2023, 0, 14))).toBe(true);
  });

  it('returns false outside 21 Nov - 14 Jan window', () => {
    expect(isInCalendarBottomWindow(Date.UTC(2022, 10, 20))).toBe(false);
    expect(isInCalendarBottomWindow(Date.UTC(2023, 0, 15))).toBe(false);
    expect(isInCalendarBottomWindow(Date.UTC(2023, 5, 1))).toBe(false);
  });

  it('adds calendar window condition to bottomWatch', () => {
    const resInside = bottomWatch({ now: Date.UTC(2022, 11, 1) });
    const itemInside = resInside.items.find((x) => x.label.includes('Kalendarzowe okno dołka cyklu'));
    expect(itemInside).toBeDefined();
    expect(itemInside?.ok).toBe(true);

    const resOutside = bottomWatch({ now: Date.UTC(2023, 5, 1) });
    const itemOutside = resOutside.items.find((x) => x.label.includes('Kalendarzowe okno dołka cyklu'));
    expect(itemOutside).toBeDefined();
    expect(itemOutside?.ok).toBe(false);
  });
});
