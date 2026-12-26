/**
 * Gra „Decyzja w ciemno”: losowy tydzień z historii BTC, widzisz tylko przeszłość,
 * wybierasz kup / trzymaj / sprzedaj, potem odsłaniamy, co stało się w ciągu roku.
 * Punkty: dobra strona rynku daje punkty zależne od wielkości ruchu, zła odejmuje.
 */
import type { Point } from './stats';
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

export type MarketScenario = 'all' | 'bear';

/** Komentarz do decyzji: stały tekst zależny od ryzyka, bez AI i bez oceniania wyniku, który znamy dopiero po fakcie. */
export function coachAdvice(chosen: Choice, risk: number | null): string {
  if (risk == null) return '';
  if (risk < 0.35) {
    return chosen === 'buy'
      ? 'Trener: przy niskim ryzyku kupowanie na raty pasuje do planu DCA.'
      : 'Trener: ryzyko było niskie. Sprawdź, czy o decyzji nie przesądził strach.';
  }
  if (risk > 0.65) {
    return chosen === 'sell'
      ? 'Trener: przy wysokim ryzyku realizacja części zysków pasuje do planu.'
      : 'Trener: ryzyko było wysokie. Sprawdź, czy pozycja nie była za duża.';
  }
  return 'Trener: ryzyko było pośrodku. Tu najwięcej daje trzymanie się planu i wielkości pozycji.';
}

export function pickScenarioWeek(wk: Point[], scenario: MarketScenario, rnd: () => number): number | null {
  const validIndices: number[] = [];
  for (let i = 120; i < wk.length - 52; i++) {
    const p = wk[i][1];
    if (scenario === 'bear') {
      if (p / Math.max(...wk.slice(0, i + 1).map((x) => x[1])) - 1 < -0.5) validIndices.push(i);   // bessa: co najmniej połowa od szczytu
    } else {
      validIndices.push(i);
    }
  }
  if (!validIndices.length) return pickWeek(wk.length, rnd);
  return validIndices[Math.floor(rnd() * validIndices.length)];
}
