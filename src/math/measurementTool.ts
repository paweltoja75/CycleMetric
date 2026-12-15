import { CandlePoint } from './conditionEngine';

export type MeasurementToolState =
  | 'idle'
  | 'placing_end'
  | 'selected'
  | 'dragging_start'
  | 'dragging_end'
  | 'dragging_whole';

export type HitTarget =
  | { kind: 'none' }
  | { kind: 'start'; measurementId: string }
  | { kind: 'end'; measurementId: string }
  | { kind: 'body'; measurementId: string };

export interface LogicalAnchor {
  time: number;
  value: number;
}

export type MeasurementPoint = LogicalAnchor;

export interface MeasurementObject {
  id: string;
  chartId: string;
  start: LogicalAnchor;
  end: LogicalAnchor;
  locked: boolean;
  hidden: boolean;
  note?: string;
  createdAt: number;
}

export interface MeasurementMetrics {
  deltaValue: number;
  deltaPercent: number;
  deltaTimeMs: number;
  durationLabel: string;
  barsCount: number;
  direction: 'up' | 'down' | 'flat';
}

export interface ViewportTransform {
  timeToX: (time: number) => number | null;
  valueToY: (value: number) => number | null;
  xToTime: (x: number) => number | null;
  yToValue: (y: number) => number | null;
}

export interface MagnetOptions {
  enabled: boolean;
  snapTo: 'ohlc_extreme' | 'close';
  maxTimeDeltaMs?: number;
}

export function snapAnchorToCandle(
  anchor: LogicalAnchor,
  candles: CandlePoint[],
  options: MagnetOptions
): LogicalAnchor {
  if (!options.enabled || candles.length === 0) {
    return anchor;
  }

  let nearest = candles[0];
  let bestDiff = Math.abs(candles[0].time - anchor.time);

  for (let i = 1; i < candles.length; i++) {
    const diff = Math.abs(candles[i].time - anchor.time);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = candles[i];
    }
  }

  if (options.maxTimeDeltaMs !== undefined && bestDiff > options.maxTimeDeltaMs) {
    return anchor;
  }

  if (options.snapTo === 'close') {
    return {
      time: nearest.time,
      value: nearest.close,
    };
  }

  const distHigh = Math.abs(nearest.high - anchor.value);
  const distLow = Math.abs(nearest.low - anchor.value);
  return {
    time: nearest.time,
    value: distHigh <= distLow ? nearest.high : nearest.low,
  };
}

export function calculateMeasurementMetrics(
  start: LogicalAnchor,
  end: LogicalAnchor,
  candles: CandlePoint[] = []
): MeasurementMetrics {
  const deltaValue = end.value - start.value;
  const deltaPercent =
    start.value !== 0 ? ((end.value - start.value) / Math.abs(start.value)) * 100 : 0;

  const minTime = Math.min(start.time, end.time);
  const maxTime = Math.max(start.time, end.time);
  const deltaTimeMs = Math.max(0, maxTime - minTime);

  const barsCount =
    candles.length > 0
      ? candles.filter((c) => c.time >= minTime && c.time <= maxTime).length
      : 0;

  const direction: 'up' | 'down' | 'flat' =
    deltaValue > 0 ? 'up' : deltaValue < 0 ? 'down' : 'flat';

  return {
    deltaValue: Number(deltaValue.toFixed(4)),
    deltaPercent: Number(deltaPercent.toFixed(2)),
    deltaTimeMs,
    durationLabel: formatDuration(deltaTimeMs),
    barsCount,
    direction,
  };
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return '0h';
  const totalHours = Math.round(ms / (1000 * 60 * 60));
  if (totalHours < 48) return `${totalHours}h`;
  const days = Math.round(totalHours / 24);
  if (days < 60) return `${days}d`;
  const weeks = (days / 7).toFixed(1);
  return `${weeks}w (${days}d)`;
}

export function hitTestMeasurement(
  px: number,
  py: number,
  measurements: MeasurementObject[],
  viewport: ViewportTransform,
  handleRadiusPx = 10,
  bodyTolerancePx = 8
): HitTarget {
  for (let i = measurements.length - 1; i >= 0; i--) {
    const m = measurements[i];
    if (m.hidden) continue;

    const x1 = viewport.timeToX(m.start.time);
    const y1 = viewport.valueToY(m.start.value);
    const x2 = viewport.timeToX(m.end.time);
    const y2 = viewport.valueToY(m.end.value);

    if (x1 === null || y1 === null || x2 === null || y2 === null) continue;

    if (!m.locked) {
      if (Math.hypot(px - x1, py - y1) <= handleRadiusPx) {
        return { kind: 'start', measurementId: m.id };
      }
      if (Math.hypot(px - x2, py - y2) <= handleRadiusPx) {
        return { kind: 'end', measurementId: m.id };
      }
    }

    const left = Math.min(x1, x2) - bodyTolerancePx;
    const right = Math.max(x1, x2) + bodyTolerancePx;
    const top = Math.min(y1, y2) - bodyTolerancePx;
    const bottom = Math.max(y1, y2) + bodyTolerancePx;

    if (px >= left && px <= right && py >= top && py <= bottom) {
      return { kind: 'body', measurementId: m.id };
    }
  }

  return { kind: 'none' };
}

export class MeasurementController {
  private state: MeasurementToolState = 'idle';
  private draftStart: LogicalAnchor | null = null;
  private draftCurrent: LogicalAnchor | null = null;
  private selectedId: string | null = null;
  private dragOffset: { dTime: number; dValue: number } | null = null;

  getState(): MeasurementToolState {
    return this.state;
  }

  getSelectedId(): string | null {
    return this.selectedId;
  }

  getDraft(): { start: LogicalAnchor; current: LogicalAnchor } | null {
    if (this.state !== 'placing_end' || !this.draftStart || !this.draftCurrent) {
      return null;
    }
    return { start: this.draftStart, current: this.draftCurrent };
  }

  activateMeasureTool(): void {
    this.state = 'placing_end';
    this.draftStart = null;
    this.draftCurrent = null;
    this.dragOffset = null;
  }

  cancelTool(): void {
    this.state = 'idle';
    this.draftStart = null;
    this.draftCurrent = null;
    this.dragOffset = null;
  }

  handlePointerDown(
    anchor: LogicalAnchor,
    measurements: MeasurementObject[],
    viewport: ViewportTransform,
    px: number,
    py: number,
    candles: CandlePoint[],
    magnet: MagnetOptions,
    chartId: string
  ): {
    created?: MeasurementObject;
    updated?: MeasurementObject[];
    consumeScroll: boolean;
  } {
    const snapped = snapAnchorToCandle(anchor, candles, magnet);

    if (this.state === 'placing_end') {
      if (!this.draftStart) {
        this.draftStart = snapped;
        this.draftCurrent = snapped;
        return { consumeScroll: true };
      }

      const newMeasurement: MeasurementObject = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        chartId,
        start: this.draftStart,
        end: snapped,
        locked: false,
        hidden: false,
        createdAt: Date.now(),
      };

      this.draftStart = null;
      this.draftCurrent = null;
      this.selectedId = newMeasurement.id;
      this.state = 'selected';

      return {
        created: newMeasurement,
        updated: [...measurements, newMeasurement],
        consumeScroll: false,
      };
    }

    const hit = hitTestMeasurement(px, py, measurements, viewport);
    if (hit.kind !== 'none') {
      const target = measurements.find((m) => m.id === hit.measurementId);
      this.selectedId = hit.measurementId;

      if (!target || target.locked) {
        this.state = 'selected';
        return { consumeScroll: false };
      }

      if (hit.kind === 'start') {
        this.state = 'dragging_start';
        return { consumeScroll: true };
      }
      if (hit.kind === 'end') {
        this.state = 'dragging_end';
        return { consumeScroll: true };
      }

      this.state = 'dragging_whole';
      this.dragOffset = {
        dTime: snapped.time - target.start.time,
        dValue: snapped.value - target.start.value,
      };
      return { consumeScroll: true };
    }

    this.selectedId = null;
    this.state = 'idle';
    return { consumeScroll: false };
  }

  handlePointerMove(
    anchor: LogicalAnchor,
    measurements: MeasurementObject[],
    candles: CandlePoint[],
    magnet: MagnetOptions
  ): { updated?: MeasurementObject[]; consumeScroll: boolean } {
    const snapped = snapAnchorToCandle(anchor, candles, magnet);

    if (this.state === 'placing_end' && this.draftStart) {
      this.draftCurrent = snapped;
      return { consumeScroll: true };
    }

    if (!this.selectedId) {
      return { consumeScroll: false };
    }

    if (this.state === 'dragging_start') {
      const updated = measurements.map((m) =>
        m.id === this.selectedId ? { ...m, start: snapped } : m
      );
      return { updated, consumeScroll: true };
    }

    if (this.state === 'dragging_end') {
      const updated = measurements.map((m) =>
        m.id === this.selectedId ? { ...m, end: snapped } : m
      );
      return { updated, consumeScroll: true };
    }

    if (this.state === 'dragging_whole' && this.dragOffset) {
      const newStartTime = snapped.time - this.dragOffset.dTime;
      const newStartValue = snapped.value - this.dragOffset.dValue;
      const updated = measurements.map((m) => {
        if (m.id !== this.selectedId) return m;
        const spanTime = m.end.time - m.start.time;
        const spanValue = m.end.value - m.start.value;
        return {
          ...m,
          start: { time: newStartTime, value: newStartValue },
          end: { time: newStartTime + spanTime, value: newStartValue + spanValue },
        };
      });
      return { updated, consumeScroll: true };
    }

    return { consumeScroll: false };
  }

  handlePointerUp(): { consumeScroll: boolean } {
    if (
      this.state === 'dragging_start' ||
      this.state === 'dragging_end' ||
      this.state === 'dragging_whole'
    ) {
      this.state = this.selectedId ? 'selected' : 'idle';
      this.dragOffset = null;
      return { consumeScroll: false };
    }
    return { consumeScroll: this.state === 'placing_end' && Boolean(this.draftStart) };
  }
}

export function renderMeasurementOnCanvas(
  ctx: CanvasRenderingContext2D,
  start: LogicalAnchor,
  end: LogicalAnchor,
  viewport: ViewportTransform,
  candles: CandlePoint[],
  options: {
    selected?: boolean;
    locked?: boolean;
    isDraft?: boolean;
  } = {}
): void {
  const x1 = viewport.timeToX(start.time);
  const y1 = viewport.valueToY(start.value);
  const x2 = viewport.timeToX(end.time);
  const y2 = viewport.valueToY(end.value);

  if (x1 === null || y1 === null || x2 === null || y2 === null) return;

  const metrics = calculateMeasurementMetrics(start, end, candles);
  const isPositive = metrics.deltaValue >= 0;

  const fillColor = isPositive
    ? 'rgba(34, 197, 94, 0.14)'
    : 'rgba(239, 68, 68, 0.14)';
  const strokeColor = isPositive ? '#22c55e' : '#ef4444';

  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const width = Math.abs(x2 - x1);
  const height = Math.abs(y2 - y1);

  ctx.save();

  ctx.fillStyle = fillColor;
  ctx.fillRect(left, top, width, height);

  ctx.strokeStyle = options.selected ? '#facc15' : strokeColor;
  ctx.lineWidth = options.selected ? 2 : 1.5;
  if (options.isDraft) {
    ctx.setLineDash([5, 4]);
  }
  ctx.strokeRect(left, top, width, height);
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  for (const [hx, hy] of [
    [x1, y1],
    [x2, y2],
  ]) {
    ctx.beginPath();
    ctx.arc(hx, hy, options.selected ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = options.locked ? '#94a3b8' : strokeColor;
    ctx.fill();
  }

  const sign = metrics.deltaValue > 0 ? '+' : '';
  const labelText = `${sign}${metrics.deltaValue} (${sign}${metrics.deltaPercent}%) | ${metrics.durationLabel}${metrics.barsCount > 0 ? ` | ${metrics.barsCount} świec` : ''}`;

  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  const textWidth = ctx.measureText(labelText).width;
  const boxW = textWidth + 14;
  const boxH = 22;
  const boxX = Math.max(4, left + width / 2 - boxW / 2);
  const boxY = Math.max(4, top - boxH - 6);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, boxX + 7, boxY + boxH / 2);

  ctx.restore();
}
