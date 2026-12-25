export interface Ai4CScore {
  context: boolean;
  control: boolean;
  critique: boolean;
  continuity: boolean;
  score: number;
  total: number;
  stageLabel: string;
}

export function calc4CAiStage(completedIds: Set<string> | string[]): Ai4CScore {
  const set = completedIds instanceof Set ? completedIds : new Set(completedIds);
  const context = set.has('ai-context');
  const control = set.has('ai-control');
  const critique = set.has('ai-challenge');
  const continuity = set.has('ai-continuity');

  const count = (context ? 1 : 0) + (control ? 1 : 0) + (critique ? 1 : 0) + (continuity ? 1 : 0);
  let stageLabel = 'Początkujący (Wyszukiwacz)';
  if (count === 1 || count === 2) stageLabel = 'Konsultant AI';
  else if (count === 3) stageLabel = 'Analityk 4C';
  else if (count === 4) stageLabel = 'Trener AI (Coach)';

  return {
    context,
    control,
    critique,
    continuity,
    score: count,
    total: 4,
    stageLabel,
  };
}
