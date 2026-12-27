import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import ids from './fixtures/jarvisIds.json';
import { CARDS, START_CARDS, type CardDef } from '../src/core/jarvisCards';
import { keysOf, LAYOUT, OUTSIDE } from '../src/features/layout';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p: string): string => readFileSync(resolve(ROOT, p), 'utf8');

/** Fałszywe kwoty, których nie da się pomylić z niczym z rynku. */
const FAKE = ['7131.977', '7131977', '918273', '0.7654321', '7654321', '64738', 'TAJNANOTATKA', 'TAJNYKLUCZ', 'TAJNYCEL'];
const PRIVATE: Record<string, unknown> = {
  cm_hold: { qty: 0.7654321, avg: 64738, btc: 0.7654321 }, cm_ledger_v1: [{ id: 'a', t: Date.UTC(2026, 1, 3), qty: 0.7654321, px: 64738, side: 'buy', note: 'TAJNANOTATKA' }],
  cm_goal: { usd: 918273, monthly: 7131.977 }, cm_goals: [{ name: 'TAJNYCEL', usd: 918273 }], cm_lgoals_v1: [{ id: 'g', name: 'TAJNYCEL', target: 918273, saved: 7131.977 }],
  cm_base: 7131.977, cm_sb: 7131977, cm_sp: 7131977, cm_profile: { a: 'TAJNANOTATKA' }, cm_profile_v1: { a: 'TAJNANOTATKA', amount: 918273 }, cm_strat_meta: { name: 'TAJNANOTATKA' },
  cm_strat_prev: { v: 918273 }, cm_backup_prev: { v: 918273 }, cm_notes: [['TAJNANOTATKA', '', 'TAJNANOTATKA 918273', 'TEZA']], cm_cashflow_v1: { in: 7131.977, out: 918273 },
  cm_bitbo_key: 'TAJNYKLUCZ', cm_fred_key: 'TAJNYKLUCZ', cm_gemini_key: 'TAJNYKLUCZ', cm_bot_token: 'TAJNYKLUCZ',
};
const read = new Set<string>();
const mem = new Map<string, string>(Object.entries(PRIVATE).map(([k, v]) => [k, JSON.stringify(v)]));
// Własny marker z kwotą zakupu i własna linia: daty wolno oddać, kwot i opisu nie.
mem.set('cm_markers_v1', JSON.stringify([{ id: 'c1', t: Date.UTC(2026, 1, 3), label: 'Kupno 0.7654321 BTC po 64738', color: '#fff', on: true, custom: true }]));

type Exp = typeof import('../src/core/jarvisExport');
let E: Exp, F: typeof import('../src/core/jarvisFormat');
const NOW = Date.UTC(2026, 11, 27, 12), DAY = 86_400_000;

beforeAll(async () => {
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => { read.add(k); return mem.get(k) ?? null; }, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() },
  });
  E = await import('../src/core/jarvisExport');
  F = await import('../src/core/jarvisFormat');
  const { setData } = await import('../src/core/store');
  const daily: Array<[number, number, number, number, number, number]> = [];
  for (let t = Date.UTC(2011, 7, 20), i = 0; t <= NOW; t += DAY, i++) {
    const p = Math.exp(Math.log(10) + 8.5 * (i / 5600) ** 0.6 + 0.9 * Math.sin(i / 232));
    daily.push([t, p * 0.99, p * 1.02, p * 0.97, p, 1000 + (i % 90 === 0 ? 40_000 : (i * 37) % 900)]);
  }
  const weekly: typeof daily = [];
  for (const k of daily) { const m = k[0] - ((k[0] / DAY + 3) % 7) * DAY, l = weekly.at(-1); if (l?.[0] === m) { l[2] = Math.max(l[2], k[2]); l[3] = Math.min(l[3], k[3]); l[4] = k[4]; l[5] += k[5]; } else weekly.push([m, k[1], k[2], k[3], k[4], k[5]]); }
  setData({ daily, weekly, price: daily.at(-1)![4], live: true, risk: 0.17 });
  read.clear();
});

describe('Migawka dla JARVISA', () => {
  it('zna dokładną listę dozwolonych id', () => {
    // Nowe id: dopisz je świadomie do tests/fixtures/jarvisIds.json. To lista tego, co wolno oddać JARVISOWI.
    expect(E.ITEM_IDS).toEqual(ids.items);
    expect(E.SERIES_IDS).toEqual(ids.series);
    expect(new Set(E.ITEM_IDS).size).toBe(E.ITEM_IDS.length);
    expect(new Set(E.SERIES_IDS).size).toBe(E.SERIES_IDS.length);
    expect(E.ITEM_IDS.length).toBeLessThanOrEqual(F.MAX_ITEMS);
    for (const id of [...E.ITEM_IDS, ...E.SERIES_IDS]) expect(id).toMatch(/^[a-z0-9_]{2,60}$/);
  });

  it('nie zawiera fałszywych kwot, notatek ani kluczy i nawet ich nie czyta', () => {
    const snap = E.buildSnapshot(NOW);
    expect(snap.items.length).toBeGreaterThan(25);
    const all = JSON.stringify(snap) + E.SERIES_IDS.map((id) => JSON.stringify(E.buildSeries(id, NOW))).join('\n');
    for (const f of FAKE) expect(all.includes(f), f).toBe(false);
    expect([...read].filter((k) => E.PRIVATE_KEYS.includes(k))).toEqual([]);
    expect(Object.keys(PRIVATE).filter((k) => !E.PRIVATE_KEYS.includes(k))).toEqual([]);
    expect(snap.items.find((x) => x.id === 'lab_markers')?.value).toContain('własny marker');
  });

  it('trzyma format i limity', () => {
    const snap = E.buildSnapshot(NOW);
    expect(Object.keys(snap)).toEqual(['schema', 'app', 'updated', 'items']);
    expect(new TextEncoder().encode(JSON.stringify(snap)).length).toBeLessThanOrEqual(F.MAX_BYTES);
    for (const i of snap.items) {
      expect(Object.keys(i)).toEqual(['id', 'name', 'value', 'unit', 'updated', 'note']);
      expect(i.value, i.id).not.toMatch(/<|NaN|undefined/);
      expect(Date.parse(i.updated)).toBeLessThanOrEqual(NOW);
      expect(i.note.length, i.id).toBeGreaterThan(8);
    }
    for (const id of E.SERIES_IDS) {
      const s = E.buildSeries(id, NOW);
      if (!s) continue;
      expect(s.points.length, id).toBeLessThanOrEqual(400);
      expect(JSON.stringify(s).length, id).toBeLessThanOrEqual(F.MAX_BYTES);
      for (let i = 1; i < s.points.length; i++) if (s.points[i][0] < s.points[i - 1][0]) throw new Error(`${id}: daty nie po kolei`);
    }
    expect(E.buildSeries('../cm_hold', NOW)).toBeNull();
  });

  it('bez danych nie ma pozycji', async () => {
    const { getData, setData } = await import('../src/core/store');
    const keep = { ...getData() };
    setData({ daily: [], weekly: [], price: undefined, risk: undefined, live: false });
    const left = E.buildSnapshot(NOW).items.map((i) => i.id);
    expect(left).not.toContain('btc_price');
    expect(left).not.toContain('dca_multiplier');
    expect(E.buildSeries('btc_price', NOW)).toBeNull();
    setData({ daily: keep.daily, weekly: keep.weekly, price: keep.price, risk: keep.risk, live: true });
  });

  it('rozrzedza długą historię, ale zostawia 90 dni i skrajne punkty', () => {
    const pts: Array<[number, number]> = Array.from({ length: 5000 }, (_, i) => [NOW - (4999 - i) * DAY, 100 + (i % 50)]);
    pts[1234][1] = 9999; pts[2345][1] = 1;
    const p = F.packSeries('x', 'x', '', 'x', pts, NOW)!.points;
    expect(p.length).toBeLessThanOrEqual(400);
    expect(p.map((x) => x[1])).toContain(9999);
    expect(p.map((x) => x[1])).toContain(1);
    const last = p.slice(-90).map((x) => Date.parse(x[0]));
    for (let i = 1; i < last.length; i++) expect(last[i] - last[i - 1]).toBe(DAY);
  });

  it('nie wciąga modułów portfela', () => {
    const seen = new Set<string>();
    const find = (from: string, s: string): string | undefined => ['', '.ts', '.js', '/index.ts'].map((x) => resolve(dirname(from), s) + x).find((c) => existsSync(c) && statSync(c).isFile());
    const walk = (f: string): void => {
      if (seen.has(f)) return;
      seen.add(f);
      if (!/\.(ts|js)$/.test(f)) return;
      for (const m of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(?!type)[^;]*?from\s+['"](\.[^'"]+)['"]|^import\s+['"](\.[^'"]+)['"]|import\(['"](\.[^'"]+)['"]\)/gm)) { const r = find(f, m[1] ?? m[2] ?? m[3]); if (r) walk(r); }
    };
    for (const f of ['jarvisExport', 'jarvisSeries', 'jarvisFormat', 'jarvisCards']) walk(resolve(ROOT, `src/core/${f}.ts`));
    expect(seen.size).toBeGreaterThan(50);
    expect([...seen].filter((f) => /features\/portfolio\/|widgetSnapshot|aiExport|core\/backup/.test(f))).toEqual([]);
  });
});

describe('Pokrycie kart i wykresów', () => {
  const layout = LAYOUT.flatMap((t) => t.subs.flatMap((s) => s.blocks.flatMap(keysOf)));
  const starts = [...new Set([...src('src/ui/shell.js').matchAll(/data-w="([a-z]+)"/g)].map((m) => m[1]))];
  const all: Array<[string, CardDef]> = [...Object.entries(CARDS), ...Object.entries(START_CARDS).map(([k, v]) => [`start:${k}`, v] as [string, CardDef])];

  it('każda karta z układu i ze Startu ma dane albo powód wyjątku', () => {
    expect([...layout, ...OUTSIDE].filter((k) => !CARDS[k])).toEqual([]);
    expect(starts.length).toBeGreaterThan(8);
    expect(starts.filter((k) => !START_CARDS[k])).toEqual([]);
    expect(all.filter(([, c]) => !c.skip && !c.items?.length && !c.series?.length && !c.charts?.length).map(([k]) => k)).toEqual([]);
    expect(Object.keys(CARDS).filter((k) => !layout.includes(k) && !OUTSIDE.includes(k))).toEqual([]);
  });

  it('każdy wpis wskazuje istniejącą pozycję i serię, a każda pozycja i seria ma kartę', () => {
    const items = all.flatMap(([, c]) => c.items ?? []);
    const series = all.flatMap(([, c]) => [...(c.series ?? []), ...(c.charts ?? []).flatMap((x) => [...x.series, ...Object.values(x.modes ?? {}).flat()])]);
    expect(items.filter((i) => !E.ITEM_IDS.includes(i))).toEqual([]);
    expect(series.filter((i) => !E.SERIES_IDS.includes(i))).toEqual([]);
    expect(E.SERIES_IDS.filter((i) => !series.includes(i))).toEqual([]);
    expect(E.ITEM_IDS.filter((i) => !items.includes(i))).toEqual([]);
  });

  it('każdy wykres w kodzie jest w tabeli i ma serie', () => {
    const hosts = Object.values(CARDS).flatMap((c) => c.charts ?? []).filter((c) => c.engine === 'multi').map((c) => c.host!);
    const files: string[] = [];
    const list = (d: string): void => { for (const f of readdirSync(resolve(ROOT, d), { withFileTypes: true })) { if (f.isDirectory()) { if (f.name !== 'portfolio') list(`${d}/${f.name}`); } else if (f.name.endsWith('.ts')) files.push(`${d}/${f.name}`); } };
    list('src/features');
    let n = 0;
    for (const f of files) {
      const t = src(f), c = t.match(/new MultiChart\(/g)?.length ?? 0;
      if (!c || f.endsWith('replayGame.ts')) continue; // gra: wyjątek z powodem w tabeli
      n += c;
      expect(hosts.filter((h) => t.includes(h)).length, f).toBeGreaterThanOrEqual(c);
    }
    expect(n).toBe(hosts.length);
    for (const [k, c] of all) for (const x of c.charts ?? []) expect(x.series.length, k).toBeGreaterThan(0);
  });

  it('każda pozycja przełącznika na wykresie ma serie', async () => {
    const [oc, liq, rt, co, cy, wv] = await Promise.all([import('../src/features/risk/onchainView'), import('../src/features/macro/liquidityView'), import('../src/features/macro/ratesView'), import('../src/features/macro/correlationView'), import('../src/features/cycles/cycleView'), import('../src/math/cycleWaves')]);
    const lit = (f: string, re: RegExp): string[] => [...src(f).matchAll(re)].flatMap((m) => [...m[1].matchAll(/\['([a-z0-9]+)',/g)].map((x) => x[1]));
    const want: Record<string, string[]> = {
      onchain: oc.OC_MODES.map((x) => x[0]), liquidity: liq.OVERLAYS.map((x) => x[0]), rates: rt.EXTRA.map((x) => x[0]), correlation: co.CO_MODES.map((x) => x[0]),
      cycles: [...cy.ANCHORS.map((x) => x[0]), ...cy.YASSETS.map((x) => `year-${x[0]}`), 'fed', 'arr'], commodities: [...src('src/features/macro/commoditiesView.ts').matchAll(/^    \['([a-z-]+)', '/gm)].map((m) => m[1]), waves: wv.GROUPS.map((x) => x[0]),
      etf: lit('src/features/risk/onchainView.ts', /\$\{\((\[\['d', 'Dziennie'\].*?\]) as const\)/g), costbasis: lit('src/features/risk/costBasisView.ts', /\$\{\((\[\['cost'.*?\]) as const\)/g),
      gold: lit('src/features/macro/goldView.ts', /\$\{(\[\['gold', .*?\]\])\.map/g), heatmap: ['avg', 'ret'], capit: ['D', 'W'],
    };
    for (const [k, w] of Object.entries(want)) { expect(w.length, k).toBeGreaterThan(1); expect(Object.keys(CARDS[k].charts![0].modes ?? {}).sort(), k).toEqual([...w].sort()); }
    expect(Object.keys(START_CARDS.macro.charts![0].modes!)).toEqual(lit('src/features/start/policyView.ts', /const VIEWS[^=]*= (\[.*\]);/g));
  });
});
