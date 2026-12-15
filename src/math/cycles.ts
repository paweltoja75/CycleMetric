export type CycleCategory = 'halving' | 'presidential' | 'theoretical';

export interface CycleOverlaySeries {
  id: string;
  name: string;
  category: CycleCategory;
  periodYears: number;
  theoreticalDisclaimer?: string;
  values: number[]; // znormalizowane wartości 0..100 wzdłuż osi czasu cyklu
}

export const AVAILABLE_CYCLE_OVERLAYS: Omit<CycleOverlaySeries, 'values'>[] = [
  {
    id: 'btc_halving_4y',
    name: 'Cykl halvingowy BTC (4 lata)',
    category: 'halving',
    periodYears: 4,
  },
  {
    id: 'us_presidential_4y',
    name: 'Cykl prezydencki USA (4 lata)',
    category: 'presidential',
    periodYears: 4,
  },
  {
    id: 'benner_cycle',
    name: 'Cykl Bennera (teoretyczny)',
    category: 'theoretical',
    periodYears: 27,
    theoreticalDisclaimer: 'Model historyczno-teoretyczny — nie stanowi prognozy.',
  },
  {
    id: 'kondratiev_wave',
    name: 'Fala Kondratiewa (teoretyczny)',
    category: 'theoretical',
    periodYears: 54,
    theoreticalDisclaimer: 'Długi cykl teoretyczny — warstwa poglądowa/edukacyjna.',
  },
  {
    id: 'kuznets_swing',
    name: 'Cykl Kuznetsa (teoretyczny)',
    category: 'theoretical',
    periodYears: 18,
    theoreticalDisclaimer: 'Cykl infrastrukturalny/demograficzny — warstwa poglądowa.',
  },
  {
    id: 'juglar_investment',
    name: 'Cykl Juglara (teoretyczny)',
    category: 'theoretical',
    periodYears: 9,
    theoreticalDisclaimer: 'Cykl nakładów inwestycyjnych — warstwa poglądowa.',
  },
  {
    id: 'kitchin_inventory',
    name: 'Cykl Kitchina (teoretyczny)',
    category: 'theoretical',
    periodYears: 3.5,
    theoreticalDisclaimer: 'Krótki cykl zapasów — warstwa poglądowa.',
  },
];

export function buildCycleOverlay(
  cycleId: string,
  pointsCount: number = 120,
): CycleOverlaySeries | null {
  const meta = AVAILABLE_CYCLE_OVERLAYS.find((c) => c.id === cycleId);
  if (!meta) return null;

  const safeCount = Math.max(8, pointsCount);
  const values: number[] = [];

  for (let i = 0; i < safeCount; i++) {
    const progress = i / (safeCount - 1);
    const angle = progress * Math.PI * 2;
    const wave = 50 + 38 * Math.sin(angle - Math.PI / 2) + 12 * Math.cos(angle * 2);
    values.push(Number(Math.max(0, Math.min(100, wave)).toFixed(2)));
  }

  return {
    ...meta,
    values,
  };
}
