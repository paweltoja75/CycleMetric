/**
 * Dane dla widgetów Androida na ekranie głównym. Aplikacja zapisuje migawkę (ryzyko, cykl, DCA,
 * najbliższe wydarzenia makro), a widget sam co 30 min dociąga cenę i Fear & Greed z sieci.
 * W przeglądarce (bez Androida) nic się nie dzieje.
 */
import { Capacitor } from '@capacitor/core';
import type { LiveModel } from '../../core/liveModel';
import { allEvents } from '../macro/events';

import { CmWidgets } from '../../core/native';
import { currentMorning } from '../start/morningView';

const DAY = 86_400_000;
const HALVING_4 = Date.UTC(2024, 3, 20);
const HALVING_5_EST = Date.UTC(2028, 3, 15);

export { dcaBand } from '../../math/dcaPlan';
import { dcaBand } from '../../math/dcaPlan';

const num = (k: string, d: number): number => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? 'null');
    return typeof v === 'number' && Number.isFinite(v) ? v : d;
  } catch {
    return d;
  }
};

export function widgetSnapshot(m: LiveModel, now = Date.now()): Record<string, unknown> {
  const price = m.prices?.BTC ?? 0;
  const band = dcaBand(m.risk);
  const base = num('cm_base', 100);
  const sellBase = num('cm_sb', 100);
  const sellPct = num('cm_sp', 0);
  let hold = 0;
  try {
    hold = (JSON.parse(localStorage.getItem('cm_hold') ?? '[]') as Array<{ t: string; a: number }>).find((h) => h.t === 'BTC')?.a ?? 0;
  } catch {
    /* brak */
  }
  const sellUsd = sellPct > 0 ? (hold * sellPct * price) / 100 : sellBase;
  const events = allEvents()
    .filter((e) => e.t > now - 2 * 3600_000)
    .slice(0, 8)
    .map((e) => ({ t: e.t, title: e.title, short: e.short }));
  const bmsb = price && m.sma20 && m.ema21 ? (price > Math.max(m.sma20, m.ema21) ? 'nad wstęgą' : price < Math.min(m.sma20, m.ema21) ? 'pod wstęgą' : 'w wstędze') : '';
  return {
    at: now,
    price,
    chg: m.chg,
    risk: m.risk,
    riskPrev: m.riskPrev,
    regime: m.regime,
    synth: m.synth,
    cycleYear: m.year,
    cycleDay: Math.floor((now - HALVING_4) / DAY),
    halvingDays: Math.max(0, Math.ceil((HALVING_5_EST - now) / DAY)),
    ath: m.athPrice,
    fromAth: m.athPrice ? (price / m.athPrice - 1) * 100 : null,
    bmsb,
    sma200: m.sma200,
    dca: { band, usd: band > 0 ? band * base : band < 0 ? -band * sellUsd : 0, pct: sellPct },
    events,
    morning: (() => { try { return currentMorning(now); } catch { return []; } })(),
  };
}

let last = '';
export function syncWidgets(m: LiveModel): void {
  if (!Capacitor.isNativePlatform() || !m || !(m.prices?.BTC > 0)) return;
  const json = JSON.stringify(widgetSnapshot(m));
  if (json === last) return;
  last = json;
  CmWidgets.update({ json }).catch(() => undefined);
}
