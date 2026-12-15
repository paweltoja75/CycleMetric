/**
 * Przybornik rysunków Chart Lab (w stylu TradingView): definicje narzędzi, rysowanie i trafianie palcem.
 * Każde narzędzie ma liczbę punktów; punkty to kotwice czas–cena, więc rysunek trzyma się wykresu.
 */
import type { Anchor, Bar, Drawing } from './chartEngine';

export interface ToolDef {
  id: string;
  name: string;
  group: 'lines' | 'fib' | 'patterns' | 'forecast' | 'shapes' | 'text' | 'measure';
  section: string;
  /** liczba punktów; 0 = pędzel (dowolnie wiele, przeciąganiem) */
  points: number;
}

export const TOOL_DEFS: ToolDef[] = [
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
  { id: 'pitchfork', name: 'Widły (Andrews)', group: 'lines', section: 'Widły', points: 3 },
  { id: 'fib', name: 'Zniesienie Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibext', name: 'Rozszerzenie fib oparte na trendzie', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'fibchannel', name: 'Kanał Fibonacciego', group: 'fib', section: 'Fibonacci', points: 3 },
  { id: 'fibtime', name: 'Strefy czasowe Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibfan', name: 'Wachlarz Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'fibcircle', name: 'Okręgi Fibonacciego', group: 'fib', section: 'Fibonacci', points: 2 },
  { id: 'gannfan', name: 'Wachlarz Ganna', group: 'fib', section: 'Gann', points: 2 },
  { id: 'gannbox', name: 'Prostokąt Ganna', group: 'fib', section: 'Gann', points: 2 },
  { id: 'xabcd', name: 'Formacja XABCD', group: 'patterns', section: 'Formacje wykresu', points: 5 },
  { id: 'abcd', name: 'Formacja ABCD', group: 'patterns', section: 'Formacje wykresu', points: 4 },
  { id: 'hs', name: 'Głowa i ramiona', group: 'patterns', section: 'Formacje wykresu', points: 7 },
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
  { id: 'avwap', name: 'Zakotwiczony VWAP', group: 'forecast', section: 'Wolumenowe', points: 1 },
  { id: 'fvp', name: 'Profil wolumenu dla stałego zakresu', group: 'forecast', section: 'Wolumenowe', points: 2 },
  { id: 'prange', name: 'Zakres cen', group: 'measure', section: 'Narzędzia pomiarowe', points: 2 },
  { id: 'drange', name: 'Zakres dat', group: 'measure', section: 'Narzędzia pomiarowe', points: 2 },
  { id: 'measure', name: 'Zakres daty i ceny', group: 'measure', section: 'Narzędzia pomiarowe', points: 2 },
  { id: 'brush', name: 'Pędzel', group: 'shapes', section: 'Pędzle', points: 0 },
  { id: 'highlighter', name: 'Zakreślacz', group: 'shapes', section: 'Pędzle', points: 0 },
  { id: 'arrow', name: 'Strzałka', group: 'shapes', section: 'Strzałki', points: 2 },
  { id: 'arrowup', name: 'Znacznik strzałki w górę', group: 'shapes', section: 'Strzałki', points: 1 },
  { id: 'arrowdown', name: 'Znacznik strzałki w dół', group: 'shapes', section: 'Strzałki', points: 1 },
  { id: 'zone', name: 'Prostokąt', group: 'shapes', section: 'Kształty', points: 2 },
  { id: 'circle', name: 'Okrąg', group: 'shapes', section: 'Kształty', points: 2 },
  { id: 'ellipse', name: 'Elipsa', group: 'shapes', section: 'Kształty', points: 2 },
  { id: 'triangle', name: 'Trójkąt', group: 'shapes', section: 'Kształty', points: 3 },
  { id: 'path', name: 'Ścieżka (4 punkty)', group: 'shapes', section: 'Kształty', points: 4 },
  { id: 'text', name: 'Tekst', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'note', name: 'Notatka', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'pricenote', name: 'Notatka cenowa', group: 'text', section: 'Tekst i notatki', points: 2 },
  { id: 'pin', name: 'Pinezka', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'callout', name: 'Dymek', group: 'text', section: 'Tekst i notatki', points: 2 },
  { id: 'pricelabel', name: 'Etykieta ceny', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'signpost', name: 'Drogowskaz', group: 'text', section: 'Tekst i notatki', points: 1 },
  { id: 'flag', name: 'Znacznik flagi', group: 'text', section: 'Tekst i notatki', points: 1 },
];

export const toolDef = (id: string): ToolDef | undefined => TOOL_DEFS.find((t) => t.id === id);
export const toolPoints = (id: string): number => toolDef(id)?.points ?? 2;
export const TEXT_TOOLS = new Set(['text', 'note', 'pricenote', 'pin', 'callout', 'signpost']);

export const GROUPS: Array<{ id: ToolDef['group']; name: string }> = [
  { id: 'lines', name: 'Linie' },
  { id: 'fib', name: 'Fibonacci i Gann' },
  { id: 'patterns', name: 'Formacje' },
  { id: 'forecast', name: 'Prognozy' },
  { id: 'measure', name: 'Pomiar' },
  { id: 'shapes', name: 'Kształty' },
  { id: 'text', name: 'Tekst' },
];

const FIB_RETR = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618];
const FIB_COLORS = ['#787b86', '#f23645', '#ff9800', '#4caf50', '#089981', '#00bcd4', '#787b86', '#2962ff', '#9c27b0'];
const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
const FIB_SEQ = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
const PATTERN_LABELS: Record<string, string[]> = {
  xabcd: ['X', 'A', 'B', 'C', 'D'],
  abcd: ['A', 'B', 'C', 'D'],
  hs: ['', 'LS', '', 'H', '', 'RS', ''],
  tripat: ['A', 'B', 'C', 'D'],
  threedrives: ['', '1', '', '2', '', '3', ''],
  ew5: ['0', '1', '2', '3', '4', '5'],
  ew3: ['0', 'A', 'B', 'C'],
  ewtri: ['0', 'A', 'B', 'C', 'D', 'E'],
  ewwxy: ['0', 'W', 'X', 'Y'],
  ewwxyxz: ['0', 'W', 'X', 'Y', 'X', 'Z'],
  path: [],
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
    case 'fibfan':
    case 'gannfan': {
      const levels = d.type === 'fibfan' ? [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] : [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8];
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
      const i0 = Math.max(0, Math.round(Math.min(v.idxOf(d.pts[0].t), v.idxOf((d.pts[1] ?? d.pts[0]).t))));
      const i1 = Math.min(v.bars.length - 1, Math.round(Math.max(v.idxOf(d.pts[0].t), v.idxOf((d.pts[1] ?? d.pts[0]).t))));
      if (i1 <= i0) return true;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = i0; i <= i1; i++) {
        lo = Math.min(lo, v.bars[i].l);
        hi = Math.max(hi, v.bars[i].h);
      }
      const rows = 24;
      const st = (hi - lo) / rows || 1;
      const vol = new Array(rows).fill(0);
      for (let i = i0; i <= i1; i++) {
        const k = v.bars[i];
        const r0 = Math.max(0, Math.floor((k.l - lo) / st));
        const r1 = Math.min(rows - 1, Math.floor((k.h - lo) / st));
        for (let r = r0; r <= r1; r++) vol[r] += (k.v || 1) / (r1 - r0 + 1);
      }
      const max = Math.max(...vol) || 1;
      const x0 = v.xOfT(v.bars[i0].t);
      const x1 = v.xOfT(v.bars[i1].t);
      const poc = vol.indexOf(max);
      for (let r = 0; r < rows; r++) {
        const yt = v.yOf(lo + (r + 1) * st);
        const yb = v.yOf(lo + r * st);
        c.fillStyle = r === poc ? 'rgba(245,158,11,.5)' : alpha(color, 0.28);
        c.fillRect(x0, Math.min(yt, yb) + 0.5, (vol[r] / max) * (x1 - x0) * 0.7, Math.max(1, Math.abs(yb - yt) - 1));
      }
      c.strokeStyle = alpha(color, 0.5);
      c.lineWidth = 1;
      c.strokeRect(x0, v.yOf(hi), x1 - x0, v.yOf(lo) - v.yOf(hi));
      const py = v.yOf(lo + (poc + 0.5) * st);
      c.strokeStyle = '#f59e0b';
      line(c, [x0, py, x1, py]);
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
        if (d.type === 'xabcd' && P.length >= 3) {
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
        if (d.type === 'xabcd' || d.type === 'abcd') {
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
