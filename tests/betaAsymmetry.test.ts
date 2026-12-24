import { describe, it, expect } from 'vitest';
import { betaSlope, calcBetaAsymmetry, rollingBetaAsymmetry, latestBetaAsymmetry, type Point } from '../src/math/stats';

describe('betaSlope', () => {
  it('oblicza poprawnie współczynnik beta dla idealnej relacji liniowej', () => {
    const bench = [0.01, 0.02, 0.03, -0.01, -0.02];
    const asset = [0.02, 0.04, 0.06, -0.02, -0.04];
    const b = betaSlope(asset, bench);
    expect(b).not.toBeNull();
    expect(b!).toBeCloseTo(2.0, 4);
  });

  it('zwraca null przy mniej niż 3 punktach lub zerowej wariancji benchmarku', () => {
    expect(betaSlope([1, 2], [1, 2])).toBeNull();
    expect(betaSlope([1, 2, 3], [5, 5, 5])).toBeNull();
  });
});

describe('calcBetaAsymmetry', () => {
  it('oblicza Downside Beta, Upside Beta oraz ich iloraz', () => {
    // Dni spadkowe: b = [-0.02, -0.01, -0.03], a = [-0.04, -0.02, -0.06] -> betaDown = 2.0
    // Dni wzrostowe: b = [0.01, 0.02, 0.03], a = [0.01, 0.02, 0.03] -> betaUp = 1.0
    const bench = [-0.02, -0.01, -0.03, 0.01, 0.02, 0.03];
    const asset = [-0.04, -0.02, -0.06, 0.01, 0.02, 0.03];
    const res = calcBetaAsymmetry(asset, bench, 3);
    expect(res).not.toBeNull();
    expect(res!.downBeta).toBeCloseTo(2.0, 4);
    expect(res!.upBeta).toBeCloseTo(1.0, 4);
    expect(res!.ratio).toBeCloseTo(2.0, 4);
  });

  it('wykrywa asymetrię siły relatywnej (ratio < 1)', () => {
    // Dni spadkowe: spadek 1:1 (beta = 1.0)
    // Dni wzrostowe: wzrost 2:1 (beta = 2.0)
    const bench = [-0.02, -0.01, -0.03, 0.01, 0.02, 0.03];
    const asset = [-0.02, -0.01, -0.03, 0.02, 0.04, 0.06];
    const res = calcBetaAsymmetry(asset, bench, 3);
    expect(res).not.toBeNull();
    expect(res!.ratio).toBeCloseTo(0.5, 4);
  });

  it('zwraca null przy braku wystarczającej liczby dni lub ujemnej becie na wzrostach', () => {
    const bench = [-0.02, -0.01, 0.01];
    const asset = [-0.02, -0.01, 0.01];
    expect(calcBetaAsymmetry(asset, bench, 3)).toBeNull();

    const benchUp = [0.01, 0.02, 0.03, -0.01, -0.02, -0.03];
    const assetInverted = [-0.01, -0.02, -0.03, -0.01, -0.02, -0.03];
    expect(calcBetaAsymmetry(assetInverted, benchUp, 3)).toBeNull();
  });
});

describe('rollingBetaAsymmetry i latestBetaAsymmetry', () => {
  const DAY = 86_400_000;
  const baseTime = 1_700_000_000_000;

  it('generuje punkty kroczącej asymetrii dla dopasowanych serii', () => {
    const btc: Point[] = [];
    const ndx: Point[] = [];
    let pBtc = 30000;
    let pNdx = 15000;

    for (let i = 0; i < 20; i++) {
      const t = baseTime + i * DAY;
      const changeNdx = i % 4 === 0 ? -0.02 : i % 4 === 1 ? 0.01 : i % 4 === 2 ? -0.015 : 0.025;
      const changeBtc = i % 4 === 0 || i % 4 === 2 ? changeNdx * 2 : changeNdx;
      pNdx *= Math.exp(changeNdx);
      pBtc *= Math.exp(changeBtc);
      btc.push([t, pBtc]);
      ndx.push([t, pNdx]);
    }

    const rolling = rollingBetaAsymmetry(btc, ndx, 8);
    expect(rolling.length).toBeGreaterThan(0);
    const lastVal = rolling[rolling.length - 1];
    expect(lastVal[0]).toBe(btc[btc.length - 1][0]);
    expect(lastVal[1]).toBeGreaterThan(1.0);

    const latest = latestBetaAsymmetry(btc, ndx, 8);
    expect(latest).not.toBeNull();
    expect(latest!.ratio).toBeCloseTo(lastVal[1], 2);
  });

  it('zwraca pustą serię przy braku wystarczających danych', () => {
    const btc: Point[] = [[baseTime, 30000]];
    const ndx: Point[] = [[baseTime, 15000]];
    expect(rollingBetaAsymmetry(btc, ndx, 120)).toEqual([]);
    expect(latestBetaAsymmetry(btc, ndx, 120)).toBeNull();
  });
});
