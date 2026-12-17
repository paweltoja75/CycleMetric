import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auditLayout, keysOf, LAYOUT, locate, pathLabel, resolveNav, SHELL_KEYS } from './layout';
import { buildAppMap, INFO } from './layoutInfo';

/** Klucze modułów z rejestru w features/index.ts (bez importu modułów z DOM). */
function registryKeys(): string[] {
  const src = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('const REGISTRY'), src.indexOf('};', src.indexOf('const REGISTRY')));
  return [...body.matchAll(/^\s+'?([a-z0-9-]+)'?:\s*mount/gm)].map((m) => m[1]);
}

describe('układ aplikacji: integruj, nie dokładaj', () => {
  it('każdy moduł ma dokładnie jedno miejsce i limity są zachowane', () => {
    // Jeśli ten test pęka po dodaniu wskaźnika: nie dokładaj zakładki.
    // Dodaj go do istniejącego przełącznika albo serii na istniejącym wykresie i przegrupuj.
    expect(registryKeys().length).toBeGreaterThan(50);
    expect(auditLayout(registryKeys())).toEqual([]);
  });

  it('bloki powłoki istnieją w shell.js', () => {
    const shell = readFileSync(new URL('../ui/shell.js', import.meta.url), 'utf8');
    const shf = shell.slice(shell.indexOf('const SHF={'), shell.indexOf('const blkK='));
    for (const k of SHELL_KEYS) expect(shf, k).toMatch(new RegExp(`(^|[,{\\n])${k}:\\(\\)=>`));
  });

  it('stare adresy (indeksy sprzed porządków) trafiają w nowe miejsca', () => {
    expect(resolveNav({ page: 'analiza', an: 'risk', rk: 3 })).toMatchObject({ an: 'risk', sub: 'onchain', picks: { 'rk-chain': 4 } });
    expect(resolveNav({ page: 'analiza', an: 'macro', mc: 4 })).toMatchObject({ an: 'cycles', sub: 'btc' });
    expect(resolveNav({ page: 'analiza', an: 'terminal', find: 'Szybki kalkulator' })).toMatchObject({ an: 'kompas', picks: { 'kp-detail': 2 } });
    expect(resolveNav({ page: 'raporty', rp: 1 })).toMatchObject({ page: 'analiza', an: 'chart' });
    expect(resolveNav({ page: 'analiza', an: 'risk', rk: 0, find: 'Dźwignia' })).toMatchObject({ sub: 'sentyment', picks: { 'rk-deriv': 0 } });
  });

  it('ścieżka do wyszukiwarki pokazuje przełącznik', () => {
    expect(pathLabel({ page: 'analiza', feat: 'etf' })).toBe('Analiza · Ryzyko · On-chain i ETF · ETF');
    expect(pathLabel({ page: 'wiecej', feat: 'notify' })).toBe('Więcej · Powiadomienia');
    expect(locate('nieistniejacy')).toBeNull();
    expect(LAYOUT.filter((t) => t.page === 'analiza').map((t) => t.label)).toEqual(['Kompas', 'Chart Lab', 'Ryzyko', 'Makro', 'Cykle']);
  });

  it('każdy moduł ma opis, a mapa dla analizy odcinków jest aktualna', () => {
    const keys = LAYOUT.flatMap((t) => t.subs.flatMap((s) => s.blocks.flatMap(keysOf)));
    expect(keys.filter((k) => !INFO[k])).toEqual([]);
    const file = JSON.parse(readFileSync(new URL('../../docs/cowen/mapa-aplikacji.json', import.meta.url), 'utf8'));
    // Jeśli pęka: uruchom `npm run mapa` i dodaj plik do commita.
    expect(file).toEqual(buildAppMap());
  });
});
