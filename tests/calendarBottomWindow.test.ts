import { describe, expect, it } from 'vitest';
import { bottomWatch, isInCalendarBottomWindow } from '../src/math/compass';

describe('okno dna 21 listopada – 14 stycznia', () => {
  it('jest tylko w cyklu midterm, nie w każdą zimę', () => {
    for (const t of [Date.UTC(2022, 10, 21), Date.UTC(2015, 0, 14), Date.UTC(2018, 11, 15), Date.UTC(2030, 11, 1)]) expect(isInCalendarBottomWindow(t)).toBe(true);
    // szczyty z grudnia 2017 i zima 2024/25 to nie okno dna
    for (const t of [Date.UTC(2017, 11, 17), Date.UTC(2024, 11, 20), Date.UTC(2025, 0, 5), Date.UTC(2022, 10, 20), Date.UTC(2023, 0, 15)]) expect(isInCalendarBottomWindow(t)).toBe(false);
  });
  it('na liście dna pora roku liczy się raz', () => {
    const f = (t: number) => bottomWatch({ now: t }).items.filter((x) => /pora roku|kalendarz/i.test(x.label));
    expect(f(Date.UTC(2022, 11, 1))).toHaveLength(1);
    expect(f(Date.UTC(2022, 11, 1))[0]).toMatchObject({ ok: true, detail: expect.stringContaining('teraz w tym oknie') });
    expect(f(Date.UTC(2024, 11, 1))[0].ok).toBe(false);
  });
});
