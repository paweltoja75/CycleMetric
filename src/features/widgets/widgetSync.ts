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

export function widgetSnapshot(m: LiveModel, now = Date.now()): Record<string, unknown> {
  const price = m.prices?.BTC ?? 0;
  const band = dcaBand(m.risk);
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
    dca: { band },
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
