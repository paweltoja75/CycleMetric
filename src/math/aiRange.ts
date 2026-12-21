/**
 * Zakres AI w Chart Lab (jak „AI range” w TradingView): zaznaczasz zakres dat i pytasz AI o ten ruch.
 * Tutaj tylko liczby i treść pytania; samo zapytanie idzie do Gemini darmowym kluczem użytkownika.
 */
export interface RBar { t: number; o: number; h: number; l: number; c: number; v: number }

export const AI_SUGGESTIONS: Array<{ id: string; label: string; ask: string }> = [
  { id: 'move', label: 'Wyjaśnij ten ruch ceny', ask: 'Wyjaśnij ten ruch ceny: co się działo i dlaczego.' },
  { id: 'events', label: 'Znajdź wydarzenia stojące za tym ruchem', ask: 'Jakie wydarzenia (makro, regulacje, ETF, upadki firm, halving, dane) mogły stać za tym ruchem? Podaj daty.' },
  { id: 'tech', label: 'Przeanalizuj wskaźniki techniczne w tym obszarze', ask: 'Przeanalizuj technicznie ten obszar: trend, wsparcia i opory, wolumen, formacje, co z tego wynika.' },
];

const pl = (v: number): string => v.toLocaleString('pl-PL', { maximumFractionDigits: v >= 100 ? 0 : v >= 1 ? 2 : 6 });
const day = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** Podsumowanie zakresu: start, koniec, szczyt, dołek, zmiana, największe obsunięcie, wolumen. */
export function rangeSummary(bars: RBar[]): { from: number; to: number; open: number; close: number; hi: number; hiT: number; lo: number; loT: number; change: number; maxDd: number; bars: number } | null {
  if (!bars.length) return null;
  let hi = -Infinity;
  let lo = Infinity;
  let hiT = bars[0].t;
  let loT = bars[0].t;
  let peak = -Infinity;
  let maxDd = 0;
  for (const b of bars) {
    if (b.h > hi) { hi = b.h; hiT = b.t; }
    if (b.l < lo) { lo = b.l; loT = b.t; }
    peak = Math.max(peak, b.h);
    maxDd = Math.min(maxDd, b.l / peak - 1);
  }
  const open = bars[0].o;
  const close = bars[bars.length - 1].c;
  return { from: bars[0].t, to: bars[bars.length - 1].t, open, close, hi, hiT, lo, loT, change: close / open - 1, maxDd, bars: bars.length };
}

/** Treść pytania do AI: kontekst wykresu, podsumowanie i do 120 świec (rzadziej przy długich zakresach). */
export function aiPrompt(pair: string, tf: string, bars: RBar[], question: string): string {
  const s = rangeSummary(bars);
  if (!s) return question;
  const step = Math.max(1, Math.ceil(bars.length / 120));
  const rows = bars.filter((_, i) => i % step === 0 || i === bars.length - 1).map((b) => `${day(b.t)} O${pl(b.o)} H${pl(b.h)} L${pl(b.l)} C${pl(b.c)}${b.v ? ` V${Math.round(b.v)}` : ''}`);
  return [
    'Jesteś analitykiem rynku w aplikacji CycleMetric. Odpowiadaj po polsku, krótko (do 12 zdań), konkretnie, bez porad inwestycyjnych.',
    `Wykres: ${pair}, interwał ${tf}. Zaznaczony zakres: ${day(s.from)} – ${day(s.to)} (${s.bars} świec).`,
    `Otwarcie ${pl(s.open)}, zamknięcie ${pl(s.close)}, zmiana ${(s.change * 100).toFixed(1)}%. Szczyt ${pl(s.hi)} (${day(s.hiT)}), dołek ${pl(s.lo)} (${day(s.loT)}). Największe obsunięcie ${(s.maxDd * 100).toFixed(1)}%.`,
    `Świece (data O H L C V):\n${rows.join('\n')}`,
    `Pytanie: ${question}`,
  ].join('\n\n');
}
