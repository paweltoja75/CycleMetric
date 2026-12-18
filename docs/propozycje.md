# Co dalej: propozycje (inwestor długoterminowy, horyzont 20 lat)

Źródła: Blueprint 2.0, Rozszerzony backlog, UI kit, Master Specification, Checklista, Wytyczne redesignu, Kompletny Blueprint wizualno-techniczny, transkrypcje ITC 2026 i stare repozytoria (v1, v2, DRAFT).

## Zasada: integruj, nie dokładaj (17.12.2026)

Saz: aplikacja ma już dość sekcji. Każda sugestia z odcinków i każdy nowy wskaźnik trafia do istniejącej grupy
(seria na wykresie, składnik karty, pozycja przełącznika), a podobne dane łączymy (średnia, synteza) zamiast dublować.
Przy każdym wdrożeniu robimy przegląd układu: co przenieść, scalić albo schować. Szczegóły i kolejność kroków: `CLAUDE.md`.
Mapa miejsc: `src/features/layout.ts`, opis kart dla analizy odcinków: `docs/cowen/mapa-aplikacji.json` (`npm run mapa`).

Porządki 17.12.2026: Terminal wszedł do Kompasu (Teraz: werdykt, Memo, Szczegóły: wycena/poziomy/kalkulator),
Risk & Sentiment ma 4 podzakładki zamiast 6 (ETF przy on-chain, opcje przy dźwigni), Macro ma 3 zamiast 7,
cykle mają własną zakładkę Cykle (z obsunięciem i midterm z Kompasu), Raporty mają 2 zamiast 5
(Markery w Chart Lab, Wiedza z ITC w Akademii), w Więcej plan i ustawienia są w przełącznikach.

## Zrobione

- 17.12.2026: „Rano w 30 s” (karta na Starcie, czytanie na głos natywnym syntezatorem Androida, widget otwierający skrót), Replay świeca po świecy w Chart Lab (z ćwiczebną pozycją), opcje z Deribit (DVOL na tle zmienności zrealizowanej, wygasania z put/call i max pain), sezon altów i panel ryzyka 50 altcoinów (CoinGecko + Binance). Moduły: `src/math/morning.ts`, `src/math/barReplay.ts`, `src/core/deribit.ts`, `src/math/vol.ts`, `src/math/altseason.ts`, `src/core/altData.ts`.

- 16.12.2026: model ryzyka w stylu Cowena (ln ceny do SMA 374 dni × dni od genezy^0,395, normalizacja bez przemalowania, historia od 07.2010 z CoinDesk), wybór modelu i wygładzania, wykres ryzyka (cena kolorowana ryzykiem + linia), ceny dla poziomów ryzyka.
- 16.12.2026: lista aktywów Startu (BTC.D, ETH.D, USDT.D, TOTAL, TOTAL3, SPX, Nasdaq, Brent i pary krypto), zawsze BTC/USD na starcie, przycisk LOG (zapamiętany), nakładka poprzednich cykli w Chart Lab, zainteresowanie z Wikipedii od 2015, raport miesięczny, Hash Ribbons (mempool.space), podaż stablecoinów i SSR (DefiLlama), pasek alertów nad Startem.
- Grudzień 2026, druga runda: powiadomienia (makro, dzień DCA, zmiana strefy ryzyka, przegrzana dźwignia), Dynamic DCA w rejestrze, BRIEF z tagami, archiwum i dziennikiem tez, Scenariusze, tryb prywatności, cykle cywilizacyjne w Mapie cykli (z listą odrzuconych), Memo dnia, panele Ryzyko 0–1 i MVRV w Chart Lab, Centrum stanu danych, zegar koniunktury USA (Sahm, wnioski, krzywa), kolejność dołków złoto → akcje → BTC, mapa cieplna ryzyka i zwrotów, quizy w Akademii.
- Kompas (Analiza): przypływ i łódka, ryzyko płynności 0–1, ryzyko łączne (cena + MVRV Z + F&G), obserwacja dna i szczytu z potwierdzeniami, obsunięcie na tle cykli, miesiące lat midterm, Akademia (5 poziomów wg ewolucji metody Cowena). Start: skala strachu i chciwości 0–100 i 9 kafelków szybkiego podglądu. Widgety Androida (BTC Puls, Kompas cyklu, DCA dziś, Radar makro).
- Chart Lab: własne interwały (1 s – 12 M, wykresy zakresowe 1/10/100/1000) z odświeżaniem na żywo, przycisk „Znaczniki” (czyste świece), panel „Wskaźniki” z ustawieniami (SMA, EMA, Zero Lag, Bollinger, pasma Fibonacciego, kanał regresji log., tęcza, Pi Cycle Top, FVG, wsparcia/opory, profil wolumenu, RSI, MACD/Log MACD, MFI, oscylator log. BTC, Mayer, mnożnik 200W, Stoch RSI), ikony narzędzi.
- Wskaźnik Saz „BTC Asymmetric Tail Curvature (Cowen)” przeniesiony z Pine (model 1/2, Metcalfe, halvingi, Banana/Accumulation, wstęga trendu, sygnalizacja świetlna, prognoza 180/365 dni).
- CVDD Bands (AstralVision, MPL-2.0): domyślnie realized cap / 22 mln z darmowego CoinMetrics Community (od 2011), opcjonalnie gotowe CVDD z Bitbo (klucz użytkownika); ustawienia wskaźników: Argumenty, Styl, Widoczność.
- Wskaźnik Saz „Universal Cycle Overlay + Realized Price” (BMSB, SMA 50–450, RP/LRP/Extension z CoinMetrics Community).
- Wykresy syntetyczne (wzory z symboli Binance i FRED) oraz przybornik rysunków w 7 grupach (linie, kanały, Fibonacci, Gann, formacje, Elliott, cykle, pozycje, VWAP, profil wolumenu, pędzel, kształty, tekst), menu Oko i blokada wszystkich rysunków.
- Do zrobienia: kolejne wskaźniki Saz z Pine Script (po wklejeniu kodu), Order Blocks, struktura rynku (BOS/CHoCH), CBBI (przybliżenie).
- Eksport/import JSON z podglądem i kopią awaryjną, przycisk Wstecz Androida.
- On-chain bez klucza (MVRV Z, NUPL, cena realizowana, Puell) i automatyczne przepływy ETF (BGeometrics).
- Chart Lab: pary BTC/USD, BTC/złoto, złoto/BTC, złoto/USD, ETH/USD, ETH/BTC, SOL/BTC, LINK/BTC i pary własne z Binance; interwał 1M; linia pionowa; magnes OHLC; wstęga BMSB; rysunki zapisywane per para.
- Siła względem złota: BTC, Nasdaq i S&P 500 w uncjach złota (90 dni, rok, 2 lata).
- Stopy: Fed, 2Y, 10Y, różnica 2Y−Fed; stres kredytowy: spready HY i CCC.
- Ryzyko w czasie (teraz, 6 mies., rok, 4 lata), cena a średnie (20W, 21W EMA, 50W, 200W, Mayer), historia ryzyka na wykresie.
- Dźwignia z rynku terminowego (finansowanie, otwarte pozycje, long/short) z jawną formułą napięcia.
- Historia Fear & Greed na tle ceny.
- Indeks Syntezy liczony z prawdziwych danych cenowych (wcześniej z przykładowych ETF/likwidacji/Trends).
- Rejestr zakupów Kuli Śnieżnej: wpisy z datą i ceną, średnia cena, wynik zrealizowany i niezrealizowany, wykres wartości i kosztu, eksport CSV, przepisanie do aktywów (pomysł z repozytoriów v1/v2/DRAFT).
- Cykle czasowe w stylu Loukasa: dzienny, tygodniowy i 4-letni, okna dołków ±10%, translacja, cykle nieudane (szkic z DRAFT, teraz liczony z danych).
- Usunięte przykładowe liczby z ekranów (Google Trends, „sentyment rynku”, mapa likwidacji, stałe kursy par na Starcie).

Pomysły z 18.12.2026 (obligacje, syntezy, twórcy): `docs/pomysly-2026-12-18.md`.

## Najważniejsze (następne wydanie)
1. **Powiadomienia** (Capacitor Local Notifications): przed CPI/FOMC, zmiana strefy ryzyka, cena przy linii, dzień DCA.
2. **Rejestr DCA powiązany z Dynamic DCA**: przypomnienie o zakupie i podpowiedź kwoty z mnożnika.
3. **BRIEF**: tagi, filtr po parze, archiwum zamiast kasowania, migawka z BTC/złoto i ryzykiem.
4. **Tryb prywatny**: ukrycie kwot (gwiazdki) do zrzutów ekranu.
5. **Dolny panel wskaźnika w Chart Lab** (ryzyko 0–1, mnożnik 200W) zsynchronizowany z wykresem.

## Dane
6. Dominacja BTC w czasie i bez stablecoinów. Historia jest od 19.12.2026 (CoinMarketCap data-api, `src/core/globalHistory.ts`); wariant bez stablecoinów do zrobienia jako przełącznik.
7. Globalna płynność: bilanse EBC, BoJ, PBoC + kursy walut.
8. Górnicy: hashprice, udział opłat, rezerwy (źródło bez klucza do sprawdzenia).

## Analiza
9. Pasma regresji logarytmicznej z malejącymi zwrotami (fair value + odchylenia).
10. Analogi historyczne (1929, 2020, 2022) jako karty wiedzy z DRAFT.
11. Scenariusze „co jeśli” na 5/10/20 lat dla celu Kuli Śnieżnej.
12. Dziennik decyzji z oceną po roku.

## Jakość
13. Przeniesienie reszty `shell.js` do modułów TypeScript i testy ekranów (Playwright) w CI.
14. Centrum stanu danych: każde źródło z czasem, statusem i przyczyną opóźnienia.

## Dane do analizy własnych decyzji (notatka 16.12.2026)
Co realnie pomaga ocenić, czy jesteś lepszym inwestorem, i co już zbieramy:
- Każda transakcja: data, aktywo, ilość, cena, opłata (rejestr, import CSV z Binance). Do tego w wyciągu: ryzyko cyklu i cena BTC w dniu transakcji, zmiana do dziś.
- Średnie ryzyko w dniu zakupów ważone kwotą: najprostsza miara „kupuję tanio czy drogo”.
- Plan: kwota bazowa DCA, tryb sprzedaży, cel i wpłata miesięczna, profil inwestora (horyzont, poduszka, nastawienie).
- Notatki i migawki z dnia decyzji: dlaczego kupiłem lub sprzedałem (najcenniejsze dla AI, bo pokazuje emocje i powody).
- Kontekst rynku dziś: ryzyko, F&G, MVRV Z, NUPL, cena realizowana, Puell.
Do rozważenia później: zgodność z planem (czy zakupy szły według sugestii DCA), maksymalne obsunięcie portfela, porównanie z „DCA co tydzień bez myślenia” jako punkt odniesienia.
Udostępnianie: strategia (zasady + opis) jest osobno od danych o portfelu. Kod CMSTRAT1 w wiadomości albo plik.

## Moduły w stylu Into the Cryptoverse (17.12.2026)

Mapa wszystkich modułów ITC i ocena darmowych źródeł: Claude Doc https://claude.ai/artifact/D3pWWpEeRrARJF4KYw1bxa

Zrobione:
- Wachlarz kwantylowy Cowena (praca z 29.05.2026, współczynniki stałe) – `src/math/quantileFan.ts`, Ryzyko.
- Czas w pasmach ryzyka i zwrot po zakupie w paśmie – `src/math/cycleClock.ts`, Ryzyko.
- Ryzyko on-chain z 5 wskaźników BGeometrics – `src/math/onchainRisk.ts`, On-chain.
- Zegar cyklu (dni od szczytu i halvingu, okna dołków) – Makro → Gdzie jesteśmy.
- Stres finansowy i recesja (10 serii FRED) – `src/math/macroStress.ts`, Makro → Płynność.
- Surowce i energia (ropa, gaz, uran, metale, złoto, proporcje) – `src/math/commodities.ts`, Makro → Surowce.

Następne kandydaty (darmowe dane):
- Cykl prezydencki i reżimy polityczne (SP500 + daty kadencji).
- EIA: zapasy ropy i gazu, Cushing (darmowy klucz EIA).
- Wieloryby Hyperliquid (publiczne API).
- Cowen Corridor (gdy Saz wklei kod Pine z TradingView).
