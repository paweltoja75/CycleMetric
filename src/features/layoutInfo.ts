/**
 * Opis każdego modułu z mapy układu (features/layout.ts): nazwa i co pokazuje.
 * Z tego (razem z LAYOUT) powstaje docs/cowen/mapa-aplikacji.json, którą czyta analiza odcinków,
 * żeby każda sugestia od razu wiedziała, do której istniejącej karty dołożyć nowe dane.
 */
import { CHANGELOG } from '../data/changelog';
import { LAYOUT, LIMITS, type Block } from './layout';

export const INFO: Record<string, [nazwa: string, coPokazuje: string]> = {
  compass: ['Przypływ i łódka', 'Werdykt: ryzyko płynności (przypływ: dolar, płynność globalna Fed+EBC+BoJ, HY, 10Y nominalna i realna, S&P a 200W) i ryzyko łączne BTC (łódka: cena 50%, on-chain 30%, nastroje 20% = F&G, uwaga tłumu, dźwignia). Ślad przypływ × łódka z 18 miesięcy i strzałki zmian składników w 30 dni; flaga dolara DXY przy oporze 106–107.'],
  memo: ['Memo dnia', 'Krótkie podsumowanie dnia: cena, łódka, przypływ (z największą zmianą w 30 dni), cykl (z najtrafniejszym spełnionym sygnałem dna/szczytu), „przypomina” (najbliższy okres z historii), obligacje (reżim krzywej, recesja NY Fed, faza zegara koniunktury, stablecoiny wobec bonu 3M), nastroje, polityka Fed (licznik jastrząb–gołąb), makro 7 dni. BTC w złocie wobec dołka z 2 lat.'],
  wycena: ['Szczegóły wyceny', 'Wycena cyklu, dystans do średnich, tempo DCA, zegar cyklu, spadek od ATH.'],
  poziomy: ['Poziomy do obserwacji', 'Ceny-klucze: cena realizowana, kwantyle, golden pocket, wsparcia; pasmo wartości sieci z prawa Metcalfe’a (aktywne adresy, CoinMetrics). Próg 50% zniesienia (połowa drogi szczyt → dołek) i skrót do zmian protokołu Bitcoina.'],
  kalkulator: ['Szybki kalkulator', 'Ile BTC za daną kwotę i cenę wejścia; horyzont Saylora: pieniądz, kredyt czy kapitał. Bon USA czy stablecoin: odsetki po roku i jakie ryzyko pokrywa premia.'],
  watch: ['Obserwacja dna i szczytu', 'Lista warunków dna i szczytu (procedura Cowena, Mean Reversion Index w skrajnym decylu, True Market Mean, apatia i euforia tłumu, kapitulacje, dni pod ceną realizowaną na tle 2015/2018/2022, cena przy CVDD Willy’ego Woo, CBBI) z potwierdzeniem; pod listą zwinięte „Kapitulacje i dryf”; krzyż śmierci SMA50/200 w oknie dna z bess i tabela „Krzyż śmierci a dno”; premia do 200W SMA poniżej 5% (strefa okazji) i 3× 200W SMA (strefa euforii); przy każdym warunku trafność w historii i zwinięty „Ranking trafności sygnałów” (jak często trafiał od 2012 r. i czy jest spełniony teraz).'],
  academy: ['Akademia', 'Poziom 0 dla początkujących (Bitcoin od zera, drabina, lista kontrolna bezpiecznego przechowywania) i 5 poziomów metody Cowena z quizami, w tym pieniądz i stock-to-flow.'],
  know: ['Wnioski z ITC 2026', 'Notatki z wystąpień ITC 2026 (Check, Yusko, McGlone, Pizzino, Wolff, Turner, Hipper, Cowen) z przyciskiem do miejsca w aplikacji, Cardone (nieruchomości + BTC), panel Karsan/Yusko/Cowen (przekonanie i elastyczność, trzy koszyki), Saylor (pieniądz, kredyt, kapitał); Saylor × Cowen: model fortecy, cyfrowy kredyt STRC, próg 2,4% i 3× 200W SMA.'],
  chartlab: ['Chart Lab', 'Wykres świecowy z interwałami, wskaźnikami, rysunkami, nakładką cykli, replayem i paskiem zdarzeń (⚡ wiadomości, dane makro z odczytem); warstwa SMA 150 (reżim Nasdaq i BTC), mnożnik 200W SMA z liniami 1,05 i 3.'],
  markers: ['Markery na wykresie', 'Zdarzenia (halving, szczyty, własne) jako pionowe linie w Chart Lab.'],
  risknow: ['Wskaźnik ryzyka', 'Aktualne ryzyko 0–1 z modelu aplikacji i zmiana w 7 dni.'],
  riskchart: ['Wykres ryzyka', 'Cena kolorowana ryzykiem i linia ryzyka; wybór modelu i wygładzania; seria Mean Reversion Index (9 kotwic ceny, decyle Q10/Q90). Reżim ryzyka niski/średni/wysoki (ryzyko ceny, luka do realizowanej, kompresja zmienności 30/90) i co BTC robił po każdym reżimie.'],
  sumhist: ['Ryzyko łączne w czasie', 'Historia ryzyka łącznego (cena 50%, on-chain 30%, nastroje 20%: F&G i uwaga tłumu).'],
  riskhist: ['Historia ryzyka i średnie', 'Ryzyko teraz/6 mies./rok/4 lata, cena a średnie 20W/21W/50W/200W/Mayer; premia do 200W SMA i jej percentyl w historii (Saylor: ile historii było wyżej); mnożnik 200W SMA (Froth Index: strefa okazji < 5%, euforii od 3×, szczyty mnożnika w cyklach), linie 200W SMA i 3× 200W SMA na wykresie.'],
  quantfan: ['Wachlarz kwantylowy', 'Pasma kwantylowe ceny względem trendu.'],
  riskbands: ['Czas w pasmach ryzyka', 'Ile dni BTC spędzał w każdym paśmie ryzyka i ceny dla poziomów.'],
  heatmap: ['Mapa cieplna', 'Mapa cieplna ryzyka i zwrotów miesięcznych. Zwinięte „Czy latem jest spokojniej”: wahania i obrót VI–VIII na tle reszty roku.'],
  riskdca: ['DCA ważone ryzykiem', 'Symulacja zakupów ważonych ryzykiem na tle zwykłego DCA; małe kwoty na start („Kawa: 5 USD dziennie”, student) przez jeden cykl; przepływ gotówki (Cardone): bufor bez sprzedaży BTC i DCA z dochodu pasywnego. Te same wpłaty inaczej: filtr SMA 100 i STH, czekanie na wybicie 50%, S&P 500 z dywidendami, złoto.'],
  fng: ['Strach i chciwość w czasie', 'Historia Fear & Greed na tle ceny, strefa ≤ 10 (okno okazji) i co BTC robił 180 dni po niej; dni F&G poniżej 10 w kolejnych bessach (2018, 2022, teraz). Epizody F&G ≤ 5 z wynikiem BTC po 90 i 180 dniach; linia „ETF 14 dni” (udział napływów).'],
  interest: ['Zainteresowanie publiczne', 'Odsłony Wikipedii „Bitcoin” od 2015; przełącznik „Ryzyko społeczne” (0–1, apatia < 0,10) z Wikipedii i obrotu Binance; szczyt apatyczny czy mania: ryzyko społeczne w miesiącu szczytu każdego cyklu. Uwaga: AI do Bitcoina (Wikipedia). Cena BTC na wykresie ryzyka społecznego pokolorowana poziomem uwagi.'],
  capit: ['Kapitulacje i dryf (w Obserwacji dna)', 'Spadkowe świece z wolumenem ≥ 2σ i co cena robiła po nich (dryf do dołka). Okno dna 14–21 dni po tygodniu z wolumenem 3× średniej i obrót ze wszystkich giełd. Tygodnie z dużym wolumenem i długim dolnym knotem oraz co BTC robił po nich.'],
  street: ['Nastrój ulicy', 'Wskaźniki zainteresowania detalu (aplikacje, wyszukiwania) zebrane w jedną skalę. Kapitulacja z apatii (uwaga, obrót, F&G bez paniki), słowa paniki w prasie (GDELT, zamiast Google Trends), miejsce Coinbase w App Store.'],
  leverage: ['Dźwignia i ryzyko likwidacji', 'Finansowanie, otwarte pozycje, long/short i napięcie dźwigni (Binance; zapas: Deribit). Zwinięte „Spot czy dźwignia”: udział kontraktów w obrocie, CVD monet i kontraktów, zlecenia w arkuszu do ±2%, finansowanie na Binance a na Hyperliquid. Zapas kont long/short: OKX.'],
  dvol: ['Zmienność opcji (DVOL)', 'DVOL z Deribit na tle zmienności zrealizowanej.'],
  expiries: ['Wygasania opcji', 'Najbliższe wygasania z put/call i max pain.'],
  onchainrisk: ['Ryzyko on-chain', 'Pięć wskaźników on-chain przeliczonych na 0–1 i średnia.'],
  onchain: ['MVRV Z-Score i cena', 'MVRV Z, NUPL, cena realizowana, Puell na tle ceny; indeks kapitulacji (realizowana/cena) i stabilizacja zamknięć względem ceny realizowanej. Przełącznik: luka do ceny realizowanej w % i dni pod nią w miesiącu, tabela bess od 2011. Tryby „Terminal i Balanced” (górna i dolna granica cyklu), „Stare monety i straty” (Coin Days Destroyed, realizowana strata) i „Duże portfele” (BTC w portfelach 100–1000, 1–10 tys. i ponad 10 tys. BTC).'],
  costbasis: ['Koszt nabycia holderów', 'Koszt STH/LTH, cena realizowana i True Market Mean (James Check) oraz cena względem nich. Przełącznik „Strategia trendu”: BTC nad STH albo SMA 100, gotówka pod, na tle kup i trzymaj (prowizja, podatek). Strefa wyjścia na zero: ±5% od kosztu STH, ceny realizowanej i TMM.'],
  hashribbons: ['Hash Ribbons', 'Kapitulacja i odbicie górników z hashrate; zmienność hashrate 30 dni i jej percentyl. Protokół i ryzyko kwantowe: status soft forków (BIP 54, 110, 119, 347, 348, 360, 361) i ostatnie wydanie Bitcoin Core. Udział podaży BTC z ujawnionym kluczem publicznym (Glassnode). Próg opłacalności koparek w J/TH przy cenie prądu w USA. Indeks i faza ryzyka kwantowego, monety nieruszane ponad 10 lat. Przełącznik „Trudność”: korekty trudności wydobycia, zmiana roczna i spadki o 5% i więcej.'],
  stables: ['Podaż stablecoinów', 'Podaż stablecoinów, SSR i dominacja stablecoinów względem BTC (przybliżenie USDT.D) z poziomem unieważnienia.'],
  etf: ['Przepływy ETF', 'Dzienne i skumulowane przepływy ETF spot BTC; przełącznik dziennie/tygodniowo, ostatnie 4 tygodnie, skarbiec Strategy i wszystkich spółek (CoinGecko) na tle ETF. Tryb miesięczny, rekordowy odpływ i napływ miesiąca w USD, nastrój ETF 14 dni. Przepływ netto 30 dni i baza kontraktów CME (rocznie, na tle bonu 3M). Dług i akcje uprzywilejowane Strategy do wartości jej BTC, na ile miesięcy starczy gotówki. BTC w rękach rządów (CoinGecko). Średnie przepływy według miesięcy, sumy lat, okno Świąt ze stablecoinami, próg dużego odpływu (najgorsze 5% historii). Tryb „Kto gra na CME”: zarządzający aktywami i fundusze lewarowane według CFTC.'],
  altseason: ['Sezon altów', 'Indeks sezonu altcoinów i wieloletnie wsparcia ETH (dołki z 2 i 4 lat, 200W SMA); ETH na tle BTC: faza cyklu ETH, zmienność 30 dni, ETH/BTC względem 200W SMA pary, dołek 4 lat i szczyt pary. Przełącznik „Szerokość rynku”: linia zwyżek i zniżek ok. 50 altów i jej rozjazd z BTC.'],
  altrisk: ['Ryzyko altcoinów', 'Ryzyko 0–1 dla 50 altcoinów.'],
  liquidity: ['Płynność netto Fed', 'Bilans Fed − TGA − RRP, płynność globalna (Fed + EBC + BoJ, metoda Howella), udział Fed w długu USA (SOMA), składowe (M2, juan i jen, DXY, rentowności) i płynność a cena BTC; M2 a BTC w tempie rocznym (4 i 10 lat), dolar r/r na wykresie i w składowych; przełącznik „Analogia QT”: BTC i płynność netto od startu QT 2017–2019 i 2022–2025. Nakładki: ryzyko płynności 0–1 miesiąc po miesiącu i stablecoiny; rezerwy walutowe Chin jako wiersz. Nakładki: reverse repo, bon 1M minus dolna stopa Fed (niedobór zabezpieczenia), aktywa brokerów i dealerów r/r.'],
  rates: ['Stopy i spready', 'Fed, 2Y, 10Y, realna 10Y (TIPS), premia terminowa, inflacja oczekiwana, różnica 2Y−Fed, Fed i EBC względem stopy neutralnej, obligacje a zwrot BTC i złota, czego rynek oczekuje od Fed (bony 3M–2Y), spready HY i CCC; szczyt 2Y → pierwsza obniżka (historia 2000–2024 i okno cięcia), seria 2Y−Fed, percentyl cyklu kredytowego HY i CCC; indeks dolara DXY przy oporze 106–107, koszt alternatywy (BTC 12 mies. i 4 lata a bon 1Y), reżim dezinflacji (podażowa czy popytowa), odnośniki do Liquidity Risk Score i cyklu Fed. Kontrakty SOFR kwartał po kwartale: kształt krzywej, szczyt, dołek, odwrócone kwartały. Bon 3M a oprocentowanie USDC i USDT (Aave) w wierszu i na wykresie. Presja długu AI na 10Y: indeks 0–100, CapEx i nowy dług Big Tech, prognoza podaży obligacji. Realna stopa Fed (po bazowej PCE) wobec realnej neutralnej.'],
  curve: ['Krzywa rentowności USA', 'Cała krzywa 1M–30Y dziś na tle roku i 3 lat temu (suwak czasu), reżim krzywej (bull/bear steepener/flattener), licznik odwrócenia 10Y–3M, krzywe Niemiec i Wielkiej Brytanii, prawdopodobieństwo recesji z modelu NY Fed; krzywa Korei Płd., spread 5Y–2Y (2s5s) w wierszu i na wykresie. Sygnał: spłaszczenie krzywej przez wzrost 2Y + jednoczesna wyprzedaż złota i BTC.'],
  stress: ['Stres finansowy i recesja', 'Indeksy stresu, spready, Sahm, krzywa, kredyt, nastroje, odsetki od długu USA / podatki i / wydatki obronne, wzrost długu, wskaźnik Buffetta, Fed ponad neutralną, niepewność handlowa (cła); kruchość późnego cyklu (CPI, bazowa, energia, zasiłki, bezrobocie; „pułapka Fed”), zasiłki ponad dołkiem roku, inflacja energii. Mapa cieplna 12 miesięcy i lepkość rynku pieniężnego (SOFR, IORB, repo, krótki dług banków). Rezerwy banków USA do PKB (progi 10% i 8%) i presja refinansowania długu firm (dług krótkoterminowy, pokrycie odsetek, kredyty po terminie). Nieruchomości Chin na tle Japonii po 1991 r. (realne ceny, kredyt do PKB) i wydajność inwestycji Chin, Indii i Brazylii. Niepewność polityki Fed i napięcie geopolityczne (EPU). Banki zaostrzają kredyt: w ilu sektorach (firmy, karty, auta). Kredyt prywatny i banki: FLBL do bonów, BIZD i BKX do S&P 500 w odchyleniach σ.'],
  calendar: ['Kalendarz makro', 'Najbliższe publikacje (FOMC, CPI i bazowa, PCE, PPI, NFP, bezrobocie, płace, zasiłki, JOLTS, ECI, PKB, sprzedaż detaliczna) z prognozą rynku, ostatnie odczyty z oceną jastrzębie/gołębie i znaczenie dla BTC. Skrót i licznik polityki Fed „Jastrząb czy gołąb” (0–100) są na Starcie (src/features/start/policyView.ts). Te same terminy widać jako kółka z liczbą na wykresach Startu i Chart Lab. Przełącznik „Regulacje krypto”: odliczanie do GENIUS Act, AMLR i terminów FCA (w Memo dnia, gdy bliżej niż 30 dni). Terminy zaliczek podatkowych w USA i jak BTC zachowywał się wokół nich.'],
  business: ['Zegar koniunktury USA', 'Reguła Sahm, wnioski o zasiłek, produkcja przemysłowa, krzywa 10Y–2Y, presja cen PPI a PCE, rozpoczęte budowy, ceny domów po inflacji, faza 18-letniego cyklu nieruchomości (7 faz), faza koniunktury i co w niej historycznie działało; inwestycje w sprzęt IT / PKB (CapEx AI, BEA). Macierz czterech reżimów z potwierdzeniami (PPI, 10Y, spread HY, bilans Fed). Budowa centrów danych w USA (Census), raty w dochodzie rodzin, realny dochód, wydatki Amerykanów według roku kadencji.'],
  correlation: ['Powiązania i korelacje', 'Sieć powiązań (domyślna): szuka zależności każdy z każdym między BTC, giełdą, złotem, ropą, miedzią, dolarem, płynnością, M2, licznikiem jastrząb–gołąb, rentownościami, VIX, spreadem kredytowym, NFCI, zasiłkami, bezrobociem, ankietami przemysłu (zamiennik ISM), CPI, stablecoinami, ETF, BTC na giełdach i uwagą tłumu, z opóźnieniem do 26 tygodni i oceną pewności; mówi, czy związek trzyma się, słabnie albo zasnął i od kiedy, hierarchia naczyń, możliwa przyczyna, siła w kryzysie i w pompowaniu. Synteza: co dziś pomaga i ciąży BTC. Narracja kontra twarde dane (euforia albo strach z pokryciem lub bez) i co BTC robił potem. Nową serię dodaje się w src/math/linkNodes.ts. Dalsze tryby: korelacja BTC z Nasdaq, S&P, złotem, DXY i jej zmiana w czasie. Przełącznik: najlepsze i najgorsze dni (BTC, S&P 500, złoto) oraz powrót do szczytu (BTC, Nasdaq, Apple, Microsoft, IBM) i overbalance. Lewa oś wykresu korelacji do wyboru: asymetria NDX, VIX albo banki do S&P 500.'],
  gold: ['Siła względem złota i akcji', 'BTC, Nasdaq i S&P 500 w uncjach złota; przełączniki „W akcjach” (BTC/S&P 500, BTC/Nasdaq, BTC/Dow Jones, złoto/S&P 500) i „Po inflacji” (ceny realne wg CPI, siła nabywcza dolara od 1913); zmienność złota do akcji; zwrot i Sharpe: BTC, złoto, S&P 500, Nasdaq, REIT (VNQ), chipy (SOXX); zmienność 30 dni BTC, MSTR, SPY i GLD (transformator zmienności Saylora). Od szczytu złota: zwrot BTC, S&P 500 z dywidendami, gotówki i złota.'],
  commodities: ['Surowce i energia', 'Ropa, diesel, gaz, metale i złoto z ryzykiem 0–1; destrukcja popytu (miedź + ropa vs inflacja oczekiwana), kaskada BTC → miedź → ropa → akcje; proporcje cyklu; miedź/złoto jako „uczciwa” rentowność 10Y (Gundlach). Napięcie surowcowo-handlowe 0–100 (metale + niepewność handlowa). Złoto: cena a model z dolara i realnych stóp. Proporcja BTC / energetyka (XLE) z pasami ±1σ i ±2σ.'],
  bottomorder: ['Kolejność dołków', 'Kolejność dołków: złoto → akcje → BTC; S&P 500 a 50-dniowa SMA (kapitulacja akcji) i uproszczona teoria Dowa; BTC w uncjach złota (rejon 10 oz dna 2022), półprzewodniki SOXX: obsunięcie, siła do S&P 500, krzyż śmierci; SMA 150 dni: Nasdaq-100 i BTC (reżim risk-on/off). Caterpillar jako barometr budowy. S&P 500 a 200-tygodniowa SMA.'],
  where: ['Gdzie jesteśmy', 'Zegary cykli na żywych danych: halving, szczyt, okno dna, Fed, sezonowość, kruchość późnego cyklu. Reżim cyklu z prawdopodobieństwem wzrostu po 90 dniach i roku. Świeży tydzień kapitulacji i faza ryzyka kwantowego. Stracone lata BTC (od kiedy cena po inflacji stoi w miejscu) i dni pod ceną realizowaną na tle poprzednich bess.'],
  analog: ['Dziś przypomina…', 'Najbardziej podobne okresy z historii BTC: wykres ostatniego pół roku nałożony na tamten okres, z datami pod palcem i tym, co działo się dalej.'],
  cycleclock: ['Zegar cyklu', 'Pozycja w cyklu 4-letnim na tarczy.'],
  cycles: ['Porównywarka cykli BTC', 'Nałożone cykle BTC od dołka, szczytu, cyklu Fed albo rok do roku (BTC, S&P 500, Nasdaq) z wyborem lat cyklu prezydenckiego: midterm, przedwyborcze, wyborcze, po wyborach; zwrot 4-letni (kroczący CAGR) BTC, Nasdaq, S&P 500, złota i M2 na tle progu 2,4%; średnia zamkniętych cykli z pasem ±1σ, zwrot szczyt → szczyt i dno → dno (średnia 3 ostatnich), dolar DXY w trybie Rok do roku, próg 10,5% w zwrocie 4-letnim. Rok przedwyborczy: zaznaczone okno lokalnego szczytu czerwiec–lipiec. Od cyklu Fed: też BTC 90 dni po każdej podwyżce, z filtrami (midterm, wrzesień, duża niepewność) i zmianą krzywej. Zwrot 4-letni: „Utracona dekada”, S&P 500 po 1968 r. i BTC po szczycie, po inflacji.'],
  drawdown: ['Obsunięcie od szczytu', 'Spadek od szczytu każdego cyklu w dniach od szczytu.'],
  loukas: ['Rytm Loukasa', 'Cykle dzienny, tygodniowy i 4-letni z oknami dołków.'],
  midterm: ['Zakupy pod koniec roku midterm', 'Wyniki zakupów w Q4 lat midterm, macierz zwrotów 1–4 lat. Tryb „Święta”: ścieżka ceny -60/+180 dni wokół 25 grudnia dla BTC, dużych altcoinów i indeksu „Alty razem” (mediana 10 monet), oraz ile razy dno bessy było już przed 25 grudnia. Tryb „Podatki w grudniu”: ilu tegorocznych kupujących jest na stracie 1 XII a zwrot w grudniu i styczniu. Baza CME wokół Świąt.'],
  midtermmonths: ['Miesiące w latach midterm', 'Tabela zwrotów miesięcznych BTC w latach midterm; faza cyklu wyborczego i analogie S&P 500 z 1962, 1974, 1982.'],
  season: ['Kontekst sezonowy', 'Lato, Q4, szczyt apatyczny, rok midterm: wzorce jako tło.'],
  waves: ['Fale cykli', 'Cykle w grupach (Bitcoin, polityczne, koniunkturalne z cyklem płynności Howella i 18-letnim cyklem nieruchomości, długie i światowe z hegemonią i walutą rezerwową, Benner A/B/C), średnia tylko w grupie, faza i opis każdego cyklu.'],
  mapa: ['Mapa cykli', 'Katalog cykli (Kitchin, Juglar, Kondratiew, Benner…) z filtrami i zgodnością długich cykli.'],
  brief: ['BRIEF', 'Tezy ekspertów z filmów i artykułów (temperatura opinii z 30 dni, śledzenie i skuteczność) oraz własny dziennik tez i migawek z oceną po czasie. Przy tezie pole „Kiedy zmienię zdanie”.'],
  monthly: ['Raport miesięczny', 'Podsumowanie miesiąca do udostępnienia.'],
  scenarios: ['Scenariusze', 'Szanse scenariuszy według Cowena: procent z jego odcinków (nowsze ważą więcej), prognozy z datą sprawdzane z ceną, jego trafność i powtarzalne wzorce. Do tego scenariusze ekspertów z warunkami liczonymi na danych aplikacji (bliskość spełnienia, zbliża się / oddala, kierunek rynku) oraz Twoje scenariusze z prawdopodobieństwami.'],
  bot: ['Bot CycleMetric (podgląd)', 'Tylko do oglądania: wykres BTC z kropkami decyzji bota (kupno, dopłata, sprzedaż z zyskiem lub stratą, czekanie), wartość i wpłaty, turniej strategii, historia od 2019, kontrole zasad. Bot żyje w osobnym repo, korzysta z danych aplikacji i niczego w niej nie zmienia ani nie sugeruje. Tu nie trafiają sugestie z odcinków. Prosty filtr trendu liczony w aplikacji jako punkt odniesienia.'],
  replaygame: ['Decyzja w ciemno', 'Gra: decyzja na ukrytym fragmencie historii.'],
  replay: ['Market Replay', 'Odtwarzanie historii rynku.'],
  kulabtn: ['Przycisk Kuli Śnieżnej', 'Sam przycisk do ekranu Kula Śnieżna, bez kwot. Znika po wyłączeniu karty w Ustawieniach.'],
  snow: ['Kula Śnieżna', 'Wartość portfela i wynik, wykres wartości w czasie, cel nominalny i czas do celu. Ekran za PIN-em, jedyne miejsce z prywatnymi kwotami; w trybie prywatnym „•••”.'],
  mydca: ['DCA dziś', 'Kwota zakupu albo sprzedaży według pasma ryzyka, wpis sugestii do rejestru, zakupy BTC w tym i poprzednim miesiącu, ustawienia kwot Dynamic DCA.'],
  ledger: ['Rejestr zakupów', 'Wpisy zakupów, średnia cena, wynik, CSV, import z Binance.'],
  lifegoals: ['Moje cele', 'Cele życiowe (auto, dom, kredyt) z postępem; trzy koszyki Yusko (płynność, stay-rich, get-rich).'],
  goals: ['Cele 5/10/20 lat', 'Symulacja celów długoterminowych.'],
  strategy: ['Strategia', 'Opis strategii, profil inwestora, udostępnianie kodem.'],
  notify: ['Powiadomienia', 'Alerty: makro, dzień DCA, strefa ryzyka, dźwignia, linie Chart Lab.'],
  workspace: ['Pulpit (Workspace)', 'Które karty widać na Starcie.'],
  datacard: ['Centrum danych', 'Status każdego źródła danych i klucze.'],
  changelog: ['Co nowego', 'Lista zmian w wersjach.'],
  helpcard: ['Pomoc', 'Pomoc, lista zmian i wersja aplikacji.'],
};


export interface MapCard { id: string; nazwa: string; co_pokazuje: string }
export interface MapEntry { sciezka: string; przelacznik?: string; karty: MapCard[] }

const card = (id: string): MapCard => ({ id, nazwa: INFO[id]?.[0] ?? id, co_pokazuje: INFO[id]?.[1] ?? '' });

/** Mapa aplikacji dla analizy odcinków: gdzie co leży i do czego dołożyć nowe dane. */
/** Ostatnie wydania aplikacji: automaty sugestii czytają je, żeby nie proponować tego, co już jest. */
export interface BuiltEntry { wersja: string; data: string; tytul: string; punkty: string[] }

export function buildAppMap(): { zasady: string[]; sekcje: MapEntry[]; ostatnio_dodane: BuiltEntry[] } {
  const sekcje: MapEntry[] = [];
  for (const t of LAYOUT) for (const s of t.subs) {
    const base = [t.page === 'analiza' ? 'Analiza' : '', t.label, t.subs.length > 1 ? s.label : ''].filter(Boolean).join(' → ');
    const loose = s.blocks.filter((b): b is string => typeof b === 'string');
    if (loose.length) sekcje.push({ sciezka: base, karty: loose.map(card) });
    for (const b of s.blocks as Block[]) {
      if (typeof b === 'string') continue;
      sekcje.push({ sciezka: `${base} → ${b.title}`, przelacznik: b.sw, karty: b.items.flatMap((i) => [i[1]].flat().map(card)) });
    }
  }
  return {
    zasady: [
      'Nowa rzecz nie dostaje nowej strony. Najpierw: seria lub przełącznik na istniejącym wykresie, wiersz istniejącej karty, pozycja istniejącego przełącznika.',
      'Jeśli dane są podobne do istniejących, połącz je (średnia, składnik syntezy, wspólny wykres) zamiast duplikować.',
      `Limity: ${LIMITS.tabs} zakładek Analizy, ${LIMITS.subs} podzakładki na zakładkę, ${LIMITS.blocks} bloki na ekran, ${LIMITS.items} pozycji w przełączniku.`,
      'Start → Pulpit → Agregat rynku: jedna biała linia rynku światowego bez krypto, z sześciu filarów (dodruk i ilość pieniądza, Fed i dolar, giełda i wycena, stres finansowy, gospodarka, inflacja) na osi kryzys (0, czerwień) – dodruk i pompowanie (1, zieleń). BTC tylko do porównania. Nowy wskaźnik makro dołóż jako składnik filaru w src/math/worldPulse.ts.',
      'Przy każdej zmianie sprawdź, czy coś przenieść, scalić albo schować w przełącznik. Źródło prawdy: src/features/layout.ts.',
      'Nie proponuj tego, co już jest: sprawdź opisy kart i „ostatnio_dodane”. Rozbudowę istniejącej karty oznacz statusem „rozszerza” i opisz tylko to, co dochodzi.',
    ],
    sekcje,
    ostatnio_dodane: CHANGELOG.slice(0, 8).map((r) => ({ wersja: r.version, data: r.date, tytul: r.title, punkty: r.items })),
  };
}
