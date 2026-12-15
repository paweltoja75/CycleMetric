import { describe, expect, it } from 'vitest';
import { applyBackup, makeBackup, userKeys, validateBackup } from '../src/core/backup';
import { parseOnchain } from '../src/core/onchainData';

class Mem implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('kopia zapasowa', () => {
  it('eksportuje tylko dane użytkownika i przywraca je z kopią awaryjną', () => {
    const s = new Mem();
    s.setItem('cm_notes', '[["a"]]');
    s.setItem('cm_goal', '{"target":1}');
    s.setItem('cm_market_cache_v1', '{}');
    s.setItem('cm_fred_DGS10', '{}');
    s.setItem('other', '1');
    expect(userKeys(s)).toEqual(['cm_goal', 'cm_notes']);
    const b = makeBackup(s);
    const v = validateBackup(JSON.stringify(b));
    expect(v.ok).toBe(true);
    s.setItem('cm_notes', '[]');
    if (v.ok) expect(applyBackup(v.file, s)).toBe(2);
    expect(s.getItem('cm_notes')).toBe('[["a"]]');
    expect(JSON.parse(s.getItem('cm_backup_prev')!).data.cm_notes).toBe('[]');
  });
  it('odrzuca obce i uszkodzone pliki', () => {
    expect(validateBackup('nie json').ok).toBe(false);
    expect(validateBackup('{"app":"X"}').ok).toBe(false);
    expect(validateBackup(JSON.stringify({ app: 'CycleMetric by SAZ', schema: 1, exportedAt: '', data: { evil: '1' } })).ok).toBe(false);
    expect(validateBackup(JSON.stringify({ app: 'CycleMetric by SAZ', schema: 99, exportedAt: '', data: {} })).ok).toBe(false);
  });
});

describe('on-chain', () => {
  it('parsuje odpowiedź BGeometrics', () => {
    expect(parseOnchain([{ d: '2026-12-11', unixTs: '1796947200', etfFlow: '-3202.5' }])).toEqual([[1796947200000, -3202.5]]);
    expect(parseOnchain({ d: '2026-10-05', unixTs: '1791158400', etfBtcTotal: '636568.8' })[0][1]).toBeCloseTo(636568.8);
  });
});
