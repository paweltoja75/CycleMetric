/**
 * Kontrakty na 3-miesięczny SOFR (CME, symbol SR3), opóźnione notowania z publicznego wykresu Yahoo Finance.
 * Cena = 100 − oczekiwana średnia stopa SOFR w kwartale, który zaczyna się w miesiącu kontraktu.
 * CME nie daje darmowego API, więc gdy Yahoo nie odpowie, karta pokazuje dotychczasowe przybliżenie z bonów.
 */
import { fetchWithTimeout } from './dataClient';
import type { CurvePoint } from '../math/signals2212';

const KEY = 'cm_sr3_v1';
const TTL = 6 * 3600_000;
const CODES: Array<[number, string, string]> = [[2, 'H', 'mar'], [5, 'M', 'cze'], [8, 'U', 'wrz'], [11, 'Z', 'gru']];

/** Najbliższe `n` kwartalnych kontraktów (od pierwszego, którego kwartał jeszcze się nie zaczął). */
export function sofrContracts(now: number, n = 8): Array<{ sym: string; label: string; t: number }> {
  const out: Array<{ sym: string; label: string; t: number }> = [];
  for (let y = new Date(now).getUTCFullYear(); out.length < n; y++) for (const [m, c, l] of CODES) {
    const t = Date.UTC(y, m, 17);
    if (t <= now || out.length >= n) continue;
    out.push({ sym: `SR3${c}${String(y % 100).padStart(2, '0')}.CME`, label: `${l} ${y}`, t });
  }
  return out;
}

export function parseSofrPrice(j: unknown): number | null {
  const r = (j as { chart?: { result?: Array<{ meta?: { regularMarketPrice?: number }; indicators?: { quote?: Array<{ close?: Array<number | null> }> } }> } })?.chart?.result?.[0];
  const p = r?.meta?.regularMarketPrice ?? r?.indicators?.quote?.[0]?.close?.filter((x) => x != null).pop();
  return p != null && p > 85 && p < 101 ? p : null;
}

export interface SofrCurve { at: number; pts: CurvePoint[] }

export function cachedSofr(): SofrCurve | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as SofrCurve | null; } catch { return null; }
}

let inflight: Promise<SofrCurve | null> | null = null;
export function loadSofr(now = Date.now()): Promise<SofrCurve | null> {
  const c = cachedSofr();
  if (c && now - c.at < TTL) return Promise.resolve(c);
  inflight ??= (async () => {
    const got = await Promise.all(sofrContracts(now).map(async (k): Promise<CurvePoint | null> => {
      try {
        const p = parseSofrPrice(await (await fetchWithTimeout(`https://query1.finance.yahoo.com/v8/finance/chart/${k.sym}?range=5d&interval=1d`, 10000)).json());
        return p == null ? null : { label: k.label, t: k.t, rate: 100 - p };
      } catch { return null; }
    }));
    const pts = got.filter((x): x is CurvePoint => x != null);
    if (pts.length < 4) return c;
    const out = { at: now, pts };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca */ }
    return out;
  })().finally(() => { inflight = null; });
  return inflight;
}
