// Wypisuje numer wersji aplikacji: `version` najnowszego wpisu w src/data/changelog.ts.
// Używane w CI (versionName Androida i opis wydania). Uruchom: node scripts/app/version.mjs
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../src/data/changelog.ts', import.meta.url), 'utf8');
const m = src.slice(src.indexOf('export const CHANGELOG')).match(/version:\s*'(\d+\.\d+\.\d+)'/);
if (!m) {
  console.error('Brak numeru wersji w src/data/changelog.ts');
  process.exit(1);
}
console.log(m[1]);
