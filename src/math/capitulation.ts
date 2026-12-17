import type { Kline } from '../core/dataClient';

/**
 * Świece kapitulacyjne i dryf po kapitulacji (pomysł z odcinka Cowena „The Nature of Capitulations”).
 * Kapitulacja = spadkowa świeca (zamknięcie < otwarcie), której wolumen jest o co najmniej `z`
 * odchyleń standardowych wyższy od średniej z poprzednich `win` świec. Statystyka liczy, co cena
 * robiła potem: zmianę po kolejnych horyzontach, najgłębszy dołek i po ilu świecach wypadł.
 * Bez zaglądania w przyszłość: średnia i odchylenie liczone tylko z wcześniejszych świec.
 */

export interface CapitOpts {
  /** Ile poprzednich świec tworzy tło wolumenu. */
  win: number;
  /** Próg w odchyleniach standardowych. */
  z: number;
  /** Minimalny odstęp między zdarzeniami (w świecach), żeby jedna kapitulacja nie liczyła się kilka razy. */
  minGap: number;
  /** Horyzonty (w świecach) dla zmian ceny po kapitulacji. */
  horizons: number[];
  /** Okno (w świecach), w którym szukamy dołka po kapitulacji. */
  depthWin: number;
  /** Czas zmiany źródła danych (np. Bitstamp → Binance): tło wolumenu zaczyna się od nowa. */
  splitAt?: number;
}

export interface CapitEvent {
  t: number;
  idx: number;
  close: number;
  /** Spadek świecy (zamknięcie do otwarcia), %. */
  candlePct: number;
  /** Wolumen w odchyleniach standardowych od średniej. */
  z: number;
  /** Zmiana ceny zamknięcia po kolejnych horyzontach, % (null = jeszcze nie minęło). */
  fwd: Array<number | null>;
  /** Najniższe minimum w oknie depthWin względem zamknięcia świecy kapitulacji, % (≤ 0). */
  depth: number | null;
  /** Po ilu świecach wypadł ten dołek. */
  barsToLow: number | null;
  /** Czy okno depthWin już się zamknęło. */
  complete: boolean;
}

export const CAPIT_DAILY: CapitOpts = { win: 90, z: 2, minGap: 14, horizons: [7, 14, 21, 28], depthWin: 28 };
export const CAPIT_WEEKLY: CapitOpts = { win: 26, z: 2, minGap: 4, horizons: [1, 2, 4, 8], depthWin: 8 };

/** Z-score wolumenu każdej świecy względem `win` poprzednich (null, gdy za mało historii). */
export function volumeZ(k: Kline[], win: number, splitAt?: number): Array<number | null> {
  const out: Array<number | null> = new Array(k.length).fill(null);
  let start = 0;
  for (let i = 0; i < k.length; i++) {
    if (splitAt != null && k[i][0] >= splitAt && (i === 0 || k[i - 1][0] < splitAt)) start = i;
    if (i - start < win) continue;
    let s = 0;
    let s2 = 0;
    let n = 0;
    for (let j = i - win; j < i; j++) {
      const v = k[j][5];
      if (!(v > 0)) continue;
      s += v;
      s2 += v * v;
      n++;
    }
    if (n < win * 0.8) continue;
    const m = s / n;
    const sd = Math.sqrt(Math.max(0, s2 / n - m * m));
    if (sd > 0 && k[i][5] > 0) out[i] = (k[i][5] - m) / sd;
  }
  return out;
}

export function findCapitulations(k: Kline[], o: CapitOpts): CapitEvent[] {
  const zs = volumeZ(k, o.win, o.splitAt);
  const ev: CapitEvent[] = [];
  let lastIdx = -Infinity;
  for (let i = 0; i < k.length; i++) {
    const z = zs[i];
    const [t, open, , , close] = k[i];
    if (z == null || z < o.z || !(close < open)) continue;
    if (i - lastIdx < o.minGap) continue;
    lastIdx = i;
    const fwd = o.horizons.map((h) => (i + h < k.length ? (k[i + h][4] / close - 1) * 100 : null));
    const end = Math.min(k.length - 1, i + o.depthWin);
    let low = Infinity;
    let lowAt = -1;
    for (let j = i + 1; j <= end; j++) if (k[j][3] < low) { low = k[j][3]; lowAt = j; }
    ev.push({
      t, idx: i, close, candlePct: (close / open - 1) * 100, z, fwd,
      depth: lowAt < 0 ? null : Math.min(0, (low / close - 1) * 100),
      barsToLow: lowAt < 0 ? null : low < close ? lowAt - i : 0,
      complete: i + o.depthWin < k.length,
    });
  }
  return ev;
}

export interface CapitStats {
  n: number;
  /** Mediana zmiany po każdym horyzoncie, %. */
  medFwd: Array<number | null>;
  /** Jaki % zdarzeń był niżej po każdym horyzoncie. */
  lowerPct: Array<number | null>;
  /** Mediana głębokości dołka po kapitulacji, %. */
  medDepth: number | null;
  /** Mediana liczby świec do dołka (tylko zdarzenia z dalszym spadkiem). */
  medBarsToLow: number | null;
  /** Jaki % zdarzeń zrobił jeszcze niższy dołek w oknie. */
  lowerLowPct: number | null;
}

const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function capitStats(ev: CapitEvent[], horizons: number): CapitStats {
  const done = ev.filter((e) => e.complete);
  const medFwd: Array<number | null> = [];
  const lowerPct: Array<number | null> = [];
  for (let h = 0; h < horizons; h++) {
    const v = ev.map((e) => e.fwd[h]).filter((x): x is number => x != null);
    medFwd.push(median(v));
    lowerPct.push(v.length ? (v.filter((x) => x < 0).length / v.length) * 100 : null);
  }
  const deeper = done.filter((e) => e.depth != null && e.depth < 0);
  return {
    n: done.length,
    medFwd,
    lowerPct,
    medDepth: median(done.map((e) => e.depth ?? 0)),
    medBarsToLow: median(deeper.map((e) => e.barsToLow ?? 0)),
    lowerLowPct: done.length ? (deeper.length / done.length) * 100 : null,
  };
}
