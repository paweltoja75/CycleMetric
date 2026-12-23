/**
 * Oficjalne terminy publikacji danych USA (czas Nowego Jorku).
 * Źródła: federalreserve.gov (FOMC 2026–2027), bls.gov (CPI, PPI, raport o zatrudnieniu, JOLTS 2027),
 * bea.gov (PCE i PKB 2027). Stan na 15.12.2026. Terminy FOMC 2027 są wstępne do potwierdzenia przez Fed.
 * Gdy użytkownik poda klucz FRED, aplikacja dociąga kolejne terminy z API (release/dates).
 */

export type EventKind = 'fomc' | 'cpi' | 'ppi' | 'nfp' | 'jolts' | 'pce' | 'gdp';

export interface MacroEventDef {
  kind: EventKind;
  date: string; // RRRR-MM-DD (czas Nowego Jorku)
  time: string; // GG:MM (czas Nowego Jorku)
  ref: string; // okres, którego dotyczy odczyt, RRRR-MM (dla PKB: RRRR-Qn)
  note?: string;
}

export const KIND_META: Record<EventKind, { title: string; short: string; source: string; why: string }> = {
  fomc: { title: 'Decyzja Fed (FOMC)', short: 'FOMC', source: 'federalreserve.gov', why: 'Stopy procentowe i komunikat Fed. Zmienność rośnie przed i po decyzji.' },
  cpi: { title: 'Inflacja CPI', short: 'CPI', source: 'BLS', why: 'Główny odczyt inflacji. Wyżej od oczekiwań zwykle znaczy jastrzębi Fed i silniejszy dolar.' },
  ppi: { title: 'Inflacja producencka PPI', short: 'PPI', source: 'BLS', why: 'Ceny producentów, często wyprzedzają CPI.' },
  nfp: { title: 'Rynek pracy (NFP, bezrobocie)', short: 'NFP', source: 'BLS', why: 'Zatrudnienie i bezrobocie. Słabszy rynek pracy zwiększa szanse na obniżki stóp.' },
  jolts: { title: 'Wolne etaty JOLTS', short: 'JOLTS', source: 'BLS', why: 'Popyt na pracę. Spadek wolnych etatów to schładzanie gospodarki.' },
  pce: { title: 'Inflacja PCE (preferowana przez Fed)', short: 'PCE', source: 'BEA', why: 'Miara inflacji, na którą patrzy Fed.' },
  gdp: { title: 'PKB USA', short: 'PKB', source: 'BEA', why: 'Tempo wzrostu gospodarki.' },
};

const R = (kind: EventKind, time: string, rows: Array<[string, string]>, note?: string): MacroEventDef[] =>
  rows.map(([date, ref]) => ({ kind, date, time, ref, note }));

export const SCHEDULE: MacroEventDef[] = [
  // FOMC: dzień decyzji (drugi dzień posiedzenia), komunikat 14:00 czasu NY. * = projekcje SEP.
  ...R('fomc', '14:00', [
    ['2026-10-28', '2026-10'],
    ['2026-12-09', '2026-12'],
    ['2027-01-27', '2027-01'],
    ['2027-03-17', '2027-03'],
    ['2027-04-28', '2027-04'],
    ['2027-06-09', '2027-06'],
    ['2027-07-28', '2027-07'],
    ['2027-09-15', '2027-09'],
    ['2027-10-27', '2027-10'],
    ['2027-11-17', '2027-11'],
  ]),
  ...R('cpi', '08:30', [
    ['2026-11-10', '2026-10'],
    ['2026-12-10', '2026-11'],
    ['2027-01-13', '2026-12'],
    ['2027-02-11', '2027-01'],
    ['2027-03-10', '2027-02'],
    ['2027-04-13', '2027-03'],
    ['2027-05-12', '2027-04'],
    ['2027-06-10', '2027-05'],
    ['2027-07-14', '2027-06'],
    ['2027-08-11', '2027-07'],
    ['2027-09-14', '2027-08'],
    ['2027-10-14', '2027-09'],
    ['2027-11-10', '2027-10'],
    ['2027-12-10', '2027-11'],
  ]),
  ...R('nfp', '08:30', [
    ['2026-11-06', '2026-10'],
    ['2026-12-04', '2026-11'],
    ['2027-01-08', '2026-12'],
    ['2027-02-05', '2027-01'],
    ['2027-03-05', '2027-02'],
    ['2027-04-02', '2027-03'],
    ['2027-05-07', '2027-04'],
    ['2027-06-04', '2027-05'],
    ['2027-07-02', '2027-06'],
    ['2027-08-06', '2027-07'],
    ['2027-09-03', '2027-08'],
    ['2027-10-08', '2027-09'],
    ['2027-11-05', '2027-10'],
    ['2027-12-03', '2027-11'],
  ]),
  ...R('ppi', '08:30', [
    ['2026-11-13', '2026-10'],
    ['2026-12-15', '2026-11'],
    ['2027-01-14', '2026-12'],
    ['2027-02-12', '2027-01'],
    ['2027-03-12', '2027-02'],
    ['2027-04-14', '2027-03'],
    ['2027-05-13', '2027-04'],
    ['2027-06-11', '2027-05'],
    ['2027-07-15', '2027-06'],
    ['2027-08-10', '2027-07'],
    ['2027-09-10', '2027-08'],
    ['2027-10-15', '2027-09'],
    ['2027-11-12', '2027-10'],
    ['2027-12-15', '2027-11'],
  ]),
  ...R('jolts', '10:00', [
    ['2026-11-03', '2026-09'],
    ['2026-12-01', '2026-10'],
    ['2027-01-05', '2026-11'],
    ['2027-02-02', '2026-12'],
    ['2027-03-09', '2027-01'],
    ['2027-03-30', '2027-02'],
    ['2027-05-04', '2027-03'],
    ['2027-06-02', '2027-04'],
    ['2027-06-29', '2027-05'],
    ['2027-08-03', '2027-06'],
    ['2027-08-31', '2027-07'],
    ['2027-10-05', '2027-08'],
    ['2027-11-02', '2027-09'],
    ['2027-12-01', '2027-10'],
  ]),
  ...R('pce', '08:30', [
    ['2026-11-25', '2026-10'],
    // 23.12.2026: termin z kalendarza rynkowego (TradingView, zrzut Saz 18.12), wspólny z PKB Q3 (odczyt finalny)
    ['2026-12-23', '2026-11'],
    ['2027-01-28', '2026-12'],
    ['2027-02-25', '2027-01'],
    ['2027-03-31', '2027-02'],
    ['2027-04-29', '2027-03'],
    ['2027-05-27', '2027-04'],
    ['2027-06-25', '2027-05'],
    ['2027-07-29', '2027-06'],
    ['2027-08-25', '2027-07'],
    ['2027-09-30', '2027-08'],
    ['2027-10-28', '2027-09'],
    ['2027-11-24', '2027-10'],
    ['2027-12-22', '2027-11'],
  ]),
  ...R('gdp', '08:30', [
    ['2026-11-25', '2026-Q3'],
    ['2026-12-23', '2026-Q3'],
    ['2027-01-28', '2026-Q4'],
    ['2027-02-25', '2026-Q4'],
    ['2027-03-31', '2026-Q4'],
    ['2027-04-29', '2027-Q1'],
    ['2027-05-27', '2027-Q1'],
    ['2027-06-25', '2027-Q1'],
    ['2027-07-29', '2027-Q2'],
    ['2027-08-25', '2027-Q2'],
    ['2027-09-30', '2027-Q2'],
    ['2027-10-28', '2027-Q3'],
    ['2027-11-24', '2027-Q3'],
    ['2027-12-22', '2027-Q3'],
  ]),
];

/** Identyfikatory publikacji w FRED (do dociągania kolejnych terminów z kluczem). */
export const FRED_RELEASE_IDS: Partial<Record<EventKind, number>> = { cpi: 10, ppi: 46, nfp: 50, gdp: 53, pce: 54, jolts: 192 };

/** Czy w danym momencie (UTC) w Nowym Jorku obowiązuje czas letni (2. niedziela marca – 1. niedziela listopada). */
export function isUsDst(y: number, m: number, d: number): boolean {
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return 1 + ((7 - first) % 7) + (n - 1) * 7;
  };
  if (m < 2 || m > 10) return false;
  if (m > 2 && m < 10) return true;
  if (m === 2) return d >= nthSunday(2, 2);
  return d < nthSunday(10, 1);
}

/** Zamienia datę i godzinę Nowego Jorku na znacznik czasu UTC. */
export function nyToUtc(date: string, time: string): number {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const offset = isUsDst(y, mo - 1, d) ? 4 : 5;
  return Date.UTC(y, mo - 1, d, h + offset, mi);
}
