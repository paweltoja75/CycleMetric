/**
 * Lekki wykres wieloseryjny (linie) z gestami jak w TradingView:
 * jeden palec przesuwa, dwa palce powiększają, kółko myszy też, podwójne dotknięcie resetuje widok,
 * dotknięcie bez ruchu ustawia kursor z odczytem wartości. Oś X może być czasem albo liczbą (np. dni cyklu).
 */

import { registerChart, type ChartView } from './jarvisCharts';

export interface LineSeries {
  name: string;
  color: string;
  pts: Array<[number, number]>;
  axis?: 'L' | 'R';
  dash?: number[];
  width?: number;
  fmt?: (v: number) => string;
  /** kolor każdego punktu: seria rysowana kropkami (np. cena kolorowana ryzykiem) */
  colors?: string[];
  /** promień kropek dla serii z `colors` (domyślnie 2,4, przy gęstych danych 1,6) */
  dotR?: number;
}

export interface MultiChartOptions {
  height?: number;
  xMode: 'time' | 'number';
  xLabel?: (x: number) => string; // dla 'number'
  logR?: boolean;
  logL?: boolean;
  fixedL?: [number, number];
  fixedR?: [number, number];
  fmtL?: (v: number) => string;
  fmtR?: (v: number) => string;
  vlines?: Array<{ x: number; label: string; color?: string }>;
  hlinesL?: Array<{ y: number; color?: string }>;
  hlinesR?: Array<{ y: number; color?: string }>;
  view?: [number, number];
  readout?: HTMLElement | null;
  /** Gdzie pokazać odczyt, gdy kursor nie jest ustawiony (domyślnie ostatnie wartości). */
  readoutAt?: number;
  /** Własny nagłówek odczytu dla pozycji x (np. dwie daty przy nakładaniu dwóch okresów). */
  xReadout?: (x: number) => string;
}

const MONTHS = (() => { try { if (JSON.parse(localStorage.getItem('cm_lang') ?? '"pl"') === 'en') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; } catch { /* pl */ } return ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru']; })();
const DAY = 86_400_000;

export const compactNum = (v: number): string => {
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(2).replace('.', ',') + ' bln';
  if (a >= 1e9) return (v / 1e9).toFixed(2).replace('.', ',') + ' mld';
  if (a >= 1e6) return (v / 1e6).toFixed(2).replace('.', ',') + ' mln';
  if (a >= 1e4) return Math.round(v).toLocaleString('pl-PL');
  if (a >= 100) return v.toFixed(0);
  if (a >= 1) return v.toFixed(2).replace('.', ',');
  return v.toFixed(3).replace('.', ',');
};

export class MultiChart {
  private cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private series: LineSeries[];
  private o: MultiChartOptions;
  private a = 0;
  private b = 1;
  private full: [number, number] = [0, 1];
  private cross: number | null = null;
  private ptrs = new Map<number, PointerEvent>();
  private pinch: { d: number; a: number; b: number; f: number } | null = null;
  private drag: { x: number; a: number; b: number; moved: boolean } | null = null;
  private lastTap = 0;
  private ro: ResizeObserver;
  private padL = 0;
  private padR = 58;
  private padB = 22;

  constructor(private root: HTMLElement, series: LineSeries[], opts: MultiChartOptions) {
    this.series = series;
    this.o = opts;
    this.cv = document.createElement('canvas');
    this.cv.style.cssText = `width:100%;height:${opts.height ?? 220}px;display:block;touch-action:none;cursor:crosshair`;
    root.innerHTML = '';
    root.appendChild(this.cv);
    this.ctx = this.cv.getContext('2d')!;
    this.computeFull();
    if (opts.view) [this.a, this.b] = opts.view;
    this.bind();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(root);
    this.draw();
    registerChart(this.cv, root, { view: () => this.jvView(), range: (a, b) => { if (this.o.xMode === 'time') this.setView(a, b); } });
  }

  /** Co wykres teraz pokazuje. Opisana jest oś lewa, gdy jest, bo tam leży główna seria karty. */
  private jvView(): ChartView | null {
    const axis = this.series.some((s) => s.axis === 'L') ? 'L' as const : 'R' as const, r = this.range(axis), b = this.cv.getBoundingClientRect();
    if (!r || !this.series.some((s) => s.pts.length)) return null;
    const log = !!(axis === 'L' ? this.o.logL : this.o.logR), v = (x: number): number => (log ? 10 ** x : x);
    return { plot: [b.left + this.padL, b.top + 6, b.right - this.padR, b.bottom - this.padB], from: this.a, to: this.b, time: this.o.xMode === 'time', min: v(r[0]), max: v(r[1]), scale: log ? 'log' : 'linear' };
  }

  setSeries(series: LineSeries[], keepView = true): void {
    // Widok zachowujemy tylko, gdy wcześniej były dane i ktoś go przesunął lub powiększył.
    // Bez tego wykres utworzony bez danych zostawał na zakresie 0–1 ms (oś „1970”, brak serii).
    const hadData = this.series.some((s) => s.pts.length > 0);
    const prev: [number, number] = [this.a, this.b];
    const wasFull = prev[0] === this.full[0] && prev[1] === this.full[1];
    this.series = series;
    this.computeFull();
    if (keepView && hadData && !wasFull && prev[1] > prev[0]) [this.a, this.b] = prev;
    this.draw();
  }

  setOptions(patch: Partial<MultiChartOptions>): void {
    // Zmiana osi X (dni ↔ daty): stare serie i widok są w innych jednostkach, więc je czyścimy.
    // Bez tego zakres w milisekundach rysowany jako liczby dawał miliardy kresek osi.
    if (patch.xMode && patch.xMode !== this.o.xMode) {
      this.series = [];
      this.o.view = undefined;
      this.cross = null;
      this.computeFull();
    }
    Object.assign(this.o, patch);
    this.draw();
  }

  /** Podmienia pionowe linie (np. inne lata dla innej grupy cykli). */
  setVlines(v: Array<{ x: number; label: string; color?: string }>): void {
    this.o.vlines = v;
    this.draw();
  }

  setView(a: number, b: number): void {
    this.a = a;
    this.b = b;
    this.draw();
  }

  resetView(): void {
    [this.a, this.b] = this.o.view ?? this.full;
    this.cross = null;
    this.draw();
  }

  destroy(): void {
    this.ro.disconnect();
    this.root.innerHTML = '';
  }

  private computeFull(): void {
    let lo = Infinity, hi = -Infinity;
    for (const s of this.series) for (const [x] of s.pts) { if (x < lo) lo = x; if (x > hi) hi = x; }
    if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
    const pad = (hi - lo) * 0.02 || 1;
    this.full = [lo, hi + pad];
    [this.a, this.b] = this.full;
  }

  private bind(): void {
    const c = this.cv;
    const fx = (e: { clientX: number }) => {
      const r = c.getBoundingClientRect();
      return Math.max(0, Math.min(1, (e.clientX - r.left - this.padL) / Math.max(1, r.width - this.padL - this.padR)));
    };
    const toX = (f: number) => this.a + (this.b - this.a) * f;
    const zoom = (k: number, f: number, base?: [number, number]) => {
      const [a, b] = base ?? [this.a, this.b];
      const span = Math.max((this.full[1] - this.full[0]) / 400, Math.min((this.full[1] - this.full[0]) * 1.6, (b - a) * k));
      const anchor = a + (b - a) * f;
      this.a = anchor - span * f;
      this.b = this.a + span;
    };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.ptrs.set(e.pointerId, e);
      if (this.ptrs.size === 2) {
        const [p, q] = [...this.ptrs.values()];
        this.pinch = { d: Math.abs(p.clientX - q.clientX) || 1, a: this.a, b: this.b, f: (fx(p) + fx(q)) / 2 };
        this.drag = null;
      } else {
        this.drag = { x: e.clientX, a: this.a, b: this.b, moved: false };
      }
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.ptrs.has(e.pointerId)) {
        if (e.pointerType === 'mouse') { this.cross = toX(fx(e)); this.draw(); }
        return;
      }
      this.ptrs.set(e.pointerId, e);
      if (this.ptrs.size >= 2 && this.pinch) {
        const [p, q] = [...this.ptrs.values()];
        const d = Math.abs(p.clientX - q.clientX) || 1;
        zoom(this.pinch.d / d, this.pinch.f, [this.pinch.a, this.pinch.b]);
        this.draw();
      } else if (this.drag) {
        const w = c.getBoundingClientRect().width - this.padL - this.padR;
        const dx = e.clientX - this.drag.x;
        if (Math.abs(dx) > 4) this.drag.moved = true;
        if (this.drag.moved) {
          const shift = (-dx / Math.max(1, w)) * (this.drag.b - this.drag.a);
          this.a = this.drag.a + shift;
          this.b = this.drag.b + shift;
          this.draw();
        }
      }
    });
    const up = (e: PointerEvent) => {
      if (this.drag && !this.drag.moved && this.ptrs.size === 1) {
        const now = Date.now();
        if (now - this.lastTap < 300) this.resetView();
        else { this.cross = toX(fx(e)); this.draw(); }
        this.lastTap = now;
      }
      this.ptrs.delete(e.pointerId);
      if (this.ptrs.size < 2) this.pinch = null;
      if (!this.ptrs.size) this.drag = null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 0.87, fx(e)); this.draw(); }, { passive: false });
  }

  private range(axis: 'L' | 'R'): [number, number] | null {
    const fixed = axis === 'L' ? this.o.fixedL : this.o.fixedR;
    if (fixed) return fixed;
    const log = axis === 'L' ? this.o.logL : this.o.logR;
    let lo = Infinity, hi = -Infinity;
    for (const s of this.series) {
      if ((s.axis ?? 'R') !== axis) continue;
      for (const [x, y] of s.pts) {
        if (x < this.a || x > this.b || !Number.isFinite(y) || (log && y <= 0)) continue;
        const v = log ? Math.log10(y) : y;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!Number.isFinite(lo)) return null;
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
    return [lo - pad, hi + pad];
  }

  private ticksX(): number[] {
    const span = this.b - this.a;
    const out: number[] = [];
    if (this.o.xMode === 'number') {
      const steps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000];
      const step = steps.find((s) => span / s <= 6) ?? 2000;
      for (let x = Math.ceil(this.a / step) * step; x <= this.b; x += step) out.push(x);
      return out;
    }
    const years = span / (365 * DAY);
    if (years > 2.5) {
      const st = years > 20 ? 5 : years > 10 ? 2 : 1;
      const y0 = new Date(this.a).getUTCFullYear();
      for (let y = y0; ; y++) { const t = Date.UTC(y, 0, 1); if (t > this.b) break; if (t >= this.a && y % st === 0) out.push(t); }
    } else {
      const st = years > 1.2 ? 3 : years > 0.5 ? 2 : 1;
      const d = new Date(this.a);
      for (let y = d.getUTCFullYear(), m = d.getUTCMonth(); ; m++) {
        const t = Date.UTC(y, m, 1);
        if (t > this.b) break;
        if (t >= this.a && new Date(t).getUTCMonth() % st === 0) out.push(t);
      }
    }
    return out;
  }

  private xText(x: number, withDay = false): string {
    if (this.o.xMode === 'number') return this.o.xLabel ? this.o.xLabel(x) : String(Math.round(x));
    const d = new Date(x);
    if (withDay) return d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
    return d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : MONTHS[d.getUTCMonth()];
  }

  private label(t: string, x: number, y: number, align: CanvasTextAlign, color = '#fff'): void {
    const c = this.ctx;
    c.textAlign = align;
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(0,0,0,.85)';
    c.strokeText(t, x, y);
    c.fillStyle = color;
    c.fillText(t, x, y);
  }

  draw(): void {
    const dpr = window.devicePixelRatio || 1;
    const W = this.root.clientWidth || 300;
    const H = this.o.height ?? 220;
    if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) {
      this.cv.width = Math.round(W * dpr);
      this.cv.height = Math.round(H * dpr);
    }
    const hasL = this.series.some((s) => s.axis === 'L');
    this.padL = hasL ? 50 : 0;
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.font = '11px system-ui, sans-serif';
    const grid = 'rgba(148,163,184,.14)';
    const plotW = W - this.padL - this.padR, plotH = H - this.padB - 6;
    const X = (x: number) => this.padL + ((x - this.a) / (this.b - this.a)) * plotW;
    const rngs = { L: this.range('L'), R: this.range('R') };
    const Y = (axis: 'L' | 'R', v: number) => {
      const r = rngs[axis];
      if (!r) return NaN;
      const log = axis === 'L' ? this.o.logL : this.o.logR;
      const vv = log ? Math.log10(v) : v;
      return 6 + (1 - (vv - r[0]) / (r[1] - r[0])) * plotH;
    };

    // siatka i etykiety osi X
    for (const t of this.ticksX()) {
      const x = X(t);
      c.strokeStyle = grid;
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, 6); c.lineTo(x, 6 + plotH); c.stroke();
      this.label(this.xText(t), x, H - 6, 'center', '#cbd5e1');
    }
    // osie Y
    for (const axis of ['R', 'L'] as const) {
      const r = rngs[axis];
      if (!r) continue;
      const log = axis === 'L' ? this.o.logL : this.o.logR;
      const fmt = (axis === 'L' ? this.o.fmtL : this.o.fmtR) ?? this.series.find((s) => (s.axis ?? 'R') === axis)?.fmt ?? compactNum;
      for (let i = 0; i <= 4; i++) {
        const vv = r[0] + ((r[1] - r[0]) * i) / 4;
        const v = log ? 10 ** vv : vv;
        const y = Y(axis, v);
        if (axis === 'R') { c.strokeStyle = grid; c.lineWidth = 1; c.beginPath(); c.moveTo(this.padL, y); c.lineTo(W - this.padR, y); c.stroke(); }
        this.label(fmt(v), axis === 'R' ? W - 4 : 4, y + 4, axis === 'R' ? 'right' : 'left', '#e5e7eb');
      }
    }
    for (const [axis, list] of [['L', this.o.hlinesL], ['R', this.o.hlinesR]] as const) {
      for (const h of list ?? []) {
        const y = Y(axis, h.y);
        if (!Number.isFinite(y)) continue;
        c.lineWidth = 1; c.setLineDash([4, 4]); c.strokeStyle = h.color ?? 'rgba(148,163,184,.6)';
        c.beginPath(); c.moveTo(this.padL, y); c.lineTo(W - this.padR, y); c.stroke(); c.setLineDash([]);
      }
    }
    // linie pionowe (zdarzenia, „dziś”)
    for (const v of this.o.vlines ?? []) {
      if (v.x < this.a || v.x > this.b) continue;
      const x = X(v.x);
      c.lineWidth = 1; c.setLineDash([3, 3]); c.strokeStyle = v.color ?? 'rgba(250,204,21,.8)';
      c.beginPath(); c.moveTo(x, 6); c.lineTo(x, 6 + plotH); c.stroke(); c.setLineDash([]);
      this.label(v.label, x + 3, 18, 'left', v.color ?? '#facc15');
    }
    // serie
    c.save();
    c.beginPath(); c.rect(this.padL, 0, plotW, H - this.padB); c.clip();
    for (const s of this.series) {
      const axis = s.axis ?? 'R';
      if (s.colors) {
        const vis = s.pts.filter(([x]) => x >= this.a && x <= this.b).length;
        const step = Math.max(1, Math.floor(vis / (plotW * 1.2)));
        const r = s.dotR ?? (vis > plotW ? 1.6 : 2.4);
        for (let i = 0; i < s.pts.length; i += step) {
          const [x, y] = s.pts[i];
          if (x < this.a || x > this.b) continue;
          const py = Y(axis, y);
          if (!Number.isFinite(py)) continue;
          c.fillStyle = s.colors[i] ?? s.color;
          c.beginPath(); c.arc(X(x), py, r, 0, Math.PI * 2); c.fill();
        }
        continue;
      }
      c.strokeStyle = s.color; c.lineWidth = s.width ?? 1.6; c.setLineDash(s.dash ?? []);
      c.beginPath();
      let started = false;
      const step = Math.max(1, Math.floor(s.pts.filter(([x]) => x >= this.a && x <= this.b).length / (plotW * 1.5)));
      let k = 0;
      for (const [x, y] of s.pts) {
        if (x < this.a - (this.b - this.a) * 0.02 || x > this.b + (this.b - this.a) * 0.02) { started = false; continue; }
        if (k++ % step) continue;
        const py = Y(axis, y);
        if (!Number.isFinite(py)) continue;
        if (!started) { c.moveTo(X(x), py); started = true; } else c.lineTo(X(x), py);
      }
      c.stroke();
    }
    c.setLineDash([]);
    c.restore();
    // kursor
    const cx = this.cross ?? this.o.readoutAt ?? this.b;
    if (this.cross != null && cx >= this.a && cx <= this.b) {
      c.strokeStyle = 'rgba(226,232,240,.6)';
      c.beginPath(); c.moveTo(X(cx), 6); c.lineTo(X(cx), 6 + plotH); c.stroke();
    }
    this.updateReadout(cx);
  }

  private nearest(s: LineSeries, x: number): [number, number] | null {
    let best: [number, number] | null = null, bd = Infinity;
    for (const p of s.pts) { const d = Math.abs(p[0] - x); if (d < bd) { bd = d; best = p; } }
    const tol = this.o.xMode === 'time' ? 10 * DAY : 5;
    return best && bd <= tol ? best : null;
  }

  private updateReadout(x: number): void {
    const el = this.o.readout;
    if (!el) return;
    const parts = this.series.map((s) => {
      const p = this.cross == null && this.o.readoutAt == null ? s.pts[s.pts.length - 1] ?? null : this.nearest(s, x);
      const fmt = s.fmt ?? ((s.axis === 'L' ? this.o.fmtL : this.o.fmtR) ?? compactNum);
      return `<span style="white-space:nowrap"><i style="display:inline-block;width:10px;height:3px;border-radius:2px;background:${s.color};vertical-align:middle;margin-right:4px"></i>${s.name}: <b>${p ? fmt(p[1]) : '—'}</b></span>`;
    });
    const head = this.o.xReadout && (this.cross != null || this.o.readoutAt != null) ? this.o.xReadout(x) : `<b>${this.cross == null ? (this.o.readoutAt == null ? 'Ostatnio' : 'Teraz') : this.xText(x, true)}</b>`;
    el.innerHTML = `${head} · ${parts.join(' · ')}`;
  }
}
