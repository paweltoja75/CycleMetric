// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Port do TypeScript wskaźnika „CVDD Bands | Astral Vision” (Pine Script, © AstralVision, MPL-2.0).
// Zmiany względem oryginału: realized cap z darmowego CoinMetrics Community (kapitalizacja / MVRV);
// domyślnie gotowe CVDD Willy’ego Woo (darmowy plik woocharts.com); zapas: realized cap / 22 mln
// (wolumen Glassnode jest płatny, więc nie jest odejmowany), albo CVDD z Bitbo, gdy użytkownik poda klucz.

import type { IBar, IndOut, Vals } from './indicators';

export const CVDD_THEMES: Array<[number, string, string, string]> = [
  [0, 'Inferno', '#ff0000', '#780000'],
  [1, 'Paradiso', '#00d2ff', '#0050a0'],
  [2, 'Futura', '#00ffb4', '#b400ff'],
  [3, 'Infinito', '#b478ff', '#ffdc50'],
  [4, 'Hermes', '#ffa000', '#00b478'],
];

const START = Date.UTC(2011, 7, 6);

function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** CVDD dopasowane do świec: ostatnia znana wartość nie późniejsza niż czas świecy. */
export function alignSeries(b: IBar[], pts: Array<{ t: number; v: number }>): Vals {
  const out: Vals = [];
  let j = -1;
  for (const k of b) {
    while (j + 1 < pts.length && pts[j + 1].t <= k.t) j++;
    out.push(j >= 0 ? pts[j].v : null);
  }
  return out;
}

export function cvddBands(b: IBar[], p: Record<string, number>, ext: Record<string, Array<{ t: number; v: number }>> | undefined, posOverride?: string): IndOut {
  const approx = ext?.rcap?.map((x) => ({ t: x.t, v: x.v / 22_000_000 }));
  const pts = p.source === 1 ? ext?.cvdd : p.source === 2 ? approx : ext?.woo?.length ? ext.woo : approx;
  const theme = CVDD_THEMES.find((x) => x[0] === p.theme) ?? CVDD_THEMES[0];
  const pos = posOverride ?? theme[2];
  const neg = theme[3];
  if (!pts?.length) {
    const last = b.length - 1;
    return last < 0 ? { lines: [] } : { lines: [], labels: [{ i: last, y: b[last].c, text: p.source === 1 ? 'CVDD: brak danych. Dodaj klucz Bitbo w ⚙ › Argumenty' : 'CVDD: brak danych (tylko BTC/USD, ładowanie…)', color: '#475569' }] };
  }
  const al = alignSeries(b, pts);
  const valid = (i: number) => al[i] != null && b[i].t > START;
  const mid: Vals = al.map((v, i) => (valid(i) ? v : null));
  const bottom: Vals = mid.map((v) => (v == null ? null : (v * p.shift) / 100));
  const top: Vals = mid.map((v, i) => (v == null ? null : v * Math.pow(10, -8.1775e-13 * (p.slope / 100) * b[i].t + 1.965805965 * (p.intercept / 100))));
  const glow = p.glow === 1;
  const lines = [
    ...(glow ? [{ name: 'Dół – poświata', color: alpha(pos, 0.4), vals: bottom, width: 8 }, { name: 'Dół – poświata 2', color: alpha(pos, 0.7), vals: bottom, width: 4 }] : []),
    { name: 'CVDD dół', color: pos, vals: bottom, width: 2 },
    ...(glow ? [{ name: 'Środek – poświata', color: alpha(pos, 0.4), vals: mid, width: 8 }, { name: 'Środek – poświata 2', color: alpha(pos, 0.7), vals: mid, width: 4 }] : []),
    { name: 'CVDD', color: pos, vals: mid, width: 2 },
    ...(glow ? [{ name: 'Góra – poświata', color: alpha(neg, 0.4), vals: top, width: 8 }, { name: 'Góra – poświata 2', color: alpha(neg, 0.7), vals: top, width: 4 }] : []),
    { name: 'CVDD góra', color: neg, vals: top, width: 2 },
  ];
  const bg = b.map((k, i) => (!valid(i) ? null : k.h >= (top[i] as number) ? alpha(neg, 0.5) : k.l <= (mid[i] as number) ? alpha(pos, 0.5) : null));
  return { lines, bands: [{ upper: bottom, lower: mid, color: alpha(pos, 0.5) }], bg };
}
