/**
 * Profil inwestora z krótkiego quizu (pierwsze uruchomienie, potem do zmiany w Więcej → Strategia).
 * Dwie osie, jak w typowych kwestionariuszach adekwatności:
 *  - możliwość ryzyka (horyzont, wiek, stabilność dochodu, poduszka, osoby na utrzymaniu),
 *  - skłonność do ryzyka (reakcja na spadek, doświadczenie, cel).
 * Wynik to niższa z obu osi: nawet odważna osoba bez poduszki finansowej dostaje profil ostrożny.
 * Płci nie pytamy, bo nie zmienia sytuacji finansowej. To materiał edukacyjny, nie porada inwestycyjna.
 */

export interface QOption { label: string; v: number }
export interface Question { id: string; axis: 'cap' | 'tol' | 'info'; q: string; hint?: string; options: QOption[] }

export const QUESTIONS: Question[] = [
  { id: 'horizon', axis: 'cap', q: 'Na jak długo chcesz zostawić te pieniądze?', hint: 'Bitcoin ma cykle około 4-letnie. Krótszy horyzont oznacza ryzyko, że trafisz na bessę.', options: [
    { label: 'Do roku', v: 0 }, { label: '1–3 lata', v: 1 }, { label: '3–5 lat', v: 2 }, { label: '5–10 lat', v: 3 }, { label: 'Ponad 10 lat', v: 4 }] },
  { id: 'age', axis: 'cap', q: 'Ile masz lat?', hint: 'Im więcej lat do emerytury, tym więcej czasu, żeby odrobić spadki.', options: [
    { label: 'Poniżej 25', v: 4 }, { label: '25–39', v: 3 }, { label: '40–54', v: 2 }, { label: '55–64', v: 1 }, { label: '65 i więcej', v: 0 }] },
  { id: 'income', axis: 'cap', q: 'Jak stabilny jest Twój dochód?', options: [
    { label: 'Stały etat albo stała emerytura', v: 4 }, { label: 'Raczej stały, czasem się waha', v: 3 }, { label: 'Zmienny (zlecenia, własna firma)', v: 2 }, { label: 'Niepewny albo brak', v: 0 }] },
  { id: 'cushion', axis: 'cap', q: 'Na ile miesięcy życia starczą Ci oszczędności poza krypto?', hint: 'Poduszka finansowa chroni przed sprzedażą w najgorszym momencie.', options: [
    { label: 'Mniej niż 1 miesiąc', v: 0 }, { label: '1–3 miesiące', v: 1 }, { label: '3–6 miesięcy', v: 3 }, { label: 'Ponad 6 miesięcy', v: 4 }] },
  { id: 'dependents', axis: 'cap', q: 'Ile osób utrzymujesz poza sobą (dzieci, partner, rodzice)?', options: [
    { label: 'Nikogo', v: 4 }, { label: '1 osobę', v: 3 }, { label: '2–3 osoby', v: 2 }, { label: '4 i więcej', v: 1 }] },
  { id: 'work', axis: 'cap', q: 'Jak oceniasz swoją pracę pod względem zdrowia i pewności na lata?', hint: 'Ciężka praca fizyczna albo branża zagrożona zwolnieniami to mniejsza pewność dochodu w przyszłości.', options: [
    { label: 'Lekka, mogę ją robić długo', v: 4 }, { label: 'Umiarkowana', v: 3 }, { label: 'Ciężka albo niepewna branża', v: 1 }] },
  { id: 'drop', axis: 'tol', q: 'Twój portfel spada o 50% w kilka miesięcy. Co robisz?', hint: 'W każdym dotychczasowym cyklu BTC tracił od szczytu 75–85%.', options: [
    { label: 'Sprzedaję, nie zniosę tego', v: 0 }, { label: 'Nic nie robię i czekam', v: 2 }, { label: 'Dokupuję według planu', v: 4 }] },
  { id: 'exp', axis: 'tol', q: 'Jak długo inwestujesz w krypto?', options: [
    { label: 'Dopiero zaczynam', v: 1 }, { label: 'Przeszedłem jeden cykl (hossa i bessa)', v: 3 }, { label: 'Dwa cykle lub więcej', v: 4 }] },
  { id: 'goal', axis: 'tol', q: 'Co jest dla Ciebie najważniejsze?', options: [
    { label: 'Nie stracić oszczędności', v: 0 }, { label: 'Spokojny wzrost na lata', v: 2 }, { label: 'Jak największy wzrost, akceptuję duże wahania', v: 4 }] },
];

export type ProfileKind = 'ostrozny' | 'zrownowazony' | 'dynamiczny';

export interface ProfileResult {
  kind: ProfileKind;
  label: string;
  cap: number; // 0–1
  tol: number; // 0–1
  /** orientacyjny górny udział krypto w oszczędnościach do inwestowania, % */
  maxCryptoPct: number;
  /** sprzedaż przy wysokim ryzyku jako % posiadanych BTC na krok (cm_sp) */
  sellPct: number;
  /** wygładzanie ryzyka w dniach EMA (cm_risk_smooth) */
  smooth: number;
  warnings: string[];
  plan: string[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function scoreProfile(ans: Record<string, number>): ProfileResult {
  const by = (axis: 'cap' | 'tol') => QUESTIONS.filter((q) => q.axis === axis && ans[q.id] != null).map((q) => ans[q.id] / 4);
  const cap = avg(by('cap'));
  const tol = avg(by('tol'));
  let s = Math.min(cap, tol);
  const warnings: string[] = [];
  if ((ans.cushion ?? 4) <= 1) { warnings.push('Najpierw zbuduj poduszkę na 3–6 miesięcy wydatków. Bez niej spadek może zmusić Cię do sprzedaży w złym momencie.'); s = Math.min(s, 0.4); }
  if ((ans.horizon ?? 4) <= 1) { warnings.push('Horyzont krótszy niż 3 lata to mniej niż jeden cykl BTC. Wynik może zależeć głównie od szczęścia w trafieniu momentu.'); s = Math.min(s, 0.4); }
  if ((ans.income ?? 4) === 0) warnings.push('Przy niepewnym dochodzie inwestuj tylko nadwyżki, których nie będziesz potrzebować.');
  if (ans.drop === 0) warnings.push('Sprzedaż po dużym spadku to najczęstszy sposób na trwałą stratę. Mniejsza pozycja pomaga to przetrwać.');
  const kind: ProfileKind = s < 0.45 ? 'ostrozny' : s < 0.7 ? 'zrownowazony' : 'dynamiczny';
  const P = {
    ostrozny: { label: 'Ostrożny', maxCryptoPct: 5, sellPct: 20, smooth: 14 },
    zrownowazony: { label: 'Zrównoważony', maxCryptoPct: 15, sellPct: 10, smooth: 7 },
    dynamiczny: { label: 'Dynamiczny', maxCryptoPct: 30, sellPct: 5, smooth: 0 },
  }[kind];
  const plan = [
    `Krypto do około ${P.maxCryptoPct}% pieniędzy, które odkładasz na inwestycje. Reszta w bezpieczniejszych miejscach.`,
    'Kupuj regularnie (DCA). Przy niskim ryzyku cyklu kwota rośnie, przy wysokim maleje albo wstrzymujesz zakupy.',
    `Gdy ryzyko jest wysokie (powyżej 0,7), sprzedawaj stopniowo około ${P.sellPct}% posiadanych BTC na każdy krok, zamiast próbować trafić szczyt.`,
    P.smooth ? `Ryzyko wygładzone (${P.smooth} dni): mniej nerwowych sygnałów.` : 'Ryzyko bez wygładzania: szybsza reakcja, więcej sygnałów.',
  ];
  return { kind, label: P.label, cap, tol, maxCryptoPct: P.maxCryptoPct, sellPct: P.sellPct, smooth: P.smooth, warnings, plan };
}

/** Kwota na jeden zakup z kwoty miesięcznej i częstotliwości. */
export const perBuy = (monthlyUsd: number, freq: 'week' | 'month'): number => Math.max(1, Math.round(freq === 'week' ? (monthlyUsd * 12) / 52 : monthlyUsd));
