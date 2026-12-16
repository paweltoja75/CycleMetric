import { describe, it, expect } from 'vitest';
import { parseDict, translate } from './i18n';

const TSV = `# komentarz
Ustawienia|Settings
Kup|Buy|Kaufen|Comprar|Acheter|Compra|Comprar
~dni|days`;

describe('i18n', () => {
  it('parsuje słownik i kolumny', () => {
    const d = parseDict(TSV, 1);
    expect(translate(d, 'Ustawienia')).toBe('Settings');
    expect(translate(d, 'Kup')).toBe('Buy');
  });
  it('brak tłumaczenia zostawia polski tekst', () => {
    const d = parseDict(TSV, 1);
    expect(translate(d, 'Nieznane zdanie')).toBeNull();
  });
  it('zachowuje spacje i liczby', () => {
    const d = parseDict(TSV, 1);
    expect(translate(d, '  Ustawienia ')).toBe('  Settings ');
    expect(translate(d, '12 dni')).toBe('12 days');
  });
});
