import { pathLabel } from '../layout';

/** Indeks wyszukiwarki: każde miejsce w aplikacji z kluczowymi słowami i adresem nawigacji. */

export interface NavTarget {
  page: 'start' | 'analiza' | 'raporty' | 'wiecej' | 'kula';
  /** zakładka Analizy (features/layout.ts); stare: terminal */
  an?: 'terminal' | 'kompas' | 'chart' | 'risk' | 'macro' | 'cycles';
  /** podzakładka (id z layout.ts) */
  sub?: string;
  /** klucz modułu: nawigacja sama znajdzie zakładkę, podzakładkę i przełącznik */
  feat?: string;
  /** wybrane pozycje przełączników */
  picks?: Record<string, number>;
  rk?: number;
  mc?: number;
  mf?: number;
  rp?: number;
  find?: string;
  sheet?: string;
}

export interface SearchEntry {
  title: string;
  where: string;
  kw: string;
  nav: NavTarget;
  /** Wpis zebrany z żywego ekranu (pełny tekst karty w kw). */
  live?: boolean;
}

const A = (an: NavTarget['an'], extra: Partial<NavTarget> = {}): NavTarget => ({ page: 'analiza', an, ...extra });
const M = (mc: number, extra: Partial<NavTarget> = {}): NavTarget => A('macro', { mc, ...extra });
const CY = (find: string, mf = 0): NavTarget => M(5, { mf, find });

const RAW_INDEX: SearchEntry[] = [
  // Start
  { title: 'Główne aktywo i wykres ceny', where: 'Start', kw: 'btc bitcoin cena wykres 1m 3m 6m 1r 5l max pinch zoom aktywo para', nav: { page: 'start', find: 'w:asset' } },
  { title: 'Agregat rynku: linia kryzys – pompowanie', where: 'Start', kw: 'agregat rynku światowy linia kryzys dodruk pompowanie fed giełda wycena inflacja stres gospodarka gdzie jesteśmy', nav: { page: 'start', find: 'w:agg' } },
  { title: 'Metryki: ryzyko, faza cyklu', where: 'Start', kw: 'metryki ryzyko faza cyklu', nav: { page: 'start', find: 'w:metrics' } },
  { title: 'Skala ryzyka', where: 'Start', kw: 'skala ryzyka power law strefy', nav: { page: 'start', find: 'w:riskscale' } },
  { title: 'Dynamic DCA', where: 'Start', kw: 'dca dynamiczne kupowanie mnożnik power law cowen reset ile inwestować sprzedaż', nav: { page: 'start', find: 'w:dca' } },
  { title: 'Ustawienia Dynamic DCA', where: 'Kula Śnieżna · arkusz', kw: 'dca kwota bazowa sprzedaż ustawienia', nav: { page: 'kula', sheet: 'dca' } },
  { title: 'Cykl i średnie', where: 'Start', kw: 'średnie sma ema 20w 21w 50w 200w 200d mayer cykl faza ath analiza cyklu kluczowe', nav: { page: 'start', find: 'w:avgs' } },
  { title: 'Rano w 30 s: skrót dnia', where: 'Start', kw: 'rano dziś w skrócie skrót podsumowanie posłuchaj radar struktura memo więcej życie smith kowalski kowalska ceny sklep mleko kredyt firma', nav: { page: 'start', find: 'w:morning' } },
  { title: 'Jastrząb czy gołąb: polityka Fed', where: 'Start', kw: 'jastrząb gołąb jastrzębia gołębia polityka fed licznik zacieśnianie luzowanie stopy najbliższe wydarzenie makro dane odczyt prognoza pkb pce cpi', nav: { page: 'start', find: 'w:macro' } },
  { title: 'Portfel i aktywa', where: 'Kula Śnieżna · arkusz', kw: 'portfel aktywa ilość średnia cena zakupu holdings kula', nav: { page: 'kula', sheet: 'hold' } },
  // Analiza: Terminal
  { title: 'Terminal: podsumowanie', where: 'Analiza · Terminal', kw: 'terminal wycena cyklu dystans do średnich tempo dca zegar cyklu spadek od ath', nav: A('terminal', { find: 'Podsumowanie' }) },
  { title: 'Szybki kalkulator', where: 'Analiza · Terminal', kw: 'kalkulator kwota ilość jednostek', nav: A('terminal', { find: 'Szybki kalkulator' }) },
  { title: 'Poziomy do obserwacji', where: 'Analiza · Terminal', kw: 'poziomy cena realizowana balanced kwantyl golden pocket wsparcie', nav: A('terminal', { find: 'Poziomy do obserwacji' }) },
  { title: 'Kontekst sezonowy', where: 'Analiza · Terminal', kw: 'sezonowość miesiąc q4 lato', nav: A('terminal', { find: 'Kontekst sezonowy' }) },
  // Chart Lab
  { title: 'Chart Lab', where: 'Analiza', kw: 'chart lab wykres świece rysowanie trend linia pozioma pomiar linijka strefa warstwy log pełny ekran tradingview', nav: A('chart') },
  // Ryzyko
  { title: 'Wskaźnik ryzyka', where: 'Analiza · Ryzyko', kw: 'ryzyko risk power law cowen', nav: A('risk', { rk: 0 }) },
  { title: 'Mapa likwidacji', where: 'Analiza · Ryzyko', kw: 'likwidacje dźwignia longs shorts', nav: { page: 'analiza', feat: 'leverage' } },
  { title: 'Sentyment i Fear & Greed', where: 'Analiza · Sentyment', kw: 'sentyment nastroje fear greed strach chciwość google trends', nav: { page: 'analiza', feat: 'fng' } },
  { title: 'On-chain: sieć BTC', where: 'Analiza · On-chain', kw: 'on-chain onchain hashrate podaż wydobyta cena realizowana mvrv blok opłaty trudność', nav: A('risk', { rk: 2 }) },
  { title: 'ETF Spot BTC', where: 'Analiza · ETF', kw: 'etf spot przepływy blackrock ibit fidelity', nav: A('risk', { rk: 3 }) },
  // Makro
  { title: 'Gdzie jesteśmy (zegary cykli)', where: 'Analiza · Macro', kw: 'gdzie jesteśmy zegar cyklu ile zostało odliczanie halving szczyt dno okno mapa myśli', nav: M(0) },
  { title: 'Kalendarz makro', where: 'Analiza · Macro', kw: 'kalendarz makro cpi ppi pce nfp zatrudnienie bezrobocie fed fomc pkb gdp jolts publikacje terminy', nav: M(1) },
  { title: 'Decyzje Fed (FOMC)', where: 'Analiza · Macro · Kalendarz', kw: 'fed fomc stopy procentowe powell decyzja', nav: M(1) },
  { title: 'Inflacja CPI / PCE / PPI', where: 'Analiza · Macro · Kalendarz', kw: 'inflacja cpi pce ppi ceny', nav: M(1) },
  { title: 'Płynność netto Fed', where: 'Analiza · Macro', kw: 'płynność liquidity bilans fed walcl tga reverse repo rrp net liquidity', nav: M(2) },
  { title: 'M2 i dolar', where: 'Analiza · Macro · Płynność', kw: 'm2 podaż pieniądza dolar dxy', nav: M(2, { find: 'Składowe makro' }) },
  { title: 'Rentowności i krzywa', where: 'Analiza · Macro · Płynność', kw: 'rentowność obligacje 10y 2y krzywa dochodowa odwrócenie spread hy kredyt', nav: M(2, { find: 'Składowe makro' }) },
  { title: 'Sieć powiązań rynków i makro', where: 'Analiza · Macro', kw: 'sieć powiązań naczynia połączone zależności korelacja opóźnienie wyprzedza przyczyny hierarchia synteza', nav: M(3) },
  { title: 'Narracja kontra twarde dane', where: 'Analiza · Macro', kw: 'euforia strach narracja nastrój twarde dane pokrycie księżyc kryzys chciwość', nav: M(3) },
  { title: 'Korelacja BTC z akcjami', where: 'Analiza · Macro', kw: 'korelacja nasdaq s&p sp500 akcje dolar rentowność', nav: M(3) },
  { title: 'Porównywarka cykli BTC', where: 'Analiza · Macro', kw: 'porównywarka cykli halving dno szczyt 2012 2016 2020 2024 nakładanie cykli', nav: M(4) },
  { title: 'Fale cykli: hossy i bessy', where: 'Analiza · Macro · Mapa cykli', kw: 'fale cykli hossa bessa nakładanie zbieżność kondratiew benner juglar kitchin saeculum hegemonia modelski 92 wyborczy pl symulacja', nav: M(5, { find: 'Fale cykli' }) },
  { title: 'Mapa cykli', where: 'Analiza · Macro', kw: 'mapa cykli wszystkie cykle', nav: M(5) },
  { title: 'Cykl Bennera', where: 'Analiza · Macro · Mapa cykli', kw: 'benner karta 1875 panika dobre czasy trudne czasy', nav: CY('Karta Bennera', 7) },
  { title: 'Fala Kondratiewa', where: 'Analiza · Macro · Mapa cykli', kw: 'kondratiew kondratiev fala długa surowce', nav: CY('Fale Kondratiewa', 7) },
  { title: 'Cykle cywilizacyjne i zgodność długich cykli', where: 'Analiza · Macro · Mapa cykli', kw: 'perez turchin kliodynamika minsky howell asabijja ibn chaldun vico malthus dewey sekularny elity', nav: CY('Zgodność długich', 7) },
  { title: 'Cykl Minsky’ego', where: 'Analiza · Macro · Mapa cykli', kw: 'minsky moment kredyt ponzi spekulacja', nav: CY('Minsky', 7) },
  { title: 'Carlota Perez: instalacja i wdrożenie', where: 'Analiza · Macro · Mapa cykli', kw: 'perez technologia instalacja punkt zwrotny wdrożenie ai', nav: CY('Rewolucje technologiczno', 7) },
  { title: 'Cykl Kitchina', where: 'Analiza · Macro · Mapa cykli', kw: 'kitchin zapasy', nav: CY('Kitchin', 3) },
  { title: 'Cykl Juglara', where: 'Analiza · Macro · Mapa cykli', kw: 'juglar inwestycje biznesowy', nav: CY('Juglar', 3) },
  { title: 'Cykl Kuznetsa', where: 'Analiza · Macro · Mapa cykli', kw: 'kuznets infrastruktura demografia', nav: CY('Kuznets', 6) },
  { title: 'Cykl nieruchomości 18-letni', where: 'Analiza · Macro · Mapa cykli', kw: 'nieruchomości 18 lat real estate', nav: CY('Nieruchomości 18', 7) },
  { title: 'Cykl prezydencki USA', where: 'Analiza · Macro · Mapa cykli', kw: 'prezydencki wybory midterm usa', nav: CY('Cykl prezydencki', 2) },
  { title: 'Cykl długu (Dalio)', where: 'Analiza · Macro · Mapa cykli', kw: 'dalio dług imperia big cycle', nav: CY('Dalio', 6) },
  { title: 'Strauss–Howe (pokoleniowy)', where: 'Analiza · Macro · Mapa cykli', kw: 'strauss howe pokolenia fourth turning', nav: CY('Cykl pokoleń', 7) },
  { title: 'Merrill Lynch Investment Clock', where: 'Analiza · Macro · Mapa cykli', kw: 'investment clock merrill zegar inwestycyjny', nav: CY('Merrill', 3) },
  { title: 'Cykl kredytowy i upadłości', where: 'Analiza · Macro · Mapa cykli', kw: 'kredyt spready upadłości ccc', nav: CY('Kredytowy', 4) },
  { title: 'Złoto i srebro', where: 'Analiza · Macro · Mapa cykli', kw: 'złoto srebro xau gold', nav: CY('Złoto', 1) },
  { title: 'Kompas: przypływ i łódka', where: 'Analiza · Kompas', kw: 'kompas cowen płynność ryzyko łączne przypływ łódka', nav: { page: 'analiza', an: 'kompas' } },
  { title: 'Obserwacja dna i szczytu', where: 'Analiza · Kompas', kw: 'dno szczyt checklista potwierdzenie 50w cvdd cbbi', nav: { page: 'analiza', feat: 'watch' } },
  { title: 'Akademia (nauka etapami)', where: 'Analiza · Kompas', kw: 'akademia nauka lekcje cowen', nav: { page: 'analiza', feat: 'academy' } },
  { title: 'Powiadomienia', where: 'Więcej', kw: 'powiadomienia alert przypomnienie cpi fomc dca strefa', nav: { page: 'wiecej', feat: 'notify' } },
  { title: 'Scenariusze z prawdopodobieństwami', where: 'Raporty', kw: 'scenariusze prawdopodobieństwo prognoza miesiąc', nav: { page: 'raporty', rp: 2 } },
  { title: 'Tezy z oceną po czasie', where: 'Raporty · Notatki', kw: 'teza dziennik decyzji ocena skuteczność', nav: { page: 'raporty', rp: 0 } },
  { title: 'Memo dnia', where: 'Analiza · Terminal', kw: 'memo podsumowanie raport dzień co się zmieniło wczoraj udostępnij', nav: { page: 'analiza', feat: 'memo' } },
  // Raporty
  { title: 'Notatki (BRIEF)', where: 'Raporty', kw: 'notatki brief dziennik migawka teza', nav: { page: 'raporty', rp: 0 } },
  { title: 'Markery na wykresie', where: 'Raporty', kw: 'markery halving szczyt dno wybory etf covid ftx zdarzenia', nav: { page: 'analiza', feat: 'markers' } },
  { title: 'Market Replay', where: 'Raporty', kw: 'market replay historia cofnij czas', nav: { page: 'raporty', rp: 3 } },
  { title: 'Wiedza', where: 'Raporty', kw: 'wiedza edukacja cowen keynote', nav: { page: 'analiza', feat: 'know' } },
  // Więcej
  { title: 'Workspace (układ pulpitu)', where: 'Więcej', kw: 'workspace układ pulpitu profil karty', nav: { page: 'wiecej', feat: 'workspace' } },
  { title: 'Kula Śnieżna i cel', where: 'Kula Śnieżna', kw: 'kula śnieżna snowball cel symulator zysk strata pnl portfel', nav: { page: 'kula', feat: 'snow' } },
  { title: 'Centrum danych', where: 'Więcej', kw: 'centrum danych źródła fred klucz etf binance mempool status', nav: { page: 'wiecej', sheet: 'info:data' } },
  { title: 'Strategia: opisz, udostępnij, wczytaj', where: 'Więcej', kw: 'strategia plan udostępnij kolega wczytaj kod podziel się', nav: { page: 'wiecej', feat: 'strategy' } },
  { title: 'Wyciąg danych i kopia', where: 'Ustawienia', kw: 'wyciąg dane eksport pobierz ai analiza kopia import json backup przywróć', nav: { page: 'start', sheet: 'set' } },
  { title: 'Profil inwestora (quiz)', where: 'Więcej · Strategia', kw: 'profil inwestora quiz ankieta horyzont ryzyko ostrożny zrównoważony dynamiczny', nav: { page: 'wiecej', feat: 'strategy' } },
  { title: 'Moje cele (samochód, dom, kredyt)', where: 'Kula Śnieżna', kw: 'cele moje cele samochód auto dom mieszkanie kredyt spłata oszczędzanie motywacja postęp', nav: { page: 'kula', feat: 'lifegoals' } },
  { title: 'Rano w 30 s', where: 'Start', kw: 'rano poranek skrót 30 sekund posłuchaj czytaj na głos mowa widget podsumowanie dnia', nav: { page: 'start', find: 'w:morning' } },
  { title: 'Zmienność opcji (DVOL)', where: 'Analiza · Ryzyko · Opcje', kw: 'dvol deribit opcje zmienność implikowana vix zrealizowana premia volatility', nav: A('risk', { rk: 4 }) },
  { title: 'Wygasania opcji', where: 'Analiza · Ryzyko · Opcje', kw: 'wygasanie opcji expiry deribit max pain put call open interest kwartalne piątek', nav: A('risk', { rk: 4, find: 'Wygasania opcji' }) },
  { title: 'Sezon altów', where: 'Analiza · Ryzyko · Altcoiny', kw: 'altseason sezon altów altcoin season index indeks altcoiny', nav: A('risk', { rk: 5 }) },
  { title: 'Ryzyko altcoinów', where: 'Analiza · Ryzyko · Altcoiny', kw: 'ryzyko altcoinów monety eth sol xrp panel wiele monet krwawi does it bleed względem btc', nav: A('risk', { rk: 5, find: 'Ryzyko altcoinów' }) },
  { title: 'Replay świeca po świecy', where: 'Analiza · Chart Lab', kw: 'replay odtwarzanie świeca po świecy trening wykres cofnij historia long short ćwiczenie', nav: A('chart') },
  { title: 'Gra „Decyzja w ciemno”', where: 'Raporty · Market Replay', kw: 'gra decyzja w ciemno quiz replay historia trening', nav: { page: 'raporty', rp: 3 } },
  { title: 'Koszt holderów STH / LTH', where: 'Analiza · On-chain', kw: 'sth lth koszt holderów nowi kupujący james check cena realizowana', nav: A('risk', { rk: 2, find: 'Koszt' }) },
  { title: 'Pasek alertów i aktualizacji', where: 'Start', kw: 'baner banner pasek alert alerty ostrzeżenie aktualizacja nowa wersja', nav: { page: 'start' } },
  { title: 'Pomoc, aktualizacje i co nowego', where: 'Menu · Pomoc', kw: 'pomoc faq aktualizacja aktualizacje wersja co nowego changelog pobierz apk', nav: { page: 'wiecej', sheet: 'help' } },
  { title: 'Zegar koniunktury USA (reguła Sahm)', where: 'Analiza · Macro · Gdzie jesteśmy', kw: 'zegar koniunktury recesja sahm bezrobocie zasiłek inflacja cykl biznesowy', nav: { page: 'analiza', feat: 'business' } },
  { title: 'Kapitulacje i dryf', where: 'Analiza · Kompas · Dno i szczyt', kw: 'kapitulacja świeca wolumen odchylenie 2 sigma dryf dołek po kapitulacji cowen capitulation drift', nav: { page: 'analiza', feat: 'watch', find: 'Kapitulacje' } },
  { title: 'Ryzyko społeczne i apatia', where: 'Analiza · Sentyment', kw: 'ryzyko społeczne social risk apatia apathy wikipedia uwaga tłum google trends youtube', nav: { page: 'analiza', feat: 'interest', find: 'Zainteresowanie publiczne' } },
  { title: 'BTC od początku cyklu Fed', where: 'Analiza · Macro · Cykle BTC', kw: 'fed stopy obniżka podwyżka cykl overlay nakładka trajektoria pivot', nav: { page: 'analiza', feat: 'cycles', find: 'Porównywarka cykli BTC' } },
  { title: 'Czego rynek oczekuje od Fed', where: 'Analiza · Macro · Płynność', kw: 'oczekiwania stopy fed obniżki podwyżki fedwatch bony 3m 6m 1y 2y effr', nav: { page: 'analiza', feat: 'rates', find: 'Czego rynek oczekuje od Fed' } },
  { title: 'Nastrój ulicy', where: 'Analiza · Sentyment', kw: 'ulica tłum kowalski media prasa youtube gdelt nastrój wiadomości oglądalność ton bbc cnbc bloomberg', nav: A('risk', { rk: 1, find: 'Nastrój ulicy' }) },
  { title: 'Język aplikacji', where: 'Ustawienia', kw: 'język language polski angielski english flaga tłumaczenie', nav: { page: 'start', sheet: 'set' } },
  { title: 'Ustawienia i motyw', where: 'Ustawienia', kw: 'ustawienia motyw jasny ciemny gęstość wygląd', nav: { page: 'start', sheet: 'set' } },
];

/** Ścieżka „gdzie” liczona z mapy układu, więc po przegrupowaniu nie trzeba jej poprawiać ręcznie. */
export const STATIC_INDEX: SearchEntry[] = RAW_INDEX.map((e) =>
  e.nav.page === 'start' || e.nav.sheet ? e : { ...e, where: pathLabel(e.nav) });

export const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');

/** Czy któreś słowo tekstu zaczyna się od w (żeby „gra” nie trafiało w „infrastruktura”). */
const hasWord = (text: string, w: string): boolean => {
  if (w.length >= 4 || /[^a-z0-9]/.test(w)) return text.includes(w);
  return (' ' + text).replace(/[^a-z0-9&]+/g, ' ').includes(' ' + w);
};

/** Każde słowo zapytania musi wystąpić w tytule, miejscu lub treści. Tytuł waży najwięcej, ręczne wpisy przed zebranymi. */
export function search(q: string, entries: SearchEntry[], limit = 15): SearchEntry[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: Array<[number, SearchEntry]> = [];
  const seen = new Set<string>();
  for (const e of entries) {
    const t = norm(e.title), all = `${t} ${norm(e.where)} ${norm(e.kw)}`;
    if (!words.every((w) => hasWord(all, w))) continue;
    const id = t + '|' + JSON.stringify({ ...e.nav, find: undefined });
    if (seen.has(id)) continue;
    seen.add(id);
    let score = e.live ? 0 : 1;
    for (const w of words) { if (t.startsWith(w)) score += 4; else if (hasWord(t, w)) score += 3; else if (!e.live) score += 2; else score += 1; }
    scored.push([score, e]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}
