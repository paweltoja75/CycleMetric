/**
 * Chart Lab — wykres w stylu TradingView na canvasie.
 * Gesty: przesuwanie jednym palcem, pinch-zoom dwoma, przeciąganie osi cen (skala pionowa)
 * i osi czasu (skala pozioma), kółko myszy. Rysunki to obiekty zakotwiczone w czasie i cenie:
 * można je zaznaczyć, przenieść, zmienić punkty, zablokować, przypiąć do wszystkich interwałów i usunąć.
 */

export interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** 'cursor' albo id narzędzia z przybornika (drawTools.ts). */
export type ToolId = string;
export type DrawingType = string;
export type CursorStyle = 'cross' | 'hcross' | 'vcross' | 'dot' | 'arrow' | 'demo' | 'magic' | 'eraser';
/** narzędzia bez rysunku: powiększanie i Zakres AI */
export const TEMP_TOOLS = new Set(['zoom', 'airange']);

export interface Anchor {
  t: number;
  p: number;
}

export interface Drawing {
  id: string;
  type: DrawingType;
  pts: Anchor[];
  tf: string;
  /** Para, do której należy rysunek (brak = BTC/USD, zgodnie wstecz). */
  pair?: string;
  locked?: boolean;
  pinned?: boolean;
  color?: string;
  /** tekst dla narzędzi tekstowych */
  text?: string;
  /** link (post z X, pomysł) */
  url?: string;
  /** obraz jako data URL (pomniejszony) */
  img?: string;
  /** wielkość emotikony, naklejki, ikony (px) */
  size?: number;
  /** polilinia zamknięta w wielokąt */
  closed?: boolean;
  /** formacja słupków: zapisane świece źródła [o, h, l, c] */
  src?: number[][];
  /** formacja słupków: tryb rysowania (hl, oc, lo, lh, ll, lc) */
  mode?: string;
  /** formacja słupków: lustrzane odbicie i odwrócenie */
  mirror?: boolean;
  flip?: boolean;
  /** rysunek ukryty z menu ⋯ (pokazuje go Oko → Pokaż ukryte) */
  off?: boolean;
}

export interface ChartMarker {
  t: number;
  label: string;
}

/** Znacznik zdarzenia w pasku nad osią czasu (jak w TradingView): wiadomości ⚡ albo dane makro z licznikiem. */
export interface ChartEvent {
  id: string;
  t: number;
  kind: 'news' | 'macro';
  /** liczba wydarzeń w grupie (makro) */
  count?: number;
  /** kolor obwódki; brak = domyślny dla rodzaju */
  color?: string;
  /** wydarzenie już opublikowane (bledszy znacznik) */
  past?: boolean;
}

import { EMOJI_TOOLS, captureSource, hitGeometry, paintTool, toolPoints, TEXT_TOOLS, type View } from './drawTools';
import { registerChart, type ChartView } from './jarvisCharts';
import { type ActiveIndicator, type IndOut, indicatorDef, runIndicator, visGroup, volumeProfile } from '../../math/indicators';

export interface LayerFlags {
  sma20: boolean;
  ema21: boolean;
  sma50: boolean;
  /** SMA 150 (sugestia #244.2): średnia reżimu, którą instytucje śledzą na Nasdaq i BTC. */
  sma150?: boolean;
  sma200: boolean;
  /** Wstęga wsparcia hossy (BMSB): wypełnienie między SMA 20 a EMA 21. */
  bmsb?: boolean;
}

export interface ChartOptions {
  mode: 'candles' | 'line';
  tools: boolean;
  timeframe: string;
  pair?: string;
  magnet?: boolean;
  /** silny magnes: zawsze przyciąga do O/H/L/C (słaby tylko blisko świecy) */
  magnetStrong?: boolean;
  /** magnes przyciąga także do linii wskaźników na wykresie */
  magnetInd?: boolean;
  /** po narysowaniu narzędzie zostaje włączone (Kontynuuj rysowanie) */
  keepDrawing?: boolean;
  /** zaznaczony zakres dat dla Zakresu AI */
  onAiRange?: (fromT: number, toT: number) => void;
  decimals?: number;
  unit?: string;
  layers?: LayerFlags;
  markers?: ChartMarker[];
  /** pasek zdarzeń nad osią czasu; ustawienie (nawet pustej listy) rezerwuje miejsce i odstęp w prawo na przyszłe terminy */
  events?: ChartEvent[];
  /** dotknięcie znacznika zdarzenia (null = dotknięcie gdzie indziej albo przewinięcie); x, y względem płótna */
  onEvent?: (ev: ChartEvent | null, x: number, y: number) => void;
  onSelect?: (d: Drawing | null) => void;
  onToolDone?: () => void;
  /** narzędzie tekstowe zostało postawione: poproś o tekst */
  onText?: (d: Drawing) => void;
  onRange?: (fromT: number, toT: number) => void;
  indicators?: ActiveIndicator[];
  /**
   * Panele wskaźników nie zabierają miejsca wykresowi: płótno rośnie w dół, a `host` się przewija
   * (Chart Lab). Bez tego panele mieszczą się w wysokości `host`.
   */
  scrollPanes?: boolean;
  /** zmiana przewinięcia albo liczby paneli (tylko przy `scrollPanes`) */
  onPaneScroll?: (top: number, max: number, panes: number) => void;
}

const STORE_KEY = 'cm_drawings_v1';
const PANE_H = 92;
const GENESIS = Date.UTC(2009, 0, 3);
const AXIS_W = 62;
const AXIS_H = 24;
/** wysokość paska zdarzeń nad osią czasu */
const EV_H = 26;
const EV_R = 9;
const HANDLE_R = 7;
const HIT = 10;
const MONTHS = (() => { try { if (JSON.parse(localStorage.getItem('cm_lang') ?? '"pl"') === 'en') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; } catch { /* pl */ } return ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru']; })();
const BASIC = new Set(['trend', 'hline', 'vline', 'zone', 'measure']);
const COLORS = ['#318ce7', '#e5a33b', '#24c58a', '#e45d68', '#a78bfa', '#f2f5fa'];

type Drag =
  | { kind: 'pan'; x0: number; from0: number; to0: number; y0: number; min0: number; max0: number; moved: boolean }
  | { kind: 'pinch'; d0: number; from0: number; to0: number; mid: number }
  | { kind: 'price'; y0: number; min0: number; max0: number }
  | { kind: 'time'; x0: number; from0: number; to0: number; moved: boolean }
  | { kind: 'draw'; id: string }
  | { kind: 'move'; id: string; start: Anchor; orig: Anchor[] }
  | { kind: 'handle'; id: string; idx: number }
  | { kind: 'cross' }
  | { kind: 'scroll'; y0: number; top0: number; lastY: number; lastT: number; v: number }
  | { kind: 'sel' }
  | { kind: 'trail' };

function css(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export function loadDrawings(): Drawing[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const arr = raw ? (JSON.parse(raw) as Drawing[]) : [];
    return Array.isArray(arr) ? arr.filter((d) => d && Array.isArray(d.pts)) : [];
  } catch {
    return [];
  }
}

function saveDrawings(all: Drawing[]): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(all));
  } catch {
    /* brak miejsca */
  }
}

function sma(c: number[], n: number): (number | null)[] {
  const out: (number | null)[] = [];
  let s = 0;
  for (let i = 0; i < c.length; i++) {
    s += c[i];
    if (i >= n) s -= c[i - n];
    out.push(i >= n - 1 ? s / n : null);
  }
  return out;
}

function ema(c: number[], n: number): (number | null)[] {
  const k = 2 / (n + 1);
  let e = c[0];
  return c.map((v, i) => {
    e = i === 0 ? v : v * k + e * (1 - k);
    return i >= n - 1 ? e : null;
  });
}

export class ChartEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bars: Bar[] = [];
  private from = 0;
  private to = 100;
  private auto = true;
  private yMin = 0;
  private yMax = 1;
  private log = false;
  private tool: ToolId = 'cursor';
  private hidden = false;
  private all: Drawing[] = loadDrawings();
  private undoStack: string[] = [];
  private selected: string | null = null;
  private pending: string | null = null;
  private cross: { x: number; y: number } | null = null;
  /** styl kursora (menu Kursor): krzyżyk, sam poziom, sam pion, kropka, strzałka, demonstracyjny, magia, gumka */
  private cursorStyle: CursorStyle = 'cross';
  /** ślad kursora demonstracyjnego i magii (znika po chwili) */
  private trail: Array<{ x: number; y: number; at: number }> = [];
  /** dymek z wartościami świecy po dłuższym naciśnięciu */
  private valTip = true;
  private crossLong = false;
  /** tymczasowe zaznaczenie: powiększanie albo Zakres AI (w indeksach świec i cenach) */
  private sel: { kind: 'zoom' | 'ai'; i0: number; i1: number; p0: number; p1: number } | null = null;
  private aiBand: { t0: number; t1: number } | null = null;
  private zoomStack: Array<{ from: number; to: number; auto: boolean; yMin: number; yMax: number }> = [];
  /** typy rysunków ukryte z menu Oko (np. pozycje) */
  private hiddenTypes = new Set<string>();
  private pointers = new Map<number, PointerEvent>();
  private drag: Drag | null = null;
  private downAt = { x: 0, y: 0, time: 0 };
  private longPress: number | null = null;
  private lastTapPriceAxis = 0;
  private series: Record<string, (number | null)[]> = {};
  private ro: ResizeObserver;
  private W = 300;
  private H = 300;
  private raf = 0;
  /** wysokość widocznego okna (bez paneli poniżej, gdy `scrollPanes`) */
  private viewH = 300;
  private glide = 0;
  private indOut: Array<{ a: ActiveIndicator; out: IndOut; kind: string; name: string }> = [];

  constructor(private host: HTMLElement, private opts: ChartOptions) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none';
    host.appendChild(this.canvas);
    if (opts.scrollPanes) {
      host.style.overflowY = 'auto';
      host.style.overscrollBehavior = 'contain';
      host.style.scrollbarWidth = 'none';
      host.addEventListener('scroll', this.emitScroll);
    }
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.bind();
    this.resize();
    registerChart(this.canvas, host, { view: () => this.jvView(), range: (a, b) => this.jvRange(a, b) });
  }

  // ------------------------------------------------------------------ API

  setData(bars: Bar[], keepView = false): void {
    this.bars = bars;
    const c = bars.map((b) => b.c);
    this.series = { sma20: sma(c, 20), ema21: ema(c, 21), sma50: sma(c, 50), sma150: sma(c, 150), sma200: sma(c, 200) };
    this.computeIndicators();
    if (!keepView) {
      const n = bars.length;
      const show = this.opts.mode === 'line' ? n : Math.min(n, 120);
      this.from = n - show;
      this.to = n - 1 + this.rightPad(show);
      this.auto = true;
    }
    this.draw();
  }

  /** Co wykres teraz pokazuje (dla JARVISA). Pole to dokładnie odcinek między najniższą a najwyższą ceną osi. */
  private jvView(): ChartView | null {
    if (!this.bars.length) return null;
    const b = this.canvas.getBoundingClientRect();
    return { plot: [b.left, b.top + 8, b.left + this.plotW, b.top + this.plotH - 8 - this.evReserve], from: this.timeOf(this.from), to: this.timeOf(this.to), time: true, min: this.yMin, max: this.yMax, scale: this.log ? 'log' : 'linear' };
  }

  /** Zakres dat na czas oglądania. Nie zapisuje ustawień. */
  private jvRange(fromT: number, toT: number): void {
    if (!this.bars.length) return;
    this.from = this.indexOf(fromT);
    this.to = Math.max(this.from + 3, this.indexOf(toT));
    this.auto = true;
    this.clampView();
    this.emitRange();
    this.draw();
  }

  setRangeByTime(fromT: number): void {
    if (!this.bars.length) return;
    const i = this.indexOf(fromT);
    this.from = Math.max(0, i);
    this.to = this.bars.length - 1 + this.rightPad(this.bars.length - this.from);
    this.auto = true;
    this.draw();
  }

  /** Następne dotknięcie wykresu wybiera świecę (Replay: punkt startu). */
  private pickCb: ((t: number) => void) | null = null;
  pickTime(cb: ((t: number) => void) | null): void {
    this.pickCb = cb;
  }

  /** Przesuwa widok tak, żeby ostatnia świeca była przy prawej krawędzi (Replay). */
  followLast(force = false): void {
    const n = this.bars.length;
    if (!n) return;
    const span = this.to - this.from;
    const right = n - 1 + span * 0.12;
    if (force || n - 1 > this.to - span * 0.06 || n - 1 < this.from) {
      this.from = right - span;
      this.to = right;
      this.auto = true;
    }
    this.draw();
  }

  showAll(): void {
    this.from = 0;
    this.to = this.bars.length - 1 + 0.5;
    this.auto = true;
    this.draw();
  }

  private indHidden = false;

  setIndicatorsHidden(h: boolean): void {
    this.indHidden = h;
    this.computeIndicators();
    this.draw();
  }

  isIndicatorsHidden(): boolean {
    return this.indHidden;
  }

  /** Blokuje albo odblokowuje wszystkie rysunki tej pary i interwału. */
  lockAll(on: boolean): void {
    this.snapshot();
    for (const d of this.visibleDrawings()) d.locked = on;
    saveDrawings(this.all);
    this.opts.onSelect?.(this.getSelected());
    this.draw();
  }

  setIndicators(list: ActiveIndicator[]): void {
    this.opts.indicators = list;
    this.computeIndicators();
    this.draw();
  }

  private ext: Record<string, Array<{ t: number; v: number }>> = {};

  /** Zewnętrzna seria dla wskaźników (np. CVDD). */
  setExternal(key: string, pts: Array<{ t: number; v: number }>): void {
    this.ext = { ...this.ext, [key]: pts };
    this.computeIndicators();
    this.draw();
  }

  private indCtx(): { barDays: number; genesis: number | null; ext: Record<string, Array<{ t: number; v: number }>> } {
    const pair = this.opts.pair ?? 'BTC/USD';
    // dane on-chain dotyczą tylko BTC w dolarach
    return { barDays: this.barStep() / 864e5, genesis: pair === 'BTC/USD' && this.barStep() >= 864e5 * 0.9 ? GENESIS : null, ext: pair === 'BTC/USD' ? this.ext : {} };
  }

  /** Surowy wynik wskaźnika (bez stylu użytkownika) — do zakładki „Styl”. */
  describeIndicator(a: ActiveIndicator): IndOut | null {
    return runIndicator({ ...a, style: undefined, off: [] }, this.bars, this.indCtx());
  }

  private computeIndicators(): void {
    const ctx = this.indCtx();
    const grp = visGroup(this.opts.timeframe);
    this.indOut = [];
    for (const a of this.indHidden ? [] : (this.opts.indicators ?? [])) {
      if (a.hidden || a.hideOn?.includes(grp)) continue;
      const def = indicatorDef(a.id);
      const out = def ? runIndicator(a, this.bars, ctx) : null;
      if (def && out) this.indOut.push({ a, out, kind: def.kind, name: def.name });
    }
    if (this.opts.scrollPanes) this.fitCanvas();
  }

  private get panes(): Array<{ a: ActiveIndicator; out: IndOut; kind: string; name: string }> {
    return this.indOut.filter((k) => k.kind === 'pane');
  }

  private get paneTotal(): number {
    const n = this.panes.length;
    if (!n) return 0;
    if (this.opts.scrollPanes) return n * PANE_H;
    const ph = Math.min(PANE_H, Math.max(56, (this.H - AXIS_H) * 0.22));
    return Math.min(n * ph, (this.H - AXIS_H) * 0.55);
  }

  setTimeframe(tf: string): void {
    this.opts.timeframe = tf;
    this.pending = null;
    this.select(null);
  }

  reload(): void {
    this.all = loadDrawings();
    this.draw();
  }

  setTool(t: ToolId): void {
    this.tool = t;
    this.pending = null;
    this.draw();
  }

  getTool(): ToolId {
    return this.tool;
  }

  /** Zmiana pary: rysunki i formatowanie osi należą do pary. */
  setPair(pair: string, decimals?: number): void {
    this.opts.pair = pair;
    this.opts.decimals = decimals;
    this.pending = null;
    this.select(null);
  }

  setMagnet(on: boolean): void {
    this.opts.magnet = on;
  }

  isMagnet(): boolean {
    return !!this.opts.magnet;
  }

  /** Magnes: 'off', 'weak' (tylko blisko świecy) albo 'strong' (zawsze); ind = także linie wskaźników. */
  setMagnetMode(mode: 'off' | 'weak' | 'strong', ind = false): void {
    this.opts.magnet = mode !== 'off';
    this.opts.magnetStrong = mode === 'strong';
    this.opts.magnetInd = ind;
  }

  setKeepDrawing(on: boolean): void {
    this.opts.keepDrawing = on;
  }

  setCursorStyle(s: CursorStyle): void {
    this.cursorStyle = s;
    this.tool = 'cursor';
    this.pending = null;
    this.trail = [];
    this.canvas.style.cursor = s === 'arrow' ? 'default' : s === 'eraser' ? 'cell' : s === 'dot' || s === 'demo' || s === 'magic' ? 'none' : 'crosshair';
    this.draw();
  }

  getCursorStyle(): CursorStyle {
    return this.cursorStyle;
  }

  setValueTip(on: boolean): void {
    this.valTip = on;
    this.draw();
  }

  setHiddenTypes(types: string[]): void {
    this.hiddenTypes = new Set(types);
    this.draw();
  }

  /** Ile rysunków jest na tym wykresie (para + interwał), z zablokowanymi albo bez. */
  drawingCount(withLocked = true): number {
    return this.visibleDrawings().filter((d) => withLocked || !d.locked).length;
  }

  /** Usuwa rysunki tego wykresu; zablokowane tylko, gdy withLocked. */
  removeDrawings(withLocked: boolean): void {
    this.snapshot();
    const mine = new Set(this.visibleDrawings().filter((d) => withLocked || !d.locked).map((d) => d.id));
    this.all = this.all.filter((d) => !mine.has(d.id));
    saveDrawings(this.all);
    this.select(null);
    this.draw();
  }

  /** Klonuje zaznaczony rysunek (przesunięty o kilka świec w prawo) i zaznacza kopię. */
  cloneSelected(): void {
    const d = this.getSelected();
    if (!d) return;
    this.snapshot();
    const shift = Math.max(3, Math.round((this.to - this.from) * 0.05));
    const copy: Drawing = { ...JSON.parse(JSON.stringify(d)), id: Math.random().toString(36).slice(2, 10), locked: false };
    copy.pts = d.pts.map((p) => ({ t: this.timeOf(this.indexOf(p.t) + shift), p: p.p }));
    this.all.push(copy);
    saveDrawings(this.all);
    this.select(copy.id);
    this.draw();
  }

  /** Kolejność wyświetlania: 'front' na pierwszy plan, 'back' na spód, 'up'/'down' o jeden poziom. */
  reorderSelected(dir: 'front' | 'back' | 'up' | 'down'): void {
    const d = this.getSelected();
    if (!d) return;
    this.snapshot();
    const i = this.all.indexOf(d);
    this.all.splice(i, 1);
    const j = dir === 'front' ? this.all.length : dir === 'back' ? 0 : dir === 'up' ? Math.min(this.all.length, i + 1) : Math.max(0, i - 1);
    this.all.splice(j, 0, d);
    saveDrawings(this.all);
    this.draw();
  }

  /** Ile rysunków tego wykresu ukryto z menu ⋯, i pokazanie ich z powrotem. */
  hiddenCount(): number {
    const pair = this.opts.pair ?? 'BTC/USD';
    return this.all.filter((d) => d.off && (d.pair ?? 'BTC/USD') === pair).length;
  }

  showHiddenDrawings(): void {
    const pair = this.opts.pair ?? 'BTC/USD';
    for (const d of this.all) if (d.off && (d.pair ?? 'BTC/USD') === pair) d.off = false;
    saveDrawings(this.all);
    this.draw();
  }

  /** Oddala do widoku sprzed ostatniego powiększenia. */
  zoomOut(): boolean {
    const z = this.zoomStack.pop();
    if (!z) return false;
    Object.assign(this, { from: z.from, to: z.to, auto: z.auto, yMin: z.yMin, yMax: z.yMax });
    this.clampView();
    this.emitRange();
    this.draw();
    return true;
  }

  canZoomOut(): boolean {
    return this.zoomStack.length > 0;
  }

  /** Pasek Zakresu AI zostaje na wykresie, dopóki panel z odpowiedzią jest otwarty. */
  setAiBand(t0: number | null, t1?: number): void {
    this.aiBand = t0 == null ? null : { t0, t1: t1 ?? t0 };
    this.draw();
  }

  /** Świece z przedziału czasu (dla Zakresu AI). */
  barsBetween(t0: number, t1: number): Bar[] {
    return this.bars.filter((b) => b.t >= Math.min(t0, t1) && b.t <= Math.max(t0, t1));
  }

  setLayers(l: LayerFlags): void {
    this.opts.layers = l;
    this.draw();
  }

  setMarkers(m: ChartMarker[]): void {
    this.opts.markers = m;
    this.draw();
  }

  /** Lista zdarzeń w pasku nad osią czasu. undefined chowa pasek. */
  setEvents(ev: ChartEvent[] | undefined): void {
    const had = !!this.opts.events;
    this.opts.events = ev;
    if (!had && ev && this.bars.length && this.auto) {
      // pierwsze włączenie: zrób miejsce na przyszłe terminy po prawej
      const n = this.bars.length;
      const right = n - 1 + this.rightPad(n - this.from);
      if (right > this.to) this.to = right;
    }
    this.draw();
  }

  /** Środek znacznika zdarzenia na płótnie (do ustawienia okienka). */
  eventPos(id: string): { x: number; y: number } | null {
    const ev = this.opts.events?.find((k) => k.id === id);
    if (!ev) return null;
    return { x: this.evX(ev), y: this.plotH - EV_H / 2 };
  }

  private rightPad(show: number): number {
    if (this.opts.mode === 'line' && !this.opts.events) return 0.5;
    if (!this.opts.events) return show * 0.08;
    // miejsce na najbliższe terminy makro: do ok. 10 dni, najwyżej 1/4 widoku
    return Math.max(show * 0.08, Math.min(show * 0.25, (10 * 864e5) / this.barStep()));
  }

  private evX(ev: ChartEvent): number {
    const n = this.bars.length;
    // wiadomości nie wychodzą za ostatnią świecę (najnowsze są „teraz”)
    const i = ev.kind === 'news' && n ? Math.min(n - 1, this.indexOf(ev.t)) : this.indexOf(ev.t);
    return this.xOf(i);
  }

  private hitEvent(x: number, y: number): ChartEvent | null {
    const evs = this.opts.events;
    if (!evs?.length) return null;
    const cy = this.plotH - EV_H / 2;
    if (Math.abs(y - cy) > EV_H / 2 + 6) return null;
    let best: ChartEvent | null = null;
    let bd = EV_R + 8;
    for (const ev of evs) {
      const d = Math.abs(this.evX(ev) - x);
      if (d < bd) {
        bd = d;
        best = ev;
      }
    }
    return best;
  }

  setHidden(h: boolean): void {
    this.hidden = h;
    if (h) this.select(null);
    this.draw();
  }

  isHidden(): boolean {
    return this.hidden;
  }

  setMode(m: 'candles' | 'line'): void {
    if (this.opts.mode === m) return;
    this.opts.mode = m;
    this.auto = true;
    this.draw();
  }

  getMode(): 'candles' | 'line' {
    return this.opts.mode;
  }

  setLog(on: boolean): void {
    this.log = on;
    this.auto = true;
    this.draw();
  }

  isLog(): boolean {
    return this.log;
  }

  resetScale(): void {
    this.auto = true;
    this.draw();
  }

  undo(): void {
    const prev = this.undoStack.pop();
    if (prev === undefined) return;
    this.all = JSON.parse(prev) as Drawing[];
    saveDrawings(this.all);
    this.select(null);
    this.draw();
  }

  clearAll(): void {
    this.snapshot();
    const keep = this.all.filter((d) => d.locked);
    this.all = keep;
    saveDrawings(this.all);
    this.select(null);
    this.draw();
  }

  getSelected(): Drawing | null {
    return this.all.find((d) => d.id === this.selected) ?? null;
  }

  updateSelected(patch: Partial<Drawing> | 'delete'): void {
    const d = this.getSelected();
    if (!d) return;
    this.snapshot();
    if (patch === 'delete') {
      this.all = this.all.filter((x) => x.id !== d.id);
      this.select(null);
    } else {
      Object.assign(d, patch);
      this.opts.onSelect?.(d);
    }
    saveDrawings(this.all);
    this.draw();
  }

  cycleColor(): void {
    const d = this.getSelected();
    if (!d) return;
    const i = COLORS.indexOf(d.color ?? COLORS[0]);
    this.updateSelected({ color: COLORS[(i + 1) % COLORS.length] });
  }

  destroy(): void {
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.glide);
    this.host.removeEventListener('scroll', this.emitScroll);
    if (this.longPress) clearTimeout(this.longPress);
    this.canvas.remove();
  }

  // ----------------------------------------------------------- geometria

  private resize(): void {
    const r = this.host.getBoundingClientRect();
    this.W = Math.max(100, r.width);
    this.viewH = Math.max(100, r.height);
    this.fitCanvas();
    this.draw();
  }

  /** Dopasowuje płótno do okna; przy `scrollPanes` dokłada pod wykresem miejsce na panele wskaźników. */
  private fitCanvas(): void {
    const dpr = window.devicePixelRatio || 1;
    const scroll = !!this.opts.scrollPanes;
    this.H = this.viewH + (scroll ? this.paneTotal : 0);
    const w = Math.round(this.W * dpr);
    const h = Math.round(this.H * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      if (scroll) this.canvas.style.height = `${this.H}px`;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (scroll) this.emitScroll();
  }

  /** O ile można przewinąć wykres w dół do paneli wskaźników. */
  private get scrollMax(): number {
    return this.opts.scrollPanes ? Math.max(0, this.H - this.viewH) : 0;
  }

  private emitScroll = (): void => {
    this.opts.onPaneScroll?.(this.host.scrollTop, this.scrollMax, this.panes.length);
  };

  /** Przewija do paneli wskaźników (true) albo z powrotem na sam wykres (false). */
  scrollToPanes(down: boolean): void {
    cancelAnimationFrame(this.glide);
    this.host.scrollTo({ top: down ? this.scrollMax : 0, behavior: 'smooth' });
  }

  /** Rozpęd po puszczeniu palca; v w px/ms. */
  private startGlide(v: number): void {
    let last = performance.now();
    const step = (now: number): void => {
      const dt = Math.min(40, now - last);
      last = now;
      const before = this.host.scrollTop;
      this.host.scrollTop = before + v * dt;
      v *= Math.exp(-dt / 325);
      if (Math.abs(v) > 0.03 && (v > 0 ? before < this.scrollMax - 1 : before > 0)) this.glide = requestAnimationFrame(step);
    };
    this.glide = requestAnimationFrame(step);
  }

  private get plotW(): number {
    return this.W - AXIS_W;
  }

  private get plotH(): number {
    return this.H - AXIS_H - this.paneTotal;
  }

  private get evReserve(): number {
    return this.opts.events ? EV_H : 0;
  }

  private barStep(): number {
    const n = this.bars.length;
    if (n < 2) return 7 * 864e5;
    return (this.bars[n - 1].t - this.bars[0].t) / (n - 1);
  }

  /** Ułamkowy indeks świecy dla czasu (poza danymi: ekstrapolacja interwałem). */
  private indexOf(t: number): number {
    const b = this.bars;
    const n = b.length;
    if (!n) return 0;
    if (t <= b[0].t) return (t - b[0].t) / this.barStep();
    if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / this.barStep();
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (b[m].t <= t) lo = m;
      else hi = m;
    }
    return lo + (t - b[lo].t) / (b[hi].t - b[lo].t || 1);
  }

  private timeOf(i: number): number {
    const b = this.bars;
    const n = b.length;
    if (!n) return Date.now();
    if (i <= 0) return b[0].t + i * this.barStep();
    if (i >= n - 1) return b[n - 1].t + (i - (n - 1)) * this.barStep();
    const lo = Math.floor(i);
    return b[lo].t + (i - lo) * (b[lo + 1].t - b[lo].t);
  }

  private xOf(i: number): number {
    return ((i - this.from) / (this.to - this.from)) * this.plotW;
  }

  private iOf(x: number): number {
    return this.from + (x / this.plotW) * (this.to - this.from);
  }

  private tr(p: number): number {
    return this.log ? Math.log(Math.max(p, 1e-9)) : p;
  }

  private untr(v: number): number {
    return this.log ? Math.exp(v) : v;
  }

  private yOf(p: number): number {
    const a = this.tr(this.yMin);
    const b = this.tr(this.yMax);
    return 8 + ((b - this.tr(p)) / (b - a || 1)) * (this.plotH - 16 - this.evReserve);
  }

  private pOf(y: number): number {
    const a = this.tr(this.yMin);
    const b = this.tr(this.yMax);
    return this.untr(b - ((y - 8) / (this.plotH - 16 - this.evReserve)) * (b - a));
  }

  private autoscale(): void {
    if (!this.auto || !this.bars.length) return;
    const a = Math.max(0, Math.floor(this.from));
    const b = Math.min(this.bars.length - 1, Math.ceil(this.to));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = a; i <= b; i++) {
      const k = this.bars[i];
      const l = this.opts.mode === 'line' ? k.c : k.l;
      const h = this.opts.mode === 'line' ? k.c : k.h;
      if (l < lo) lo = l;
      if (h > hi) hi = h;
    }
    if (!Number.isFinite(lo)) return;
    if (this.log) {
      const f = Math.pow(hi / lo, 0.06);
      this.yMin = lo / f;
      this.yMax = hi * f;
    } else {
      const pad = (hi - lo) * 0.07 || hi * 0.05 || 1;
      this.yMin = lo - pad;
      this.yMax = hi + pad;
    }
  }

  private clampView(): void {
    const n = this.bars.length;
    const span = Math.max(8, Math.min(Math.max(n * 1.5, 10), this.to - this.from));
    let from = this.from;
    if (this.opts.tools === false) {
      // mały wykres (Start): dane zawsze wypełniają widok, bez pustki po bokach
      const sp = Math.min(span, Math.max(8, n * 1.08));
      from = Math.max(-sp * 0.02, Math.min(n - 1 - sp * (this.opts.events ? 0.7 : 0.9), from));
      this.from = from;
      this.to = from + sp;
      return;
    }
    from = Math.max(-span * 0.5, Math.min(n - 3, from));
    this.from = from;
    this.to = from + span;
  }

  // -------------------------------------------------------------- rysunki

  private visibleDrawings(): Drawing[] {
    const pair = this.opts.pair ?? 'BTC/USD';
    return this.all.filter((d) => (d.pair ?? 'BTC/USD') === pair && (d.tf === this.opts.timeframe || d.pinned) && !this.hiddenTypes.has(d.type) && !d.off);
  }

  private snapshot(): void {
    this.undoStack.push(JSON.stringify(this.all));
    if (this.undoStack.length > 50) this.undoStack.shift();
  }

  private select(id: string | null): void {
    this.selected = id;
    this.opts.onSelect?.(this.getSelected());
  }

  private anchorAt(x: number, y: number): Anchor {
    const i = this.iOf(x);
    let p = this.pOf(y);
    // Magnes: przyciąganie do O/H/L/C najbliższej świecy, gdy palec jest blisko (do 24 px).
    if (this.opts.magnet && this.opts.tools) {
      const ki = Math.max(0, Math.min(this.bars.length - 1, Math.round(i)));
      const k = this.bars[ki];
      if (k) {
        let best = this.opts.magnetStrong ? Infinity : 24;
        const cand = [k.o, k.h, k.l, k.c];
        if (this.opts.magnetInd)
          for (const o of this.indOut)
            if (o.kind === 'overlay') for (const ln of o.out.lines) { const val = ln.vals[ki]; if (val != null && Number.isFinite(val)) cand.push(val); }
        for (const v of cand) {
          const dy = Math.abs(this.yOf(v) - y);
          if (dy < best) {
            best = dy;
            p = v;
          }
        }
      }
    }
    // silny magnes przyciąga też w czasie: do środka świecy
    if (this.opts.magnet && this.opts.magnetStrong && this.opts.tools && this.bars.length) return { t: this.timeOf(Math.round(i)), p };
    return { t: this.timeOf(i), p };
  }

  private pt(a: Anchor): { x: number; y: number } {
    return { x: this.xOf(this.indexOf(a.t)), y: this.yOf(a.p) };
  }

  private hitDrawing(x: number, y: number): { d: Drawing; handle: number } | null {
    if (this.hidden) return null;
    const list = this.visibleDrawings();
    const sel = list.find((d) => d.id === this.selected);
    if (sel && !sel.locked && toolPoints(sel.type) !== 0) {
      for (let i = 0; i < sel.pts.length; i++) {
        const q = this.pt(sel.pts[i]);
        const hx = sel.type === 'hline' ? Math.min(Math.max(x, 0), this.plotW) : q.x;
        if (sel.type === 'vline') {
          if (Math.abs(q.x - x) <= HANDLE_R + 6) return { d: sel, handle: i };
          continue;
        }
        if (Math.hypot(hx - x, q.y - y) <= HANDLE_R + 6) return { d: sel, handle: i };
      }
    }
    for (let k = list.length - 1; k >= 0; k--) {
      const d = list[k];
      if (this.hitBody(d, x, y)) return { d, handle: -1 };
    }
    return null;
  }

  private hitBody(d: Drawing, x: number, y: number): boolean {
    if (!BASIC.has(d.type)) return hitGeometry(this.view(), d, x, y, HIT);
    if (d.type === 'hline') return Math.abs(this.yOf(d.pts[0].p) - y) <= HIT;
    if (d.type === 'vline') return Math.abs(this.pt(d.pts[0]).x - x) <= HIT;
    const a = this.pt(d.pts[0]);
    const b = this.pt(d.pts[1] ?? d.pts[0]);
    if (d.type === 'trend') {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
      return Math.hypot(a.x + t * dx - x, a.y + t * dy - y) <= HIT;
    }
    const x0 = Math.min(a.x, b.x) - HIT / 2;
    const x1 = Math.max(a.x, b.x) + HIT / 2;
    const y0 = Math.min(a.y, b.y) - HIT / 2;
    const y1 = Math.max(a.y, b.y) + HIT / 2;
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  }

  // ---------------------------------------------------------------- gesty

  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private region(x: number, y: number): 'plot' | 'price' | 'time' | 'pane' {
    if (y > this.plotH + AXIS_H) return 'pane';
    if (x > this.plotW) return 'price';
    if (y > this.plotH) return 'time';
    return 'plot';
  }

  private bind(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointermove', (e) => this.onMove(e));
    c.addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('pointercancel', (e) => this.onUp(e));
    c.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !this.pointers.size) {
        this.cross = null;
        this.draw();
      }
    });
    c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onDown(e: PointerEvent): void {
    cancelAnimationFrame(this.glide);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignoruj */
    }
    this.pointers.set(e.pointerId, e);
    const { x, y } = this.local(e);
    this.downAt = { x, y, time: Date.now() };
    if (this.longPress) clearTimeout(this.longPress);

    if (this.pointers.size === 2) {
      const [p, q] = [...this.pointers.values()];
      const a = this.local(p);
      const b = this.local(q);
      this.cancelDrawDrag();
      this.drag = { kind: 'pinch', d0: Math.abs(a.x - b.x) || 1, from0: this.from, to0: this.to, mid: this.iOf((a.x + b.x) / 2) };
      return;
    }
    if (this.pointers.size > 2) return;

    const reg = this.region(x, y);
    if (reg === 'price') {
      const now = Date.now();
      if (now - this.lastTapPriceAxis < 320) {
        this.auto = true;
        this.draw();
      }
      this.lastTapPriceAxis = now;
      this.drag = { kind: 'price', y0: y, min0: this.yMin, max0: this.yMax };
      return;
    }
    if (reg === 'time') {
      this.drag = { kind: 'time', x0: x, from0: this.from, to0: this.to, moved: false };
      return;
    }
    if (reg === 'pane') {
      this.drag = { kind: 'pan', x0: x, from0: this.from, to0: this.to, y0: y, min0: this.yMin, max0: this.yMax, moved: false };
      return;
    }

    if (this.opts.tools && TEMP_TOOLS.has(this.tool)) {
      const i = this.iOf(x);
      const p = this.pOf(y);
      this.sel = { kind: this.tool === 'zoom' ? 'zoom' : 'ai', i0: i, i1: i, p0: p, p1: p };
      this.drag = { kind: 'sel' };
      this.draw();
      return;
    }
    if (this.opts.tools && this.tool !== 'cursor') {
      this.startOrFinishDrawing(x, y);
      return;
    }
    if (this.cursorStyle === 'eraser' && this.opts.tools) {
      const h = this.hitDrawing(x, y);
      if (h && !h.d.locked) {
        this.snapshot();
        this.all = this.all.filter((d) => d.id !== h.d.id);
        saveDrawings(this.all);
        this.select(null);
        this.draw();
        return;
      }
    }
    if (this.cursorStyle === 'demo' || this.cursorStyle === 'magic') {
      this.cross = null;
      this.trail.push({ x, y, at: Date.now() });
      this.drag = { kind: 'trail' };
      this.draw();
      return;
    }

    const hit = this.opts.tools ? this.hitDrawing(x, y) : null;
    if (hit) {
      this.select(hit.d.id);
      if (!hit.d.locked) {
        this.snapshot();
        this.drag =
          hit.handle >= 0
            ? { kind: 'handle', id: hit.d.id, idx: hit.handle }
            : { kind: 'move', id: hit.d.id, start: this.anchorAt(x, y), orig: hit.d.pts.map((p) => ({ ...p })) };
      }
      this.draw();
      return;
    }

    this.drag = { kind: 'pan', x0: x, from0: this.from, to0: this.to, y0: y, min0: this.yMin, max0: this.yMax, moved: false };
    if (e.pointerType !== 'mouse') {
      this.longPress = window.setTimeout(() => {
        if (this.drag && this.drag.kind === 'pan' && !this.drag.moved) {
          this.drag = { kind: 'cross' };
          this.crossLong = true;
          this.cross = { x, y };
          this.draw();
        }
      }, 380);
    }
  }

  private startOrFinishDrawing(x: number, y: number): void {
    const a = this.anchorAt(x, y);
    if (this.pending) {
      const d = this.all.find((k) => k.id === this.pending);
      if (d) d.pts[d.pts.length - 1] = a;
      this.drag = { kind: 'draw', id: this.pending };
      this.draw();
      return;
    }
    this.snapshot();
    const type = this.tool as DrawingType;
    const n = toolPoints(type);
    const d: Drawing = {
      id: Math.random().toString(36).slice(2, 10),
      type,
      pts: n === 1 || n === 0 ? [a] : [a, { ...a }],
      tf: this.opts.timeframe,
      pair: this.opts.pair ?? 'BTC/USD',
      color: type === 'hline' || type === 'hray' ? COLORS[1] : type === 'measure' ? undefined : COLORS[0],
    };
    this.all.push(d);
    if (n === 1) {
      this.finishDrawing(d.id);
      return;
    }
    this.drag = { kind: 'draw', id: d.id };
    this.draw();
  }

  private finishDrawing(id: string): void {
    this.pending = null;
    if (!this.opts.keepDrawing) this.tool = 'cursor';
    const d = this.all.find((k) => k.id === id);
    if (d && (d.type === 'long' || d.type === 'short') && d.pts.length === 2) {
      // stop symetrycznie do celu (R:R 1:1), można przesunąć uchwytem
      d.pts.push({ t: d.pts[0].t, p: d.pts[0].p - (d.pts[1].p - d.pts[0].p) });
    }
    if (d && d.type === 'barpattern' && d.pts.length >= 2 && this.bars.length) {
      // zapamiętujemy świece z zaznaczonego zakresu; kopia leży najpierw dokładnie na nich
      const i0 = Math.max(0, Math.round(Math.min(this.indexOf(d.pts[0].t), this.indexOf(d.pts[1].t))));
      const i1 = Math.min(this.bars.length - 1, Math.round(Math.max(this.indexOf(d.pts[0].t), this.indexOf(d.pts[1].t))));
      if (i1 - i0 >= 1) {
        d.src = captureSource(this.bars, i0, i1);
        d.mode = d.mode ?? 'hl';
        d.pts = [{ t: this.bars[i0].t, p: this.bars[i0].o }, { t: this.bars[i1].t, p: this.bars[i1].c }];
      } else this.all = this.all.filter((k) => k.id !== d.id);
    }
    saveDrawings(this.all);
    this.select(id);
    this.opts.onToolDone?.();
    if (d && (TEXT_TOOLS.has(d.type) || EMOJI_TOOLS.has(d.type))) this.opts.onText?.(d);
    this.draw();
  }

  private finishSel(): void {
    const s = this.sel;
    this.sel = null;
    this.tool = 'cursor';
    if (s) {
      const i0 = Math.min(s.i0, s.i1);
      const i1 = Math.max(s.i0, s.i1);
      if (s.kind === 'zoom' && i1 - i0 >= 2) {
        this.zoomStack.push({ from: this.from, to: this.to, auto: this.auto, yMin: this.yMin, yMax: this.yMax });
        this.from = i0;
        this.to = i1;
        const lo = Math.min(s.p0, s.p1);
        const hi = Math.max(s.p0, s.p1);
        // pionowo powiększamy tylko, gdy zaznaczenie ma sensowną wysokość
        if (hi > lo && Math.abs(this.yOf(hi) - this.yOf(lo)) > 20) {
          this.auto = false;
          this.yMin = lo;
          this.yMax = hi;
        } else this.auto = true;
        this.clampView();
        this.emitRange();
      } else if (s.kind === 'ai' && i1 - i0 >= 1) {
        const t0 = this.timeOf(i0);
        const t1 = this.timeOf(i1);
        this.aiBand = { t0, t1 };
        this.opts.onAiRange?.(t0, t1);
      }
    }
    this.opts.onToolDone?.();
    this.draw();
  }

  private cancelDrawDrag(): void {
    if (this.longPress) clearTimeout(this.longPress);
    if (this.drag && (this.drag.kind === 'move' || this.drag.kind === 'handle')) saveDrawings(this.all);
  }

  /**
   * Pionowy ruch palca przewija do paneli wskaźników. Na samym wykresie tylko przy automatycznej skali:
   * po ręcznym ustawieniu skali pionowy ruch przesuwa cenę (przewija wtedy oś czasu i panele).
   */
  private wantsScroll(g: Drag, x: number, y: number): boolean {
    if (!this.scrollMax || !((g.kind === 'pan' || g.kind === 'time') && !g.moved)) return false;
    if (Math.abs(y - this.downAt.y) <= Math.abs(x - this.downAt.x) * 1.2) return false;
    return this.auto || this.region(this.downAt.x, this.downAt.y) !== 'plot';
  }

  private onMove(e: PointerEvent): void {
    const { x, y } = this.local(e);
    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') {
        const rg = this.region(x, y);
        this.cross = rg === 'plot' || (rg === 'pane' && x < this.plotW) ? { x, y } : null;
        if (this.pending) {
          const d = this.all.find((k) => k.id === this.pending);
          if (d) d.pts[d.pts.length - 1] = this.anchorAt(x, y);
        }
        this.draw();
      }
      return;
    }
    this.pointers.set(e.pointerId, e);
    const g = this.drag;
    if (!g) return;
    const moved = Math.hypot(x - this.downAt.x, y - this.downAt.y) > 6;
    if (moved && this.longPress) {
      clearTimeout(this.longPress);
      this.longPress = null;
    }
    if (moved && this.wantsScroll(g, x, y)) {
      this.opts.onEvent?.(null, x, y);
      this.cross = null;
      this.drag = { kind: 'scroll', y0: e.clientY, top0: this.host.scrollTop, lastY: e.clientY, lastT: e.timeStamp, v: 0 };
      return;
    }

    switch (g.kind) {
      case 'scroll': {
        this.host.scrollTop = g.top0 + g.y0 - e.clientY;
        const dt = e.timeStamp - g.lastT;
        if (dt > 0) {
          g.v = 0.6 * ((g.lastY - e.clientY) / dt) + 0.4 * g.v;
          g.lastY = e.clientY;
          g.lastT = e.timeStamp;
        }
        return;
      }
      case 'pinch': {
        if (this.pointers.size < 2) return;
        const [p, q] = [...this.pointers.values()];
        const a = this.local(p);
        const b = this.local(q);
        const d = Math.abs(a.x - b.x) || 1;
        const k = g.d0 / d;
        const span = (g.to0 - g.from0) * k;
        const midX = (a.x + b.x) / 2;
        this.from = g.mid - (midX / this.plotW) * span;
        this.to = this.from + span;
        this.clampView();
        break;
      }
      case 'pan': {
        if (!moved && !g.moved) return;
        if (!g.moved) this.opts.onEvent?.(null, x, y);
        g.moved = true;
        this.cross = null;
        const di = ((x - g.x0) / this.plotW) * (g.to0 - g.from0);
        this.from = g.from0 - di;
        this.to = g.to0 - di;
        this.clampView();
        if (!this.auto && g.y0 < this.plotH) {
          const a = this.tr(g.min0);
          const b = this.tr(g.max0);
          const dv = ((y - g.y0) / (this.plotH - 16)) * (b - a);
          this.yMin = this.untr(a + dv);
          this.yMax = this.untr(b + dv);
        }
        break;
      }
      case 'price': {
        const k = Math.exp((y - g.y0) * 0.006);
        const a = this.tr(g.min0);
        const b = this.tr(g.max0);
        const mid = (a + b) / 2;
        const half = ((b - a) / 2) * k;
        this.auto = false;
        this.yMin = this.untr(mid - half);
        this.yMax = this.untr(mid + half);
        break;
      }
      case 'time': {
        if (!moved && !g.moved) return;
        g.moved = true;
        const k = Math.exp(-(x - g.x0) * 0.006);
        const span = (g.to0 - g.from0) * k;
        this.to = g.to0;
        this.from = g.to0 - span;
        this.clampView();
        break;
      }
      case 'cross':
        this.cross = { x, y };
        break;
      case 'sel':
        if (this.sel) {
          this.sel.i1 = this.iOf(x);
          this.sel.p1 = this.pOf(y);
        }
        break;
      case 'trail':
        this.trail.push({ x, y, at: Date.now() });
        break;
      case 'draw': {
        const d = this.all.find((k) => k.id === g.id);
        if (!d) break;
        if (toolPoints(d.type) === 0) {
          const last = this.pt(d.pts[d.pts.length - 1]);
          if (Math.hypot(last.x - x, last.y - y) > 3) d.pts.push({ t: this.timeOf(this.iOf(x)), p: this.pOf(y) });
        } else if (d.pts.length > 1) d.pts[d.pts.length - 1] = this.anchorAt(x, y);
        break;
      }
      case 'move': {
        const d = this.all.find((k) => k.id === g.id);
        if (!d) break;
        const now = this.anchorAt(x, y);
        const di = this.indexOf(now.t) - this.indexOf(g.start.t);
        const a0 = this.tr(g.start.p);
        const dv = this.tr(now.p) - a0;
        d.pts = g.orig.map((p) => ({ t: this.timeOf(this.indexOf(p.t) + di), p: this.untr(this.tr(p.p) + dv) }));
        break;
      }
      case 'handle': {
        const d = this.all.find((k) => k.id === g.id);
        if (!d) break;
        const a = this.anchorAt(x, y);
        d.pts[g.idx] = d.type === 'hline' ? { t: d.pts[0].t, p: a.p } : d.type === 'vline' ? { t: a.t, p: d.pts[0].p } : a;
        break;
      }
    }
    this.draw();
  }

  private onUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.longPress) {
      clearTimeout(this.longPress);
      this.longPress = null;
    }
    const g = this.drag;
    const { x, y } = this.local(e);
    const tap = Math.hypot(x - this.downAt.x, y - this.downAt.y) < 6 && Date.now() - this.downAt.time < 350;

    if (g?.kind === 'pinch') {
      this.drag = null;
      if (this.pointers.size === 1) {
        const [p] = [...this.pointers.values()];
        const q = this.local(p);
        this.downAt = { x: q.x, y: q.y, time: Date.now() };
        this.drag = { kind: 'pan', x0: q.x, from0: this.from, to0: this.to, y0: q.y, min0: this.yMin, max0: this.yMax, moved: true };
      }
      this.emitRange();
      return;
    }
    if (this.pointers.size) return;
    this.drag = null;

    if (g?.kind === 'scroll') {
      if (e.type === 'pointerup' && e.timeStamp - g.lastT < 80 && Math.abs(g.v) > 0.1) this.startGlide(g.v);
      this.draw();
      return;
    }
    if (g?.kind === 'sel') {
      this.finishSel();
      return;
    }
    if (g?.kind === 'trail') {
      this.draw();
      return;
    }
    if (g?.kind === 'draw') {
      const d = this.all.find((k) => k.id === g.id);
      const n = d ? toolPoints(d.type) : 2;
      if (d && n < 0) {
        // ścieżka i polilinia: koniec ponownym dotknięciem ostatniego punktu (polilinia: pierwszego, wtedy się zamyka)
        const P = d.pts.map((q) => this.pt(q));
        const last = P[P.length - 1];
        const prev = P[P.length - 2];
        if (tap && !this.pending && d.pts.length === 2) this.pending = g.id;
        else if (d.pts.length >= 3 && prev && Math.hypot(last.x - prev.x, last.y - prev.y) < 14) {
          d.pts.pop();
          this.finishDrawing(g.id);
        } else if (d.type === 'polyline' && d.pts.length >= 4 && Math.hypot(last.x - P[0].x, last.y - P[0].y) < 14) {
          d.pts.pop();
          d.closed = true;
          this.finishDrawing(g.id);
        } else {
          d.pts.push({ ...d.pts[d.pts.length - 1] });
          this.pending = g.id;
        }
        this.draw();
        return;
      }
      if (!d || n === 0) {
        if (d && d.pts.length < 2) this.all = this.all.filter((k) => k !== d);
        else this.finishDrawing(g.id);
      } else if (tap && !this.pending) {
        this.pending = g.id; // kolejny punkt kolejnym dotknięciem
      } else if (d.pts.length < n) {
        d.pts.push({ ...d.pts[d.pts.length - 1] });
        this.pending = g.id;
      } else {
        this.finishDrawing(g.id);
      }
      this.draw();
      return;
    }
    if (g?.kind === 'move' || g?.kind === 'handle') {
      saveDrawings(this.all);
      this.draw();
      return;
    }
    if (g?.kind === 'pan') {
      if (tap && this.pickCb && this.bars.length) {
        const i = Math.max(0, Math.min(this.bars.length - 1, Math.round(this.iOf(x))));
        const cb = this.pickCb;
        this.pickCb = null;
        cb(this.bars[i].t);
        return;
      }
      if (tap) {
        const ev = this.hitEvent(x, y);
        if (ev) {
          this.cross = null;
          this.opts.onEvent?.(ev, x, y);
          this.draw();
          return;
        }
        this.opts.onEvent?.(null, x, y);
        this.select(null);
        this.crossLong = false;
        this.cross = this.cross || this.cursorStyle === 'arrow' || this.cursorStyle === 'eraser' ? null : { x, y };
      }
      this.emitRange();
      this.draw();
      return;
    }
    if (g?.kind === 'cross' && e.pointerType !== 'mouse') {
      // krzyż zostaje po puszczeniu, znika przy następnym dotknięciu
    }
    this.emitRange();
    this.draw();
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const { x, y } = this.local(e);
    if (this.scrollMax && this.region(x, y) === 'pane') {
      this.host.scrollTop += e.deltaY;
      return;
    }
    const k = e.deltaY > 0 ? 1.12 : 1 / 1.12;
    if (this.region(x, y) === 'price') {
      const a = this.tr(this.yMin);
      const b = this.tr(this.yMax);
      const mid = (a + b) / 2;
      const half = ((b - a) / 2) * k;
      this.auto = false;
      this.yMin = this.untr(mid - half);
      this.yMax = this.untr(mid + half);
    } else {
      const at = this.iOf(Math.min(x, this.plotW));
      this.from = at - (at - this.from) * k;
      this.to = at + (this.to - at) * k;
      this.clampView();
      this.emitRange();
    }
    this.draw();
  }

  private emitRange(): void {
    this.opts.onRange?.(this.timeOf(this.from), this.timeOf(this.to));
  }

  // -------------------------------------------------------------- rysowanie

  draw(): void {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => this.paint());
  }

  private pathVals(vals: (number | null)[], a: number, b: number, y: (v: number) => number): void {
    const c = this.ctx;
    c.beginPath();
    let on = false;
    for (let i = a; i <= b; i++) {
      const v = vals[i];
      if (v == null || !Number.isFinite(v)) {
        on = false;
        continue;
      }
      const px = this.xOf(i);
      const py = y(v);
      if (!on) {
        c.moveTo(px, py);
        on = true;
      } else c.lineTo(px, py);
    }
  }

  private paintOverlay(o: IndOut, a: number, b0: number, y: (v: number) => number): void {
    const c = this.ctx;
    // linie mogą sięgać w przyszłość (prognoza): rysuj do prawej krawędzi widoku
    const bx = Math.ceil(this.to) + 1;
    for (const band of o.bands ?? []) {
      const b = Math.min(Math.max(band.upper.length, band.lower.length) - 1, bx);
      const runs: { x: number; u: number; l: number }[][] = [[]];
      for (let i = a; i <= b; i++) {
        const u = band.upper[i];
        const l = band.lower[i];
        if (u == null || l == null) {
          if (runs[runs.length - 1].length) runs.push([]);
          continue;
        }
        runs[runs.length - 1].push({ x: this.xOf(i), u: y(u), l: y(l) });
      }
      c.fillStyle = band.color;
      for (const pts of runs) {
        if (pts.length < 2) continue;
        c.beginPath();
        pts.forEach((q, k) => (k ? c.lineTo(q.x, q.u) : c.moveTo(q.x, q.u)));
        for (let k = pts.length - 1; k >= 0; k--) c.lineTo(pts[k].x, pts[k].l);
        c.closePath();
        c.fill();
      }
    }
    const b = b0;
    for (const bx of o.boxes ?? []) {
      if (bx.i1 < a || bx.i0 > b) continue;
      const x0 = this.xOf(bx.i0);
      const x1 = this.xOf(bx.i1);
      const y0 = y(bx.top);
      const y1 = y(bx.bot);
      c.fillStyle = bx.color;
      c.fillRect(x0, Math.min(y0, y1), Math.max(1, x1 - x0), Math.max(1, Math.abs(y1 - y0)));
    }
    for (const sg of o.segs ?? []) {
      if (sg.i1 < a || sg.i0 > b) continue;
      const yy = Math.round(y(sg.y)) + 0.5;
      c.strokeStyle = sg.color;
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(this.xOf(sg.i0), yy);
      c.lineTo(this.xOf(sg.i1), yy);
      c.stroke();
    }
    if (o.hist) {
      const bw = Math.max(1, (this.plotW / (this.to - this.from)) * 0.6);
      const y0 = y(0);
      for (let i = a; i <= b; i++) {
        const v = o.hist.vals[i];
        if (v == null) continue;
        c.fillStyle = v >= 0 ? o.hist.up : o.hist.down;
        const yv = y(v);
        c.fillRect(this.xOf(i) - bw / 2, Math.min(y0, yv), bw, Math.max(1, Math.abs(yv - y0)));
      }
    }
    for (const lb of o.labels ?? []) {
      if (lb.i < a || lb.i > b) continue;
      const x = this.xOf(lb.i);
      const yy = y(lb.y);
      c.font = '700 10px Roboto, system-ui, sans-serif';
      const w = c.measureText(lb.text).width + 10;
      const x0 = Math.max(2, Math.min(this.plotW - w - 2, x - w / 2));
      const top = lb.below ? yy + 8 : yy - 26;
      c.fillStyle = lb.color;
      c.beginPath();
      c.roundRect(x0, top, w, 18, 4);
      c.fill();
      this.label(lb.text, x0 + w / 2, top + 9, 'center', '#ffffff', 10);
    }
    for (const l of o.lines) {
      if (l.hidden) continue;
      this.pathVals(l.vals, a, Math.min(l.vals.length - 1, bx), y);
      c.strokeStyle = l.color;
      c.lineWidth = l.width ?? 1.3;
      c.setLineDash(l.dash ?? []);
      c.stroke();
      c.setLineDash([]);
    }
  }

  private paintProfile(ai: ActiveIndicator, a: number, b: number): void {
    const rows = ai.params.rows ?? 30;
    const vp = volumeProfile(this.bars, Math.max(0, Math.ceil(this.from)), Math.min(this.bars.length - 1, Math.floor(this.to)), rows);
    if (!vp) return;
    void a;
    void b;
    const c = this.ctx;
    const max = Math.max(...vp.vol) || 1;
    const wMax = this.plotW * 0.28;
    for (let r = 0; r < rows; r++) {
      const yTop = this.yOf(vp.lo + (r + 1) * vp.step);
      const yBot = this.yOf(vp.lo + r * vp.step);
      const w = (vp.vol[r] / max) * wMax;
      c.fillStyle = r === vp.poc ? 'rgba(245,158,11,.45)' : 'rgba(148,163,184,.18)';
      c.fillRect(this.plotW - w, Math.min(yTop, yBot) + 0.5, w, Math.max(1, Math.abs(yBot - yTop) - 1));
    }
    const pocY = this.yOf(vp.lo + (vp.poc + 0.5) * vp.step);
    c.strokeStyle = 'rgba(245,158,11,.8)';
    c.setLineDash([4, 3]);
    c.beginPath();
    c.moveTo(0, pocY);
    c.lineTo(this.plotW, pocY);
    c.stroke();
    c.setLineDash([]);
    this.label('POC', 6, pocY - 8, 'left', '#f59e0b', 10);
  }

  private paintPanes(a: number, b: number, col: Record<string, string>): void {
    const panes = this.panes;
    if (!panes.length) return;
    const c = this.ctx;
    const top0 = this.plotH + AXIS_H;
    const h = this.paneTotal / panes.length;
    const pw = this.plotW;
    const ci = this.cross ? Math.max(0, Math.min(this.bars.length - 1, Math.round(this.iOf(this.cross.x)))) : this.bars.length - 1;
    panes.forEach((p, k) => {
      const y0 = top0 + k * h;
      const o = p.out;
      let lo = Infinity;
      let hi = -Infinity;
      if (o.range) [lo, hi] = o.range;
      else {
        const scan = (v: number | null | undefined) => {
          if (v == null || !Number.isFinite(v)) return;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        };
        for (let i = Math.max(0, a); i <= b; i++) {
          for (const l of o.lines) if (!l.hidden) scan(l.vals[i]);
          scan(o.hist?.vals[i]);
        }
        if (!Number.isFinite(lo)) {
          lo = 0;
          hi = 1;
        }
        const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
        lo -= pad;
        hi += pad;
      }
      const yv = (v: number) => y0 + 6 + ((hi - v) / (hi - lo || 1)) * (h - 12);
      c.fillStyle = col.bg;
      c.fillRect(0, y0, this.W, h);
      c.strokeStyle = col.grid;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, y0 + 0.5);
      c.lineTo(this.W, y0 + 0.5);
      c.moveTo(pw + 0.5, y0);
      c.lineTo(pw + 0.5, y0 + h);
      c.stroke();
      c.save();
      c.beginPath();
      c.rect(0, y0, pw, h);
      c.clip();
      for (const hl of o.hlines ?? []) {
        if (hl.y < lo || hl.y > hi) continue;
        c.strokeStyle = hl.color;
        c.setLineDash([3, 3]);
        c.beginPath();
        c.moveTo(0, yv(hl.y));
        c.lineTo(pw, yv(hl.y));
        c.stroke();
        c.setLineDash([]);
      }
      this.paintOverlay(o, a, b, yv);
      if (this.cross) {
        c.strokeStyle = col.t2;
        c.setLineDash([3, 3]);
        c.beginPath();
        c.moveTo(this.cross.x, y0);
        c.lineTo(this.cross.x, y0 + h);
        c.stroke();
        c.setLineDash([]);
      }
      c.restore();
      // etykieta: nazwa + wartości w miejscu krzyża
      const shown = o.lines.filter((l) => !l.hidden);
      const parts = shown.map((l) => {
        const v = l.vals[ci];
        return v == null ? '' : `${l.name} ${this.short(v)}`;
      });
      this.label([p.name, ...parts.filter(Boolean)].join('  '), 6, y0 + 10, 'left', '#ffffff', 10);
      for (const v of [hi - (hi - lo) * 0.1, lo + (hi - lo) * 0.1]) this.label(this.short(v), this.W - 6, yv(v), 'right', col.t2, 10);
      const last = shown[0]?.vals[ci];
      if (last != null) this.pill(this.short(last), pw + 2, Math.max(y0 + 9, Math.min(y0 + h - 9, yv(last))), shown[0].color);
    });
  }

  private dateText(t: number): string {
    const d = new Date(t);
    const day = d.toLocaleDateString('pl-PL');
    const step = this.barStep();
    if (step >= 864e5 * 0.9 && !(this.opts.timeframe ?? '').startsWith('R')) return day;
    const hm = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: step < 60_000 ? '2-digit' : undefined });
    return `${day} ${hm}`;
  }

  private short(v: number): string {
    const a = Math.abs(v);
    const d = a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : 3;
    return v.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  private fmt(p: number): string {
    if (Math.abs(p) < 1e-12) p = 0;
    const d = this.opts.decimals ?? (p >= 1000 ? 0 : p >= 10 ? 2 : 4);
    return p.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /** Biały tekst z delikatną czarną obwódką. */
  private label(text: string, x: number, y: number, align: CanvasTextAlign = 'left', color = '#ffffff', size = 11): void {
    const c = this.ctx;
    c.font = `600 ${size}px Roboto, system-ui, sans-serif`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(0,0,0,.85)';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }

  /** Pasek zdarzeń: ⚡ wiadomości i kółka z liczbą wydarzeń makro (jak w TradingView). */
  private paintEvents(pw: number, ph: number, col: { grid: string; text: string; down: string }): void {
    const c = this.ctx;
    const top = ph - EV_H;
    const cy = top + EV_H / 2;
    c.strokeStyle = col.grid;
    c.beginPath();
    c.moveTo(0, top + 0.5);
    c.lineTo(pw, top + 0.5);
    c.stroke();
    const bg = css('--s', '#111b2b');
    // starsze najpierw, żeby najnowsze leżały na wierzchu
    const list = [...(this.opts.events ?? [])].sort((a, b) => (a.kind === b.kind ? a.t - b.t : a.kind === 'news' ? 1 : -1));
    for (const ev of list) {
      const x = this.evX(ev);
      if (x < -EV_R || x > pw + EV_R) continue;
      const color = ev.color ?? (ev.kind === 'news' ? '#b05ce0' : col.down);
      c.globalAlpha = ev.past ? 0.55 : 1;
      c.fillStyle = bg;
      c.beginPath();
      c.arc(x, cy, EV_R, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = color;
      c.stroke();
      c.lineWidth = 1;
      if (ev.kind === 'news') {
        // błyskawica
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(x + 1.2, cy - 6);
        c.lineTo(x - 3.6, cy + 1);
        c.lineTo(x - 0.2, cy + 1);
        c.lineTo(x - 1.4, cy + 6);
        c.lineTo(x + 3.6, cy - 1.2);
        c.lineTo(x + 0.2, cy - 1.2);
        c.closePath();
        c.fill();
      } else {
        if (!ev.past) {
          c.fillStyle = color;
          c.beginPath();
          c.arc(x, cy, EV_R - 2.2, 0, Math.PI * 2);
          c.fill();
        }
        c.font = '700 10px Roboto, system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = ev.past ? color : '#ffffff';
        c.fillText(String(Math.min(ev.count ?? 1, 99)), x, cy + 0.5);
      }
      c.globalAlpha = 1;
    }
  }

  /** Dymek z wartościami świecy przy palcu (po dłuższym naciśnięciu). */
  private paintValueTip(k: Bar, x: number, y: number, pw: number, ph: number): void {
    const c = this.ctx;
    const ch = ((k.c - k.o) / (k.o || 1)) * 100;
    const rows: Array<[string, string]> = [
      ['Data', this.dateText(k.t)],
      ['Otwarcie', this.fmt(k.o)],
      ['Maks.', this.fmt(k.h)],
      ['Min.', this.fmt(k.l)],
      ['Zamknięcie', this.fmt(k.c)],
      ['Zmiana', `${ch >= 0 ? '+' : ''}${ch.toFixed(2).replace('.', ',')}%`],
    ];
    if (k.v) rows.push(['Wolumen', this.short(k.v)]);
    const w = 150;
    const h = rows.length * 16 + 10;
    const bx = x + 18 + w > pw ? x - 18 - w : x + 18;
    const by = Math.max(4, Math.min(ph - h - 4, y - h - 14));
    c.fillStyle = 'rgba(17,27,43,.94)';
    c.strokeStyle = 'rgba(127,140,161,.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(bx, by, w, h, 8);
    c.fill();
    c.stroke();
    rows.forEach(([l, v], i) => {
      this.label(l, bx + 8, by + 13 + i * 16, 'left', '#9aa6b8', 11);
      this.label(v, bx + w - 8, by + 13 + i * 16, 'right', i === 5 ? (ch >= 0 ? '#24c58a' : '#e45d68') : '#ffffff', 11);
    });
  }

  private pill(text: string, x: number, y: number, bg: string, align: 'right' | 'center' = 'right'): void {
    const c = this.ctx;
    c.font = '600 11px Roboto, system-ui, sans-serif';
    const w = c.measureText(text).width + 10;
    const x0 = align === 'right' ? x : x - w / 2;
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(x0, y - 9, w, 18, 4);
    c.fill();
    this.label(text, x0 + w / 2, y, 'center');
  }

  private paint(): void {
    const c = this.ctx;
    const W = this.W;
    const H = this.H;
    const pw = this.plotW;
    const ph = this.plotH;
    const col = {
      bg: css('--s', '#111b2b'),
      grid: css('--d', '#223047'),
      text: css('--t3', '#7f8ca1'),
      up: css('--ok', '#24c58a'),
      down: css('--er', '#e45d68'),
      p: css('--p', '#318ce7'),
      wa: css('--wa', '#e5a33b'),
      t2: css('--t2', '#a7b2c3'),
    };
    c.clearRect(0, 0, W, H);
    if (!this.bars.length) {
      this.label('Brak danych dla tego wykresu', 12, ph / 2, 'left', col.t2, 13);
      return;
    }
    this.autoscale();

    // siatka cen
    c.lineWidth = 1;
    const ticks = this.priceTicks();
    c.strokeStyle = col.grid;
    for (const p of ticks) {
      const y = Math.round(this.yOf(p)) + 0.5;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(pw, y);
      c.stroke();
    }

    // siatka czasu + etykiety dat
    const tticks = this.timeTicks();
    for (const tk of tticks) {
      const x = Math.round(this.xOf(tk.i)) + 0.5;
      c.strokeStyle = col.grid;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, ph);
      c.stroke();
    }

    c.save();
    c.beginPath();
    c.rect(0, 0, pw, ph);
    c.clip();

    // markery (np. halvingi, wybory)
    for (const m of this.opts.markers ?? []) {
      const x = this.xOf(this.indexOf(m.t));
      if (x < -40 || x > pw + 40) continue;
      c.strokeStyle = col.text;
      c.setLineDash([2, 4]);
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, ph);
      c.stroke();
      c.setLineDash([]);
      this.pill(m.label, x, ph - 14 - this.evReserve, 'rgba(49,140,231,.55)', 'center');
    }

    const a = Math.max(0, Math.floor(this.from) - 1);
    const b = Math.min(this.bars.length - 1, Math.ceil(this.to) + 1);
    const bw = pw / (this.to - this.from);

    // tła, pionowe linie i kolory świec z wskaźników
    let barCol: (string | null)[] | null = null;
    for (const k of this.indOut) {
      if (k.kind !== 'overlay') continue;
      const o = k.out;
      if (o.bg) {
        for (let i = a; i <= b; i++) {
          const g = o.bg[i];
          if (!g) continue;
          c.fillStyle = g;
          c.fillRect(this.xOf(i) - bw / 2, 0, bw + 0.5, ph);
        }
      }
      for (const v of o.vlines ?? []) {
        const x = this.xOf(v.i);
        if (x < -40 || x > pw + 40) continue;
        c.strokeStyle = v.color;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, ph);
        c.stroke();
        c.setLineDash([]);
        this.pill(v.text, x, 34, 'rgba(0,0,0,.75)', 'center');
      }
      if (o.barColors) barCol = o.barColors;
    }

    // wolumen
    if (this.opts.mode === 'candles') {
      let vmax = 0;
      for (let i = a; i <= b; i++) vmax = Math.max(vmax, this.bars[i].v);
      for (let i = a; i <= b; i++) {
        const k = this.bars[i];
        const h = vmax ? (k.v / vmax) * ph * 0.16 : 0;
        c.fillStyle = k.c >= k.o ? col.up : col.down;
        c.globalAlpha = 0.25;
        c.fillRect(this.xOf(i) - Math.max(0.5, bw * 0.35), ph - this.evReserve - h, Math.max(1, bw * 0.7), h);
      }
      c.globalAlpha = 1;
    }

    if (this.opts.mode === 'line') {
      c.beginPath();
      for (let i = a; i <= b; i++) {
        const x = this.xOf(i);
        const y = this.yOf(this.bars[i].c);
        if (i === a) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.strokeStyle = col.p;
      c.lineWidth = 2;
      c.stroke();
      c.lineTo(this.xOf(b), ph - this.evReserve);
      c.lineTo(this.xOf(a), ph - this.evReserve);
      c.closePath();
      c.fillStyle = col.p;
      c.globalAlpha = 0.1;
      c.fill();
      c.globalAlpha = 1;
    } else {
      // świece: korpus i obwódka w kolorze świecy
      for (let i = a; i <= b; i++) {
        const k = this.bars[i];
        const color = barCol?.[i] ?? (k.c >= k.o ? col.up : col.down);
        const x = this.xOf(i);
        c.strokeStyle = color;
        c.fillStyle = color;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(Math.round(x) + 0.5, this.yOf(k.h));
        c.lineTo(Math.round(x) + 0.5, this.yOf(k.l));
        c.stroke();
        const yo = this.yOf(k.o);
        const yc = this.yOf(k.c);
        const w = Math.max(1, bw * 0.7);
        const top = Math.min(yo, yc);
        const hgt = Math.max(1, Math.abs(yo - yc));
        c.fillRect(x - w / 2, top, w, hgt);
        if (w > 3) c.strokeRect(x - w / 2 + 0.5, top + 0.5, w - 1, Math.max(0, hgt - 1));
      }
    }

    // warstwy średnich
    const L = this.opts.layers;
    const lines: [keyof LayerFlags, string, number[]][] = [
      ['sma20', col.p, []],
      ['ema21', col.wa, []],
      ['sma50', col.t2, [5, 3]],
      ['sma150', '#22d3ee', [2, 3]],
      ['sma200', '#a78bfa', []],
    ];
    if (L?.bmsb) {
      // Wstęga wsparcia hossy: obszar między SMA 20 i EMA 21 (Benjamin Cowen).
      const s1 = this.series.sma20;
      const s2 = this.series.ema21;
      const up: { x: number; y: number }[] = [];
      const dn: { x: number; y: number }[] = [];
      for (let i = a; i <= b; i++) {
        const v1 = s1?.[i];
        const v2 = s2?.[i];
        if (v1 == null || v2 == null) continue;
        up.push({ x: this.xOf(i), y: this.yOf(Math.max(v1, v2)) });
        dn.push({ x: this.xOf(i), y: this.yOf(Math.min(v1, v2)) });
      }
      if (up.length > 1) {
        c.beginPath();
        up.forEach((q, k) => (k ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
        for (let k = dn.length - 1; k >= 0; k--) c.lineTo(dn[k].x, dn[k].y);
        c.closePath();
        c.fillStyle = 'rgba(36,197,138,.22)';
        c.fill();
        c.strokeStyle = 'rgba(36,197,138,.8)';
        c.lineWidth = 1;
        c.beginPath();
        up.forEach((q, k) => (k ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
        c.stroke();
        c.beginPath();
        dn.forEach((q, k) => (k ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
        c.stroke();
      }
    }
    if (L) {
      for (const [key, color, dash] of lines) {
        if (!L[key]) continue;
        const s = this.series[key];
        c.beginPath();
        let started = false;
        for (let i = a; i <= b; i++) {
          const v = s?.[i];
          if (v == null) continue;
          const x = this.xOf(i);
          const y = this.yOf(v);
          if (!started) {
            c.moveTo(x, y);
            started = true;
          } else c.lineTo(x, y);
        }
        c.strokeStyle = color;
        c.lineWidth = 1.6;
        c.setLineDash(dash);
        c.stroke();
        c.setLineDash([]);
      }
    }

    // wskaźniki na wykresie ceny
    for (const k of this.indOut) {
      if (k.kind === 'overlay') this.paintOverlay(k.out, a, b, (v) => this.yOf(v));
      if (k.kind === 'profile') this.paintProfile(k.a, a, b);
    }

    // rysunki
    if (!this.hidden && this.opts.tools) for (const d of this.visibleDrawings()) this.paintDrawing(d, col);

    // zaznaczenie powiększania / Zakresu AI i pasek Zakresu AI
    if (this.sel) {
      const x0 = this.xOf(Math.min(this.sel.i0, this.sel.i1));
      const x1 = this.xOf(Math.max(this.sel.i0, this.sel.i1));
      c.fillStyle = this.sel.kind === 'ai' ? 'rgba(167,139,250,.18)' : 'rgba(49,140,231,.16)';
      if (this.sel.kind === 'ai') c.fillRect(x0, 0, x1 - x0, ph);
      else {
        const y0 = this.yOf(Math.max(this.sel.p0, this.sel.p1));
        const y1 = this.yOf(Math.min(this.sel.p0, this.sel.p1));
        c.fillRect(x0, y0, x1 - x0, y1 - y0);
        c.strokeStyle = col.p;
        c.setLineDash([4, 3]);
        c.strokeRect(x0, y0, x1 - x0, y1 - y0);
        c.setLineDash([]);
      }
    }
    if (this.aiBand) {
      const x0 = this.xOf(this.indexOf(this.aiBand.t0));
      const x1 = this.xOf(this.indexOf(this.aiBand.t1));
      c.fillStyle = 'rgba(167,139,250,.14)';
      c.fillRect(x0, 0, x1 - x0, ph);
      c.strokeStyle = 'rgba(167,139,250,.8)';
      c.beginPath();
      c.moveTo(x0, 0);
      c.lineTo(x0, ph);
      c.moveTo(x1, 0);
      c.lineTo(x1, ph);
      c.stroke();
    }

    // krzyż w stylu z menu Kursor
    const cs = this.cursorStyle;
    if (this.cross && (cs === 'cross' || cs === 'hcross' || cs === 'vcross')) {
      c.strokeStyle = col.t2;
      c.setLineDash([3, 3]);
      c.beginPath();
      if (cs !== 'hcross') {
        c.moveTo(this.cross.x, 0);
        c.lineTo(this.cross.x, ph);
      }
      if (this.cross.y < ph && cs !== 'vcross') {
        c.moveTo(0, this.cross.y);
        c.lineTo(pw, this.cross.y);
      }
      c.stroke();
      c.setLineDash([]);
    } else if (this.cross && cs === 'dot') {
      c.fillStyle = col.t2;
      c.beginPath();
      c.arc(this.cross.x, this.cross.y, 3.5, 0, Math.PI * 2);
      c.fill();
    }
    // ślad kursora demonstracyjnego (jasna linia) i magii (iskry w kolorach tęczy); znika po 1,5 s
    if (this.trail.length) {
      const now = Date.now();
      this.trail = this.trail.filter((q) => now - q.at < 1500);
      const magic = cs === 'magic';
      for (let i = 1; i < this.trail.length; i++) {
        const q0 = this.trail[i - 1];
        const q1 = this.trail[i];
        const al = Math.max(0, 1 - (now - q1.at) / 1500);
        c.strokeStyle = magic ? `hsla(${(q1.at / 4) % 360},90%,65%,${al})` : `rgba(255,214,10,${al})`;
        c.lineWidth = magic ? 4 : 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(q0.x, q0.y);
        c.lineTo(q1.x, q1.y);
        c.stroke();
        if (magic && i % 3 === 0) {
          c.fillStyle = `rgba(255,255,255,${al})`;
          const r = 1.5 + ((q1.at % 7) / 7) * 2.5;
          c.beginPath();
          c.arc(q1.x + ((q1.at % 13) - 6), q1.y + ((q1.at % 11) - 5), r, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.lineCap = 'butt';
      c.lineWidth = 1.6;
      if (this.trail.length) this.draw();
    }
    c.restore();

    if (this.opts.events) this.paintEvents(pw, ph, col);

    // oś cen
    c.fillStyle = col.bg;
    c.fillRect(pw, 0, AXIS_W, H);
    c.fillRect(0, ph, W, AXIS_H);
    c.strokeStyle = col.grid;
    c.beginPath();
    c.moveTo(pw + 0.5, 0);
    c.lineTo(pw + 0.5, ph);
    c.moveTo(0, ph + 0.5);
    c.lineTo(pw, ph + 0.5);
    c.stroke();
    for (const p of ticks) this.label(this.fmt(p), W - 6, this.yOf(p), 'right');
    for (const tk of tticks) {
      const x = this.xOf(tk.i);
      if (x > 16 && x < pw - 16) this.label(tk.text, x, ph + AXIS_H / 2, 'center', col.t2, 10);
    }

    // ostatnia cena
    const last = this.bars[this.bars.length - 1];
    const ly = this.yOf(last.c);
    if (ly > 0 && ly < ph) {
      c.strokeStyle = last.c >= last.o ? col.up : col.down;
      c.setLineDash([2, 3]);
      c.beginPath();
      c.moveTo(0, ly);
      c.lineTo(pw, ly);
      c.stroke();
      c.setLineDash([]);
      this.pill(this.fmt(last.c), pw + 2, ly, last.c >= last.o ? col.up : col.down);
    }
    // poziome linie: etykiety na osi
    if (!this.hidden && this.opts.tools) {
      for (const d of this.visibleDrawings()) {
        if (d.type !== 'hline') continue;
        const y = this.yOf(d.pts[0].p);
        if (y > 0 && y < ph) this.pill(this.fmt(d.pts[0].p), pw + 2, y, d.color ?? col.wa);
      }
    }

    // panele wskaźników pod osią czasu
    this.paintPanes(a, b, col);

    if (this.cross) {
      const i = Math.round(this.iOf(this.cross.x));
      const p = this.pOf(this.cross.y);
      const pills = cs === 'cross' || cs === 'hcross' || cs === 'vcross' || cs === 'dot';
      if (pills && this.cross.y < ph && cs !== 'vcross') this.pill(this.fmt(p), pw + 2, this.cross.y, 'rgba(60,70,90,.95)');
      const dt = new Date(this.timeOf(i));
      if (pills && cs !== 'hcross') this.pill(this.dateText(dt.getTime()), this.cross.x, ph + AXIS_H / 2, 'rgba(60,70,90,.95)', 'center');
      const k = this.bars[Math.max(0, Math.min(this.bars.length - 1, i))];
      if (k) {
        const ch = ((k.c - k.o) / k.o) * 100;
        const txt =
          this.opts.mode === 'line'
            ? `${this.dateText(k.t)}  ${this.fmt(k.c)}`
            : `${this.dateText(k.t)}  O ${this.fmt(k.o)}  H ${this.fmt(k.h)}  L ${this.fmt(k.l)}  C ${this.fmt(k.c)}  ${ch >= 0 ? '+' : ''}${ch.toFixed(2).replace('.', ',')}%`;
        this.label(txt, 8, 12, 'left', '#ffffff', 11);
        if (this.valTip && this.crossLong) this.paintValueTip(k, this.cross.x, this.cross.y, pw, ph);
      }
    }

    if (this.pending || (this.tool !== 'cursor' && this.opts.tools)) {
      const pd = this.pending ? this.all.find((k) => k.id === this.pending) : null;
      const hint = TEMP_TOOLS.has(this.tool)
        ? this.tool === 'zoom'
          ? 'Zaznacz palcem obszar do powiększenia'
          : 'Zaznacz palcem zakres dat, o który chcesz zapytać AI'
        : (pd && toolPoints(pd.type) < 0) || toolPoints(this.tool) < 0
          ? 'Dotykaj kolejne punkty; dotknij ostatni jeszcze raz, żeby zakończyć'
          : pd
        ? `Dotknij punkt ${pd.pts.length} z ${toolPoints(pd.type)}`
        : toolPoints(this.tool) === 0
          ? 'Rysuj palcem'
          : toolPoints(this.tool) === 1 && !['hline', 'vline'].includes(this.tool)
            ? 'Dotknij miejsce na wykresie'
            : this.pending
        ? 'Dotknij drugi punkt'
        : this.tool === 'hline'
          ? 'Dotknij poziom ceny'
          : this.tool === 'vline'
            ? 'Dotknij datę'
          : 'Przeciągnij od punktu do punktu albo dotknij dwa razy';
      this.label(hint, pw / 2, ph - 34, 'center', '#ffffff', 12);
    }
  }

  private view(): View {
    const col = { up: css('--ok', '#24c58a'), down: css('--er', '#e45d68') };
    return {
      ctx: this.ctx,
      plotW: this.plotW,
      plotH: this.plotH,
      bars: this.bars,
      pt: (a) => this.pt(a),
      xOfT: (t) => this.xOf(this.indexOf(t)),
      yOf: (p) => this.yOf(p),
      pOf: (y) => this.pOf(y),
      idxOf: (t) => this.indexOf(t),
      timeOfI: (i) => this.timeOf(i),
      fmt: (p) => this.fmt(p),
      pill: (t, x, y, bg, al) => this.pill(t, x, y, bg, al),
      label: (t, x, y, al, color, size) => this.label(t, x, y, al, color, size),
      up: col.up,
      down: col.down,
      redraw: () => this.draw(),
    };
  }

  private paintDrawing(d: Drawing, col: Record<string, string>): void {
    const c = this.ctx;
    const sel = d.id === this.selected;
    const color = d.color ?? col.p;
    c.lineWidth = sel ? 2.2 : 1.6;
    if (!BASIC.has(d.type)) {
      paintTool(this.view(), d, color, sel);
    } else if (d.type === 'vline') {
      const x = this.pt(d.pts[0]).x;
      c.strokeStyle = color;
      c.setLineDash([6, 3]);
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, this.plotH);
      c.stroke();
      c.setLineDash([]);
      this.pill(new Date(d.pts[0].t).toLocaleDateString('pl-PL'), x, this.plotH + AXIS_H / 2, color, 'center');
    } else if (d.type === 'hline') {
      const y = this.yOf(d.pts[0].p);
      c.strokeStyle = color;
      c.setLineDash([6, 3]);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(this.plotW, y);
      c.stroke();
      c.setLineDash([]);
    } else {
      const a = this.pt(d.pts[0]);
      const b = this.pt(d.pts[1] ?? d.pts[0]);
      if (d.type === 'trend') {
        c.strokeStyle = color;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
        const ch = (d.pts[1].p / d.pts[0].p - 1) * 100;
        if (sel || Math.abs(b.x - a.x) > 40) this.label(`${ch >= 0 ? '+' : ''}${ch.toFixed(1).replace('.', ',')}%`, b.x + 6, b.y, 'left', color);
      } else if (d.type === 'zone') {
        c.fillStyle = color;
        c.globalAlpha = 0.14;
        c.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        c.globalAlpha = 1;
        c.strokeStyle = color;
        c.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      } else if (d.type === 'measure') {
        const p0 = d.pts[0].p;
        const p1 = d.pts[1].p;
        const up = p1 >= p0;
        const mc = up ? col.up : col.down;
        c.fillStyle = mc;
        c.globalAlpha = 0.16;
        c.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        c.globalAlpha = 1;
        c.strokeStyle = mc;
        c.setLineDash([4, 3]);
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
        c.setLineDash([]);
        const bars = Math.round(this.indexOf(d.pts[1].t) - this.indexOf(d.pts[0].t));
        const days = Math.round((d.pts[1].t - d.pts[0].t) / 864e5);
        const pct = (p1 / p0 - 1) * 100;
        const txt = `${pct >= 0 ? '+' : ''}${pct.toFixed(2).replace('.', ',')}%  ·  ${p1 - p0 >= 0 ? '+' : ''}${this.fmt(p1 - p0)}  ·  ${bars} św. · ${days} dni`;
        const ly = up ? Math.min(a.y, b.y) - 12 : Math.max(a.y, b.y) + 12;
        this.pill(txt, (a.x + b.x) / 2, ly, mc, 'center');
      }
    }
    if (sel && toolPoints(d.type) !== 0) {
      for (const p of d.pts) {
        const q = this.pt(p);
        const hx = d.type === 'hline' ? this.plotW / 2 : q.x;
        const hy = d.type === 'vline' ? this.plotH / 2 : q.y;
        c.fillStyle = d.locked ? col.t2 : '#ffffff';
        c.strokeStyle = color;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(hx, hy, HANDLE_R - 2, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }
  }

  private priceTicks(): number[] {
    const out: number[] = [];
    const n = Math.max(3, Math.floor(this.plotH / 56));
    if (this.log) {
      const a = Math.log(this.yMin);
      const b = Math.log(this.yMax);
      for (let i = 0; i <= n; i++) out.push(this.nice(Math.exp(a + ((b - a) * i) / n)));
      return [...new Set(out)];
    }
    const raw = (this.yMax - this.yMin) / n;
    const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    for (let p = Math.ceil(this.yMin / step) * step; p <= this.yMax; p += step) out.push(p);
    return out;
  }

  private nice(v: number): number {
    const mag = Math.pow(10, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / mag) * mag;
  }

  private timeTicks(): { i: number; text: string }[] {
    const out: { i: number; text: string }[] = [];
    const t0 = this.timeOf(this.from);
    const t1 = this.timeOf(this.to);
    const spanDays = (t1 - t0) / 864e5;
    const maxLabels = Math.max(2, Math.floor(this.plotW / 70));
    if (spanDays < 3) {
      const steps = [1, 5, 10, 15, 30, 60, 120, 180, 360, 720].map((m) => m * 60_000);
      const span = t1 - t0;
      const st = steps.find((x) => span / x <= maxLabels) ?? 720 * 60_000;
      const off = new Date(t0).getTimezoneOffset() * 60_000;
      for (let t = Math.ceil((t0 - off) / st) * st + off, g = 0; t <= t1 && g < 200; t += st, g++) {
        const d = new Date(t);
        const text = d.getHours() === 0 && d.getMinutes() === 0 ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        out.push({ i: this.indexOf(t), text });
      }
      return out;
    }
    let unit: 'year' | 'month' | 'day';
    let step: number;
    if (spanDays / 365 > maxLabels * 0.8) {
      unit = 'year';
      step = Math.ceil(spanDays / 365 / maxLabels);
    } else if (spanDays / 30 > maxLabels * 0.8) {
      unit = spanDays > 365 * 1.2 ? 'year' : 'month';
      step = unit === 'year' ? 1 : [1, 2, 3, 6].find((s) => spanDays / 30 / s <= maxLabels) ?? 6;
      if (unit === 'year' && spanDays / 365 < 2.5) {
        unit = 'month';
        step = [3, 6].find((s) => spanDays / 30 / s <= maxLabels) ?? 6;
      }
    } else {
      unit = spanDays > 45 ? 'month' : 'day';
      step = unit === 'month' ? 1 : [1, 2, 5, 7, 14].find((s) => spanDays / s <= maxLabels) ?? 14;
    }
    const start = new Date(t0);
    let d: Date;
    if (unit === 'year') d = new Date(start.getFullYear() + 1, 0, 1);
    else if (unit === 'month') d = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    else d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
    let guard = 0;
    while (d.getTime() <= t1 && guard++ < 400) {
      const ok =
        unit === 'year'
          ? d.getFullYear() % step === 0
          : unit === 'month'
            ? d.getMonth() % step === 0
            : (d.getDate() - 1) % step === 0;
      if (ok) {
        const text =
          unit === 'year'
            ? String(d.getFullYear())
            : unit === 'month'
              ? d.getMonth() === 0
                ? String(d.getFullYear())
                : MONTHS[d.getMonth()]
              : d.getDate() === 1
                ? MONTHS[d.getMonth()]
                : String(d.getDate());
        out.push({ i: this.indexOf(d.getTime()), text });
      }
      if (unit === 'year') d = new Date(d.getFullYear() + 1, 0, 1);
      else if (unit === 'month') d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      else d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
    return out;
  }
}
