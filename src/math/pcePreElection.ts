import { yoy, type Point } from './stats';

export interface PreElectionPcePoint {
  t: number;
  yoy: number;
  isPreElection: boolean;
}

export function pcePreElectionYoY(pcePts: Point[]): PreElectionPcePoint[] {
  const y = yoy(pcePts);
  return y.map(([t, val]) => {
    const year = new Date(t).getUTCFullYear();
    const isPreElection = year % 4 === 3 || year % 4 === 0;
    return { t, yoy: val, isPreElection };
  });
}
