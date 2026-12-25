import { getData } from '../../core/store';
import type { Point } from '../../math/stats';
import { esc, fx, navAttr, sgn } from '../ui';

/**
 * Akademia: nauka etapami, w kolejności, w jakiej rozwijała się metoda Benjamina Cowena
 * (cena → ryzyko i proces → on-chain → przypływ makro → scenariusze i dyscyplina).
 * Każda lekcja ma „teraz w danych”, czyli żywy odczyt, i przycisk do ekranu, na którym to widać.
 * Teksty są własnym opracowaniem po polsku, nie cytatami.
 */

interface Lesson {
  id: string;
  title: string;
  text: string;
  task: string;
  now?: () => string | null;
  nav?: Record<string, unknown>;
  /** dodatkowa treść (np. lista kontrolna) */
  extra?: () => string;
}

/**
 * Lista kontrolna bezpieczeństwa (sugestie #80, #96: Rob Wolff, ITC 2026). Stan zapisany tylko w telefonie.
 */
const SEC_KEY = 'cm_sec_v1';
export const SECURITY: Array<[string, string]> = [
  ['seed', 'Fraza odzyskiwania zapisana na papierze lub metalu, nigdy w telefonie, chmurze ani na zdjęciu.'],
  ['auth', 'Kody 2FA bez synchronizacji w chmurze (np. Google Authenticator z wyłączoną kopią na koncie Google) albo klucz sprzętowy.'],
  ['captcha', 'Wiem, że prawdziwa „weryfikacja reCAPTCHA” nigdy nie każe naciskać Win+R i wklejać polecenia.'],
  ['device', 'Portfel sprzętowy kupiony tylko u producenta, nie z drugiej ręki ani z aukcji.'],
  ['split', 'Większa kwota rozłożona: więcej niż jeden portfel (najlepiej różne marki), giełda tylko na bieżące zakupy.'],
  ['email', 'Osobny e-mail do giełd, z silnym hasłem i 2FA, nieużywany nigdzie indziej.'],
  ['test', 'Zrobiłem próbne odzyskanie portfela z frazy na drugim urządzeniu.'],
  ['heir', 'Bliska osoba wie, jak w razie czego dostać się do monet (bez podawania frazy wprost).'],
];
function secState(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEC_KEY) || '[]') as string[]); } catch { return new Set(); }
}
function securityHtml(): string {
  const st = secState();
  return `<div style="margin:6px 0"><div class="sm" style="margin-bottom:4px"><b>Twoja lista: ${st.size} z ${SECURITY.length}</b></div>${SECURITY.map(([id, t]) => `<button data-sec="${id}" class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:44px;gap:10px;padding:6px 0"><span style="width:18px;text-align:center">${st.has(id) ? '<b class="ok">✓</b>' : '○'}</span><span style="flex:1;font-size:14px">${esc(t)}</span></button>`).join('')}</div>`;
}

interface Level {
  title: string;
  era: string;
  lessons: Lesson[];
}

const KEY = 'cm_acad_v1';
const lastV = (p: Point[] | undefined): number | null => (p && p.length ? p[p.length - 1][1] : null);
const chain = (id: string) => getData().onchain?.series[id];
const macro = (id: string) => getData().macro?.[id]?.pts;

const LEVELS: Level[] = [
  {
    title: 'Poziom 0: Bitcoin od zera',
    era: 'dla początkujących (sugestia z ITC 2026: „Money For A New Generation”)',
    lessons: [
      {
        id: 'b101-what', title: 'Czym jest bitcoin i dlaczego ma limit',
        text: 'Bitcoin to pieniądz w sieci bez banku w środku: transakcje zatwierdzają tysiące komputerów, a zasady zna każdy. Monet będzie najwyżej 21 mln, a co 4 lata nowa podaż spada o połowę (halving). Dolar czy złoty tracą siłę nabywczą przez inflację, BTC nie ma kogoś, kto może go dodrukować.',
        task: 'Zobacz w Makro → Rynki → Złoto przełącznik „Po inflacji”: ile realnie zyskały BTC, akcje i złoto.',
        nav: { page: 'analiza', feat: 'gold' },
        now: () => { const h = getData().ext?.chain?.height; return h ? `blok ${h.toLocaleString('pl-PL')}, wydobyto ok. ${fx((h >= 840000 ? 19.6875e6 + (h - 840000) * 3.125 : 0) / 1e6, 2)} mln z 21 mln` : null; },
      },
      {
        id: 'b101-vol', title: 'Zmienność: spadki o 50–80% są normalne',
        text: 'BTC w każdym cyklu tracił od szczytu 75–85%, a potem robił nowe szczyty. Kto kupuje za pieniądze potrzebne za rok, często sprzedaje w panice na dnie. Zasada nr 1: tylko kwoty, których nie będziesz potrzebować przez 4 lata.',
        task: 'Porównaj spadki kolejnych cykli w Cykle → Cykle BTC → Obsunięcie.',
        nav: { page: 'analiza', feat: 'drawdown' },
      },
      {
        id: 'b101-small', title: 'Zacznij od małych kwot (DCA)',
        text: 'Nie trzeba trafić w dołek. Stała, mała kwota co tydzień (DCA) uśrednia cenę i usuwa emocje. Lepiej zacząć od 10–50 USD tygodniowo i wytrwać latami, niż wejść całą kwotą na szczycie. Gdy ryzyko jest niskie, aplikacja podpowiada większą transzę.',
        task: 'Ustaw kwotę bazową w Start → Dynamic DCA i dodaj pierwszy zakup w Kuli Śnieżnej.',
        nav: { page: 'start', sheet: 'dca' },
      },
      {
        id: 'b101-keys', title: 'Twoje klucze, twoje monety',
        text: 'Giełda to wygoda, ale monety na giełdzie należą do giełdy, dopóki ich nie wypłacisz (FTX, Mt. Gox). Większe kwoty trzymaj w portfelu, do którego tylko Ty masz frazę odzyskiwania. Nikomu jej nie podawaj i nie zapisuj w telefonie.',
        task: 'Zapisz w BRIEF, gdzie trzymasz monety i jak je odzyskasz, gdy zgubisz telefon.',
        nav: { page: 'raporty', feat: 'brief' },
      },
      {
        id: 'b101-safe', title: 'Bezpieczne przechowywanie: lista kontrolna',
        text: 'Najwięcej kapitału traci się nie przez złą cenę, tylko przez kradzież. Zdarzały się kradzieże milionów z portfeli sprzętowych: przez podrobione urządzenie, złośliwy program albo podstęp. Dwie świeże pułapki: synchronizacja kodów 2FA w chmurze (przejęte konto = dostęp do wszystkich giełd) i fałszywa „weryfikacja, że nie jesteś robotem”, która każe nacisnąć Win+R i wkleić polecenie. Zasada Roba Wolffa (ITC 2026): nie trzymaj wszystkiego w jednym miejscu.',
        task: 'Odhacz punkty, które już spełniasz. Brakujące zrób przed kolejnym większym zakupem.',
        extra: securityHtml,
      },
      {
        id: 'b101-ladder', title: 'Drabina: bitcoin a bank',
        text: 'Bank ma godziny otwarcia, limity, wiek od którego założysz konto i może zablokować przelew. Bitcoin działa 24 godziny na dobę, 7 dni w tygodniu, ma stały limit 21 mln monet i każdego traktuje tak samo. Dlatego Randi Hipper (ITC 2026) nazywa go drabiną dla pokolenia, które nie stać na mieszkanie: trzy szczeble to nauka, start od kwot wielkości kawy i własne klucze.',
        task: 'Sprawdź w DCA ważonym ryzykiem przycisk „Kawa: 5 USD dziennie”: ile dałby jeden pełny cykl.',
        nav: { page: 'analiza', feat: 'riskdca' },
      },
    ],
  },
  {
    title: 'Poziom 1: Cena i czas',
    era: 'tak zaczynał (2018–2019)',
    lessons: [
      {
        id: 'log', title: 'Skala logarytmiczna i kanał regresji',
        text: 'BTC rośnie o rzędy wielkości, więc liczą się procenty, nie dolary. Na skali log cena od lat porusza się w kanale regresji: szczyty przy górnej krawędzi, dna przy dolnej.',
        task: 'Włącz w Chart Lab „Kanał regresji log.” na interwale 1W i znajdź, gdzie wypadły szczyty 2013, 2017 i 2021.',
        nav: { page: 'analiza', an: 'chart' },
      },
      {
        id: 'dimret', title: 'Malejące zwroty',
        text: 'Każda hossa dawała mniejszy mnożnik od dna, a każda bessa była płytsza. Rynek dojrzewa i zbliża się do wartości godziwej. To nie musi trwać wiecznie, ale nie warto zakładać, że następny cykl powtórzy dawne x100.',
        task: 'Porównaj spadki od szczytu w zakładce „Obsunięcie”.',
        now: () => {
          const c = getData().closes;
          if (!c.length) return null;
          const hi = Math.max(...c.slice(-1200).map((p) => p[1]));
          return `cena teraz ${sgn((c[c.length - 1][1] / hi - 1) * 100, 1, '%')} od szczytu tego cyklu`;
        },
      },
      {
        id: 'cycle4', title: 'Cykl czteroletni to mapa emocji',
        text: 'Halving, szczyt ok. rok–półtora po nim, bessa, dno w IV kw. roku wyborów połówkowych w USA. Narracja zmienia się co cykl (ICO, instytucje, ETF), a rytm zostaje. Kiedyś przestanie działać, ale więcej osób straciło na obstawianiu jego końca niż na jego trwaniu.',
        task: 'Sprawdź zegary w „Gdzie jesteśmy”.',
        nav: { page: 'analiza', an: 'macro', mc: 0 },
      },
    ],
  },
  {
    title: 'Poziom 2: Ryzyko i proces',
    era: 'główne narzędzia (2020–2021)',
    lessons: [
      {
        id: 'risk', title: 'Ryzyko 0–1 zamiast przeczucia',
        text: 'Jedna liczba mówi, czy cena jest tania czy droga względem historii. Nie mówi, co będzie jutro. Służy do ustalenia kwoty, a nie do zgadywania kierunku.',
        task: 'Zobacz historię ryzyka na wykresie.',
        now: () => (getData().risk == null ? null : `ryzyko ceny teraz ${fx(getData().risk, 2)}`),
        nav: { page: 'analiza', an: 'risk', rk: 0 },
      },
      {
        id: 'ddca', title: 'Dynamic DCA',
        text: 'Kupujesz regularnie, ale kwota zależy od ryzyka: im niżej, tym więcej. Powyżej wybranego progu przestajesz kupować, a jeszcze wyżej sprzedajesz w krokach rosnących liniowo (np. y, 2y, 3y, 4y, 5y, gdzie y = 1/15 pozycji).',
        task: 'Ustaw w Dynamic DCA swoją kwotę bazową i procent sprzedaży.',
        nav: { page: 'start', sheet: 'dca' },
      },
      {
        id: 'bmsb', title: 'Wstęga wsparcia hossy (BMSB)',
        text: '20-tygodniowa SMA i 21-tygodniowa EMA. W hossie cena trzyma się nad nią, a powrót do wstęgi bywa okazją. Dwa tygodnie zamknięcia pod nią po długiej hossie to ostrzeżenie.',
        task: 'Włącz BMSB w Chart Lab na 1W.',
        nav: { page: 'analiza', an: 'chart' },
      },
    ],
  },
  {
    title: 'Poziom 3: On-chain',
    era: 'co mówią same monety',
    lessons: [
      {
        id: 'rp', title: 'Cena realizowana: średni koszt rynku',
        text: 'Średnia cena, po której każda moneta ostatnio się przemieściła. Gdy cena spada pod nią, przeciętny posiadacz jest na stracie. Historycznie to strefa najgłębszych den.',
        task: 'Zobacz kartę „Cena realizowana”.',
        now: () => {
          const rp = lastV(chain('realized-price'));
          const p = getData().price;
          return rp && p ? `cena ${sgn((p / rp - 1) * 100, 1, '%')} względem realizowanej (${Math.round(rp).toLocaleString('pl-PL')} USD)` : null;
        },
        nav: { page: 'analiza', an: 'risk', rk: 2 },
      },
      {
        id: 'mvrv', title: 'MVRV Z i NUPL',
        text: 'MVRV Z mówi, jak daleko wycena odjechała od kosztu monet. NUPL mówi, jaka część rynku to papierowy zysk. Poniżej zera oba oznaczały kapitulację, wysoko euforię. Szczyty w kolejnych cyklach były coraz niższe.',
        task: 'Sprawdź, czy MVRV Z był już w tym cyklu poniżej 0.',
        now: () => {
          const z = lastV(chain('mvrv-zscore'));
          const n = lastV(chain('nupl'));
          return z == null ? null : `MVRV Z ${fx(z, 2)}${n == null ? '' : ` · NUPL ${fx(n, 3)}`}`;
        },
        nav: { page: 'analiza', an: 'risk', rk: 2 },
      },
    ],
  },
  {
    title: 'Poziom 4: Przypływ makro',
    era: 'najważniejsza zmiana (od 2022)',
    lessons: [
      {
        id: 'tide', title: 'Czytaj przypływ, nie łódkę',
        text: 'Każde aktywo to łódka, a płynność, stopy, technologia i ludzkie emocje to przypływ. Gdy przypływ odpływa, wszystkie łódki osiadają na mieliźnie. BTC jest jednym z najbardziej wrażliwych aktywów na płynność.',
        task: 'Zobacz werdykt „Przypływ i łódka” w zakładce Kompas.',
        nav: { page: 'analiza', an: 'kompas' },
      },
      {
        id: 'fed2y', title: 'Fed podąża za rentownością 2Y',
        text: 'Rynek obligacji 2-letnich zwykle wyprzedza decyzje Fed. Gdy 2Y rośnie, a Fed nie podnosi stóp, pracę wykonuje długi koniec krzywej (10Y), co ciąży aktywom długiego trwania.',
        task: 'Porównaj stopę Fed i 2Y w „Płynność i stopy”.',
        now: () => {
          const y2 = lastV(macro('DGS2'));
          const fu = lastV(macro('DFEDTARU'));
          return y2 != null && fu != null ? `2Y ${fx(y2, 2)}% vs górna granica Fed ${fx(fu, 2)}%` : null;
        },
        nav: { page: 'analiza', an: 'macro', mc: 2 },
      },
      {
        id: 'money', title: 'Pieniądz, waluta i stock-to-flow',
        text: 'Pieniądz to aktywo, za którym nie stoi niczyje zobowiązanie (złoto, BTC). Waluta to dług banku centralnego lub banku: Twój depozyt jest pożyczką dla banku. Rzadkość mierzy stock-to-flow, czyli zapas podzielony przez roczną nową podaż: złoto ok. 60 lat, BTC po halvingu 2024 ponad 100. Waluty rezerwowe świata zmieniały się co ok. 80–110 lat, a dolar od 1913 r. stracił ok. 97% siły nabywczej (Mark Yusko, ITC 2026). Gotówka to gwarantowana realna strata, więc pytanie nie brzmi „czy ryzykować”, tylko „jakie ryzyko wybrać”.',
        task: 'Zobacz w Złoto → Po inflacji, jak traciła siła nabywcza dolara i co działo się z BTC i złotem.',
        nav: { page: 'analiza', feat: 'gold' },
        now: () => { const c = macro('CPIAUCNS'); if (!c || c.length < 2) return null; const a = c.find((p) => p[0] >= Date.UTC(1913, 0, 1)); return a ? `1 USD z 1913 r. kupuje dziś tyle, co ok. ${fx((a[1] / c[c.length - 1][1]) * 100, 1)} centa wtedy` : null; },
      },
      {
        id: 'netliq', title: 'Płynność netto i dolar',
        text: 'Bilans Fed minus konto Skarbu minus reverse repo to przybliżenie pieniądza w systemie. BTC wyraźnie przegrywał z akcjami tylko wtedy, gdy warunki były ciasne (2018–2020 i od 2021). Silny dolar zaciska płynność na całym świecie.',
        task: 'Zobacz ryzyko płynności i jego składniki.',
        nav: { page: 'analiza', an: 'macro', mc: 2 },
      },
      {
        id: 'order', title: 'Kolejność den: surowce, potem ryzyko',
        text: 'W poprzednich cyklach (2008, 2018, 2022) złoto i surowce dołkowały przed akcjami i BTC. Liderzy hossy szczytują przed resztą rynku. Patrz na BTC w uncjach złota, nie tylko w dolarach.',
        task: 'Sprawdź BTC/złoto w Chart Lab i „Siłę względem złota”.',
        nav: { page: 'analiza', an: 'macro', mc: 3 },
      },
    ],
  },
  {
    title: 'Poziom 5: Scenariusze i dyscyplina',
    era: 'jak pracuje dziś (2026)',
    lessons: [
      {
        id: 'prob', title: 'Prognoza to rozkład, nie liczba',
        text: 'Zamiast „dno będzie tu” zapisz 2–4 scenariusze z prawdopodobieństwami, np. 65 / 20 / 15%, i aktualizuj je co miesiąc. Nikt nie dostaje medalu za kupienie samego dna.',
        task: 'Zapisz swoje scenariusze w Notatkach (BRIEF) z datą.',
        nav: { page: 'raporty', rp: 0 },
      },
      {
        id: 'rules', title: 'Zmieniaj zdanie według reguły',
        text: 'Można być niedźwiedziem w bessie i bykiem w hossie, ale nie odwrotnie. Z góry zapisz, co musi się stać, żebyś zmienił tezę, np. dwa tygodniowe zamknięcia nad 50W SMA.',
        task: 'Zobacz potwierdzenia w „Dno i szczyt”.',
      },
      {
        id: 'narr', title: 'Narracje podążają za ceną',
        text: 'Gdy cena spada, znajdzie się tysiąc powodów. Gdy rośnie, złe wiadomości nikogo nie obchodzą. Ekstrapolacja przekonuje najbardziej na skrajnościach, czyli tam, gdzie rynek zwykle zawraca.',
        task: 'Porównaj Fear & Greed z ceną w zakładce Sentyment.',
        now: () => {
          const f = getData().ext?.fng;
          return f ? `Fear & Greed ${f.value} (${f.label})` : null;
        },
        nav: { page: 'analiza', an: 'risk', rk: 1 },
      },
      {
        id: 'process', title: 'Proces, który utrzymasz pod presją',
        text: 'Dywersyfikuj wrażliwości (BTC, złoto, akcje, gotówka), a nie liczbę altcoinów, bo dziesięć altów to jedna transakcja. W długim terminie wszystko w kryptowalutach traci do BTC. Prowadź dziennik i po roku oceń swoje tezy.',
        task: 'Sprawdź skład w Kuli Śnieżnej.',
        nav: { page: 'raporty' },
      },
    ],
  },
  {
    title: 'Poziom 6: 4C AI Framework dla inwestorów',
    era: 'od konsultanta do trenera AI (2026/2027)',
    lessons: [
      {
        id: 'ai-context', title: 'Context (Kontekst): ramy i dane wejściowe',
        text: 'Zamiast pytać AI w próżni „czy BTC urośnie?”, przekaż pełny kontekst: Twój horyzont czasowy, profil ryzyka oraz aktualne odczyty Kompasu i wskaźników on-chain.',
        task: 'Zgromadź zestaw odczytów z Kompasu przed przygotowaniem promptu dla AI.',
        nav: { page: 'analiza', an: 'kompas' },
      },
      {
        id: 'ai-control', title: 'Constraint (Kryteria i kontrola): nienaruszalne reguły',
        text: 'Określ sztywne granice dla wnioskowania AI: maksymalne zaangażowanie kapitału, wymóg wskazania czynników zanegowania scenariusza i zakaz opierania się na samych obietnicach.',
        task: 'Ustaw swoje sztywne progi kupna i sprzedaży w Dynamic DCA.',
        nav: { page: 'start', sheet: 'dca' },
      },
      {
        id: 'ai-challenge', title: 'Critique (Krytyka): AI jako adwokat diabła',
        text: 'Używaj AI do podważania własnych hipotez. Poproś model o przedstawienie 3 najsilniejszych kontrargumentów dla Twojej tezy, aby wykryć ślepe plamy i błąd potwierdzenia.',
        task: 'Zapisz punkty zanegowania tezy w Dzienniku tez (BRIEF).',
        nav: { page: 'raporty', rp: 0 },
      },
      {
        id: 'ai-continuity', title: 'Continuity (Ciągłość): AI jako trener dyscypliny',
        text: 'Przejdź od roli konsultanta (jednorazowe pytania) do trenera (coach), który regularnie weryfikuje wykonanie Twojego planu i trafność wyciąganych wniosków.',
        task: 'Przejrzyj Notatki w BRIEF i oceń realizację dotychczasowych tez.',
        nav: { page: 'raporty', feat: 'brief' },
      },
    ],
  },
];


/** Krótkie quizy na koniec poziomu: [pytanie, odpowiedzi, indeks poprawnej, wyjaśnienie]. */
type Q = [string, string[], number, string];
const QUIZ: Q[][] = [
  [
    ['Dlaczego wykres BTC czyta się w skali logarytmicznej?', ['Bo liczą się zmiany procentowe, a cena rosła o rzędy wielkości', 'Bo wygląda spokojniej', 'Bo giełdy podają cenę w logarytmach'], 0, 'Ruch z 100 do 1000 USD i z 10 tys. do 100 tys. to ten sam ×10. Skala log pokazuje je równo.'],
    ['Co znaczą „malejące zwroty” cykli?', ['Każdy kolejny szczyt był mniejszą wielokrotnością poprzedniego dna', 'Cena BTC spada z roku na rok', 'Halving zmniejsza cenę'], 0, 'Wzrosty od dna do szczytu maleją z cyklu na cykl, choć ceny są wyżej.'],
    ['Ile w ostatnich cyklach trwała droga od szczytu do dna?', ['Około roku', 'Około 3 miesięcy', 'Około 3 lat'], 0, '2017→2018 i 2021→2022: ok. 12–13 miesięcy. To okno, nie data.'],
  ],
  [
    ['Co robi dynamiczny DCA, gdy ryzyko jest niskie?', ['Kupuje więcej niż zwykle', 'Kupuje mniej niż zwykle', 'Sprzedaje'], 0, 'Kwota rośnie przy niskim ryzyku i maleje przy wysokim, aż do sprzedaży w górnych pasmach.'],
    ['Z czego składa się wstęga hossy (BMSB)?', ['20-tygodniowa SMA i 21-tygodniowa EMA', '200-tygodniowa SMA', '50-dniowa SMA'], 0, 'W hossie cena zwykle trzyma się nad wstęgą, utrata jej często zaczynała bessę.'],
    ['Ryzyko 0,90 oznacza…', ['Cenę wysoko względem trendu, historycznie strefę dystrybucji', 'Pewny spadek jutro', 'Dobry moment na kupno z dźwignią'], 0, 'To położenie względem historii, nie zegar. Wysokie ryzyko może trwać tygodniami.'],
  ],
  [
    ['Czym jest cena realizowana?', ['Średnią ceną, po której monety ostatnio się przemieszczały (koszt bazowy sieci)', 'Ceną na Binance', 'Kosztem wydobycia jednego BTC'], 0, 'Cena poniżej realizowanej oznaczała, że przeciętny posiadacz jest na stracie. Tak wyglądały dna bessy.'],
    ['Bardzo wysoki MVRV Z-score historycznie wypadał…', ['Blisko szczytów cyklu', 'Blisko den cyklu', 'Losowo'], 0, 'Wysoki MVRV Z = cena daleko nad kosztem bazowym. W ostatnich cyklach szczyty były coraz niższe.'],
  ],
  [
    ['W metaforze „przypływ i łódka” przypływ to…', ['Płynność i makro (Fed, dolar, kredyt)', 'Sam wykres BTC', 'Liczba transakcji w sieci'], 0, 'Łódka to BTC. Dobra łódka płynie łatwiej z przypływem niż pod prąd.'],
    ['Co mówi rentowność 2Y względem stopy Fed?', ['Czego rynek oczekuje od Fed w ciągu roku', 'Ile zarabia Fed', 'Nic, to inny rynek'], 0, '2Y wyraźnie pod stopą Fed = rynek wycenia obniżki. Fed historycznie podążał za 2Y.'],
    ['Płynność netto Fed liczymy jako…', ['Bilans Fed minus konto Skarbu (TGA) minus reverse repo', 'Podaż M2', 'Stopę Fed minus inflację'], 0, 'To przybliżenie pieniądza faktycznie dostępnego dla rynków.'],
  ],
  [
    ['Co powinna mieć dobra teza inwestycyjna?', ['Warunek unieważnienia i datę przeglądu', 'Pewność 100%', 'Tylko cel ceny'], 0, 'Bez warunku unieważnienia teza nie da się sprawdzić. Dziennik tez w Raportach to wymusza.'],
    ['Scenariusze z prawdopodobieństwami to…', ['Kilka ścieżek z wagami, aktualizowanymi po nowych danych', 'Jedna prognoza z datą', 'Lista ulubionych monet'], 0, 'Nie trzeba zgadywać jednej przyszłości. Wystarczy wiedzieć, co zmieni wagi.'],
  ],
  [
    ['Jak właściwie stosować zasady Context i Constraint w 4C AI Framework?', ['Podawać pełny profil ryzyka, dane i sztywne granice inwestycyjne', 'Pytając AI o prognozę ceny bez żadnych dodatkowych informacji', 'Proszenie AI o losową poradę giełdową'], 0, 'Precyzyjny kontekst i sztywne kryteria chronią przed błędem i halucynacjami AI.'],
    ['Do czego służy funkcja Critique (Krytyka / Adwokat diabła) w pracy z AI?', ['Do szukania ślepych plam i podważania własnych założeń', 'Do ślepego potwierdzania naszych pomysłów', 'Do automatycznego składania zleceń'], 0, 'AI jako adwokat diabła pomaga uniknąć błędu potwierdzenia (confirmation bias).'],
    ['Czym różni się rola Trenera AI (Continuity) od Konsultanta?', ['Trener ciągle weryfikuje reżim i kalibruje tezy w czasie', 'Konsultant podejmuje decyzje za nas', 'Nie ma żadnej różnicy'], 0, 'Trener dba o ciągłość, ocenę wykonania planu i ulepszanie procesu w czasie.'],
  ],
];
const QKEY = 'cm_acad_quiz';
function quizState(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(QKEY) || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

function quizHtml(li: number): string {
  const qs = QUIZ[li];
  if (!qs) return '';
  const st = quizState();
  const good = qs.filter((q, qi) => st[`${li}.${qi}`] === q[2]).length;
  return `<details class="rw" style="border-top:1px solid var(--d);padding:6px 0"><summary><span>${good === qs.length ? '<b class="ok">✓</b> ' : ''}Quiz: poziom ${li + 1}</span><span class="sm">${good}/${qs.length}</span></summary>
  ${qs.map((q, qi) => {
    const a = st[`${li}.${qi}`];
    return `<div style="margin:8px 0"><p style="font-size:14px;margin:0 0 6px"><b>${esc(q[0])}</b></p><div style="display:grid;gap:6px">${q[1].map((_, k) => (k + li + qi) % q[1].length).map((oi) => `<button data-quiz="${li}.${qi}.${oi}" style="background:${a === oi ? 'var(--d)' : 'none'};border:1px solid ${a === oi ? (oi === q[2] ? 'var(--ok)' : 'var(--er)') : 'var(--b)'};border-radius:12px;padding:10px 12px;color:inherit;text-align:left;min-height:44px;font-size:14px">${esc(q[1][oi])}</button>`).join('')}</div>
    ${a != null ? `<p class="sm" style="margin:4px 0 0">${a === q[2] ? '<b class="ok">Dobrze.</b> ' : '<b style="color:var(--er)">Nie tym razem.</b> '}${esc(q[3])}</p>` : ''}</div>`;
  }).join('')}</details>`;
}

function done(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function academyHtml(): string {
  const d = done();
  const all = LEVELS.flatMap((l) => l.lessons);
  const n = all.filter((l) => d.has(l.id)).length;
  const head = `<div class="card"><div class="row"><h2>Akademia</h2><span class="chip">${n} z ${all.length}</span></div>
    <div style="height:8px;border-radius:5px;background:var(--d);margin:8px 0"><div style="width:${Math.round((n / all.length) * 100)}%;height:100%;border-radius:5px;background:var(--p)"></div></div>
    <p class="sm">Poziom 0 dla początkujących, a potem kolejne poziomy w kolejności rozwoju metody Cowena oraz 4C AI Framework dla inwestorów. Każda lekcja ma zadanie w aplikacji. Odhacz, gdy rozumiesz.</p></div>`;
  return head + LEVELS.map((lv, li) => {
    const lvDone = lv.lessons.filter((l) => d.has(l.id)).length;
    const lessons = lv.lessons.map((l) => {
      const now = l.now?.() ?? null;
      const ok = d.has(l.id);
      return `<details class="rw" style="border-top:1px solid var(--d);padding:6px 0"><summary><span>${ok ? '<b class="ok">✓</b> ' : ''}${esc(l.title)}</span></summary>
        <p style="font-size:14px;line-height:1.5">${esc(l.text)}</p>
        ${l.extra ? l.extra() : ''}
        ${now ? `<p class="sm"><b>Teraz w danych:</b> ${esc(now)}</p>` : ''}
        <p class="sm"><b>Zadanie:</b> ${esc(l.task)}</p>
        <div class="pills" style="padding-bottom:4px">${l.nav ? `<button ${navAttr(l.nav)}>Pokaż w aplikacji</button>` : ''}<button data-acad="${l.id}" class="${ok ? 'on' : ''}">${ok ? 'Zrozumiane ✓' : 'Rozumiem'}</button></div></details>`;
    }).join('');
    return `<div class="card"><div class="row"><h2>${esc(lv.title)}</h2><span class="chip ${lvDone === lv.lessons.length ? 'ok' : ''}">${lvDone}/${lv.lessons.length}</span></div><div class="sm">${esc(lv.era)}</div>${lessons}${quizHtml(li)}</div>`;
  }).join('');
}

export function bindAcademy(el: HTMLElement, rerender: () => void): void {
  const keepOpen = (): void => {
    const open = [...el.querySelectorAll('details[open]')].map((x) => x.querySelector('summary span')?.textContent?.replace('✓ ', ''));
    rerender();
    el.querySelectorAll('details').forEach((x) => {
      const t = x.querySelector('summary span')?.textContent?.replace('✓ ', '');
      if (open.includes(t)) x.setAttribute('open', '');
    });
  };
  el.querySelectorAll<HTMLButtonElement>('[data-quiz]').forEach((b) => {
    b.onclick = () => {
      const [li, qi, oi] = b.dataset.quiz!.split('.').map(Number);
      const st = quizState();
      st[`${li}.${qi}`] = oi;
      localStorage.setItem(QKEY, JSON.stringify(st));
      keepOpen();
    };
  });
  el.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach((b) => {
    b.onclick = () => {
      const st = secState();
      const id = b.dataset.sec!;
      if (st.has(id)) st.delete(id); else st.add(id);
      localStorage.setItem(SEC_KEY, JSON.stringify([...st]));
      keepOpen();
    };
  });
  el.querySelectorAll<HTMLButtonElement>('[data-acad]').forEach((b) => {
    b.onclick = () => {
      const d = done();
      const id = b.dataset.acad!;
      if (d.has(id)) d.delete(id);
      else d.add(id);
      localStorage.setItem(KEY, JSON.stringify([...d]));
      const open = [...el.querySelectorAll('details[open]')].map((x) => x.querySelector('summary')?.textContent);
      rerender();
      el.querySelectorAll('details').forEach((x) => {
        const t = x.querySelector('summary')?.textContent?.replace('✓ ', '');
        if (open.some((o) => o?.replace('✓ ', '') === t)) x.setAttribute('open', '');
      });
    };
  });
}

export const ACADEMY_COUNT = LEVELS.reduce((a, l) => a + l.lessons.length, 0);
