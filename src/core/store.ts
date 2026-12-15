/**
 * Wspólny magazyn danych dla modułów (features). Jedno źródło prawdy:
 * moduły czytają stan i subskrybują zmiany, zamiast trzymać własne kopie.
 */
import type { ExtraData, Kline } from './dataClient';
import type { MacroBundle } from './macroData';
import type { OnchainBundle } from './onchainData';
import type { Point } from '../math/stats';

export interface AppData {
  /** Dzienne świece BTC/USD (Bitstamp 2011–2017 + Binance). */
  daily: Kline[];
  weekly: Kline[];
  /** Dzienne zamknięcia [t, close] — wygodne dla statystyk. */
  closes: Point[];
  price?: number;
  risk?: number;
  live: boolean;
  ext?: ExtraData;
  macro?: MacroBundle;
  onchain?: OnchainBundle;
}

const state: AppData = { daily: [], weekly: [], closes: [], live: false };
const subs = new Set<() => void>();

export function getData(): Readonly<AppData> {
  return state;
}

export function setData(patch: Partial<AppData>): void {
  Object.assign(state, patch);
  if (patch.daily) state.closes = patch.daily.map((k) => [k[0], k[4]] as Point);
  subs.forEach((f) => {
    try {
      f();
    } catch (e) {
      console.error(e);
    }
  });
}

export function subscribe(fn: () => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}
