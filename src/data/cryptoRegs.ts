/**
 * Harmonogram regulacji krypto (sugestie #263.2, #263.4). Stałe daty z ustaw i komunikatów urzędów, stan 22.12.2026:
 * GENIUS Act (ustawa z 18.07.2025: 18 miesięcy, najpóźniej 18.01.2027), FCA (okno wniosków i start systemu),
 * AMLR = rozporządzenie UE 2024/1624.
 */
export interface CryptoReg { date: string; region: string; title: string; what: string; you: string }

export const CRYPTO_REGS: CryptoReg[] = [
  { date: '2027-01-18', region: 'USA', title: 'GENIUS Act wchodzi w życie', what: 'Stablecoiny dolarowe mogą emitować tylko podmioty z zezwoleniem, z pełnym pokryciem w gotówce i bonach.', you: 'Emitent nie może płacić odsetek posiadaczom. Nagrody giełd to osobna sprawa i mogą się zmienić, więc sprawdź warunki swojej.' },
  { date: '2027-02-28', region: 'Wielka Brytania', title: 'FCA: koniec okna wniosków', what: 'Do tego dnia firmy krypto składają wnioski o zezwolenie w nowym systemie.', you: 'Giełda bez wniosku może ograniczyć usługi dla klientów z Wielkiej Brytanii.' },
  { date: '2027-07-10', region: 'UE', title: 'AMLR: koniec anonimowych kont krypto', what: 'Giełdy i kantory w UE nie mogą prowadzić anonimowych kont ani obsługiwać monet ukrywających transakcje (np. Monero). Limit płatności gotówką w firmach: 10 000 EUR.', you: 'Dotyczy też Polski. Portfel, do którego sam masz klucze, pozostaje legalny.' },
  { date: '2027-10-25', region: 'Wielka Brytania', title: 'FCA: start pełnego systemu', what: 'Działalność krypto wymaga zezwolenia FCA.', you: 'Firmy bez zgody mogą stracić prawo do obsługi klientów.' },
];

const at = (r: CryptoReg): number => Date.parse(r.date + 'T00:00:00Z');
export const regDays = (r: CryptoReg, now = Date.now()): number => Math.ceil((at(r) - now) / 86_400_000);
/** Terminy w ciągu `days` dni (dzień terminu włącznie). */
export const regsSoon = (days: number, now = Date.now()): CryptoReg[] => CRYPTO_REGS.filter((r) => { const d = regDays(r, now); return d >= 0 && d <= days; });
