import { chainRiskNow } from '../../core/chainRisk';
import { getData } from '../../core/store';
import { summaryRisk } from '../../math/compass';
import { crowdInputs } from '../sentiment/crowdSignals';
import { levNow } from '../sentiment/leverageView';

/**
 * Ryzyko łączne „teraz” z jednego miejsca, żeby Kompas, Start, Memo i Rano w 30 s pokazywały tę samą liczbę.
 * Cena (model z ustawień), on-chain (pięć wskaźników albo MVRV Z) i nastroje (F&G, uwaga tłumu, dźwignia).
 */
export function summaryNow(now = Date.now()): ReturnType<typeof summaryRisk> {
  const D = getData();
  const z = D.onchain?.series['mvrv-zscore']?.at(-1)?.[1] ?? null;
  const fng = D.ext?.fng?.value ?? null;
  let social: number | null = null;
  try { social = crowdInputs(now).social; } catch { /* brak danych tłumu */ }
  return summaryRisk(D.risk ?? null, z, { fng, social, lev: levNow(now) }, chainRiskNow()?.total);
}
