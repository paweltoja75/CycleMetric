/**
 * Cele życiowe (samochód, dom, spłata kredytu…): każdy cel dostaje część portfela (%),
 * a postęp to ta część bieżącej wartości portfela. Do tego: ile odkładać miesięcznie bez
 * zakładania wzrostu, kamienie milowe, seria miesięcy z zakupem z rejestru transakcji
 * i podpowiedzi (np. krótki termin przy zmiennym aktywie).
 */

export interface LifeGoal {
  id: string;
  name: string;
  icon: string;
  /** kwota celu w USD */
  target: number;
  /** termin RRRR-MM-DD */
  due: string;
  /** część portfela przypisana do celu, % */
  share: number;
  /** data utworzenia RRRR-MM-DD */
  created: string;
}

export const GOAL_PRESETS: Array<{ icon: string; name: string }> = [
  { icon: '🚗', name: 'Samochód' },
  { icon: '🏠', name: 'Wkład własny na dom' },
  { icon: '💳', name: 'Spłata kredytu' },
  { icon: '🛟', name: 'Poduszka finansowa' },
  { icon: '✈️', name: 'Podróż' },
  { icon: '🎓', name: 'Edukacja' },
  { icon: '🏖️', name: 'Emerytura' },
  { icon: '⭐', name: 'Inny cel' },
];

export const MILESTONES = [10, 25, 50, 75, 100];
const DAY = 86_400_000;

export interface GoalProgress {
  current: number;
  pct: number;
  left: number;
  monthsLeft: number;
  /** ile dokładać miesięcznie, żeby zdążyć bez wzrostu cen (0 gdy osiągnięty) */
  monthlyNeeded: number;
  /** ostatni osiągnięty kamień milowy (%), 0 gdy żaden */
  milestone: number;
  next: number | null;
  status: 'done' | 'overdue' | 'ontrack' | 'behind' | 'start';
  tips: string[];
}

const monthsBetween = (a: number, b: number) => Math.max(0, (b - a) / (30.4375 * DAY));

export function goalProgress(g: LifeGoal, portfolioUsd: number, now = Date.now(), monthlyPlan = 0): GoalProgress {
  const current = Math.max(0, portfolioUsd) * Math.max(0, Math.min(100, g.share)) / 100;
  const pct = g.target > 0 ? Math.min(100, (current / g.target) * 100) : 0;
  const left = Math.max(0, g.target - current);
  const due = Date.parse(g.due + 'T00:00:00Z');
  const created = Date.parse(g.created + 'T00:00:00Z');
  const monthsLeft = Number.isFinite(due) ? monthsBetween(now, due) : 0;
  const monthlyNeeded = left <= 0 ? 0 : monthsLeft >= 1 ? left / monthsLeft : left;
  const milestone = [...MILESTONES].reverse().find((m) => pct >= m) ?? 0;
  const next = MILESTONES.find((m) => pct < m) ?? null;
  // oczekiwany postęp liniowy od utworzenia do terminu
  const span = Number.isFinite(due) && Number.isFinite(created) && due > created ? due - created : 0;
  const expected = span ? Math.min(100, ((now - created) / span) * 100) : 0;
  const status: GoalProgress['status'] = pct >= 100 ? 'done' : Number.isFinite(due) && now > due ? 'overdue' : expected < 5 ? 'start' : pct >= expected ? 'ontrack' : 'behind';
  const tips: string[] = [];
  if (status !== 'done' && monthsLeft < 24 && monthsLeft > 0) tips.push('Do terminu zostało mniej niż 2 lata. Krypto potrafi spaść o połowę w kilka miesięcy, więc pieniądze na bliski cel warto stopniowo przenosić do stabilnych (np. lokata, obligacje, stablecoin).');
  if (status === 'behind' && monthlyPlan > 0 && monthlyNeeded > monthlyPlan * (g.share / 100) * 1.2) tips.push(`Twoja część wpłat na ten cel to ok. ${Math.round(monthlyPlan * g.share / 100)} USD miesięcznie, a potrzeba ok. ${Math.round(monthlyNeeded)} USD. Możesz przesunąć termin, zwiększyć wpłatę albo udział portfela.`);
  if (status === 'ontrack') tips.push('Idziesz zgodnie z planem albo szybciej. Tak trzymaj.');
  if (status === 'done') tips.push('Cel osiągnięty! Zastanów się, czy zabezpieczyć tę kwotę poza zmiennym rynkiem.');
  if (status === 'overdue') tips.push('Termin minął. Ustaw nowy termin albo zmniejsz kwotę celu.');
  return { current, pct, left, monthsLeft, monthlyNeeded, milestone, next, status, tips };
}

/** Seria kolejnych miesięcy (kończąc na bieżącym lub poprzednim) z co najmniej jednym zakupem. */
export function buyStreak(entries: Array<{ d: string; side: string }>, now = Date.now()): number {
  const months = new Set(entries.filter((e) => e.side === 'buy' && /^\d{4}-\d{2}/.test(e.d)).map((e) => e.d.slice(0, 7)));
  const d = new Date(now);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  const key = () => `${y}-${String(m + 1).padStart(2, '0')}`;
  const back = () => { m--; if (m < 0) { m = 11; y--; } };
  if (!months.has(key())) back(); // bieżący miesiąc jeszcze trwa
  let n = 0;
  while (months.has(key())) { n++; back(); }
  return n;
}

/** Krótka zachęta zależna od postępu. */
export function cheer(pct: number): string {
  if (pct >= 100) return 'Brawo, cel osiągnięty!';
  if (pct >= 75) return 'Ostatnia prosta.';
  if (pct >= 50) return 'Ponad połowa drogi.';
  if (pct >= 25) return 'Ćwierć za Tobą, dobry rytm.';
  if (pct >= 10) return 'Pierwsze 10% zrobione.';
  return 'Każdy zakup przybliża Cię do celu.';
}
