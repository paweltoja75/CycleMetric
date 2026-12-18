import { getData } from '../../core/store';
import { meanReversionIndex, type MriResult } from '../../math/meanReversion';

let memo: { key: string; v: MriResult | null } | null = null;

/** Mean Reversion Index z danych aplikacji, liczony raz na zmianę danych (wykres ryzyka, Dno i szczyt, alerty, Memo). */
export function mriNow(): MriResult | null {
  const D = getData();
  const c = D.closes;
  const key = `${c.length}|${c.at(-1)?.[0]}|${D.onchain?.fetchedAt ?? 0}`;
  if (memo?.key === key) return memo.v;
  let v: MriResult | null = null;
  try { v = meanReversionIndex(c, D.onchain?.series ?? {}); } catch { v = null; }
  memo = { key, v };
  return v;
}
