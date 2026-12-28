import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ids from './fixtures/jarvisIds.json';
import placeIds from './fixtures/jarvisPlaces.json';
import { readAt } from '../src/core/jarvisView';
import { buildJarvisMap, placeOf } from '../src/features/jarvisMap';
import { keysOf, LAYOUT, resolveNav } from '../src/features/layout';

const map = buildJarvisMap();
const all = map.screens.flatMap((s) => [s.id, ...s.elements.map((e) => e.id)]);

describe('Mapa dla JARVISA', () => {
  it('jest aktualna i mieści się w 256 KB', () => {
    // Jeśli pęka: uruchom `npm run mapa` i dodaj plik do commita.
    const file = readFileSync(new URL('../public/jarvis-map.json', import.meta.url), 'utf8');
    expect(JSON.parse(file)).toEqual(JSON.parse(JSON.stringify(map)));
    expect(new TextEncoder().encode(file).length).toBeLessThan(256 * 1024);
  });

  it('id są stałe, jedyne i poprawne', () => {
    // Raz wydane id nie wolno zmienić ani usunąć: JARVIS je pamięta. Nowe dopisz do tests/fixtures/jarvisPlaces.json.
    expect(all).toEqual(placeIds);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(id).toMatch(/^jv-[a-z0-9-]{1,60}$/);
  });

  it('każdy ekran i każda karta z układu są na mapie, a Kula jest tylko opisana jako zamknięta', () => {
    const subs = LAYOUT.filter((t) => t.page !== 'kula').flatMap((t) => t.subs);
    expect(map.screens.length).toBe(subs.length + 1);
    expect(map.screens.every((s) => s.id && s.name && s.path && s.desc.length > 8)).toBe(true);
    for (const s of subs) for (const k of s.blocks.flatMap(keysOf)) expect(all.some((id) => id === `jv-${k}` || id === `jv-${k}-karta`), k).toBe(true);
    const closed = LAYOUT.filter((t) => t.page === 'kula').flatMap((t) => t.subs.flatMap((s) => s.blocks.flatMap(keysOf)));
    for (const k of [...closed, 'holdadd', 'snowchart', 'backup']) { expect(all).not.toContain(`jv-${k}`); expect(placeOf(`jv-${k}`)).toBeNull(); }
    expect(map.closed.map((c) => c.name)).toContain('Kula Śnieżna');
  });

  it('elementy mają opis, a serie i pozycje istnieją', () => {
    for (const e of map.screens.flatMap((s) => s.elements)) {
      expect(e.desc.length, e.id).toBeGreaterThan(8);
      for (const s of [...(e.series ?? []), ...Object.values(e.modes ?? {}).flat()]) expect(ids.series, e.id).toContain(s);
      for (const i of e.items ?? []) expect(ids.items, e.id).toContain(i);
      if (e.kind === 'wykres') expect(e.gestures, e.id).toBeDefined();
    }
  });

  it('żadne id nie prowadzi do Kuli ani jej arkuszy', () => {
    for (const id of all) {
      const nav = placeOf(id);
      expect(nav, id).not.toBeNull();
      expect(resolveNav(nav!).page, id).not.toBe('kula');
      expect(Object.keys(nav!).some((k) => k === 'sheet' || k === 'find'), id).toBe(false);
    }
    for (const bad of ['', 'jv-kula', 'jv-snow', 'jv-pin', 'kula', '{"page":"kula"}', 'jv-start-snow2']) expect(placeOf(bad), bad).toBeNull();
  });
});

describe('Odczyt pod palcem', () => {
  const v = { plot: [100, 50, 300, 150] as [number, number, number, number], from: Date.UTC(2024, 0, 1), to: Date.UTC(2024, 0, 21), time: true, min: 0, max: 1, scale: 'linear' as const };
  it('liczy datę i wartość z zakresu wykresu', () => {
    expect(readAt(v, 200, 100)).toEqual({ date: '2024-01-11', value: 0.5 });
    expect(readAt(v, 100, 150)).toEqual({ date: '2024-01-01', value: 0 });
    expect(readAt({ ...v, min: 1, max: 10_000, scale: 'log' }, 200, 100)?.value).toBeCloseTo(100, 6);
    expect(readAt({ ...v, time: false }, 200, 100)).toEqual({ value: 0.5 });
  });
  it('poza polem wykresu nie zgaduje', () => { expect(readAt(v, 99, 100)).toBeNull(); expect(readAt(v, 200, 151)).toBeNull(); });
});
