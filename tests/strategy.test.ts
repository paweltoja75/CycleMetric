import { describe, expect, it } from 'vitest';
import { applyStrategy, describeStrategy, encodeStrategy, makeStrategy, parseStrategy, undoStrategy } from '../src/core/strategy';
import { buildAiExport } from '../src/core/aiExport';

class Mem implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('strategia do udostępnienia', () => {
  it('nie zawiera portfela, transakcji, celu ani kluczy', () => {
    const s = new Mem();
    s.setItem('cm_risk_model', '"cowen"');
    s.setItem('cm_sp', '20');
    s.setItem('cm_hold', '[{"t":"BTC","a":1.5}]');
    s.setItem('cm_ledger_v1', '[]');
    s.setItem('cm_goal', '{"target":1}');
    s.setItem('cm_fred_key', '"tajny"');
    const f = makeStrategy({ name: 'Mój plan', author: 'Saz', desc: 'Kupuję nisko' }, s);
    expect(Object.keys(f.settings).sort()).toEqual(['cm_risk_model', 'cm_risk_smooth', 'cm_sp']);
    expect(JSON.stringify(f)).not.toContain('tajny');
  });

  it('kod przechodzi przez wiadomość z polskimi znakami i wraca bez zmian', () => {
    const s = new Mem();
    s.setItem('cm_risk_model', '"mix"');
    s.setItem('cm_risk_smooth', '7');
    const f = makeStrategy({ name: 'Zażółć gęślą', author: '', desc: 'Sprzedaż powyżej 0,7' }, s);
    const msg = `Hej, łap moją strategię:\n${encodeStrategy(f)}\nPozdro`;
    const p = parseStrategy(msg);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.file.meta.name).toBe('Zażółć gęślą');
    expect(p.file.settings).toEqual(f.settings);
    expect(describeStrategy(p.file)).toContain('Wygładzanie ryzyka: EMA 7 dni');
  });

  it('odrzuca obce klucze, wczytuje bez ruszania portfela i pozwala cofnąć', () => {
    const s = new Mem();
    s.setItem('cm_hold', '[{"t":"BTC","a":2}]');
    s.setItem('cm_risk_model', '"pl"');
    const evil = { app: 'CycleMetric by SAZ', kind: 'strategy', v: 1, createdAt: '', meta: { name: 'x' }, settings: { cm_risk_model: '"cowen"', cm_hold: '[]', cm_sp: 'nie-json' } };
    const p = parseStrategy(JSON.stringify(evil));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.skipped.sort()).toEqual(['cm_hold', 'cm_sp']);
    applyStrategy(p.file, s);
    expect(s.getItem('cm_risk_model')).toBe('"cowen"');
    expect(s.getItem('cm_hold')).toBe('[{"t":"BTC","a":2}]');
    expect(undoStrategy(s)).toBe(true);
    expect(s.getItem('cm_risk_model')).toBe('"pl"');
  });

  it('odrzuca śmieci i kopię zapasową zamiast strategii', () => {
    expect(parseStrategy('cokolwiek').ok).toBe(false);
    expect(parseStrategy('CMSTRAT1:@@@').ok).toBe(false);
    expect(parseStrategy(JSON.stringify({ app: 'CycleMetric by SAZ', schema: 1, data: {} })).ok).toBe(false);
  });
});

describe('wyciąg dla AI', () => {
  const DAY = 86_400_000;
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  const closes: [number, number][] = Array.from({ length: 400 }, (_, i) => [t0 + i * DAY, 50000 + i * 100]);
  const risk: [number, number][] = closes.map(([t], i) => [t, i / 400]);
  it('dokleja ryzyko i cenę z dnia transakcji oraz średnie ryzyko zakupów', () => {
    const r = buildAiExport({
      now: new Date(t0 + 399 * DAY), version: '1.0.48', price: 90000, riskModel: 'cowen', risk, closes,
      hold: [{ t: 'BTC', a: 0.5, c: 60000 }],
      ledger: [
        { id: '1', d: '2026-01-11', a: 'BTC', side: 'buy', q: 0.1, p: 51000 },
        { id: '2', d: '2026-11-07', a: 'BTC', side: 'buy', q: 0.1, p: 80000 },
      ],
      notes: [['Wejście', '11.01.2026', 'kupiłem | na dnie', 'MIGAWKA']], markers: [],
      dca: { baseUsd: 100, sellBaseUsd: 100, sellPct: 10 },
    });
    const tx = r.json.transactions as Array<{ riskThatDay: number; changeSinceToPct: number }>;
    expect(tx[0].riskThatDay).toBeCloseTo(0.025, 3);
    expect(tx[0].changeSinceToPct).toBeCloseTo(76.5, 1);
    expect(r.json.avgRiskOfBtcBuys).toBeGreaterThan(0.3);
    expect(r.markdown).toContain('| 2026-01-11 | BTC | kupno |');
    expect(r.markdown).toContain('kupiłem / na dnie');
    expect(r.markdown).toContain('10% posiadanych BTC');
    expect(r.markdown).toContain('```json');
  });
  it('działa bez danych rynku i portfela', () => {
    const r = buildAiExport({ now: new Date(), version: 'x', riskModel: 'cowen', risk: [], closes: [], hold: [], ledger: [], notes: [], markers: [] });
    expect(r.markdown).toContain('Brak transakcji');
  });
});
