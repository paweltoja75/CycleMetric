/**
 * Dynamic DCA: pasmo z ryzyka i sugerowana transakcja na dziś (te same pasma co na Starcie i w widgecie).
 * +5…+1 kupno (x = kwota bazowa), 0 trzymaj, −1…−5 sprzedaż (y = stała kwota albo % posiadanych BTC).
 */
export function dcaBand(r: number): number {
  const e = [0.09, 0.18, 0.27, 0.36, 0.45];
  for (let i = 0; i < 5; i++) if (r < e[i]) return 5 - i;
  if (r < 0.55) return 0;
  const s = [0.64, 0.73, 0.82, 0.91];
  for (let i = 0; i < 4; i++) if (r < s[i]) return -(i + 1);
  return -5;
}

export interface DcaSettings { base: number; sellBase: number; sellPct: number; hold: number }

export interface DcaSuggestion { band: number; side: 'buy' | 'sell' | 'hold'; usd: number; qty: number; label: string }

export function dcaSuggestion(risk: number, price: number, s: DcaSettings): DcaSuggestion {
  const band = dcaBand(risk);
  if (band === 0 || !(price > 0)) return { band, side: 'hold', usd: 0, qty: 0, label: 'Trzymaj: dziś bez transakcji' };
  if (band > 0) {
    const usd = band * s.base;
    return { band, side: 'buy', usd, qty: usd / price, label: `Kup ${band}x` };
  }
  const y = s.sellPct > 0 ? (s.hold * s.sellPct * price) / 100 : s.sellBase;
  const usd = -band * y;
  return { band, side: 'sell', usd, qty: usd / price, label: `Sprzedaj ${-band}y` };
}

/** Dyscyplina DCA: ile zakupów w ostatnich `days` dniach i ile dni od ostatniego. */
export function dcaStreak(dates: string[], now = Date.now(), days = 90): { recent: number; sinceLast: number | null } {
  const ts = dates.map((d) => Date.parse(d + 'T12:00:00Z')).filter(Number.isFinite).sort((a, b) => a - b);
  const recent = ts.filter((t) => t > now - days * 86_400_000).length;
  return { recent, sinceLast: ts.length ? Math.floor((now - ts[ts.length - 1]) / 86_400_000) : null };
}
