import { afterEach, describe, expect, it, vi } from 'vitest';
import { countdown, REVEAL_WAIT_S } from '../src/features/settings/privacy';
import { applyBackup, type BackupFile } from '../src/core/backup';

function memStorage(init: Record<string, string>): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(),
  } as Storage;
}

describe('Tryb prywatny', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('odlicza od 10 do 0 i staje na zerze', () => {
    vi.useFakeTimers();
    const seen: number[] = [];
    countdown(REVEAL_WAIT_S, (n) => seen.push(n));
    vi.advanceTimersByTime(9_999);
    expect(seen).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    vi.advanceTimersByTime(30_000);
    expect(seen.at(-1)).toBe(0);
    expect(seen).toHaveLength(11);
  });

  it('przerwane odliczanie nie dochodzi do zera', () => {
    vi.useFakeTimers();
    const seen: number[] = [];
    const stop = countdown(REVEAL_WAIT_S, (n) => seen.push(n));
    vi.advanceTimersByTime(3_000);
    stop();
    vi.advanceTimersByTime(30_000);
    expect(seen.at(-1)).toBe(7);
  });

  it('wczytanie kopii nie wyłącza włączonego trybu prywatnego', () => {
    const file = (data: Record<string, string>): BackupFile => ({ app: 'CycleMetric by SAZ', schema: 1, exportedAt: '', data });
    for (const data of [{ cm_priv: '0' }, {}] as Array<Record<string, string>>) {
      const s = memStorage({ cm_priv: '1' });
      applyBackup(file(data), s);
      expect(s.getItem('cm_priv')).toBe('1');
    }
    const off = memStorage({ cm_priv: '0' });
    applyBackup(file({ cm_priv: '1' }), off);
    expect(off.getItem('cm_priv')).toBe('1');
  });
});
