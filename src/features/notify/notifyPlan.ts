/**
 * Plan powiadomień lokalnych (bez DOM i bez Capacitora, żeby dało się go testować).
 * Wydarzenia makro: przypomnienie `leadMin` minut przed publikacją. Dzień DCA: co tydzień.
 * Zmiana strefy ryzyka: sprawdzana przy każdym odświeżeniu danych w aplikacji.
 */
import type { EventKind } from '../../data/macroSchedule';

export interface NotifySettings {
  macro: boolean;
  kinds: EventKind[];
  leadMin: number;
  dca: boolean;
  /** 1 = niedziela … 7 = sobota (jak w Capacitor LocalNotifications). */
  dcaWeekday: number;
  dcaHour: number;
  zone: boolean;
  /** Alert, gdy napięcie dźwigni wchodzi w strefę przegrzania. */
  lev: boolean;
  /** Cena BTC przecina linię poziomą z Chart Lab (BTC/USD). */
  lines: boolean;
  /** Ryzyko on-chain schodzi poniżej 0,10 (strefa dna). */
  bottom: boolean;
}

export const DEFAULT_NOTIFY: NotifySettings = {
  macro: true,
  kinds: ['fomc', 'cpi', 'nfp', 'pce'],
  leadMin: 60,
  dca: false,
  dcaWeekday: 2,
  dcaHour: 9,
  zone: true,
  lev: true,
  lines: true,
  bottom: true,
};

export interface PlannedNote {
  id: number;
  title: string;
  body: string;
  at?: number;
  weekly?: { weekday: number; hour: number; minute: number };
}

export const MACRO_ID0 = 1000;
export const DCA_ID = 2000;
export const ZONE_ID = 3000;
export const LEV_ID = 4000;
export const LINE_ID0 = 5000;
export const BOTTOM_ID = 6000;

export interface EventLite { kind: EventKind; t: number; title: string; short: string }

export function planMacro(events: EventLite[], s: NotifySettings, now = Date.now(), horizonDays = 45, max = 40): PlannedNote[] {
  if (!s.macro) return [];
  const out: PlannedNote[] = [];
  for (const e of events) {
    const at = e.t - s.leadMin * 60_000;
    if (at <= now + 30_000 || e.t > now + horizonDays * 86_400_000 || !s.kinds.includes(e.kind)) continue;
    const time = new Date(e.t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    out.push({
      id: MACRO_ID0 + out.length,
      title: `${e.short} za ${s.leadMin >= 60 ? Math.round(s.leadMin / 60) + ' godz.' : s.leadMin + ' min'}`,
      body: `${e.title} o ${time}. Zmienność BTC często rośnie wokół publikacji.`,
      at,
    });
    if (out.length >= max) break;
  }
  return out;
}

export function planDca(s: NotifySettings, base: number, mult: string): PlannedNote[] {
  if (!s.dca) return [];
  return [{
    id: DCA_ID,
    title: 'Dzień DCA',
    body: `Sprawdź sugestię Dynamic DCA (kwota bazowa ${base} USD${mult ? `, ostatnio ${mult}` : ''}).`,
    weekly: { weekday: s.dcaWeekday, hour: s.dcaHour, minute: 0 },
  }];
}

/** Strefy ryzyka jak w aplikacji: 0–0,2 / 0,2–0,4 / 0,4–0,6 / 0,6–0,8 / 0,8–1. */
export const ZONES = ['głęboka akumulacja', 'akumulacja', 'neutralnie', 'podwyższone', 'wysokie'];
export const zoneOf = (r: number): number => Math.max(0, Math.min(4, Math.floor(r / 0.2)));

/**
 * Czy wysłać powiadomienie o zmianie strefy. Bufor 0,02 chroni przed skakaniem na granicy.
 * Zwraca nową strefę do zapamiętania albo null, gdy nic się nie zmieniło.
 */
export function zoneChange(prev: number | null, risk: number): { zone: number; note: PlannedNote | null } | null {
  const z = zoneOf(risk);
  if (prev == null) return { zone: z, note: null };
  if (z === prev) return null;
  const edge = z > prev ? z * 0.2 : (z + 1) * 0.2;
  if (Math.abs(risk - edge) < 0.02) return null;
  return {
    zone: z,
    note: {
      id: ZONE_ID,
      title: `Ryzyko: ${ZONES[z]}`,
      body: `Ryzyko BTC przeszło ze strefy „${ZONES[prev]}” do „${ZONES[z]}” (${risk.toFixed(2).replace('.', ',')}).`,
      at: Date.now() + 2000,
    },
  };
}

/**
 * Dźwignia z histerezą: „gorąco” od 70/100, powrót do normy dopiero poniżej 55.
 * Powiadomienie tylko przy wejściu w przegrzanie.
 */
export function levChange(prevHot: boolean | null, score: number): { hot: boolean; note: PlannedNote | null } | null {
  const hot = prevHot ? score >= 55 : score >= 70;
  if (prevHot == null) return { hot, note: null };
  if (hot === prevHot) return null;
  return {
    hot,
    note: hot
      ? { id: LEV_ID, title: `Dźwignia przegrzana: ${Math.round(score)}/100`, body: 'Dużo lewarowanych longów na rynku terminowym. Rośnie ryzyko kaskady likwidacji w dół.', at: Date.now() + 2000 }
      : null,
  };
}

interface DrawingLite { type?: string; pair?: string; pts?: Array<{ p: number }> }

/** Poziomy cen z linii poziomych BTC/USD narysowanych w Chart Lab. */
export function lineLevels(drawings: DrawingLite[]): number[] {
  const out = new Set<number>();
  for (const d of drawings) {
    if (d?.type !== 'hline' || (d.pair && d.pair !== 'BTC/USD')) continue;
    const p = d.pts?.[0]?.p;
    if (typeof p === 'number' && Number.isFinite(p) && p > 0) out.add(Math.round(p * 100) / 100);
  }
  return [...out].sort((a, b) => a - b);
}

/** Poziomy przecięte między poprzednią a obecną ceną (z kierunkiem). */
export function crossedLevels(prev: number, now: number, levels: number[]): Array<{ level: number; up: boolean }> {
  if (!(prev > 0) || !(now > 0) || prev === now) return [];
  const lo = Math.min(prev, now), hi = Math.max(prev, now);
  return levels.filter((l) => l > lo && l <= hi).map((level) => ({ level, up: now > prev }));
}
