import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFY, planDca, planMacro, zoneChange, zoneOf } from '../src/features/notify/notifyPlan';

const now = Date.UTC(2026, 11, 15, 12);
const H = 3600_000;

describe('notify plan', () => {
  it('schedules macro events before release, only chosen kinds and future', () => {
    const ev = [
      { kind: 'cpi' as const, t: now + 30 * 60_000, title: 'CPI', short: 'CPI' },
      { kind: 'cpi' as const, t: now + 48 * H, title: 'Inflacja CPI', short: 'CPI' },
      { kind: 'ppi' as const, t: now + 50 * H, title: 'PPI', short: 'PPI' },
      { kind: 'fomc' as const, t: now + 100 * 24 * H, title: 'FOMC', short: 'FOMC' },
    ];
    const p = planMacro(ev, DEFAULT_NOTIFY, now);
    expect(p).toHaveLength(1);
    expect(p[0].at).toBe(now + 47 * H);
    expect(p[0].title).toBe('CPI za 1 godz.');
    expect(planMacro(ev, { ...DEFAULT_NOTIFY, macro: false }, now)).toEqual([]);
  });

  it('dca weekly', () => {
    expect(planDca(DEFAULT_NOTIFY, 100, '')).toEqual([]);
    expect(planDca({ ...DEFAULT_NOTIFY, dca: true }, 100, '+2x')[0].weekly).toEqual({ weekday: 2, hour: 9, minute: 0 });
  });

  it('zone change with buffer', () => {
    expect(zoneOf(0.19)).toBe(0);
    expect(zoneChange(null, 0.3)).toEqual({ zone: 1, note: null });
    expect(zoneChange(1, 0.3)).toBeNull();
    expect(zoneChange(1, 0.41)).toBeNull(); // tuż za granicą
    const c = zoneChange(1, 0.45)!;
    expect(c.zone).toBe(2);
    expect(c.note!.title).toBe('Ryzyko: neutralnie');
  });
});

import { dcaBand, dcaStreak, dcaSuggestion } from '../src/math/dcaPlan';
describe('dca plan', () => {
  it('suggests buy, hold and sell', () => {
    const s = { base: 100, sellBase: 200, sellPct: 0, hold: 1 };
    expect(dcaBand(0.05)).toBe(5);
    expect(dcaSuggestion(0.2, 50000, s)).toMatchObject({ side: 'buy', usd: 300, qty: 0.006 });
    expect(dcaSuggestion(0.5, 50000, s).side).toBe('hold');
    expect(dcaSuggestion(0.95, 50000, s)).toMatchObject({ side: 'sell', usd: 1000 });
    expect(dcaSuggestion(0.95, 50000, { ...s, sellPct: 10 }).qty).toBeCloseTo(0.5, 6);
  });
  it('streak', () => {
    const now = Date.UTC(2026, 11, 15, 12);
    expect(dcaStreak(['2026-12-10', '2026-01-01'], now)).toEqual({ recent: 1, sinceLast: 5 });
    expect(dcaStreak([], now).sinceLast).toBeNull();
  });
});

import { lagStatus } from '../src/features/settings/dataCenter';
describe('data center', () => {
  it('lag status', () => {
    const now = Date.UTC(2026, 11, 15);
    expect(lagStatus(undefined, 5, now)).toBe('err');
    expect(lagStatus(now - 2 * 864e5, 5, now)).toBe('ok');
    expect(lagStatus(now - 9 * 864e5, 5, now)).toBe('stale');
  });
});

import { levChange } from '../src/features/notify/notifyPlan';
describe('alert dźwigni', () => {
  it('pierwszy odczyt bez powiadomienia', () => expect(levChange(null, 80)!.note).toBeNull());
  it('wejście w przegrzanie powiadamia', () => expect(levChange(false, 72)!.note?.title).toContain('72'));
  it('histereza: 60 nie wyłącza gorąca', () => expect(levChange(true, 60)).toBeNull());
  it('powrót poniżej 55 bez powiadomienia', () => expect(levChange(true, 50)).toEqual({ hot: false, note: null }));
});

import { crossedLevels, lineLevels } from '../src/features/notify/notifyPlan';
describe('alerty z linii', () => {
  const dr = [
    { type: 'hline', pts: [{ p: 90000 }] },
    { type: 'hline', pair: 'BTC/USD', pts: [{ p: 100000 }] },
    { type: 'hline', pair: 'ETH/USD', pts: [{ p: 3000 }] },
    { type: 'trend', pts: [{ p: 95000 }, { p: 96000 }] },
  ];
  it('tylko linie poziome BTC/USD', () => expect(lineLevels(dr)).toEqual([90000, 100000]));
  it('przecięcie w górę', () => expect(crossedLevels(89000, 91000, [90000, 100000])).toEqual([{ level: 90000, up: true }]));
  it('przecięcie w dół dwóch linii', () => expect(crossedLevels(101000, 89000, [90000, 100000]).length).toBe(2));
  it('bez ruchu nic', () => expect(crossedLevels(95000, 95000, [90000])).toEqual([]));
});

import { buildAlerts } from '../src/features/start/alertsView';
describe('pasek alertów', () => {
  it('pusty, gdy nic nie przekracza progów', () => expect(buildAlerts({ risk: 0.5, fng: 50 })).toEqual([]));
  it('skrajności', () => {
    const a = buildAlerts({ risk: 0.15, fng: 12, levHot: true, hashCap: true, sahm: 0.6 });
    expect(a.length).toBe(5);
    expect(a[0].cls).toBe('ok');
  });
});
