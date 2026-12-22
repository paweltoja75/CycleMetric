import { describe, expect, it } from 'vitest';
import { GROUPS, TOOL_DEFS, barPatternCandles, captureSource, patternSeries, circleThrough, forecastStatus, forkOrigin, ghostCandles, hitGeometry, postHandle, rotRectCorners, tableRows, toolPoints, volumeProfile, type View } from '../src/ui/chart/drawTools';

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

  it('formacja słupków: kopia leży na źródle, uchwyty ją rozciągają i odwracają', () => {
    const src = captureSource(bars, 2, 5);
    expect(src).toHaveLength(4);
    const base = { id: 'bp', type: 'barpattern', tf: '1D', src, pts: [{ t: 2, p: bars[2].o }, { t: 5, p: bars[5].c }] };
    const same = barPatternCandles(v, base);
    expect(same.map((k) => k.t)).toEqual([2, 3, 4, 5]);
    same.forEach((k, i) => expect(k.c).toBeCloseTo(bars[2 + i].c));
    // przeniesiona i rozciągnięta 2× w czasie i w cenie
    const moved = barPatternCandles(v, { ...base, pts: [{ t: 20, p: 200 }, { t: 26, p: 200 + 2 * (bars[5].c - bars[2].o) }] });
    expect(moved.map((k) => k.t)).toEqual([20, 22, 24, 26]);
    expect(moved[3].c).toBeCloseTo(200 + 2 * (bars[5].c - bars[2].o));
    // koniec poniżej początku: ruch w dół
    const down = barPatternCandles(v, { ...base, pts: [{ t: 20, p: 200 }, { t: 23, p: 190 }] });
    expect(down[3].c).toBeLessThan(down[0].o);
    // lustrzane odbicie odwraca kolejność, odwrócone zamienia wzrost na spadek
    expect(patternSeries(src, true)[0][3]).toBe(src[3][0]);
    const f = patternSeries(src, false, true);
    expect(f[3][3] - f[0][0]).toBeCloseTo(-(src[3][3] - src[0][0]));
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

describe('lewy pasek jak w TradingView (kolejność z zrzutów Saz, 21.12.2026)', () => {
  const names = (g: string, sec: string) => TOOL_DEFS.filter((t) => t.group === g && t.section === sec).map((t) => t.name);
  it('Linie', () => {
    expect(names('lines', 'Linie')).toEqual(['Linia trendu', 'Promień', 'Linia informacyjna', 'Linia rozszerzona', 'Kąt trendu', 'Linia pozioma', 'Promień poziomy', 'Linia pionowa', 'Linia krzyżowa']);
    expect(names('lines', 'Kanały')).toEqual(['Kanał równoległy', 'Trend regresji', 'Płaski szczyt/dołek', 'Kanał rozłączny']);
    expect(names('lines', 'Widły')).toEqual(['Widły', 'Schiff pitchfork', 'Zmodyfikowane widły Schiffa', 'Inside pitchfork']);
  });
  it('Fibonacci i Gann', () => {
    expect(names('fib', 'Fibonacci')).toEqual(['Zniesienie Fibonacciego', 'Rozszerzenie fib oparte na trendzie', 'Kanał Fibonacciego', 'Strefy czasowe Fibonacciego', 'Wachlarz oporu prędkości Fibonacciego', 'Czas fib oparty na trendzie', 'Okręgi Fibonacciego', 'Spirala Fibonacciego', 'Łuki oporu prędkości Fibonacciego', 'Klin Fibonacciego', 'Wachlarz']);
    expect(names('fib', 'Gann')).toEqual(['Prostokąt Ganna', 'Stały kwadrat Ganna', 'Kwadrat Ganna', 'Wachlarz Ganna']);
  });
  it('Formacje', () => {
    expect(names('patterns', 'Formacje wykresu')).toEqual(['Formacja XABCD', 'Formacja Cypher', 'Głowa i ramiona', 'Formacja ABCD', 'Formacja trójkąta', 'Formacja three drives']);
    expect(names('patterns', 'Cykle')).toEqual(['Linie cykliczne', 'Cykle czasowe', 'Linia sinusoidalna']);
  });
  it('Kształty', () => {
    expect(names('shapes', 'Pędzle')).toEqual(['Pędzel', 'Zakreślacz']);
    expect(names('shapes', 'Strzałki')).toEqual(['Znacznik strzałki', 'Strzałka', 'Znacznik strzałki w górę', 'Znacznik strzałki w dół']);
    expect(names('shapes', 'Kształty')).toEqual(['Prostokąt', 'Obrócony prostokąt', 'Ścieżka', 'Okrąg', 'Elipsa', 'Polilinia', 'Trójkąt', 'Łuk', 'Krzywa', 'Podwójna krzywa']);
  });
  it('Tekst', () => {
    expect(names('text', 'Tekst i notatki')).toEqual(['Tekst', 'Notatka', 'Notatka cenowa', 'Pinezka', 'Tabela', 'Dymek', 'Komentarz', 'Etykieta ceny', 'Drogowskaz', 'Znacznik flagi']);
    expect(names('text', 'Zawartość')).toEqual(['Obraz', 'Post', 'Pomysł']);
    expect(toolPoints('path')).toBe(-1);
    expect(toolPoints('polyline')).toBe(-1);
  });
});

describe('geometria nowych narzędzi', () => {
  it('widły: Andrews z A, Schiff w połowie ceny, zmodyfikowane w połowie A–B', () => {
    const a = { x: 0, y: 100 };
    const b = { x: 40, y: 20 };
    expect(forkOrigin('pitchfork', a, b)).toEqual(a);
    expect(forkOrigin('schiff', a, b)).toEqual({ x: 0, y: 60 });
    expect(forkOrigin('mschiff', a, b)).toEqual({ x: 20, y: 60 });
  });
  it('okrąg przez 3 punkty i obrócony prostokąt', () => {
    const k = circleThrough({ x: -10, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 0 })!;
    expect(k.x).toBeCloseTo(0);
    expect(k.y).toBeCloseTo(0);
    expect(k.r).toBeCloseTo(10);
    expect(circleThrough({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 })).toBeNull();
    const r = rotRectCorners({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 4 });
    expect(r[2].x).toBeCloseTo(10);
    expect(r[2].y).toBeCloseTo(4);
  });
  it('tabela i post', () => {
    expect(tableRows('A|B;1|2\n3|4')).toEqual([['A', 'B'], ['1', '2'], ['3', '4']]);
    expect(postHandle('https://x.com/BenjaminCowen/status/1')).toBe('@BenjaminCowen');
    expect(postHandle('')).toBe('Post z X');
  });
  it('trafianie: polilinia zamknięta, obrócony prostokąt', () => {
    const d = { id: 'p', type: 'polyline', tf: '1D', closed: true, pts: [{ t: 0, p: 0 }, { t: 100, p: 0 }, { t: 100, p: 100 }] };
    expect(hitGeometry(view, d, 50, 50, 4)).toBe(true);
    expect(hitGeometry(view, { ...d, closed: false }, 50, 50, 4)).toBe(false);
  });
});

describe('trafianie formacji słupków (Saz 22.12: za duży hitbox)', () => {
  const bars = Array.from({ length: 20 }, (_, i) => ({ t: i, o: 100 + i, h: 102 + i, l: 98 + i, c: 101 + i, v: 1 }));
  const v = { ...view, bars, xOfT: (t: number) => t * 10, yOf: (p: number) => 300 - p, idxOf: (t: number) => t, timeOfI: (i: number) => i } as unknown as View;
  const src = captureSource(bars, 0, 10);
  const d = { id: 'bp', type: 'barpattern', tf: '1D', src, mode: 'lc', pts: [{ t: 0, p: 100 }, { t: 10, p: 200 }] };
  it('pusty środek pod kopią nie łapie dotyku, linia i kółka tak', () => {
    // linia zamknięć idzie od ok. (0,191) do (100,100); (20,120) leży w prostokącie kopii, ale daleko od linii
    expect(hitGeometry(v, d, 20, 120, 10)).toBe(false);
    expect(hitGeometry(v, d, 0, 200, 10)).toBe(true);
    expect(hitGeometry(v, d, 100, 100, 10)).toBe(true);
    expect(hitGeometry(v, d, 50, 150, 10)).toBe(true);
    expect(hitGeometry(v, d, 50, 125, 10)).toBe(false);
  });
});
