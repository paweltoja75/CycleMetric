/**
 * „Co nowego”: lista zmian widoczna w aplikacji (Więcej → Co nowego) i okienko po aktualizacji.
 * Nowe wpisy dopisujemy na górze przy każdym wydaniu. Numer wersji aplikacji to `version`
 * najnowszego wpisu: MAJOR.NOWOŚCI.POPRAWKI (zasada Saz, 19.12.2026):
 * - środkowa liczba to licznik wydań z nowościami (nowe funkcje, karty, wskaźniki, zmiany układu),
 * - ostatnia to licznik wydań z poprawkami błędów; NIE zeruje się przy nowościach,
 * - wydanie z nowościami i poprawkami podnosi obie liczby o 1 (1.27.9 → 1.28.10),
 * - MAJOR (2.0.0) tylko przy przełomowej przebudowie i za zgodą Saz.
 * `changes` mówi, co jest w wydaniu; test tests/changelog.test.ts sprawdza, że numer się z tym zgadza.
 * Numer buildu z CI (rośnie przy każdym buildzie) jest osobno: `APP_BUILD` i versionCode Androida.
 */
export type Change = 'new' | 'fix';
export interface Release { version: string; changes: Change[]; date: string; title: string; items: string[] }

/** Podpis rodzaju wydania: „nowości”, „poprawki” albo „nowości i poprawki”. */
export function changesLabel(changes: Change[]): string {
  const n = changes.includes('new'), f = changes.includes('fix');
  return n && f ? 'nowości i poprawki' : f ? 'poprawki' : 'nowości';
}

export const CHANGELOG: Release[] = [
  {
    version: '1.29.10',
    changes: ['new'],
    date: '19.12.2026',
    title: 'Agregat rynku jako jedna biała linia na Pulpicie',
    items: [
      'Zamiast przełącznika „Pulpit | Agregat rynku” na Pulpicie, pod wykresem aktywa, jest jedna biała linia. W dół idzie ku czerwieni (kryzys, niskie ceny), w górę ku zieleni (dodruk, pompowanie rynku).',
      'Linia to średnia sześciu filarów: cena BTC, on-chain, nastroje, płynność, stres i recesja, cykl 4-letni. Płynność i stres liczą się odwrotnie: ciasno i nerwowo znaczy bliżej kryzysu.',
      'Pod linią jedno zdanie, dokąd idzie od 30 dni i który filar najmocniej ją pcha, oraz krótka lekcja, co taki poziom znaczył w historii. Dotknięcie wykresu pokazuje datę i poziom.',
      'Kafelek „Agregat rynku” w metrykach zniknął, bo linia mówi to samo. Szczegóły filarów są schowane pod „Z czego się składa ta linia”.',
      'Wykres Głównego aktywa jest wyższy, więc widać więcej między górą a dołem.',
      'Wachlarz kwantylowy Cowena pojawia się na tym wykresie tylko wtedy, gdy oglądasz BTC/USD na świecach w skali LOG. W innych układach wykres zostaje czysty.',
    ],
  },
  {
    version: '1.28.10',
    changes: ['new', 'fix'],
    date: '19.12.2026',
    title: 'Poprawna numeracja wersji',
    items: [
      'Numer wersji liczy aktualizacje: środkowa liczba rośnie, gdy są nowości, ostatnia, gdy są poprawki błędów. Gdy aktualizacja ma jedno i drugie, rosną obie (1.27.9 → 1.28.10). Wcześniej ostatnia liczba rosła przy każdym buildzie, więc 1.0.92 nic nie mówiło.',
      'Cała historia dostała numery według tej zasady, od 1.0.0 (15.12.2026): 28 aktualizacji z nowościami i 10 z poprawkami. Treść historii zmian się nie zmieniła.',
      'Każdy wpis w „Co nowego” ma swój numer i znaczek „nowości”, „poprawki” albo „nowości i poprawki”. Numer buildu widać obok wersji, np. 1.28.10 (build 94).',
    ],
  },
  {
    version: '1.27.9',
    changes: ['new', 'fix'],
    date: '19.12.2026',
    title: 'Wiadomości: limit Gemini odnawia się co rano',
    items: [
      'Po wyczerpaniu darmowego limitu Google telefon czeka tylko do jego odnowienia (ok. 9:00 rano w Polsce) i wraca do pełnego limitu. Wcześniej mógł zwolnić na cały tydzień.',
      'W Obserwowanych widać, o której limit się odnowi.',
      'Naprawione: po „Analizuj teraz” lista odcinków nie znika już do „Do analizy 0”. Gdy pamięć telefonu jest pełna albo YouTube chwilowo nie odpowie, nowe odcinki zostają na liście.',
      'Gdy serwery Google są przeciążone, telefon próbuje kolejnego modelu i mówi wprost, co się stało.',
      'Analiza odcinka dostaje aktualne odczyty aplikacji (ryzyko, on-chain, nastroje) i porównuje je z liczbami twórcy. Mówi też, jakich danych aplikacji brakuje; te podpowiedzi trafiają do Sugestii jako „Dane do pozyskania”.',
    ],
  },
  {
    version: '1.26.8',
    changes: ['new', 'fix'],
    date: '19.12.2026',
    title: 'Start: spokojniej, jednym głosem',
    items: [
      'Na Starcie kafelek „Agregat rynku” zastąpił Indeks syntezy. Pod liczbą widać, czy filary są zgodne, czy się rozjeżdżają (który nisko, który wysoko). Dotknięcie otwiera widok agregatu.',
      'Jedno podsumowanie dnia zamiast kilku: zniknęły karty „Dziś w skrócie”, „Radar strukturalny” i „Ostatnia notatka BRIEF”. Położenie ceny względem pasma 20W/21W jest teraz w Memo dnia, a „Rano w 30 s” ma przycisk do pełnego Memo.',
      'Jedna skala stref ryzyka w całej aplikacji: głęboka akumulacja (do 0,2), akumulacja (do 0,4), neutralnie (do 0,6), podwyższone (do 0,8), wysokie. Wcześniej różne karty miały różne progi.',
      'Poprawki: nazwa wybranego modelu ryzyka zamiast zawsze „Power Law”, bez losowo drgających cen, gdy brak danych, jedno zdanie zamiast pustych wierszy, gdy FRED jeszcze nie odpowiedział.',
    ],
  },
  {
    version: '1.25.7',
    changes: ['new'],
    date: '19.12.2026',
    title: 'Start: widok „Agregat rynku”',
    items: [
      'Na górze Startu dwa okienka: „Pulpit” (jak dotąd) i „Agregat rynku”. Aplikacja pamięta, które było otwarte.',
      'Agregat to jedna liczba 0–1 z sześciu filarów: cena BTC (model ryzyka), on-chain, nastroje, płynność, stres i recesja (16 wskaźników makro) oraz cykl 4-letni. 0 = wszystko tanie i luźne, 1 = wszystko rozgrzane i ciasne.',
      'Wykres agregatu od 2012 r. na tle wybranego aktywa: BTC, ETH, SOL, dominacje, TOTAL, TOTAL3, S&P 500, Nasdaq, ropa Brent i inne. Przycisk „Składniki” pokazuje każdy filar osobno, a lista pod spodem prowadzi do kart źródłowych.',
      'Historia liczy się uczciwie: każdy punkt tylko z danych znanych tamtego dnia. Agregat trafił też do Memo dnia.',
    ],
  },
  {
    version: '1.24.7',
    changes: ['new'],
    date: '19.12.2026',
    title: 'Wiadomości i dane makro na wykresie',
    items: [
      'Start i Chart Lab: pod wykresem pasek zdarzeń jak w TradingView. ⚡ to najnowsze wiadomości o kryptowalutach (GDELT i RSS, po polsku albo angielsku), kółko z liczbą to dane makro USA danego dnia.',
      'Dotknij znacznika: wiadomość z czasem i źródłem albo lista publikacji z odczytem, Twoją prognozą i poprzednim wynikiem. Wiadomości odświeżają się co 5 minut, odczyty pojawiają się same, gdy FRED poda nowe dane.',
      'Przycisk „⚡ Wydarzenia” na Starcie i pozycja w menu Oko w Chart Lab chowają pasek. Kalendarz: dopisany 23.12.2026 (PCE za listopad i PKB Q3).',
    ],
  },
  {
    version: '1.23.7',
    changes: ['new'],
    date: '19.12.2026',
    title: 'Dominacje i TOTAL z pełną historią',
    items: [
      'Start → Główne aktywo: BTC.D, ETH.D, USDT.D, TOTAL i TOTAL3 mają teraz wykres od 2013 r. (USDT od 2015 r.), z darmowych danych CoinMarketCap. Wcześniej był tylko jeden punkt dziennie.',
      'Chart Lab, wzory: działają symbole TOTAL, TOTAL2, TOTAL3, BTC.D, ETH.D i USDT.D, np. TOTAL3/TOTAL.',
    ],
  },
  {
    version: '1.22.7',
    changes: ['new'],
    date: '19.12.2026',
    title: 'Mean Reversion Index, True Market Mean i 60 sugestii w istniejących kartach',
    items: [
      'Ryzyko → Wykres ryzyka: przycisk „Mean Reversion”. Indeks z 9 kotwic ceny (średnie 200D, 50W, 200W, 2-letnia, Power Law, cena realizowana, True Market Mean, koszt STH i LTH) z progami Q10 i Q90. Wpięty w Dno i szczyt, alerty Startu i Memo dnia.',
      'On-chain → Koszt holderów: linia True Market Mean, czyli koszt aktywnych inwestorów (James Check). Alert, gdy cena zbliża się do niej na 3%.',
      'Stres i recesja: wskaźnik Buffetta, odsetki od długu wobec wydatków obronnych, stopa Fed ponad neutralną i niepewność handlowa (cła). Stopy: Fed i EBC wobec neutralnej, obligacje a zwrot BTC i złota. Krzywa: Niemcy i Wielka Brytania.',
      'Płynność: udział Fed w długu USA (SOMA) oraz juan i jen wobec dolara. Zegar koniunktury: PPI a bazowa PCE, ceny domów po inflacji i faza 18-letniego cyklu nieruchomości (7 faz).',
      'Złoto: BTC/Dow Jones, siła nabywcza dolara od 1913 r. i zmienność złota wobec akcji. Surowce: diesel, destrukcja popytu i kaskada BTC → miedź → ropa → akcje. Stablecoiny: dominacja wobec BTC.',
      'Akademia: lista kontrolna bezpiecznego przechowywania, „Drabina: bitcoin a bank”, „Pieniądz, waluta i stock-to-flow” i 7 nowych notatek z ITC 2026. DCA: małe kwoty („Kawa: 5 USD dziennie”). Kula Śnieżna: wynik po podatku Belki.',
    ],
  },
  {
    version: '1.21.7',
    changes: ['new'],
    date: '18.12.2026',
    title: 'Wiadomości: filtry odcinków i sugestii',
    items: [
      'Wiadomości → Odcinki: filtr Wszystkie / Przeanalizowane / Do analizy. Kolejność zostaje od najnowszych. W „Do analizy” szybko klikasz „Analizuj teraz”, w „Przeanalizowane” czytasz podsumowania.',
      'Wiadomości → Sugestie: filtr Wszystkie / Zaakceptowane / Niezaakceptowane. Wybrany filtr zostaje zapamiętany.',
    ],
  },
  {
    version: '1.20.7',
    changes: ['new', 'fix'],
    date: '18.12.2026',
    title: 'Cykle w grupach, poprawiony Benner i kolejne sugestie',
    items: [
      'Cykle → Mapa cykli → Fale cykli: cykle w grupach (Bitcoin, polityczne, koniunkturalne, długie i światowe, Benner). Średnia liczy się tylko w jednej grupie. Przy każdym cyklu: co to jest, jak go używać, siła dowodów i najbliższy szczyt albo dołek.',
      'Benner: trzy linie jak w oryginale z 1875 r. A lata paniki (co 16, 18, 20 lat), B dobre czasy (co 9, 10, 8), C ciężkie czasy (co 7, 11, 9). Poprawione lata 1996 i 2039.',
      'Start: „Kluczowe średnie” i „Analiza cyklu” to teraz jedna karta „Cykl i średnie”.',
      'Porównywarka → Rok do roku: także S&P 500 i Nasdaq oraz szybki wybór lat cyklu prezydenckiego (midterm, przedwyborcze, wyborcze, po wyborach).',
      'Zegar koniunktury: rozpoczęte budowy domów. Złoto: przełącznik „Po inflacji”. Stres i recesja: odsetki od długu USA wobec podatków i wzrost długu. Kolejność dołków: teoria Dowa. Altcoiny: wsparcia wieloletnie ETH.',
      'Akademia: Poziom 0 „Bitcoin od zera” dla początkujących.',
    ],
  },
  {
    version: '1.19.6',
    changes: ['new'],
    date: '18.12.2026',
    title: 'Ryzyko łączne z nastrojów tłumu i dźwigni, nowe sugestie z odcinków',
    items: [
      'Ryzyko łączne (łódka w Kompasie, Start, Memo, Rano w 30 s): składnik nastrojów (20%) to teraz średnia z Fear & Greed, uwagi tłumu (Wikipedia i obrót) i napięcia dźwigni. Wszystkie ekrany liczą tę liczbę z jednego miejsca.',
      'Kompas → Przypływ: nowy składnik „S&P 500 względem 200W SMA”. Akcje nisko = reżim risk-off.',
      'Kompas → Dno i szczyt: przy MVRV Z widać, od ilu dni cena jest pod ceną realizowaną, na tle 2015, 2018 i 2022. Pod listą są „Kapitulacje i dryf”, ryzyko społeczne jest przełącznikiem w „Zainteresowaniu publicznym”, a cykl Fed trybem Porównywarki cykli.',
      'Sentyment → Strach i chciwość: zielona strefa ≤ 10 (okno okazji) i co BTC robił 180 dni po wejściu w nią.',
      'Makro → Rynki → Złoto: przełącznik „W akcjach” (BTC/S&P 500, BTC/Nasdaq, złoto/S&P 500). Kolejność dołków pokazuje S&P 500 względem 50-dniowej SMA.',
      'Start: alert „Kapitulacja przy apatii tłumu”, gdy świeca z dużym wolumenem trafia na apatię (ryzyko społeczne < 0,10).',
    ],
  },
  {
    version: '1.18.6',
    changes: ['fix'],
    date: '18.12.2026',
    title: 'Ryzyko on-chain: wykres znów rysuje historię',
    items: [
      'Analiza → Ryzyko on-chain: wykres pokazywał tylko przerywane linie i rok 1970, bo po pobraniu danych zostawał na pustym zakresie. Teraz rysuje historię ryzyka i cenę BTC (poprawka działa też w innych wykresach tego typu).',
      'Ta sama poprawka naprawia wykres „Ryzyko łączne w czasie”. Oba wykresy mają pod spodem legendę: co znaczą kolorowe kropki, szara linia ceny i przerywane progi.',
    ],
  },
  {
    version: '1.18.5',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Porządki: mniej ekranów, wszystko w jednym miejscu',
    items: [
      'Analiza ma teraz zakładki Kompas, Chart Lab, Ryzyko, Makro i Cykle. Podobne wykresy są w jednym miejscu, przełączane małymi przyciskami nad kartą.',
      'Terminal wszedł do Kompasu: werdykt, Memo dnia i „Szczegóły” (wycena, poziomy, kalkulator).',
      'Ryzyko: 4 podzakładki zamiast 6. ETF jest przy on-chain, opcje przy dźwigni, a wykresy ryzyka w czasie w jednym przełączniku.',
      'Makro: Płynność, Kalendarz i koniunktura, Rynki. Cykle (gdzie jesteśmy, cykle BTC, obsunięcie, midterm, mapa cykli) mają własną zakładkę.',
      'Raporty: Notatki i Trening. Markery są w Chart Lab, wnioski z ITC 2026 w Akademii. Aplikacja pamięta, który widok wybrałeś w każdym przełączniku.',
    ],
  },
  {
    version: '1.17.5',
    changes: ['new', 'fix'],
    date: '17.12.2026',
    title: 'Sugestie z odcinków wskazują miejsce w aplikacji',
    items: [
      'Każda nowa sugestia mówi, gdzie w aplikacji ją umieścić (zakładka, podzakładka, karta), z czym się łączy i w jakiej formie: rozbudowa karty, przełącznik, scalenie z istniejącym wskaźnikiem albo nowa karta obok.',
      'To miejsce widać pod sugestią (📍) i trafia do zgłoszenia na GitHubie po „Akceptuj”.',
      'Odcinki: zawsze od najnowszego do najstarszego według dokładnej godziny publikacji, bez względu na kanał.',
    ],
  },
  {
    version: '1.16.4',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Kapitulacje, apatia i cykle Fed (sugestie z odcinka Cowena)',
    items: [
      'Ryzyko → Sentyment → Kapitulacje: spadkowe świece z wolumenem ≥ 2σ w całej historii BTC, co cena robiła po 1–4 tygodniach, mediana dołka i wykres dryfu po ostatniej kapitulacji. Dzienne i tygodniowe.',
      'Ryzyko → Sentyment → Uwaga i apatia: wskaźnik 0–1 z Wikipedii (Bitcoin, Cryptocurrency) i obrotu Binance, próg apatii 0,10.',
      'Cykle → Cykle BTC → Cykl Fed: trajektorie ceny od pierwszej obniżki albo podwyżki stóp na jednym wykresie i tabela zmian po 30–365 dniach.',
      'Makro → Płynność → Czego rynek oczekuje od Fed: szacunek obniżek i podwyżek z rentowności bonów 3M, 6M, 1Y i 2Y.',
    ],
  },
  {
    version: '1.15.4',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Nowości: Rano w 30 s, Replay, opcje i altcoiny',
    items: [
      'Start → „Rano w 30 s”: kilka zdań o rynku (cena, ryzyko, nastroje, plan DCA, najbliższe makro) i przycisk „▶ Posłuchaj”, który czyta skrót na głos.',
      'Nowy widget „Rano w 30 s” na ekran główny: stuknięcie otwiera aplikację i od razu czyta skrót.',
      'Chart Lab → „▶ Replay”: stuknij świecę i odtwarzaj wykres świeca po świecy, z ukrytą przyszłością, prędkością 1–10× i ćwiczebną pozycją long/short.',
      'Ryzyko → Opcje: zmienność opcji DVOL z Deribit na tle zmienności zrealizowanej oraz najbliższe wygasania opcji (otwarte pozycje, put/call, max pain).',
      'Ryzyko → Altcoiny: indeks sezonu altów (50 największych altów względem BTC w 90 dni) i panel ryzyka monet z siłą względem BTC i znakiem 🩸 „krwawi”.',
    ],
  },
  {
    version: '1.14.4',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Kula Śnieżna: zakupy wpisujesz w jednym miejscu',
    items: [
      'Kula Śnieżna → Edytuj aktywa i cel: dodajesz zakup lub sprzedaż (co, kiedy, ile, po ile). Po wyborze dnia cena ustawia się sama z historii, a jeśli pamiętasz swoją, wpisujesz ją. Wpis trafia do rejestru, a ilość i średnia cena w Kuli liczą się same.',
      'Lista „Twoje zakupy”: każdy zakup osobno z wynikiem na dziś, plus pasek, jaka część portfela jest w zysku, a jaka pod kreską. Pomaga przy wychodzeniu z rynku.',
      'Start → Kula Śnieżna: wykres wartości całego portfela w czasie i wpłaconego kapitału, ze średnią 30/90/200 dni i pasem średniej wartości. Przybliżanie dwoma palcami, przełącznik LOG.',
      'Rejestr zakupów w Więcej tylko pokazuje historię. Usunięcie wpisu cofa go też w Kuli, a import z Binance od razu dolicza się do aktywów.',
    ],
  },
  {
    version: '1.13.4',
    changes: ['new', 'fix'],
    date: '17.12.2026',
    title: 'Wiadomości: odświeżanie i analiza na żądanie',
    items: [
      'Odcinki: przycisk „⟳ Odśwież” pobiera od razu najnowsze filmy obserwowanych kanałów i mówi, ile jest nowych.',
      'Na karcie nowego odcinka przycisk „⬇ Analizuj teraz”: telefon od razu ogląda cały film Twoim darmowym kluczem Gemini i robi podsumowanie, analizę i sugestie (do 5 minut).',
      'Widać zawsze 2 najnowsze filmy każdego kanału, także gdy twórca nagrywa rzadko.',
    ],
  },
  {
    version: '1.12.3',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Rok do roku: średnia z zaznaczonych lat',
    items: [
      'Porównywarka cykli → Rok do roku: biała linia to średnia z zaznaczonych lat, a przerywany pas pokazuje, w jakim zakresie zwykle poruszała się cena (średnia ± jedno odchylenie).',
      'Przełącznik „Średnia: brak / linia / linia + pas”. W tabeli nowy wiersz „Średnia” z wynikiem na dziś i zakresem pasa.',
    ],
  },
  {
    version: '1.11.3',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Pomysły z odcinka Cowena „The Bottoming Process”',
    items: [
      'Ryzyko → Kluczowe poziomy ryzyka: tabela cen BTC dla ryzyka co 0,05 z odległością od ceny teraz (model Cowen).',
      'Ryzyko → Ryzyko łączne w czasie: wykres historii. Ryzyko łączne liczymy teraz z wagami 50% cena, 30% on-chain (pięć wskaźników), 20% nastroje, także na Starcie i w Kompasie.',
      'Ryzyko → DCA ważone ryzykiem: większa transza poniżej 0,30 / 0,25 / 0,20 i porównanie ze zwykłym DCA na historii.',
      'On-chain → Ryzyko on-chain: zielona linia strefy dna 0,10, kropki w dniach pod nią i powiadomienie, gdy ryzyko tam zejdzie (Ustawienia powiadomień → Strefa dna on-chain).',
      'Makro → Gdzie jesteśmy → Zakupy pod koniec roku midterm: jak wypadało kupowanie w paź–gru (albo w grudniu) lat 2014, 2018, 2022 i 2026.',
    ],
  },
  {
    version: '1.10.3',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Wiadomości: odcinki twórców z YouTube',
    items: [
      'Nowa ikonka wiadomości na górnym pasku. Nowe odcinki Benjamina Cowena z miniaturką (stuknij, aby obejrzeć na YouTube), podsumowaniem, analizą wskaźników i scenariuszy.',
      'Notatki robi AI, które ogląda cały film, obraz i dźwięk. Pełna transkrypcja słowo po słowie jest w notatce.',
      'Zakładka Sugestie: pomysły na usprawnienie aplikacji z odcinków, z przyciskami Akceptuj i Odrzuć. Nic nie zmienia się samo.',
      'Zakładka Obserwowani: każdy wkleja link do kanału, który chce obserwować. Dla nich analizę robi telefon Twoim darmowym kluczem Gemini, który zostaje tylko na telefonie.',
    ],
  },
  {
    version: '1.9.3',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Nastrój ulicy: co myśli zwykły Kowalski',
    items: [
      'Ryzyko › Sentyment: nowa karta „Nastrój ulicy”. Łączy wyszukiwania w Wikipedii, oglądalność nowych odcinków na 10 największych kanałach krypto na YouTube, ton tytułów filmów i ton światowej prasy (GDELT).',
      'Werdykt: apatia, spokój, ożywienie, euforia albo strach. Gdy cena jest wysoko w cyklu, a ulica śpi, karta mówi wprost, że rosną instytucje i wieloryby, nie tłum.',
      'Lista „Czym karmi się ulica”: najchętniej oglądane filmy o krypto z ostatnich 7 dni.',
    ],
  },
  {
    version: '1.8.3',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Moduły w stylu Into the Cryptoverse',
    items: [
      'Ryzyko → Wachlarz kwantylowy: model Benjamina Cowena z jego darmowej pracy z maja 2026 (pasma Q1–Q99), bieżący kwantyl, odległość od mediany i poziomy pasm dziś oraz za rok.',
      'Ryzyko → Czas w pasmach ryzyka: ile dni BTC spędził w każdym paśmie i jaki był środkowy zwrot po 1, 2 albo 4 latach od zakupu w danym paśmie.',
      'On-chain → Ryzyko on-chain: jedna liczba 0–1 z MVRV Z, MVRV, NUPL, Puell i ceny do kosztu STH, z wykresem historii. Dotknięcie wskaźnika włącza go lub wyłącza.',
      'Makro → Gdzie jesteśmy → Zegar cyklu: dni od szczytu i od halvingu na tle okien, w których wypadały dołki poprzednich cykli.',
      'Makro → Płynność → Stres finansowy i recesja: 10 serii FRED (NFCI, St. Louis Fed, spready HY i CCC, Sahm, krzywa 10Y–3M, kredyt bankowy, Michigan, niepewność polityki, oczekiwana inflacja) z oceną 0–1.',
      'Makro → Surowce: ropa, gaz, uran, miedź, nikiel, aluminium i złoto z ryzykiem 0–1, siłą w 12 miesięcy i proporcjami miedź/złoto, ropa/złoto, BTC/złoto.',
    ],
  },
  {
    version: '1.7.3',
    changes: ['new'],
    date: '17.12.2026',
    title: 'Odświeżanie przeciągnięciem w dół',
    items: [
      'Na samej górze ekranu pociągnij w dół: pojawi się kółko, a po puszczeniu aplikacja pobierze od nowa ceny, wykresy, makro i on-chain. Bez restartu aplikacji.',
      'Działa na każdej zakładce. Gesty wykresów i okienek się nie gryzą: na wykresie przesuwasz wykres, nie odświeżasz.',
    ],
  },
  {
    version: '1.6.3',
    changes: ['new', 'fix'],
    date: '16.12.2026',
    title: 'Wyszukiwarka, która naprawdę znajduje',
    items: [
      'Lupa na górnym pasku otwiera wyszukiwarkę od razu z kursorem w polu.',
      'Szuka w treści wszystkich ekranów (nagłówki i opisy kart), nie tylko w liście skrótów. Pod wynikiem widać fragment tekstu z trafieniem.',
      'Dotknięcie wyniku przenosi na właściwy ekran, przewija do karty i podświetla ją.',
      'Krótkie słowa pasują do początku wyrazu (np. „gra” nie trafia w „infrastruktura”). Działa też bez polskich znaków i po angielsku.',
    ],
  },
  {
    version: '1.5.2',
    changes: ['new'],
    date: '16.12.2026',
    title: 'Język aplikacji: polski i angielski',
    items: [
      'Ustawienia → Język · Language: wybór z flagą i nazwą (Polski, English). Po zmianie aplikacja uruchamia się ponownie, dane zostają.',
      'Przetłumaczone ekrany, opisy, Akademia, quiz profilu, Pomoc i teksty z liczbami (np. „za 20 dni” → „in 20 days”). Brakujące tłumaczenie pokazuje się po polsku, nigdy jako pusty tekst.',
      'Miesiące na osiach wykresów w wybranym języku.',
    ],
  },
  {
    version: '1.4.2',
    changes: ['new', 'fix'],
    date: '16.12.2026',
    title: 'Koszt holderów, model Saylora, gra i lepsze okienka',
    items: [
      'Naprawione podpisywanie: aplikacja jest teraz naprawdę podpisana stałym kluczem (sprawdzane przy każdym buildzie), więc kolejne wersje instalują się na wierzch.',
      'On-chain: koszt nabycia krótko- i długoterminowych holderów (metoda Jamesa Checka) z wykresem i oceną struktury rynku. Alert, gdy cena spada pod koszt nowych kupujących albo się przegrzewa.',
      'Cele na 5, 10 i 20 lat: porównanie z modelem Bitcoin24 Michaela Saylora i ile dziś odstajemy od jego ścieżki.',
      'Raporty → Market Replay: gra „Decyzja w ciemno”. Losowy tydzień z historii, decydujesz, potem widzisz rok później i wynik modelu ryzyka.',
      'Okienka: strona pod spodem się nie przewija, okienko zamkniesz przeciągnięciem w dół.',
      'Opis ryzyka pokazuje aktualny model. Wykres na Starcie nie oddala się w pustkę.',
      'Powiadomienie o aktualizacji: gdy w repozytorium pojawi się nowa wersja, na Starcie wyskoczy pasek z przyciskiem „Pobierz aktualizację”. Instalujesz na wierzch, dane zostają. Ręcznie: Menu → Pomoc → Sprawdź.',
      'Menu → Pomoc: wszystkie aktualizacje z opisem, co doszło i co poprawiono, numer wersji i najczęstsze pytania.',
    ],
  },
  {
    version: '1.3.1',
    changes: ['new'],
    date: '16.12.2026',
    title: 'Profil inwestora, cele, świece na Starcie, wyciąg dla AI i strategia',
    items: [
      'Wykres na Starcie: przycisk Linia / Świece (zapamiętany). Przy 5L i Max świece są tygodniowe. Dla SPX, NASDAQ, ropy i dominacji zostaje linia, bo źródło podaje tylko zamknięcia.',
      'Moje cele (Więcej → Kula Śnieżna): samochód, dom, spłata kredytu i inne. Kwota, termin, część portfela, pasek postępu z kamieniami milowymi, ile odkładać miesięcznie, podpowiedzi i seria miesięcy z zakupem.',
      'Quiz przy pierwszym uruchomieniu: horyzont, wiek, stabilność dochodu, poduszka, osoby na utrzymaniu, praca, reakcja na spadek, doświadczenie, cel i kwota miesięczna. Wynik ustawia startową strategię (wygładzanie ryzyka, sprzedaż w %, kwota DCA). Zmienisz go w Więcej → Strategia → Profil.',
      'Ustawienia → Wyciąg danych: jeden plik z Twoimi aktywami, transakcjami (z ryzykiem i ceną BTC w dniu zakupu), planem DCA, celem i notatkami. Gotowy do wklejenia do AI.',
      'Pełna kopia i przywracanie schowane niżej w Ustawieniach, bo aktualizacje zachowują dane same.',
      'Więcej → Strategia: opisz swój plan, udostępnij go koledze jako kod w wiadomości albo plik i wczytaj cudzą strategię. Bez Twoich kwot i portfela. Można cofnąć.',
    ],
  },
  {
    version: '1.2.1',
    changes: ['new', 'fix'],
    date: '16.12.2026',
    title: 'Ryzyko jak u Cowena i aktualizacje bez odinstalowania',
    items: [
      'Nowa wersja instaluje się na starą: stały podpis aplikacji i rosnący numer wersji. Dane zostają na telefonie.',
      'Ekran „Co nowego” z numerem wersji i okienko po każdej aktualizacji.',
      'Model ryzyka w stylu Benjamina Cowena (cena do średniej 374 dni × czas, historia od 2010 r.), wybór modelu i wygładzanie.',
      'Wykres ryzyka: cena BTC kolorowana ryzykiem od niebieskiego do czerwonego, linia ryzyka i ceny dla poziomów 0,1–0,9.',
      'Pasek alertów na Starcie: ryzyko, skrajny strach lub chciwość, dźwignia, kapitulacja górników, reguła Sahm.',
      'On-chain: Hash Ribbons (mempool.space) oraz podaż stablecoinów i SSR (DefiLlama).',
      'Raport miesięczny do udostępnienia.',
      'Zainteresowanie Bitcoinem z Wikipedii od 2015 r. na tle ceny.',
      'Chart Lab: nakładka poprzednich cykli (od dna albo od halvingu).',
      'Start: przycisk LOG (zapamiętany), nowa lista aktywów (BTC.D, ETH.D, USDT.D, TOTAL, TOTAL3, SPX, Nasdaq, Brent i inne), zawsze BTC/USD na starcie.',
    ],
  },
  {
    version: '1.1.0',
    changes: ['new'],
    date: '15.12.2026 (wieczór)',
    title: 'Plan z repozytorium i burza mózgów',
    items: [
      'Powiadomienia: makro przed publikacją, dzień DCA, zmiana strefy ryzyka, przegrzana dźwignia, cena przy Twojej linii z Chart Lab.',
      'Rejestr: Dynamic DCA na dziś, import CSV z Binance, Twoja średnia względem ceny realizowanej.',
      'BRIEF z tagami, archiwum i dziennikiem tez; Scenariusze z prawdopodobieństwami.',
      'Tryb prywatny (oko na górnym pasku).',
      'Macro: zegar koniunktury USA, kolejność dołków złoto → akcje → BTC, cykle cywilizacyjne.',
      'Memo dnia w Terminalu, mapa cieplna ryzyka, quizy w Akademii, cele na 5/10/20 lat, Centrum stanu danych.',
    ],
  },
  {
    version: '1.0.0',
    changes: ['new'],
    date: '15.12.2026 (popołudnie)',
    title: 'Kompas, widgety i Chart Lab',
    items: [
      'Kompas wg metody Cowena i Akademia (5 poziomów, 16 lekcji).',
      'Widgety Androida: BTC Puls, Kompas cyklu, DCA dziś, Radar makro.',
      'Gęstość Startu: Calm, Standard, Dense.',
      'Chart Lab jak TradingView: interwały, wskaźniki z ustawieniami, rysunki, wykresy syntetyczne, wskaźniki Saz z Pine Script.',
      'Dane na żywo: Binance, FRED, on-chain i ETF (BGeometrics), CoinMetrics; kopia zapasowa JSON.',
    ],
  },
];
