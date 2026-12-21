import { describe, expect, it } from 'vitest';
import { GROUPS, TOOL_DEFS, barPatternCandles, forecastStatus, ghostCandles, hitGeometry, toolPoints, volumeProfile, type View } from '../src/ui/chart/drawTools';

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

describe('prognozowanie (panel jak w TradingView)', () => {
  const bars = Array.from({ length: 20 }, (_, i) => ({ t: i, o: 100 + i, h: 102 + i, l: 98 + i, c: 101 + i, v: i === 10 ? 50 : 1 }));
  const v = { ...view, bars, xOfT: (t: number) => t * 10, yOf: (p: number) => 300 - p, idxOf: (t: number) => t, timeOfI: (i: number) => i, up: '#00ff00', down: '#ff0000' } as unknown as View;

  it('panel Prognozy ma wszystkie sekcje i narzędzia z TradingView, a pomiar nie jest osobną grupą', () => {
    const names = (sec: string) => TOOL_DEFS.filter((t) => t.group === 'forecast' && t.section === sec).map((t) => t.name);
    expect(names('Prognozowanie')).toEqual(['Pozycja długa', 'Krótka pozycja', 'Prognoza pozycji', 'Formacja słupków', 'Ghost feed', 'Sektor']);
    expect(names('Wolumenowe')).toEqual(['Zakotwiczony VWAP', 'Profil wolumenu dla stałego zakresu', 'Zakotwiczony profil wolumenu']);
    expect(names('Narzędzia pomiarowe')).toEqual(['Zakres cen', 'Zakres dat', 'Zakres daty i ceny']);
    expect(GROUPS.some((g) => (g.id as string) === 'measure')).toBe(false);
  });

  it('prognoza: sukces, porażka albo w toku', () => {
    expect(forecastStatus(bars, { t: 2, p: 103 }, { t: 6, p: 106 })).toBe('hit');
    expect(forecastStatus(bars, { t: 2, p: 103 }, { t: 6, p: 200 })).toBe('miss');
    expect(forecastStatus(bars, { t: 15, p: 116 }, { t: 40, p: 200 })).toBe('open');
    expect(forecastStatus(bars, { t: 5, p: 106 }, { t: 9, p: 90 })).toBe('miss');
  });

  it('formacja słupków kopiuje świece procentowo w nowe miejsce', () => {
    const d = { id: 'bp', type: 'barpattern', tf: '1D', pts: [{ t: 2, p: 0 }, { t: 5, p: 0 }, { t: 20, p: 204 }] };
    const cs = barPatternCandles(v, d);
    expect(cs).toHaveLength(4);
    expect(cs[0].t).toBe(20);
    expect(cs[0].o).toBeCloseTo(204);
    expect(cs[3].c / cs[0].o).toBeCloseTo(bars[5].c / bars[2].o);
  });

  it('ghost feed prowadzi świece przez punkty i kończy dokładnie w ostatnim', () => {
    const d = { id: 'gf', type: 'ghostfeed', tf: '1D', pts: [{ t: 20, p: 120 }, { t: 24, p: 130 }, { t: 27, p: 110 }, { t: 30, p: 125 }] };
    const cs = ghostCandles(v, d);
    expect(cs).toHaveLength(10);
    expect(cs[3].c).toBe(130);
    expect(cs[9].c).toBe(125);
    expect(cs[9].t).toBe(30);
    for (let i = 1; i < cs.length; i++) expect(cs[i].o).toBe(cs[i - 1].c);
    for (const k of cs) expect(k.h).toBeGreaterThanOrEqual(Math.max(k.o, k.c));
    expect(ghostCandles(v, d)).toEqual(cs);
  });

  it('profil wolumenu: POC na świecy z największym wolumenem, obszar wartości ją obejmuje', () => {
    const pr = volumeProfile(bars, 0, 19)!;
    const pocPrice = pr.lo + (pr.poc + 0.5) * pr.st;
    expect(pocPrice).toBeGreaterThanOrEqual(bars[10].l);
    expect(pocPrice).toBeLessThanOrEqual(bars[10].h);
    expect(pr.va[0]).toBeLessThanOrEqual(pr.poc);
    expect(pr.va[1]).toBeGreaterThanOrEqual(pr.poc);
  });
});
