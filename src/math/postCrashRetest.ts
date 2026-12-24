export interface CrashEvent {
  t: number;
  priceAtCrash: number;
  crashLow: number;
  deepened: boolean;
  daysToDeepen?: number;
}

export interface PostCrashResult {
  total: number;
  deepened: number;
  pct: number;
  events: CrashEvent[];
}

export function calcPostCrashRetest(closes: [number, number][]): PostCrashResult {
  if (!closes || closes.length < 94) {
    return { total: 0, deepened: 0, pct: 0, events: [] };
  }
  const events: CrashEvent[] = [];
  for (let i = 1; i < closes.length; i++) {
    let triggered = false;
    let crashLow = closes[i][1];
    let crashTime = closes[i][0];
    let startPrice = closes[i][1];
    for (let lb = 1; lb <= 3; lb++) {
      if (i - lb >= 0) {
        const p0 = closes[i - lb][1];
        const p1 = closes[i][1];
        if (p0 > 0 && (p1 - p0) / p0 <= -0.25) {
          triggered = true;
          startPrice = p0;
          for (let k = i - lb; k <= i; k++) {
            if (closes[k][1] < crashLow) crashLow = closes[k][1];
          }
          break;
        }
      }
    }
    if (triggered) {
      let deepened = false;
      let daysToDeepen: number | undefined = undefined;
      const limit = Math.min(closes.length, i + 90);
      for (let j = i + 1; j < limit; j++) {
        if (closes[j][1] < crashLow) {
          deepened = true;
          daysToDeepen = Math.round((closes[j][0] - crashTime) / 86400000);
          break;
        }
      }
      const last = events[events.length - 1];
      if (!last || crashTime - last.t > 14 * 86400000) {
        events.push({ t: crashTime, priceAtCrash: startPrice, crashLow, deepened, daysToDeepen });
      }
    }
  }
  const now = closes[closes.length - 1][0];
  const finishedEvents = events.filter(e => (now - e.t) >= 90 * 86400000);
  const validTotal = finishedEvents.length;
  const validDeepened = finishedEvents.filter(e => e.deepened).length;
  const pct = validTotal > 0 ? Math.round((validDeepened / validTotal) * 100) : 0;
  return {
    total: validTotal,
    deepened: validDeepened,
    pct,
    events,
  };
}
