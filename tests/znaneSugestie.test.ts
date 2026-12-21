import { describe, expect, it } from 'vitest';
import { suggestionsBySection, type Episode } from '../src/core/cowenFeed';
import { knownTextFrom, normSugg } from '../src/core/creators';
import { buildAppMap } from '../src/features/layoutInfo';
import { CHANGELOG } from '../src/data/changelog';

const ep = (id: string, date: string, sekcje: Episode['sekcje'], pomysly: Episode['pomysly'] = []): Episode =>
  ({ id, title: id, date, url: '', thumb: '', sekcje, pomysly } as Episode);

describe('automaty znają aplikację i nie powtarzają sugestii', () => {

  it('pomija sugestie oznaczone juz_jest i powtórki z kolejnych odcinków', () => {
    const eps = [
      ep('b', '2026-12-20', [{ sekcja: 'Ryzyko', sugestia: 'Dodaj premię do 200W SMA (strefa okazji).', status: 'nowe' }]),
      ep('a', '2026-12-10', [
        { sekcja: 'Ryzyko', sugestia: 'Dodaj premię do 200W SMA', status: 'nowe' },
        { sekcja: 'Makro', sugestia: 'DXY przy oporze 106', status: 'juz_jest', istnieje: 'Stopy i spready' },
      ], [{ pomysl: 'Coś, co już jest', status: 'już jest' }]),
    ];
    const g = suggestionsBySection(eps);
    const all = g.flatMap(([, v]) => v);
    expect(all.length).toBe(1);
    expect(all[0].ep.id).toBe('a');
  });

  it('rozszerzenie zostaje i niesie nazwę istniejącej karty', () => {
    const g = suggestionsBySection([ep('a', '2026-12-10', [{ sekcja: 'Cykle', sugestia: 'Próg 12% w zwrocie 4-letnim', status: 'rozszerza', istnieje: 'Porównywarka' }])]);
    expect(g[0][1][0].place?.istnieje).toBe('Porównywarka');
  });

  it('mapa dla automatów niesie ostatnie wydania, a tekst do promptu je cytuje', () => {
    const m = buildAppMap();
    expect(m.ostatnio_dodane[0].wersja).toBe(CHANGELOG[0].version);
    const t = knownTextFrom(CHANGELOG, ['A b c', 'a, b. c!', 'Inna']);
    expect(t).toContain('JUŻ W APLIKACJI');
    expect(t).toContain(CHANGELOG[0].title);
    expect(t.match(/^- (A b c|a, b\. c!)$/gm)?.length).toBe(1);
    expect(normSugg('Dodaj [x] premię (okazja)!')).toBe('dodaj premię');
  });
});
