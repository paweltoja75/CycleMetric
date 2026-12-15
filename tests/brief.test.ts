import { describe, expect, it } from 'vitest';
import { ensureMeta, filterNotes, hitRate, isDue, normalizeProbs, parseTags, type NoteRow } from '../src/math/brief';

const now = Date.UTC(2026, 11, 15);
describe('brief', () => {
  it('meta, tags, filters', () => {
    const rows: NoteRow[] = [['A', 'x', 'b', 'DCA', 0, null], ['B', 'x', 'b', 'MAKRO', 0, null]];
    rows.forEach((r, i) => ensureMeta(r, i, now));
    expect(rows[0][6]!.pair).toBe('BTC/USD');
    rows[1][6]!.tags = parseTags('#Fed, cpi  fed');
    expect(rows[1][6]!.tags).toEqual(['fed', 'cpi']);
    rows[0][6]!.arch = true;
    expect(filterNotes(rows, { view: 'all' })).toHaveLength(1);
    expect(filterNotes(rows, { view: 'arch' })).toHaveLength(1);
    expect(filterNotes(rows, { view: 'all', tag: 'cpi' })[0][0]).toBe('B');
    rows[1][6]!.kind = 'thesis';
    rows[1][6]!.review = now - 1;
    expect(isDue(rows[1][6]!, now)).toBe(true);
    expect(filterNotes(rows, { view: 'due' }, now)).toHaveLength(1);
    rows[1][6]!.verdict = 'partial';
    expect(hitRate(rows)).toEqual({ n: 1, rate: 0.5 });
  });
  it('normalizes scenario probabilities', () => {
    expect(normalizeProbs([{ name: 'a', prob: 3, trigger: '' }, { name: 'b', prob: 1, trigger: '' }]).map((x) => x.prob)).toEqual([75, 25]);
  });
});
