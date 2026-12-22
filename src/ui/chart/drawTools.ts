/**
 * Przybornik rysunków Chart Lab (w stylu TradingView): definicje narzędzi, rysowanie i trafianie palcem.
 * Każde narzędzie ma liczbę punktów; punkty to kotwice czas–cena, więc rysunek trzyma się wykresu.
 */
import type { Anchor, Bar, Drawing } from './chartEngine';
import { volumeProfile as profileOf, type IBar } from '../../math/indicators';

export interface ToolDef {
  id: string;
  name: string;
  group: 'lines' | 'fib' | 'patterns' | 'forecast' | 'shapes' | 'text' | 'emoji';
  section: string;
  /** liczba punktów; 0 = pędzel (dowolnie wiele, przeciąganiem); -1 = kolejne dotknięcia, koniec ponownym dotknięciem ostatniego punktu */
  points: number;
}

export const TOOL_DEFS: ToolDef[] = [
  // kolejność i grupy jak w lewym pasku TradingView
  { id: 'trend', name: 'Linia trendu', group: 'lines', section: 'Linie', points: 2 },
  { id: 'ray', name: 'Promień', group: 'lines', section: 'Linie', points: 2 },
  { id: 'infoline', name: 'Linia informacyjna', group: 'lines', section: 'Linie', points: 2 },
  { id: 'extended', name: 'Linia rozszerzona', group: 'lines', section: 'Linie', points: 2 },
  { id: 'angle', name: 'Kąt trendu', group: 'lines', section: 'Linie', points: 2 },
  { id: 'hline', name: 'Linia pozioma', group: 'lines', section: 'Linie', points: 1 },
  { id: 'hray', name: 'Promień poziomy', group: 'lines', section: 'Linie', points: 1 },
  { id: 'vline', name: 'Linia pionowa', group: 'lines', section: 'Linie', points: 1 },
  { id: 'cross', name: 'Linia krzyżowa', group: 'lines', section: 'Linie', points: 1 },
  { id: 'channel', name: 'Kanał równoległy', group: 'lines', section: 'Kanały', points: 3 },
  { id: 'regression', name: 'Trend regresji', group: 'lines', section: 'Kanały', points: 2 },
  { id: 'flattop', name: 'Płaski szczyt/dołek', group: 'lines', section: 'Kanały', points: 3 },
  { id: 'disjoint', name: 'Kanał rozłączny', group: 'lines', section: 'Kanały', points: 3 },
  { id: 'pitchfork', name: 'Widły', group: 'lines', section: 'Widły', points: 3 },
  { id: 'schiff', name: 'Schiff pitchfork', group: 'lines', section: 'Widły', points: 3 },
  { id: 'mschiff', name: 'Zmodyfikowane widły Schiffa', group: 'lines', section: 'Widły', points: 3 },
  { id: 'inside', name: 'Inside pitchfork', group: 'lines', section: 'Widły', points: 3 },
  { id: 'fib', name: 'Zniesienie Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibext', name: 'Rozszerzenie fib oparte na trendzie', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'fibchannel', name: 'Kanał Fibonacciego', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'fibtime', name: 'Strefy czasowe Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibfan', name: 'Wachlarz oporu prędkości Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibtrendtime', name: 'Czas fib oparty na trendzie', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'fibcircle', name: 'Okręgi Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibspiral', name: 'Spirala Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibarcs', name: 'Łuki oporu prędkości Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibwedge', name: 'Klin Fibonacciego', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'pitchfan', name: 'Wachlarz', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'gannbox', name: 'Prostokąt Ganna', group: 'fib', section: 'Gann', points: 2 },
  { id: 'gannsqfixed', name: 'Stały kwadrat Ganna', group: 'fib', section: 'Gann', points: 2 },
  { id: 'gannsq', name: 'Kwadrat Ganna', group: 'fib', section: 'Gann', points: 2 },
  { id: 'gannfan', name: 'Wachlarz Ganna', group: 'fib', section: 'Gann', points: 2 },
  { id: 'xabcd', name: 'Formacja XABCD', group: 'patterns', section: 'Formacje wykresu', points: 5 },
  { id: 'cypher', name: 'Formacja Cypher', group: 'patterns', section: 'Formacje wykresu', points: 5 },
  { id: 'hs', name: 'Głowa i ramiona', group: 'patterns', section: 'Formacje wykresu', points: 7 },
  { id: 'abcd', name: 'Formacja ABCD', group: 'patterns', section: 'Formacje wykresu', points: 4 },
  { id: 'tripat', name: 'Formacja trójkąta', group: 'patterns', section: 'Formacje wykresu', points: 4 },
  { id: 'threedrives', name: 'Formacja three drives', group: 'patterns', section: 'Formacje wykresu', points: 7 },
  { id: 'ew5', name: 'Fala impulsu Elliotta (1-2-3-4-5)', group: 'patterns', section: 'Fale Elliotta', points: 6 },
  { id: 'ew3', name: 'Fala korekcyjna Elliotta (A-B-C)', group: 'patterns', section: 'Fale Elliotta', points: 4 },
  { id: 'ewtri', name: 'Fala trójkąta Elliotta (A-B-C-D-E)', group: 'patterns', section: 'Fale Elliotta', points: 6 },
  { id: 'ewwxy', name: 'Podwójna fala kombinacyjna (W-X-Y)', group: 'patterns', section: 'Fale Elliotta', points: 4 },
  { id: 'ewwxyxz', name: 'Potrójna fala kombinacyjna (W-X-Y-X-Z)', group: 'patterns', section: 'Fale Elliotta', points: 6 },
  { id: 'cyclic', name: 'Linie cykliczne', group: 'patterns', section: 'Cykle', points: 2 },
  { id: 'timecycle', name: 'Cykle czasowe', group: 'patterns', section: 'Cykle', points: 2 },
  { id: 'sine', name: 'Linia sinusoidalna', group: 'patterns', section: 'Cykle', points: 2 },
  { id: 'long', name: 'Pozycja długa', group: 'forecast', section: 'Prognozowanie', points: 2 },
  { id: 'short', name: 'Krótka pozycja', group: 'forecast', section: 'Prognozowanie', points: 2 },
  { id: 'forecast', name: 'Prognoza pozycji', group: 'forecast', section: 'Prognozowanie', points: 2 },
  { id: 'barpattern', name: 'Formacja słupków', group: 'forecast', section: 'Prognozowanie', points: 2 },
  { id: 'ghostfeed', name: 'Ghost feed', group: 'forecast', section: 'Prognozowanie', points: 4 },
  { id: 'sector', name: 'Sektor', group: 'forecast', section: 'Prognozowanie', points: 3 },
  { id: 'avwap', name: 'Zakotwiczony VWAP', group: 'forecast', section: 'Wolumenowe', points: 1 },
  { id: 'fvp', name: 'Profil wolumenu dla stałego zakresu', group: 'forecast', section: 'Wolumenowe', points: 2 },
  { id: 'avp', name: 'Zakotwiczony profil wolumenu', group: 'forecast', section: 'Wolumenowe', points: 1 },
  // pomiar jest w panelu Prognozy (jak w TradingView); linijka na pasku włącza od razu 'measure'
  { id: 'prange', name: 'Zakres cen', group: 'forecast', section: 'Narzędzia pomiarowe', points: 2 },
  { id: 'drange', name: 'Zakres dat', group: 'forecast', section: 'Narzędzia pomiarowe', points: 2 },
  { id: 'measure', name: 'Zakres daty i ceny', group: 'forecast', section: 'Narzędzia pomiarowe', points: 2 },
  { id: 'brush', name: 'Pędzel', group: 'shapes', section: 'Pędzle', points: 0 },
  { id: 'highlighter', name: 'Zakreślacz', group: 'shapes', section: 'Pędzle', points: 0 },
  { id: 'arrowmark', name: 'Znacznik strzałki', group: 'shapes', section: 'Strzałki', points: 2 },
  { id: 'arrow', name: 'Strzałka', group: 'shapes', section: 'Strzałki', points: 2 },
  { id: 'arrowup', name: 'Znacznik strzałki w górę', group: 'shapes', section: 'Strzałki', points: 1 },
  { id: 'arrowdown', name: 'Znacznik strzałki w dół', group: 'shapes', section: 'Strzałki', points: 1 },
  { id: 'zone', name: 'Prostokąt', group: 'shapes', section: 'Kształty', points: 2 },
  { id: 'rotrect', name: 'Obrócony prostokąt', group: 'shapes', section: 'Kształty', points: 3 },
  { id: 'path', name: 'Ścieżka', group: 'shapes', section: 'Kształty', points: -1 },
  { id: 'circle', name: 'Okrąg', group: 'shapes', section: 'Kształty', points: 2 },
  { id: 'ellipse', name: 'Elipsa', group: 'shapes', section: 'Kształty', points: 2 },
  { id: 'polyline', name: 'Polilinia', group: 'shapes', section: 'Kształty', points: -1 },
  { id: 'triangle', name: 'Trójkąt', group: 'shapes', section: 'Kształty', points: 3 },
  { id: 'arc', name: 'Łuk', group: 'shapes', section: 'Kształty', points: 3 },
  { id: 'curve', name: 'Krzywa', group: 'shapes', section: 'Kształty', points: 3 },
  { id: 'dcurve', name: 'Podwójna krzywa', group: 'shapes', section: 'Kształty', points: 4 },
  { id: 'text', name: 'Tekst', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'note', name: 'Notatka', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'pricenote', name: 'Notatka cenowa', group: 'text', section: 'Tekst i notatki', points: 2 },
  { id: 'pin', name: 'Pinezka', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'table', name: 'Tabela', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'callout', name: 'Dymek', group: 'text', section: 'Tekst i notatki', points: 2 },
  { id: 'comment', name: 'Komentarz', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'pricelabel', name: 'Etykieta ceny', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'signpost', name: 'Drogowskaz', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'flag', name: 'Znacznik flagi', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'image', name: 'Obraz', group: 'text', section: 'Zawartość', points: 2 },
  { id: 'post', name: 'Post', group: 'text', section: 'Zawartość', points: 1 },
  { id: 'idea', name: 'Pomysł', group: 'text', section: 'Zawartość', points: 1 },
  // emotikony, naklejki i ikony mają własny panel z kartami (wybrany znak trafia do d.text)
  { id: 'emoji', name: 'Emotikona', group: 'emoji', section: 'Emotikony', points: 1 },
  { id: 'sticker', name: 'Naklejka', group: 'emoji', section: 'Naklejki', points: 1 },
  { id: 'icon', name: 'Ikona', group: 'emoji', section: 'Ikony', points: 1 },
];

export const toolDef = (id: string): ToolDef | undefined => TOOL_DEFS.find((t) => t.id === id);
export const toolPoints = (id: string): number => toolDef(id)?.points ?? 2;
export const TEXT_TOOLS = new Set(['text', 'note', 'pricenote', 'pin', 'callout', 'signpost', 'table', 'comment', 'post', 'idea', 'image']);
export const EMOJI_TOOLS = new Set(['emoji', 'sticker', 'icon']);

export const GROUPS: Array<{ id: ToolDef['group']; name: string }> = [
  { id: 'lines', name: 'Linie' },
  { id: 'fib', name: 'Fibonacci i Gann' },
  { id: 'patterns', name: 'Formacje' },
  { id: 'forecast', name: 'Prognozy' },
  { id: 'shapes', name: 'Kształty' },
  { id: 'text', name: 'Tekst' },
  { id: 'emoji', name: 'Emotikony' },
];

const FIB_RETR = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618];
const FIB_COLORS = ['#787b86', '#f23645', '#ff9800', '#4caf50', '#089981', '#00bcd4', '#787b86', '#2962ff', '#9c27b0'];
const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
const FIB_SEQ = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
const PATTERN_LABELS: Record<string, string[]> = {
  xabcd: ['X', 'A', 'B', 'C', 'D'],
  cypher: ['X', 'A', 'B', 'C', 'D'],
  abcd: ['A', 'B', 'C', 'D'],
  hs: ['', 'LS', '', 'H', '', 'RS', ''],
  tripat: ['A', 'B', 'C', 'D'],
  threedrives: ['', '1', '', '2', '', '3', ''],
  ew5: ['0', '1', '2', '3', '4', '5'],
  ew3: ['0', 'A', 'B', 'C'],
  ewtri: ['0', 'A', 'B', 'C', 'D', 'E'],
  ewwxy: ['0', 'W', 'X', 'Y'],
  ewwxyxz: ['0', 'W', 'X', 'Y', 'X', 'Z'],
  triangle: [],
};

export interface View {
  ctx: CanvasRenderingContext2D;
  plotW: number;
  plotH: number;
  bars: Bar[];
  pt(a: Anchor): { x: number; y: number };
  xOfT(t: number): number;
  yOf(p: number): number;
  pOf(y: number): number;
  idxOf(t: number): number;
  timeOfI(i: number): number;
  fmt(p: number): string;
  pill(text: string, x: number, y: number, bg: string, align?: 'right' | 'center'): void;
  label(text: string, x: number, y: number, align?: CanvasTextAlign, color?: string, size?: number): void;
  up: string;
  down: string;
  /** odśwież wykres (np. gdy wczytał się obraz) */
  redraw?: () => void;
}

type Seg = [number, number, number, number];

/** Przedłużenie odcinka do krawędzi wykresu (w jedną albo w obie strony). */
function extend(a: { x: number; y: number }, b: { x: number; y: number }, W: number, both: boolean): Seg {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) < 1e-6) return [a.x, both ? -1e4 : a.y, b.x, dy >= 0 ? 1e4 : -1e4];
  const k = dy / dx;
  const xr = dx >= 0 ? W : 0;
  const end: [number, number] = [xr, a.y + k * (xr - a.x)];
  if (!both) return [a.x, a.y, end[0], end[1]];
  const xl = dx >= 0 ? 0 : W;
  return [xl, a.y + k * (xl - a.x), end[0], end[1]];
}

const pct = (a: number, b: number) => `${b >= a ? '+' : ''}${((b / a - 1) * 100).toFixed(2).replace('.', ',')}%`;

function regression(v: View, d: Drawing): { i0: number; i1: number; a: number; b: number; sd: number } | null {
  const i0 = Math.max(0, Math.round(Math.min(v.idxOf(d.pts[0].t), v.idxOf(d.pts[1].t))));
  const i1 = Math.min(v.bars.length - 1, Math.round(Math.max(v.idxOf(d.pts[0].t), v.idxOf(d.pts[1].t))));
  const n = i1 - i0 + 1;
  if (n < 3) return null;
  let sx = 0;
  let sy = 0;
  let sxy = 0;
  let sxx = 0;
  for (let i = i0; i <= i1; i++) {
    const y = v.bars[i].c;
    sx += i;
    sy += y;
    sxy += i * y;
    sxx += i * i;
  }
  const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1);
  const a = (sy - b * sx) / n;
  let ss = 0;
  for (let i = i0; i <= i1; i++) ss += (v.bars[i].c - (a + b * i)) ** 2;
  return { i0, i1, a, b, sd: Math.sqrt(ss / n) };
}

interface Candle { t: number; o: number; h: number; l: number; c: number }

/** Zakres świec [i0, i1] między dwoma punktami rysunku (przycięty do danych). */
function barRange(v: View, t0: number, t1: number): [number, number] {
  const i0 = Math.max(0, Math.round(Math.min(v.idxOf(t0), v.idxOf(t1))));
  const i1 = Math.min(v.bars.length - 1, Math.round(Math.max(v.idxOf(t0), v.idxOf(t1))));
  return [i0, i1];
}

/** Profil wolumenu świec i0..i1 (liczony jak wskaźnik „Profil wolumenu”) plus obszar wartości (70% wolumenu). */
export function volumeProfile(bars: Array<{ h: number; l: number; v: number }>, i0: number, i1: number, rows = 24): { lo: number; hi: number; st: number; vol: number[]; poc: number; va: [number, number] } | null {
  if (i1 < i0 || !bars.length) return null;
  // seria bez wolumenu (np. makro z FRED): każda świeca waży tyle samo
  const part = bars.slice(Math.max(0, i0), i1 + 1).map((k) => ({ h: k.h, l: k.l, v: k.v || 1 }));
  const base = profileOf(part as IBar[], 0, part.length - 1, rows);
  if (!base) return null;
  const { lo, step: st, vol, poc } = base;
  const hi = lo + st * rows;
  // obszar wartości: od POC dokładamy większy z sąsiednich wierszy, aż uzbiera się 70% wolumenu
  const total = vol.reduce((x, y) => x + y, 0);
  let a = poc;
  let b = poc;
  let acc = vol[poc];
  while (acc < total * 0.7 && (a > 0 || b < rows - 1)) {
    const down = a > 0 ? vol[a - 1] : -1;
    const up = b < rows - 1 ? vol[b + 1] : -1;
    if (up >= down) acc += vol[++b];
    else acc += vol[--a];
  }
  return { lo, hi, st, vol, poc, va: [a, b] };
}

function paintProfile(v: View, c: CanvasRenderingContext2D, color: string, i0: number, i1: number, x0: number, x1: number): void {
  const pr = volumeProfile(v.bars, i0, i1);
  if (!pr || x1 <= x0) return;
  const { lo, hi, st, vol, poc, va } = pr;
  const max = vol[poc] || 1;
  for (let r = 0; r < vol.length; r++) {
    const yt = v.yOf(lo + (r + 1) * st);
    const yb = v.yOf(lo + r * st);
    const inVa = r >= va[0] && r <= va[1];
    c.fillStyle = r === poc ? 'rgba(245,158,11,.5)' : alpha(color, inVa ? 0.32 : 0.14);
    c.fillRect(x0, Math.min(yt, yb) + 0.5, (vol[r] / max) * (x1 - x0) * 0.7, Math.max(1, Math.abs(yb - yt) - 1));
  }
  c.strokeStyle = alpha(color, 0.5);
  c.lineWidth = 1;
  c.strokeRect(x0, v.yOf(hi), x1 - x0, v.yOf(lo) - v.yOf(hi));
  const pocP = lo + (poc + 0.5) * st;
  const py = v.yOf(pocP);
  c.strokeStyle = '#f59e0b';
  line(c, [x0, py, x1, py]);
  c.setLineDash([4, 3]);
  c.strokeStyle = alpha(color, 0.8);
  for (const y of [v.yOf(lo + (va[1] + 1) * st), v.yOf(lo + va[0] * st)]) line(c, [x0, y, x1, y]);
  c.setLineDash([]);
  v.label(`POC ${v.fmt(pocP)}`, x1 - 4, py - 8, 'right', '#f59e0b', 10);
}

/** Tryby rysowania formacji słupków (jak w TradingView). */
export const BAR_PATTERN_MODES: Array<[string, string]> = [
  ['hl', 'Słupki HL'],
  ['oc', 'Słupki OC'],
  ['lo', 'Linia: otwarcie'],
  ['lh', 'Linia: maksimum'],
  ['ll', 'Linia: minimum'],
  ['lc', 'Linia: zamknięcie'],
];

/** Zapis świec źródła formacji słupków: [o, h, l, c] dla każdej świecy (najwyżej 3000). */
export function captureSource(bars: Array<{ o: number; h: number; l: number; c: number }>, i0: number, i1: number): number[][] {
  const out: number[][] = [];
  const step = Math.max(1, Math.ceil((i1 - i0 + 1) / 3000));
  for (let i = Math.max(0, i0); i <= Math.min(bars.length - 1, i1); i += step) {
    const b = bars[i];
    out.push([b.o, b.h, b.l, b.c]);
  }
  return out;
}

/** Źródło po lustrzanym odbiciu (odwrócona kolejność) i odwróceniu (do góry nogami). */
export function patternSeries(src: number[][], mirror?: boolean, flip?: boolean): number[][] {
  let s = src.map((r) => r.slice());
  if (mirror) s = s.reverse().map(([o, h, l, c]) => [c, h, l, o]);
  if (flip && s.length) {
    let hi = -Infinity;
    let lo = Infinity;
    for (const r of s) {
      hi = Math.max(hi, r[1]);
      lo = Math.min(lo, r[2]);
    }
    const m = hi + lo;
    s = s.map(([o, h, l, c]) => [m - o, m - l, m - h, m - c]);
  }
  return s;
}

/**
 * Formacja słupków: kopia świec źródła rozpięta między uchwytami.
 * Pierwszy uchwyt to otwarcie pierwszej świecy, drugi zamknięcie ostatniej; przesuwanie uchwytów
 * rozciąga kopię w poziomie i w pionie, a drugi uchwyt poniżej pierwszego odwraca ruch.
 */
export function barPatternCandles(v: View, d: Drawing): Candle[] {
  if (d.pts.length < 2) return [];
  let src = d.src;
  if (!src || src.length < 2) {
    if (!v.bars.length) return [];
    const [i0, i1] = barRange(v, d.pts[0].t, d.pts[1].t);
    if (i1 <= i0) return [];
    src = captureSource(v.bars, i0, i1);
  }
  const s = patternSeries(src, d.mirror, d.flip);
  const n = s.length;
  const r0 = s[0][0];
  const rN = s[n - 1][3];
  let hi = -Infinity;
  let lo = Infinity;
  for (const r of s) {
    hi = Math.max(hi, r[1]);
    lo = Math.min(lo, r[2]);
  }
  const P0 = d.pts[0];
  const P1 = d.pts[1];
  // skala ceny: z otwarcia pierwszej do zamknięcia ostatniej; gdy są prawie równe, zakres świec
  const flat = Math.abs(rN - r0) < (hi - lo) * 0.02 || rN === r0;
  const k = flat ? 1 : (P1.p - P0.p) / (rN - r0);
  const map = (x: number): number => P0.p + (x - r0) * k;
  const j0 = v.idxOf(P0.t);
  const j1 = v.idxOf(P1.t);
  const out: Candle[] = [];
  for (let q = 0; q < n; q++) {
    const [o, h, l, c] = s[q].map(map);
    out.push({ t: v.timeOfI(j0 + ((j1 - j0) * q) / (n - 1)), o, c, h: Math.max(h, l, o, c), l: Math.min(h, l, o, c) });
  }
  return out;
}

/** Rysuje kopię formacji jednym kolorem: słupki HL/OC albo linia z wybranej ceny. */
function paintPattern(v: View, c: CanvasRenderingContext2D, cs: Candle[], mode: string, color: string): void {
  if (!cs.length) return;
  const xs = cs.map((k) => v.xOfT(k.t));
  const w = cs.length > 1 ? Math.abs(xs[xs.length - 1] - xs[0]) / (cs.length - 1) : 4;
  c.strokeStyle = color;
  c.fillStyle = color;
  if (mode === 'hl' || mode === 'oc') {
    const bw = Math.max(1, Math.min(12, w * 0.8));
    cs.forEach((k, i) => {
      const x = xs[i];
      if (x < -bw || x > v.plotW + bw) return;
      const top = v.yOf(mode === 'hl' ? k.h : Math.max(k.o, k.c));
      const bot = v.yOf(mode === 'hl' ? k.l : Math.min(k.o, k.c));
      c.fillRect(x - bw / 2, Math.min(top, bot), bw, Math.max(1.5, Math.abs(bot - top)));
    });
    return;
  }
  const key = mode === 'lo' ? 'o' : mode === 'lh' ? 'h' : mode === 'll' ? 'l' : 'c';
  c.lineWidth = 2;
  c.beginPath();
  cs.forEach((k, i) => (i ? c.lineTo(xs[i], v.yOf(k[key])) : c.moveTo(xs[i], v.yOf(k[key]))));
  c.stroke();
}

/** Stała pseudolosowość z id rysunku, żeby świece ghost feed nie skakały przy każdym odświeżeniu. */
function noise(seed: string, k: number): number {
  let h = 2166136261 ^ k;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h >>> 0) % 10000) / 10000;
}

/** Ghost feed: wymyślone świece prowadzone przez punkty rysunku (szkic przyszłego ruchu). */
export function ghostCandles(v: View, d: Drawing): Candle[] {
  const out: Candle[] = [];
  const P = d.pts;
  for (let s = 1; s < P.length; s++) {
    const a = P[s - 1];
    const b = P[s];
    const ia = Math.round(v.idxOf(a.t));
    const n = Math.max(1, Math.abs(Math.round(v.idxOf(b.t)) - ia));
    const dir = v.idxOf(b.t) >= v.idxOf(a.t) ? 1 : -1;
    const step = Math.abs(b.p - a.p) / n;
    for (let k = 1; k <= n; k++) {
      const o = out.length ? out[out.length - 1].c : a.p;
      const target = a.p + ((b.p - a.p) * k) / n;
      const r = noise(d.id, out.length);
      // trochę „szumu”: zamknięcie odbija się od linii, knoty zależą od kroku
      const c = k === n ? b.p : target + (r - 0.5) * step * 0.8;
      const wick = Math.max(step * 0.35, Math.abs(c - o) * 0.4) * (0.4 + noise(d.id, out.length + 999));
      out.push({ t: v.timeOfI(ia + dir * k), o, c, h: Math.max(o, c) + wick, l: Math.max(0, Math.min(o, c) - wick) });
    }
  }
  return out;
}

function paintCandles(v: View, c: CanvasRenderingContext2D, cs: Candle[], opacity: number): void {
  if (!cs.length) return;
  const w = Math.max(1, Math.abs(v.xOfT(v.timeOfI(1)) - v.xOfT(v.timeOfI(0))) * 0.7);
  for (const k of cs) {
    const x = v.xOfT(k.t);
    if (x < -w || x > v.plotW + w) continue;
    const col = alpha(k.c >= k.o ? v.up : v.down, opacity);
    c.strokeStyle = col;
    c.fillStyle = col;
    c.lineWidth = 1;
    line(c, [x, v.yOf(k.h), x, v.yOf(k.l)]);
    const y0 = v.yOf(Math.max(k.o, k.c));
    const y1 = v.yOf(Math.min(k.o, k.c));
    c.fillRect(x - w / 2, y0, w, Math.max(1, y1 - y0));
  }
}

/** Prognoza pozycji: czy cena doszła do celu przed czasem celu (jak w TradingView). */
export function forecastStatus(bars: Array<{ t: number; h: number; l: number }>, from: Anchor, to: Anchor): 'hit' | 'miss' | 'open' {
  const up = to.p >= from.p;
  let last = -Infinity;
  for (const b of bars) {
    if (b.t <= from.t) continue;
    if (b.t > to.t) break;
    if (up ? b.h >= to.p : b.l <= to.p) return 'hit';
    last = b.t;
  }
  const end = bars.length ? bars[bars.length - 1].t : -Infinity;
  return end >= to.t || last >= to.t ? 'miss' : 'open';
}

function sectorAngles(a: { x: number; y: number }, b: { x: number; y: number }, cc: { x: number; y: number }): { r: number; s: number; e: number; ccw: boolean } {
  const r = Math.hypot(b.x - a.x, b.y - a.y);
  const s = Math.atan2(b.y - a.y, b.x - a.x);
  const e = Math.atan2(cc.y - a.y, cc.x - a.x);
  let sweep = e - s;
  while (sweep <= -Math.PI) sweep += 2 * Math.PI;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  return { r, s, e, ccw: sweep < 0 };
}

type Pt = { x: number; y: number };

/** Początek rękojeści wideł: Andrews z punktu A, Schiff w połowie ceny A–B, zmodyfikowany i inside w połowie A–B. */
export function forkOrigin(type: string, a: Pt, b: Pt): Pt {
  if (type === 'schiff') return { x: a.x, y: (a.y + b.y) / 2 };
  if (type === 'mschiff' || type === 'inside') return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return a;
}

/** Okrąg przez trzy punkty (dla łuku); null, gdy punkty leżą na prostej. */
export function circleThrough(a: Pt, b: Pt, c: Pt): { x: number; y: number; r: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-6) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  return { x, y, r: Math.hypot(a.x - x, a.y - y) };
}

/** Rogi obróconego prostokąta: bok A–B, szerokość to odległość C od prostej A–B. */
export function rotRectCorners(a: Pt, b: Pt, c: Pt): Pt[] {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  const w = (c.x - a.x) * nx + (c.y - a.y) * ny;
  return [a, b, { x: b.x + nx * w, y: b.y + ny * w }, { x: a.x + nx * w, y: a.y + ny * w }];
}

/** Kwadrat Ganna o stałych proporcjach: drugi róg tak, żeby bok w pionie równał się bokowi w poziomie. */
function squareB(a: Pt, b: Pt): Pt {
  const side = Math.abs(b.x - a.x);
  return { x: b.x, y: a.y + (b.y >= a.y ? side : -side) };
}

const TABLE_DEFAULT = 'Kolumna 1|Kolumna 2;Wartość|Wartość';
/** Tabela: wiersze rozdzielone średnikiem albo nową linią, komórki pionową kreską. */
export function tableRows(text: string | undefined): string[][] {
  return (text || TABLE_DEFAULT)
    .split(/\n|;/)
    .map((r) => r.split('|').map((x) => x.trim()))
    .filter((r) => r.some((x) => x));
}

/** Konto i skrót z linku do posta na X (x.com albo twitter.com). */
export function postHandle(url: string | undefined): string {
  const m = (url ?? '').match(/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})/i);
  return m ? `@${m[1]}` : 'Post z X';
}

const imgCache = new Map<string, HTMLImageElement>();
function imageFor(src: string, redraw?: () => void): HTMLImageElement | null {
  let im = imgCache.get(src);
  if (!im) {
    im = new Image();
    im.onload = () => redraw?.();
    im.src = src;
    imgCache.set(src, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

/** Szerokość i wysokość karty tekstowej (tabela, post, pomysł) do trafiania palcem. */
function cardSize(d: Drawing): [number, number] {
  if (d.type === 'table') {
    const rows = tableRows(d.text);
    const cols = Math.max(...rows.map((r) => r.length));
    const w = Array.from({ length: cols }, (_, k) => Math.max(...rows.map((r) => (r[k] ?? '').length)) * 7 + 16).reduce((x, y) => x + y, 0);
    return [w, rows.length * 22];
  }
  if (d.type === 'post' || d.type === 'idea') return [230, 74];
  if (d.type === 'comment') return [Math.max(60, (d.text || 'Komentarz').length * 7 + 20), 30];
  const sz = d.size ?? 32;
  if (d.type === 'sticker') return [Math.max(50, (d.text ?? '').length * sz * 0.55 + 24), sz + 12];
  return [sz, sz];
}

/** Odcinki i prostokąty do trafiania palcem. */
export function geometry(v: View, d: Drawing): { segs: Seg[]; boxes: Array<[number, number, number, number]> } {
  const P = d.pts.map((p) => v.pt(p));
  const W = v.plotW;
  const H = v.plotH;
  const segs: Seg[] = [];
  const boxes: Array<[number, number, number, number]> = [];
  const a = P[0];
  const b = P[1] ?? P[0];
  const poly = () => {
    for (let i = 1; i < P.length; i++) segs.push([P[i - 1].x, P[i - 1].y, P[i].x, P[i].y]);
  };
  switch (d.type) {
    case 'ray':
      segs.push(extend(a, b, W, false));
      break;
    case 'extended':
      segs.push(extend(a, b, W, true));
      break;
    case 'hray':
      segs.push([a.x, a.y, W, a.y]);
      break;
    case 'cross':
      segs.push([0, a.y, W, a.y], [a.x, 0, a.x, H]);
      break;
    case 'channel':
    case 'fibchannel': {
      const c = P[2] ?? b;
      const off = c.y - (a.y + ((b.y - a.y) * (c.x - a.x)) / (b.x - a.x || 1));
      segs.push([a.x, a.y, b.x, b.y], [a.x, a.y + off, b.x, b.y + off]);
      break;
    }
    case 'pitchfork': {
      const c = P[2] ?? b;
      const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
      segs.push(extend(a, m, W, false), [b.x, b.y, c.x, c.y]);
      break;
    }
    case 'regression': {
      const r = regression(v, d);
      if (r) segs.push([v.xOfT(v.timeOfI(r.i0)), v.yOf(r.a + r.b * r.i0), v.xOfT(v.timeOfI(r.i1)), v.yOf(r.a + r.b * r.i1)]);
      else segs.push([a.x, a.y, b.x, b.y]);
      break;
    }
    case 'forecast':
      segs.push([a.x, a.y, b.x, b.y]);
      boxes.push([b.x - 50, b.y - 30, b.x + 50, b.y + 30]);
      break;
    case 'barpattern':
    case 'ghostfeed': {
      // trafienie tylko w sam narysowany kształt (słupki albo linia) i w kółka na końcach,
      // a nie w cały prostokąt pod kopią: wtedy przesuwanie wykresu w jej obrębie nadal działa
      const cs = d.type === 'barpattern' ? barPatternCandles(v, d) : ghostCandles(v, d);
      if (d.type === 'ghostfeed') poly();
      const mode = d.type === 'barpattern' ? (d.mode ?? 'hl') : 'hl';
      const key = mode === 'lo' ? 'o' : mode === 'lh' ? 'h' : mode === 'll' ? 'l' : 'c';
      let prev: [number, number] | null = null;
      for (const k of cs) {
        const x = v.xOfT(k.t);
        if (mode === 'hl' || mode === 'oc') segs.push([x, v.yOf(mode === 'hl' ? k.h : Math.max(k.o, k.c)), x, v.yOf(mode === 'hl' ? k.l : Math.min(k.o, k.c))]);
        const y = v.yOf(k[key]);
        if (prev) segs.push([prev[0], prev[1], x, y]);
        prev = [x, y];
      }
      if (d.type === 'barpattern') for (const q of [a, b]) boxes.push([q.x - 7, q.y - 7, q.x + 7, q.y + 7]);
      break;
    }
    case 'sector': {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      boxes.push([a.x - r, a.y - r, a.x + r, a.y + r]);
      break;
    }
    case 'avp': {
      const n = v.bars.length;
      const pr = n ? volumeProfile(v.bars, Math.max(0, Math.round(v.idxOf(d.pts[0].t))), n - 1) : null;
      if (pr) boxes.push([a.x, v.yOf(pr.hi), v.xOfT(v.bars[n - 1].t), v.yOf(pr.lo)]);
      else boxes.push([a.x - 8, a.y - 8, a.x + 8, a.y + 8]);
      break;
    }
    case 'flattop':
    case 'disjoint': {
      const c = P[2] ?? b;
      if (d.type === 'flattop') segs.push([a.x, a.y, b.x, b.y], [a.x, c.y, b.x, c.y]);
      else segs.push([a.x, a.y, b.x, b.y], [a.x, c.y, b.x, c.y - (b.y - a.y)]);
      break;
    }
    case 'schiff':
    case 'mschiff':
    case 'inside': {
      const c = P[2] ?? b;
      const o = forkOrigin(d.type, a, b);
      segs.push(extend(o, { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }, W, false), [a.x, a.y, b.x, b.y], [b.x, b.y, c.x, c.y]);
      break;
    }
    case 'pitchfan':
    case 'fibwedge': {
      const c = P[2] ?? b;
      segs.push(extend(a, b, W, false), extend(a, c, W, false), [b.x, b.y, c.x, c.y]);
      break;
    }
    case 'fibtrendtime': {
      const c = P[2] ?? b;
      boxes.push([Math.min(a.x, b.x, c.x), 0, Math.min(W, c.x + Math.abs(b.x - a.x) * 4.3), 24]);
      segs.push([a.x, a.y, b.x, b.y], [b.x, b.y, c.x, c.y]);
      break;
    }
    case 'fibspiral':
    case 'fibarcs': {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      boxes.push([a.x - r, a.y - r, a.x + r, a.y + r]);
      break;
    }
    case 'gannsq':
    case 'gannsqfixed': {
      const q = d.type === 'gannsqfixed' ? squareB(a, b) : b;
      boxes.push([Math.min(a.x, q.x), Math.min(a.y, q.y), Math.max(a.x, q.x), Math.max(a.y, q.y)]);
      break;
    }
    case 'rotrect': {
      const k = rotRectCorners(a, b, P[2] ?? b);
      for (let i = 0; i < 4; i++) segs.push([k[i].x, k[i].y, k[(i + 1) % 4].x, k[(i + 1) % 4].y]);
      break;
    }
    case 'arc':
    case 'curve':
    case 'dcurve': {
      const xs = P.map((q) => q.x);
      const ys = P.map((q) => q.y);
      boxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
      break;
    }
    case 'path':
    case 'polyline':
      poly();
      if (d.closed && P.length > 2) segs.push([P[P.length - 1].x, P[P.length - 1].y, P[0].x, P[0].y]);
      break;
    case 'arrowmark':
      segs.push([a.x, a.y, b.x, b.y]);
      break;
    case 'image':
      boxes.push([Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)]);
      break;
    case 'table':
    case 'post':
    case 'idea': {
      const [w, h] = cardSize(d);
      boxes.push([a.x, a.y, a.x + w, a.y + h]);
      break;
    }
    case 'comment': {
      const [w, h] = cardSize(d);
      boxes.push([a.x - 6, a.y - h - 12, a.x + w, a.y]);
      break;
    }
    case 'emoji':
    case 'icon':
    case 'sticker': {
      const [w, h] = cardSize(d);
      boxes.push([a.x - w / 2, a.y - h / 2, a.x + w / 2, a.y + h / 2]);
      break;
    }
    case 'fib':
    case 'fibext':
    case 'gannbox':
    case 'long':
    case 'short':
    case 'fvp':
    case 'zone':
    case 'measure':
    case 'prange':
    case 'drange':
    case 'fibtime':
    case 'cyclic':
    case 'timecycle':
    case 'sine': {
      const xs = P.map((q) => q.x);
      const ys = P.map((q) => q.y);
      let x1 = Math.max(...xs);
      if (d.type === 'fibext' || d.type === 'fibtime' || d.type === 'cyclic') x1 = Math.min(W, x1 + 200);
      boxes.push([Math.min(...xs), Math.min(...ys), x1, Math.max(...ys)]);
      break;
    }
    case 'circle':
    case 'fibcircle': {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      boxes.push([a.x - r, a.y - r, a.x + r, a.y + r]);
      break;
    }
    case 'ellipse':
      boxes.push([Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)]);
      break;
    case 'fibfan':
    case 'gannfan':
      segs.push(extend(a, b, W, false), [a.x, a.y, b.x, a.y]);
      break;
    case 'avwap':
      segs.push([a.x, a.y, W, a.y]);
      boxes.push([a.x - 8, a.y - 8, a.x + 8, a.y + 8]);
      break;
    case 'text':
    case 'note':
    case 'pin':
    case 'pricelabel':
    case 'signpost':
    case 'flag':
    case 'arrowup':
    case 'arrowdown':
      boxes.push([a.x - 14, a.y - 30, a.x + Math.max(30, (d.text?.length ?? 4) * 7), a.y + 14]);
      break;
    case 'pricenote':
    case 'callout':
      segs.push([a.x, a.y, b.x, b.y]);
      boxes.push([b.x - 10, b.y - 26, b.x + Math.max(40, (d.text?.length ?? 6) * 7), b.y + 6]);
      break;
    case 'triangle':
      poly();
      if (P.length > 2) segs.push([P[2].x, P[2].y, P[0].x, P[0].y]);
      break;
    default:
      poly();
  }
  return { segs, boxes };
}

export function hitGeometry(v: View, d: Drawing, x: number, y: number, tol: number): boolean {
  // formacja słupków i ghost feed: tylko bardzo blisko kształtu, żeby nie przejmowały przesuwania wykresu
  if (d.type === 'barpattern' || d.type === 'ghostfeed') tol = Math.min(tol, 6);
  const g = geometry(v, d);
  for (const [x1, y1, x2, y2] of g.segs) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
    if (Math.hypot(x1 + t * dx - x, y1 + t * dy - y) <= tol) return true;
  }
  for (const [x0, y0, x1, y1] of g.boxes) if (x >= x0 - tol / 2 && x <= x1 + tol / 2 && y >= y0 - tol / 2 && y <= y1 + tol / 2) return true;
  return false;
}

function line(c: CanvasRenderingContext2D, s: Seg): void {
  c.beginPath();
  c.moveTo(s[0], s[1]);
  c.lineTo(s[2], s[3]);
  c.stroke();
}

function arrowHead(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size = 10): void {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  c.beginPath();
  c.moveTo(x2, y2);
  c.lineTo(x2 - size * Math.cos(ang - 0.45), y2 - size * Math.sin(ang - 0.45));
  c.lineTo(x2 - size * Math.cos(ang + 0.45), y2 - size * Math.sin(ang + 0.45));
  c.closePath();
  c.fill();
}

function alpha(color: string, a: number): string {
  if (color.startsWith('#') && color.length === 7) {
    const n = parseInt(color.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  return color;
}

/** Rysuje narzędzie z przybornika. Zwraca false, gdy typ nie jest obsługiwany tutaj. */
export function paintTool(v: View, d: Drawing, color: string, sel: boolean): boolean {
  const c = v.ctx;
  const P = d.pts.map((p) => v.pt(p));
  const a = P[0];
  const b = P[1] ?? P[0];
  const W = v.plotW;
  const H = v.plotH;
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = sel ? 2.2 : 1.6;
  const labelsFor = PATTERN_LABELS[d.type];
  switch (d.type) {
    case 'ray':
    case 'extended':
      line(c, extend(a, b, W, d.type === 'extended'));
      return true;
    case 'infoline':
    case 'angle': {
      line(c, [a.x, a.y, b.x, b.y]);
      const p0 = d.pts[0].p;
      const p1 = (d.pts[1] ?? d.pts[0]).p;
      const bars = Math.round(v.idxOf((d.pts[1] ?? d.pts[0]).t) - v.idxOf(d.pts[0].t));
      const deg = (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI;
      if (d.type === 'angle') {
        c.setLineDash([3, 3]);
        line(c, [a.x, a.y, a.x + 60, a.y]);
        c.setLineDash([]);
        c.beginPath();
        c.arc(a.x, a.y, 30, 0, -(deg * Math.PI) / 180, deg > 0);
        c.stroke();
        v.label(`${deg.toFixed(1).replace('.', ',')}°`, a.x + 36, a.y - 10, 'left', color);
      } else v.pill(`${v.fmt(p1 - p0)} (${pct(p0, p1)}) · ${bars} św. · ${deg.toFixed(0)}°`, (a.x + b.x) / 2, Math.min(a.y, b.y) - 14, alpha(color, 0.85), 'center');
      return true;
    }
    case 'hray':
      line(c, [a.x, a.y, W, a.y]);
      v.pill(v.fmt(d.pts[0].p), W + 2, a.y, color);
      return true;
    case 'cross':
      c.setLineDash([6, 3]);
      line(c, [0, a.y, W, a.y]);
      line(c, [a.x, 0, a.x, H]);
      c.setLineDash([]);
      v.pill(v.fmt(d.pts[0].p), W + 2, a.y, color);
      return true;
    case 'channel':
    case 'fibchannel': {
      const cc = P[2] ?? b;
      const off = cc.y - (a.y + ((b.y - a.y) * (cc.x - a.x)) / (b.x - a.x || 1));
      const levels = d.type === 'fibchannel' ? [0, 0.382, 0.5, 0.618, 1, 1.618] : [0, 0.5, 1];
      c.fillStyle = alpha(color, 0.08);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(b.x, b.y + off);
      c.lineTo(a.x, a.y + off);
      c.closePath();
      c.fill();
      for (const l of levels) {
        c.setLineDash(l === 0.5 && d.type === 'channel' ? [5, 4] : []);
        line(c, [a.x, a.y + off * l, b.x, b.y + off * l]);
        if (d.type === 'fibchannel') v.label(String(l), b.x + 4, b.y + off * l, 'left', color, 10);
      }
      c.setLineDash([]);
      return true;
    }
    case 'pitchfork': {
      const cc = P[2] ?? b;
      const m = { x: (b.x + cc.x) / 2, y: (b.y + cc.y) / 2 };
      const med = extend(a, m, W, false);
      const dx = med[2] - a.x;
      const dy = med[3] - a.y;
      line(c, med);
      line(c, [b.x, b.y, b.x + dx, b.y + dy]);
      line(c, [cc.x, cc.y, cc.x + dx, cc.y + dy]);
      c.setLineDash([3, 3]);
      line(c, [b.x, b.y, cc.x, cc.y]);
      c.setLineDash([]);
      return true;
    }
    case 'regression': {
      const r = regression(v, d);
      if (!r) {
        line(c, [a.x, a.y, b.x, b.y]);
        return true;
      }
      const X0 = v.xOfT(v.timeOfI(r.i0));
      const X1 = v.xOfT(v.timeOfI(r.i1));
      for (const k of [-2, 0, 2]) {
        c.setLineDash(k === 0 ? [5, 4] : []);
        line(c, [X0, v.yOf(r.a + r.b * r.i0 + k * r.sd), X1, v.yOf(r.a + r.b * r.i1 + k * r.sd)]);
      }
      c.setLineDash([]);
      c.fillStyle = alpha(color, 0.07);
      c.beginPath();
      c.moveTo(X0, v.yOf(r.a + r.b * r.i0 + 2 * r.sd));
      c.lineTo(X1, v.yOf(r.a + r.b * r.i1 + 2 * r.sd));
      c.lineTo(X1, v.yOf(r.a + r.b * r.i1 - 2 * r.sd));
      c.lineTo(X0, v.yOf(r.a + r.b * r.i0 - 2 * r.sd));
      c.closePath();
      c.fill();
      return true;
    }
    case 'flattop':
    case 'disjoint': {
      const cc = P[2] ?? b;
      const q1 = { x: a.x, y: cc.y };
      const q2 = d.type === 'flattop' ? { x: b.x, y: cc.y } : { x: b.x, y: cc.y - (b.y - a.y) };
      c.fillStyle = alpha(color, 0.08);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(q2.x, q2.y);
      c.lineTo(q1.x, q1.y);
      c.closePath();
      c.fill();
      line(c, [a.x, a.y, b.x, b.y]);
      line(c, [q1.x, q1.y, q2.x, q2.y]);
      return true;
    }
    case 'schiff':
    case 'mschiff':
    case 'inside': {
      const cc = P[2] ?? b;
      const o = forkOrigin(d.type, a, b);
      const m = { x: (b.x + cc.x) / 2, y: (b.y + cc.y) / 2 };
      const med = extend(o, m, W, false);
      const dx = med[2] - o.x;
      const dy = med[3] - o.y;
      c.fillStyle = alpha(color, 0.07);
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(b.x + dx, b.y + dy);
      c.lineTo(cc.x + dx, cc.y + dy);
      c.lineTo(cc.x, cc.y);
      c.closePath();
      c.fill();
      line(c, med);
      line(c, [b.x, b.y, b.x + dx, b.y + dy]);
      line(c, [cc.x, cc.y, cc.x + dx, cc.y + dy]);
      c.setLineDash([3, 3]);
      line(c, [b.x, b.y, cc.x, cc.y]);
      line(c, [a.x, a.y, b.x, b.y]);
      if (d.type === 'inside') {
        // inside: dodatkowe linie w połowie między rękojeścią a zębami
        for (const k of [0.5]) {
          for (const e of [b, cc]) {
            const sx = m.x + (e.x - m.x) * k;
            const sy = m.y + (e.y - m.y) * k;
            line(c, [sx, sy, sx + dx, sy + dy]);
          }
        }
      }
      c.setLineDash([]);
      return true;
    }
    case 'fibtrendtime': {
      const cc = d.pts[2] ?? d.pts[1] ?? d.pts[0];
      const step = (d.pts[1] ?? d.pts[0]).t - d.pts[0].t;
      c.setLineDash([4, 4]);
      for (let i = 1; i < P.length; i++) line(c, [P[i - 1].x, P[i - 1].y, P[i].x, P[i].y]);
      c.setLineDash([]);
      if (!step) return true;
      [0, 0.382, 0.5, 0.618, 1, 1.382, 1.618, 2, 2.382, 2.618, 3, 3.618, 4.236].forEach((l, k) => {
        const x = v.xOfT(cc.t + Math.abs(step) * l);
        if (x > W + 5) return;
        c.strokeStyle = FIB_COLORS[k % FIB_COLORS.length];
        c.lineWidth = 1;
        line(c, [x, 0, x, H]);
        v.label(String(l), x + 3, 12, 'left', FIB_COLORS[k % FIB_COLORS.length], 10);
      });
      return true;
    }
    case 'fibspiral': {
      // złota spirala: promień rośnie φ razy co ćwierć obrotu i przechodzi przez punkt B
      const r0 = Math.hypot(b.x - a.x, b.y - a.y);
      if (r0 < 2) return true;
      const th0 = Math.atan2(b.y - a.y, b.x - a.x);
      const PHI = 1.6180339887;
      c.beginPath();
      let first = true;
      for (let th = -8 * Math.PI; th <= 2.5 * Math.PI; th += 0.05) {
        const r = r0 * Math.pow(PHI, th / (Math.PI / 2));
        if (r < 0.5) continue;
        if (r > 6000) break;
        const x = a.x + r * Math.cos(th0 + th);
        const y = a.y + r * Math.sin(th0 + th);
        if (first) c.moveTo(x, y);
        else c.lineTo(x, y);
        first = false;
      }
      c.stroke();
      c.setLineDash([3, 3]);
      line(c, [a.x, a.y, b.x, b.y]);
      c.setLineDash([]);
      return true;
    }
    case 'fibarcs': {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      c.setLineDash([3, 3]);
      line(c, [a.x, a.y, b.x, b.y]);
      c.setLineDash([]);
      [0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((l, k) => {
        c.strokeStyle = FIB_COLORS[(k + 1) % FIB_COLORS.length];
        c.lineWidth = 1;
        c.beginPath();
        c.arc(a.x, a.y, r * l, ang - Math.PI / 2, ang + Math.PI / 2);
        c.stroke();
        v.label(String(l), a.x + r * l * Math.cos(ang) + 3, a.y + r * l * Math.sin(ang) - 6, 'left', FIB_COLORS[(k + 1) % FIB_COLORS.length], 10);
      });
      return true;
    }
    case 'fibwedge': {
      const cc = P[2] ?? b;
      const g = sectorAngles(a, b, cc);
      line(c, [a.x, a.y, b.x, b.y]);
      line(c, [a.x, a.y, a.x + g.r * Math.cos(g.e), a.y + g.r * Math.sin(g.e)]);
      [0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((l, k) => {
        c.strokeStyle = FIB_COLORS[(k + 1) % FIB_COLORS.length];
        c.fillStyle = alpha(FIB_COLORS[(k + 1) % FIB_COLORS.length], 0.05);
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.arc(a.x, a.y, g.r * l, g.s, g.e, g.ccw);
        c.closePath();
        c.fill();
        c.beginPath();
        c.arc(a.x, a.y, g.r * l, g.s, g.e, g.ccw);
        c.stroke();
      });
      return true;
    }
    case 'pitchfan': {
      const cc = P[2] ?? b;
      c.setLineDash([3, 3]);
      line(c, [b.x, b.y, cc.x, cc.y]);
      c.setLineDash([]);
      [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1].forEach((l, k) => {
        const q = { x: b.x + (cc.x - b.x) * l, y: b.y + (cc.y - b.y) * l };
        c.strokeStyle = l === 0.5 ? color : FIB_COLORS[k % FIB_COLORS.length];
        c.lineWidth = l === 0.5 ? 1.6 : 1;
        line(c, extend(a, q, W, false));
      });
      return true;
    }
    case 'gannsq':
    case 'gannsqfixed': {
      const q = d.type === 'gannsqfixed' ? squareB(a, b) : b;
      const x0 = Math.min(a.x, q.x);
      const x1 = Math.max(a.x, q.x);
      const y0 = Math.min(a.y, q.y);
      const y1 = Math.max(a.y, q.y);
      const w = x1 - x0;
      const h = y1 - y0;
      c.lineWidth = 1;
      c.fillStyle = alpha(color, 0.05);
      c.fillRect(x0, y0, w, h);
      for (const l of [0, 0.25, 0.5, 0.75, 1]) {
        c.strokeStyle = alpha(color, l === 0 || l === 1 ? 1 : 0.4);
        line(c, [x0 + w * l, y0, x0 + w * l, y1]);
        line(c, [x0, y0 + h * l, x1, y0 + h * l]);
      }
      // wachlarz i łuki z rogu A
      const sx = q.x >= a.x ? 1 : -1;
      const sy = q.y >= a.y ? 1 : -1;
      c.strokeStyle = alpha(color, 0.75);
      for (const l of [0.25, 0.5, 1]) {
        line(c, [a.x, a.y, a.x + sx * w, a.y + sy * h * l]);
        line(c, [a.x, a.y, a.x + sx * w * l, a.y + sy * h]);
      }
      c.save();
      c.beginPath();
      c.rect(x0, y0, w, h);
      c.clip();
      c.strokeStyle = alpha('#f59e0b', 0.7);
      for (const l of [0.5, 1]) {
        c.beginPath();
        c.ellipse(a.x, a.y, w * l, h * l, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
      return true;
    }
    case 'arrowmark': {
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 2) return true;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      const hw = 5;
      const head = Math.min(22, len * 0.6);
      const bx = b.x - ux * head;
      const by = b.y - uy * head;
      c.beginPath();
      c.moveTo(a.x - uy * hw, a.y + ux * hw);
      c.lineTo(bx - uy * hw, by + ux * hw);
      c.lineTo(bx - uy * hw * 2.6, by + ux * hw * 2.6);
      c.lineTo(b.x, b.y);
      c.lineTo(bx + uy * hw * 2.6, by - ux * hw * 2.6);
      c.lineTo(bx + uy * hw, by - ux * hw);
      c.lineTo(a.x + uy * hw, a.y - ux * hw);
      c.closePath();
      c.fill();
      if (d.text) v.label(d.text, a.x, a.y + (uy > 0 ? -14 : 14), 'center', color, 11);
      return true;
    }
    case 'rotrect': {
      const k = rotRectCorners(a, b, P[2] ?? b);
      c.fillStyle = alpha(color, 0.12);
      c.beginPath();
      k.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
      c.closePath();
      c.fill();
      c.stroke();
      return true;
    }
    case 'path':
    case 'polyline': {
      if (P.length < 2) return true;
      if (d.type === 'polyline' && d.closed && P.length > 2) {
        c.fillStyle = alpha(color, 0.12);
        c.beginPath();
        P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
        c.closePath();
        c.fill();
      }
      c.beginPath();
      P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
      if (d.closed) c.closePath();
      c.stroke();
      const z = P[P.length - 1];
      const y = P[P.length - 2];
      if (d.type === 'path' && Math.hypot(z.x - y.x, z.y - y.y) > 3) arrowHead(c, y.x, y.y, z.x, z.y, 11);
      return true;
    }
    case 'arc': {
      const cc = P[2] ?? b;
      const k = circleThrough(a, cc, b);
      if (!k || P.length < 3) {
        line(c, [a.x, a.y, b.x, b.y]);
        return true;
      }
      const s0 = Math.atan2(a.y - k.y, a.x - k.x);
      const s1 = Math.atan2(b.y - k.y, b.x - k.x);
      const sm = Math.atan2(cc.y - k.y, cc.x - k.x);
      // kierunek tak, żeby łuk przechodził przez punkt C
      const norm = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const ccw = norm(sm - s0) > norm(s1 - s0);
      c.fillStyle = alpha(color, 0.12);
      c.beginPath();
      c.arc(k.x, k.y, k.r, s0, s1, ccw);
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(k.x, k.y, k.r, s0, s1, ccw);
      c.stroke();
      return true;
    }
    case 'curve':
    case 'dcurve': {
      c.beginPath();
      c.moveTo(a.x, a.y);
      if (d.type === 'curve') {
        const k = P[2] ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        c.quadraticCurveTo(k.x, k.y, b.x, b.y);
      } else {
        const k1 = P[2] ?? a;
        const k2 = P[3] ?? b;
        c.bezierCurveTo(k1.x, k1.y, k2.x, k2.y, b.x, b.y);
      }
      c.stroke();
      if (sel) {
        c.setLineDash([2, 3]);
        c.strokeStyle = alpha(color, 0.5);
        c.lineWidth = 1;
        for (let i = 2; i < P.length; i++) line(c, [P[i].x, P[i].y, (i === 2 ? a : b).x, (i === 2 ? a : b).y]);
        c.setLineDash([]);
      }
      return true;
    }
    case 'table': {
      const rows = tableRows(d.text);
      const cols = Math.max(...rows.map((r) => r.length));
      c.font = '12px Roboto, system-ui, sans-serif';
      const ws = Array.from({ length: cols }, (_, k) => Math.max(...rows.map((r) => c.measureText(r[k] ?? '').width)) + 16);
      const W2 = ws.reduce((x, y) => x + y, 0);
      const rh = 22;
      c.fillStyle = 'rgba(17,27,43,.92)';
      c.fillRect(a.x, a.y, W2, rows.length * rh);
      c.fillStyle = alpha(color, 0.3);
      c.fillRect(a.x, a.y, W2, rh);
      c.strokeStyle = alpha(color, 0.7);
      c.lineWidth = 1;
      c.strokeRect(a.x, a.y, W2, rows.length * rh);
      let x = a.x;
      ws.forEach((w, k) => {
        if (k) line(c, [x, a.y, x, a.y + rows.length * rh]);
        rows.forEach((r, i) => v.label(r[k] ?? '', x + 8, a.y + i * rh + rh / 2, 'left', i ? '#e6ebf2' : '#ffffff', 12));
        x += w;
      });
      for (let i = 1; i < rows.length; i++) line(c, [a.x, a.y + i * rh, a.x + W2, a.y + i * rh]);
      return true;
    }
    case 'comment': {
      const txt = d.text || 'Komentarz';
      c.font = '600 12px Roboto, system-ui, sans-serif';
      const w = c.measureText(txt).width + 20;
      const h = 30;
      c.fillStyle = alpha(color, 0.92);
      c.beginPath();
      c.roundRect(a.x - 6, a.y - h - 10, w, h, 15);
      c.fill();
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(a.x + 4, a.y - 12);
      c.lineTo(a.x + 14, a.y - 12);
      c.closePath();
      c.fill();
      v.label(txt, a.x - 6 + w / 2, a.y - 10 - h / 2, 'center', '#ffffff', 12);
      return true;
    }
    case 'image': {
      const x0 = Math.min(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      const im = d.img ? imageFor(d.img, v.redraw) : null;
      if (im && w > 2 && h > 2) c.drawImage(im, x0, y0, w, h);
      else {
        c.fillStyle = alpha(color, 0.1);
        c.fillRect(x0, y0, w, h);
        v.label(d.img ? 'Ładowanie obrazu…' : 'Obraz: wybierz plik', x0 + w / 2, y0 + h / 2, 'center', color, 11);
      }
      c.strokeStyle = alpha(color, sel ? 1 : 0.4);
      c.lineWidth = 1;
      c.strokeRect(x0, y0, w, h);
      return true;
    }
    case 'post':
    case 'idea': {
      const [w, h] = cardSize(d);
      c.fillStyle = 'rgba(17,27,43,.95)';
      c.strokeStyle = alpha(color, 0.8);
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(a.x, a.y, w, h, 10);
      c.fill();
      c.stroke();
      const head = d.type === 'post' ? `𝕏  ${postHandle(d.url)}` : '💡  Pomysł';
      v.label(head, a.x + 10, a.y + 14, 'left', '#ffffff', 12);
      const body = (d.text || (d.type === 'post' ? 'Wklej link i treść posta' : 'Opisz pomysł')).replace(/\s+/g, ' ');
      c.font = '11px Roboto, system-ui, sans-serif';
      const words = body.split(' ');
      const lines: string[] = [];
      let cur = '';
      for (const wd of words) {
        const t = cur ? `${cur} ${wd}` : wd;
        if (c.measureText(t).width > w - 20 && cur) {
          lines.push(cur);
          cur = wd;
        } else cur = t;
        if (lines.length === 2) break;
      }
      if (lines.length < 3 && cur) lines.push(cur);
      lines.slice(0, 3).forEach((l, i) => v.label(i === 2 && words.length > 1 ? `${l.slice(0, 34)}…` : l, a.x + 10, a.y + 32 + i * 14, 'left', '#c8d1de', 11));
      if (d.url) v.label(d.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 34), a.x + 10, a.y + h - 8, 'left', color, 9);
      return true;
    }
    case 'emoji':
    case 'icon': {
      const sz = d.size ?? 32;
      c.font = `${sz}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",Roboto,system-ui,sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = d.type === 'icon' ? color : '#ffffff';
      c.fillText(d.text || '🙂', a.x, a.y);
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      if (sel) {
        c.strokeStyle = alpha(color, 0.6);
        c.setLineDash([3, 3]);
        c.strokeRect(a.x - sz / 2 - 3, a.y - sz / 2 - 3, sz + 6, sz + 6);
        c.setLineDash([]);
      }
      return true;
    }
    case 'sticker': {
      const sz = d.size ?? 32;
      const txt = d.text || 'HODL';
      c.font = `800 ${Math.round(sz * 0.6)}px Roboto, system-ui, sans-serif`;
      const w = c.measureText(txt).width + 24;
      const h = sz + 12;
      c.save();
      c.translate(a.x, a.y);
      c.rotate(-0.06);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.roundRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, h / 2 + 3);
      c.fill();
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, h / 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(txt, 0, 1);
      c.restore();
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      return true;
    }
    case 'fib': {
      const p0 = d.pts[0].p;
      const p1 = (d.pts[1] ?? d.pts[0]).p;
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      let prevY: number | null = null;
      FIB_RETR.forEach((l, k) => {
        const p = p1 + (p0 - p1) * l;
        const y = v.yOf(p);
        if (prevY != null) {
          c.fillStyle = alpha(FIB_COLORS[k], 0.1);
          c.fillRect(x0, Math.min(prevY, y), x1 - x0, Math.abs(y - prevY));
        }
        prevY = y;
        c.strokeStyle = FIB_COLORS[k];
        c.lineWidth = 1;
        line(c, [x0, y, x1, y]);
        v.label(`${l} (${v.fmt(p)})`, x0 + 4, y - 7, 'left', FIB_COLORS[k], 10);
      });
      c.strokeStyle = alpha(color, 0.6);
      c.setLineDash([4, 4]);
      line(c, [a.x, a.y, b.x, b.y]);
      c.setLineDash([]);
      return true;
    }
    case 'fibext': {
      const C = d.pts[2] ?? d.pts[1] ?? d.pts[0];
      const move = (d.pts[1] ?? d.pts[0]).p - d.pts[0].p;
      const cx = v.pt(C).x;
      c.setLineDash([4, 4]);
      for (let i = 1; i < P.length; i++) line(c, [P[i - 1].x, P[i - 1].y, P[i].x, P[i].y]);
      c.setLineDash([]);
      FIB_EXT.forEach((l, k) => {
        const p = C.p + move * l;
        const y = v.yOf(p);
        c.strokeStyle = FIB_COLORS[k % FIB_COLORS.length];
        c.lineWidth = 1;
        line(c, [cx, y, Math.min(W, cx + 200), y]);
        v.label(`${l} (${v.fmt(p)})`, cx + 4, y - 7, 'left', FIB_COLORS[k % FIB_COLORS.length], 10);
      });
      return true;
    }
    case 'fibtime':
    case 'cyclic':
    case 'timecycle': {
      const t0 = d.pts[0].t;
      const step = (d.pts[1] ?? d.pts[0]).t - t0;
      if (!step) return true;
      const seq = d.type === 'fibtime' ? FIB_SEQ : Array.from({ length: 60 }, (_, k) => k);
      c.lineWidth = 1;
      let prevX = a.x;
      for (const n of seq) {
        const x = v.xOfT(t0 + step * n);
        if (x > W + 5) break;
        if (d.type === 'timecycle') {
          if (n > 0) {
            const r = (x - prevX) / 2;
            c.beginPath();
            c.ellipse(prevX + r, H, Math.abs(r), Math.min(H * 0.5, Math.abs(r) * 1.2), 0, Math.PI, 2 * Math.PI);
            c.stroke();
          }
          prevX = x;
          continue;
        }
        c.setLineDash(d.type === 'fibtime' ? [] : [5, 4]);
        line(c, [x, 0, x, H]);
        if (d.type === 'fibtime') v.label(String(n), x + 3, 12, 'left', color, 10);
      }
      c.setLineDash([]);
      return true;
    }
    case 'sine': {
      const half = b.x - a.x;
      if (Math.abs(half) < 2) return true;
      const amp = (b.y - a.y) / 2;
      const mid = (a.y + b.y) / 2;
      c.beginPath();
      for (let x = Math.min(a.x, 0); x <= W; x += 2) {
        const y = mid - amp * Math.cos((Math.PI * (x - a.x)) / half);
        if (x === Math.min(a.x, 0)) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      return true;
    }
    case 'fibfan': {
      // wachlarz oporu prędkości: siatka A–B, promienie z A do poziomów ceny (prawy bok) i czasu (dolny bok)
      const lv = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
      c.lineWidth = 1;
      c.strokeStyle = alpha(color, 0.35);
      for (const l of lv) {
        line(c, [a.x, a.y + (b.y - a.y) * l, b.x, a.y + (b.y - a.y) * l]);
        line(c, [a.x + (b.x - a.x) * l, a.y, a.x + (b.x - a.x) * l, b.y]);
      }
      lv.forEach((l, k) => {
        const col = FIB_COLORS[k % FIB_COLORS.length];
        c.strokeStyle = col;
        if (l > 0) line(c, extend(a, { x: b.x, y: b.y + (a.y - b.y) * (1 - l) }, W, false));
        if (l > 0 && l < 1) line(c, extend(a, { x: a.x + (b.x - a.x) * l, y: b.y }, W, false));
        v.label(String(l), b.x + 4, b.y + (a.y - b.y) * (1 - l), 'left', col, 10);
      });
      return true;
    }
    case 'gannfan': {
      const levels = d.type !== 'gannfan' ? [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] : [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8];
      c.lineWidth = 1;
      levels.forEach((l, k) => {
        const y = d.type === 'fibfan' ? b.y + (a.y - b.y) * l : a.y + (b.y - a.y) * l;
        c.strokeStyle = FIB_COLORS[k % FIB_COLORS.length];
        line(c, extend(a, { x: b.x, y }, W, false));
        v.label(d.type === 'fibfan' ? String(l) : l >= 1 ? `${l}×1` : `1×${Math.round(1 / l)}`, b.x + 4, y, 'left', FIB_COLORS[k % FIB_COLORS.length], 10);
      });
      return true;
    }
    case 'fibcircle': {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      [0.382, 0.618, 1, 1.618, 2.618].forEach((l, k) => {
        c.strokeStyle = FIB_COLORS[(k + 1) % FIB_COLORS.length];
        c.beginPath();
        c.arc(a.x, a.y, r * l, 0, Math.PI * 2);
        c.stroke();
      });
      return true;
    }
    case 'gannbox': {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      c.lineWidth = 1;
      for (const l of [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1]) {
        c.strokeStyle = alpha(color, l === 0 || l === 1 ? 1 : 0.5);
        line(c, [x0 + (x1 - x0) * l, y0, x0 + (x1 - x0) * l, y1]);
        line(c, [x0, y0 + (y1 - y0) * l, x1, y0 + (y1 - y0) * l]);
      }
      c.strokeStyle = alpha(color, 0.6);
      line(c, [x0, y1, x1, y0]);
      line(c, [x0, y0, x1, y1]);
      return true;
    }
    case 'long':
    case 'short': {
      const entry = d.pts[0].p;
      const target = (d.pts[1] ?? d.pts[0]).p;
      const stop = d.pts[2]?.p ?? entry - (target - entry);
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x, a.x + 60);
      const ye = v.yOf(entry);
      const yt = v.yOf(target);
      const ys = v.yOf(stop);
      c.fillStyle = 'rgba(8,153,129,.22)';
      c.fillRect(x0, Math.min(ye, yt), x1 - x0, Math.abs(yt - ye));
      c.fillStyle = 'rgba(242,54,69,.22)';
      c.fillRect(x0, Math.min(ye, ys), x1 - x0, Math.abs(ys - ye));
      c.strokeStyle = '#787b86';
      c.lineWidth = 1;
      line(c, [x0, ye, x1, ye]);
      const rr = Math.abs(target - entry) / (Math.abs(entry - stop) || 1);
      v.pill(`Cel: ${v.fmt(target)} (${pct(entry, target)})`, (x0 + x1) / 2, yt + (yt < ye ? -11 : 11), '#089981', 'center');
      v.pill(`Stop: ${v.fmt(stop)} (${pct(entry, stop)})`, (x0 + x1) / 2, ys + (ys > ye ? 11 : -11), '#f23645', 'center');
      v.pill(`${d.type === 'long' ? 'Długa' : 'Krótka'} · R:R ${rr.toFixed(2).replace('.', ',')}`, (x0 + x1) / 2, ye, 'rgba(60,70,90,.95)', 'center');
      return true;
    }
    case 'avwap': {
      const i0 = Math.max(0, Math.round(v.idxOf(d.pts[0].t)));
      let pv = 0;
      let vv = 0;
      c.beginPath();
      let on = false;
      for (let i = i0; i < v.bars.length; i++) {
        const k = v.bars[i];
        const tp = (k.h + k.l + k.c) / 3;
        pv += tp * (k.v || 1);
        vv += k.v || 1;
        const x = v.xOfT(k.t);
        const y = v.yOf(pv / vv);
        if (!on) {
          c.moveTo(x, y);
          on = true;
        } else c.lineTo(x, y);
      }
      c.lineWidth = 2;
      c.stroke();
      c.beginPath();
      c.arc(a.x, a.y, 4, 0, Math.PI * 2);
      c.fill();
      if (vv) v.pill(`VWAP ${v.fmt(pv / vv)}`, W + 2, v.yOf(pv / vv), color);
      return true;
    }
    case 'fvp': {
      const [i0, i1] = barRange(v, d.pts[0].t, (d.pts[1] ?? d.pts[0]).t);
      if (i1 <= i0) return true;
      paintProfile(v, c, color, i0, i1, v.xOfT(v.bars[i0].t), v.xOfT(v.bars[i1].t));
      return true;
    }
    case 'avp': {
      const n = v.bars.length;
      const i0 = Math.max(0, Math.round(v.idxOf(d.pts[0].t)));
      c.beginPath();
      c.arc(a.x, a.y, 4, 0, Math.PI * 2);
      c.fill();
      if (i0 >= n - 1) return true;
      paintProfile(v, c, color, i0, n - 1, v.xOfT(v.bars[i0].t), v.xOfT(v.bars[n - 1].t));
      return true;
    }
    case 'forecast': {
      const from = d.pts[0];
      const to = d.pts[1] ?? d.pts[0];
      const st = forecastStatus(v.bars, from, to);
      const stCol = st === 'hit' ? '#089981' : st === 'miss' ? '#f23645' : '#2962ff';
      c.strokeStyle = color;
      c.setLineDash([6, 4]);
      line(c, [a.x, a.y, b.x, b.y]);
      c.setLineDash([]);
      arrowHead(c, a.x, a.y, b.x, b.y, 10);
      c.beginPath();
      c.arc(a.x, a.y, 4, 0, Math.PI * 2);
      c.fill();
      const bars = Math.round(v.idxOf(to.t) - v.idxOf(from.t));
      const days = Math.round((to.t - from.t) / 864e5);
      const above = b.y <= a.y;
      v.pill(`${v.fmt(to.p - from.p)} (${pct(from.p, to.p)}) · ${bars} św. · ${days} dni`, b.x, b.y + (above ? -14 : 14), alpha(color, 0.9), 'center');
      v.pill(st === 'hit' ? 'Sukces' : st === 'miss' ? 'Porażka' : 'W toku', b.x, b.y + (above ? -36 : 36), stCol, 'center');
      return true;
    }
    case 'barpattern': {
      if (!d.src) {
        // w trakcie rysowania: cienka linia od początku do końca zakresu i pionowe granice
        c.strokeStyle = alpha('#ffffff', 0.6);
        c.lineWidth = 1;
        line(c, [a.x, a.y, b.x, b.y]);
        c.setLineDash([3, 3]);
        line(c, [a.x, 0, a.x, H]);
        line(c, [b.x, 0, b.x, H]);
        c.setLineDash([]);
        return true;
      }
      paintPattern(v, c, barPatternCandles(v, d), d.mode ?? 'hl', color);
      for (const q of [a, b]) {
        c.fillStyle = '#0b1220';
        c.strokeStyle = color;
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(q.x, q.y, 4, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      return true;
    }
    case 'ghostfeed': {
      c.strokeStyle = alpha(color, 0.35);
      c.setLineDash([3, 3]);
      c.beginPath();
      P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
      c.stroke();
      c.setLineDash([]);
      paintCandles(v, c, ghostCandles(v, d), 0.5);
      return true;
    }
    case 'sector': {
      const cc = P[2] ?? b;
      const g = sectorAngles(a, b, cc);
      c.fillStyle = alpha(color, 0.16);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.arc(a.x, a.y, g.r, g.s, g.e, g.ccw);
      c.closePath();
      c.fill();
      c.stroke();
      return true;
    }
    case 'prange':
    case 'drange': {
      const p0 = d.pts[0].p;
      const p1 = (d.pts[1] ?? d.pts[0]).p;
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      c.fillStyle = alpha(color, 0.14);
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (d.type === 'prange') {
        const xm = (x0 + x1) / 2;
        line(c, [xm, a.y, xm, b.y]);
        arrowHead(c, xm, a.y, xm, b.y);
        v.pill(`${v.fmt(p1 - p0)} (${pct(p0, p1)})`, xm, b.y + (b.y < a.y ? -12 : 12), color, 'center');
      } else {
        const ym = (y0 + y1) / 2;
        line(c, [a.x, ym, b.x, ym]);
        arrowHead(c, a.x, ym, b.x, ym);
        const t0 = d.pts[0].t;
        const t1 = (d.pts[1] ?? d.pts[0]).t;
        const bars = Math.round(v.idxOf(t1) - v.idxOf(t0));
        const days = (t1 - t0) / 864e5;
        v.pill(`${bars} św. · ${Math.abs(days) >= 1 ? `${Math.round(days)} dni` : `${Math.round(days * 24)} godz.`}`, (x0 + x1) / 2, y1 + 12, color, 'center');
      }
      return true;
    }
    case 'brush':
    case 'highlighter': {
      if (P.length < 2) return true;
      c.lineWidth = d.type === 'highlighter' ? 14 : 2;
      c.strokeStyle = d.type === 'highlighter' ? alpha(color, 0.35) : color;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.beginPath();
      P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
      c.stroke();
      c.lineCap = 'butt';
      return true;
    }
    case 'arrow':
      c.lineWidth = 2;
      line(c, [a.x, a.y, b.x, b.y]);
      arrowHead(c, a.x, a.y, b.x, b.y, 12);
      return true;
    case 'arrowup':
    case 'arrowdown': {
      const up = d.type === 'arrowup';
      c.fillStyle = up ? '#089981' : '#f23645';
      c.beginPath();
      const s = up ? 1 : -1;
      c.moveTo(a.x, a.y);
      c.lineTo(a.x - 9, a.y + 12 * s);
      c.lineTo(a.x - 4, a.y + 12 * s);
      c.lineTo(a.x - 4, a.y + 24 * s);
      c.lineTo(a.x + 4, a.y + 24 * s);
      c.lineTo(a.x + 4, a.y + 12 * s);
      c.lineTo(a.x + 9, a.y + 12 * s);
      c.closePath();
      c.fill();
      if (d.text) v.label(d.text, a.x, a.y + 34 * s, 'center', '#ffffff', 11);
      return true;
    }
    case 'circle': {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      c.fillStyle = alpha(color, 0.12);
      c.beginPath();
      c.arc(a.x, a.y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      return true;
    }
    case 'ellipse': {
      c.fillStyle = alpha(color, 0.12);
      c.beginPath();
      c.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2 || 1, Math.abs(b.y - a.y) / 2 || 1, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      return true;
    }
    case 'text':
    case 'note':
    case 'signpost':
    case 'pin':
    case 'flag':
    case 'pricelabel': {
      const txt = d.type === 'pricelabel' ? v.fmt(d.pts[0].p) : d.text || (d.type === 'flag' ? '' : 'Tekst');
      if (d.type === 'text') v.label(txt, a.x, a.y, 'left', color, 13);
      else if (d.type === 'flag') {
        c.lineWidth = 2;
        line(c, [a.x, a.y, a.x, a.y - 26]);
        c.beginPath();
        c.moveTo(a.x, a.y - 26);
        c.lineTo(a.x + 16, a.y - 21);
        c.lineTo(a.x, a.y - 15);
        c.closePath();
        c.fill();
        if (txt) v.label(txt, a.x + 20, a.y - 20, 'left', color, 11);
      } else if (d.type === 'pin') {
        c.beginPath();
        c.arc(a.x, a.y - 14, 7, 0, Math.PI * 2);
        c.fill();
        line(c, [a.x, a.y - 7, a.x, a.y]);
        if (txt) v.pill(txt, a.x, a.y - 32, alpha(color, 0.9), 'center');
      } else if (d.type === 'signpost') {
        line(c, [a.x, a.y, a.x, a.y - 20]);
        v.pill(txt, a.x, a.y - 30, alpha(color, 0.9), 'center');
      } else {
        c.font = '600 11px Roboto, system-ui, sans-serif';
        const w = c.measureText(txt).width + 14;
        c.fillStyle = alpha(color, d.type === 'note' ? 0.9 : 1);
        c.beginPath();
        c.roundRect(a.x, a.y - 22, w, 20, d.type === 'pricelabel' ? 10 : 4);
        c.fill();
        v.label(txt, a.x + w / 2, a.y - 12, 'center');
      }
      return true;
    }
    case 'pricenote':
    case 'callout': {
      line(c, [a.x, a.y, b.x, b.y]);
      c.beginPath();
      c.arc(a.x, a.y, 3, 0, Math.PI * 2);
      c.fill();
      const txt = d.type === 'pricenote' ? `${v.fmt(d.pts[0].p)}${d.text ? ` · ${d.text}` : ''}` : d.text || 'Dymek';
      c.font = '600 11px Roboto, system-ui, sans-serif';
      const w = c.measureText(txt).width + 14;
      c.fillStyle = alpha(color, 0.92);
      c.beginPath();
      c.roundRect(b.x, b.y - 20, w, 20, 4);
      c.fill();
      v.label(txt, b.x + w / 2, b.y - 10, 'center');
      return true;
    }
    default:
      if (labelsFor) {
        // formacje i fale: łamana z podpisami punktów
        const closed = d.type === 'triangle';
        if ((d.type === 'xabcd' || d.type === 'cypher') && P.length >= 3) {
          c.fillStyle = alpha(color, 0.12);
          for (const tri of [[0, 1, 2], [2, 3, 4]]) {
            if (!P[tri[2]]) continue;
            c.beginPath();
            c.moveTo(P[tri[0]].x, P[tri[0]].y);
            c.lineTo(P[tri[1]].x, P[tri[1]].y);
            c.lineTo(P[tri[2]].x, P[tri[2]].y);
            c.closePath();
            c.fill();
          }
        }
        if (closed && P.length > 2) {
          c.fillStyle = alpha(color, 0.12);
          c.beginPath();
          P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
          c.closePath();
          c.fill();
        }
        c.lineWidth = sel ? 2.2 : 1.8;
        c.beginPath();
        P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
        if (closed) c.closePath();
        c.stroke();
        P.forEach((q, i) => {
          const l = labelsFor[i];
          if (!l) return;
          const prev = P[i - 1] ?? P[i + 1];
          const above = !prev || q.y <= prev.y;
          v.pill(l, q.x, q.y + (above ? -14 : 14), alpha(color, 0.9), 'center');
        });
        if (d.type === 'xabcd' || d.type === 'cypher' || d.type === 'abcd') {
          // współczynniki Fibonacciego odcinków (np. AB/XA)
          const pr = d.pts.map((p) => p.p);
          const ratio = (i: number, j: number, k: number) => Math.abs(pr[k] - pr[j]) / (Math.abs(pr[j] - pr[i]) || 1);
          for (let i = 2; i < P.length; i++) {
            const r = ratio(i - 2, i - 1, i);
            v.label(r.toFixed(3).replace('.', ','), (P[i - 1].x + P[i].x) / 2 + 4, (P[i - 1].y + P[i].y) / 2, 'left', color, 10);
          }
        }
        return true;
      }
      return false;
  }
}
