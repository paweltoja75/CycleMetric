// Generuje docs/cowen/mapa-aplikacji.json z mapy układu (src/features/layout.ts). Uruchom: npm run mapa
import { writeFileSync } from 'node:fs';
import { buildAppMap } from '../../src/features/layoutInfo';

writeFileSync(new URL('../../docs/cowen/mapa-aplikacji.json', import.meta.url), JSON.stringify(buildAppMap(), null, 2) + '\n');
console.log('Zapisano docs/cowen/mapa-aplikacji.json');
