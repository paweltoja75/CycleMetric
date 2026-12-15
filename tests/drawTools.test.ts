import { describe, expect, it } from 'vitest';
import { GROUPS, TOOL_DEFS, hitGeometry, toolPoints, type View } from '../src/ui/chart/drawTools';

const view = { plotW: 400, plotH: 300, bars: [], pt: (a: { t: number; p: number }) => ({ x: a.t, y: a.p }), xOfT: (t: number) => t, yOf: (p: number) => p, pOf: (y: number) => y, idxOf: (t: number) => t, timeOfI: (i: number) => i } as unknown as View;

describe('przybornik', () => {
  it('każde narzędzie ma grupę i unikalne id', () => {
    const ids = TOOL_DEFS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOOL_DEFS) expect(GROUPS.some((g) => g.id === t.group)).toBe(true);
    expect(toolPoints('xabcd')).toBe(5);
    expect(toolPoints('brush')).toBe(0);
  });

  it('promień trafia także za drugim punktem, odcinek nie', () => {
    const d = { id: 'x', type: 'ray', tf: '1D', pts: [{ t: 10, p: 10 }, { t: 20, p: 20 }] };
    expect(hitGeometry(view, d, 100, 100, 5)).toBe(true);
    expect(hitGeometry(view, { ...d, type: 'arrow' }, 100, 100, 5)).toBe(false);
    expect(hitGeometry(view, { ...d, type: 'cross', pts: [{ t: 50, p: 60 }] }, 50, 250, 5)).toBe(true);
  });
});
