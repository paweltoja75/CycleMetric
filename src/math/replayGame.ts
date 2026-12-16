/**
 * Gra „Decyzja w ciemno”: losowy tydzień z historii BTC, widzisz tylko przeszłość,
 * wybierasz kup / trzymaj / sprzedaj, potem odsłaniamy, co stało się w ciągu roku.
 * Punkty: dobra strona rynku daje punkty zależne od wielkości ruchu, zła odejmuje.
 */
export type Choice = 'buy' | 'hold' | 'sell';

/** Ocena decyzji przy zmianie ceny po roku `ret` (np. 0,35 = +35%). */
export function scoreChoice(c: Choice, ret: number): { pts: number; verdict: 'good' | 'ok' | 'bad' } {
  const mag = Math.min(3, Math.abs(ret) / 0.25); // 25% ruchu = 1 punkt, maks. 3
  if (Math.abs(ret) < 0.1) return c === 'hold' ? { pts: 1, verdict: 'good' } : { pts: 0, verdict: 'ok' };
  if (c === 'hold') return { pts: 0, verdict: 'ok' };
  const right = (c === 'buy' && ret > 0) || (c === 'sell' && ret < 0);
  const p = Math.max(1, Math.round(mag));
  return right ? { pts: p, verdict: 'good' } : { pts: -p, verdict: 'bad' };
}

/** Co podpowiadał model ryzyka (strefy DCA aplikacji). */
export function modelChoice(risk: number | null): Choice | null {
  if (risk == null) return null;
  return risk < 0.45 ? 'buy' : risk > 0.55 ? 'sell' : 'hold';
}

/** Losuje indeks tygodnia z co najmniej `back` tygodniami historii i `ahead` przyszłości. */
export function pickWeek(n: number, rnd: () => number, back = 120, ahead = 52): number | null {
  if (n < back + ahead + 1) return null;
  return back + Math.floor(rnd() * (n - back - ahead));
}

export interface GameStats { rounds: number; pts: number; good: number; streak: number; best: number; beatModel: number }
export const EMPTY_STATS: GameStats = { rounds: 0, pts: 0, good: 0, streak: 0, best: 0, beatModel: 0 };

export function addRound(s: GameStats, you: { pts: number; verdict: string }, model: { pts: number } | null): GameStats {
  const streak = you.verdict === 'good' ? s.streak + 1 : 0;
  return { rounds: s.rounds + 1, pts: s.pts + you.pts, good: s.good + (you.verdict === 'good' ? 1 : 0), streak, best: Math.max(s.best, streak), beatModel: s.beatModel + (model && you.pts > model.pts ? 1 : 0) };
}
