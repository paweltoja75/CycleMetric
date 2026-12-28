import type { Point } from './stats';

export interface CreditStandardsResult {
  value: number | null;
  score: number | null;
  at: number;
  name: string;
}

export function analyzeCreditStandards(pts: Point[] | undefined): CreditStandardsResult | null {
  if (!pts || pts.length === 0) return null;
  const last = pts[pts.length - 1];
  if (!last || !Number.isFinite(last[1])) return null;
  const val = last[1];
  
  const values = pts.map(p => p[1]).filter(Number.isFinite);
  if (values.length === 0) return { value: val, score: 0.5, at: last[0], name: 'SLOOS' };
  
  const min = Math.min(...values);
  const max = Math.max(...values);
  const score = max === min ? 0.5 : Math.max(0, Math.min(1, (val - min) / (max - min)));
  
  return {
    value: val,
    score,
    at: last[0],
    name: 'SLOOS (zaostrzanie kredytów)'
  };
}
