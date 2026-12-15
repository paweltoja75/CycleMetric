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
