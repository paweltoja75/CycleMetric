# Sugestie usprawnień CycleMetric z odcinków twórców

Generowane automatycznie.

## Cykle
- Dodać nakładkę znormalizowanego wykresu ROI po podwyżkach stóp w latach midterm (wrzesień 2018 vs wrzesień 2022 vs obecny cykl). ([2026-12-17](odcinki/2026-12-17_-3PlpRFHHnY.md))
- Wdrożenie modułu 'Benner Cycle Overlay' oraz wizualizacji kanału 100-letniego log-channel dla głównych indeksów. ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))

## Makro
- Zaimplementować panel korelacji kroczącej BTC z indeksem DXY oraz rentownościami obligacji w interwałach tygodniowych. ([2026-12-17](odcinki/2026-12-17_-3PlpRFHHnY.md))
- Dodanie wykresu 'US Interest vs Tax Revenue' oraz wskaźnika rozbieżności rentowności obligacji względem rynku akcji. ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))

## Nastroje
- Wprowadzić wskaźnik 'Apathy Capitulation Alert' łączący skok wolumenu sprzedaży na świecy tygodniowej z odczytem Social Risk poniżej progu 0.10. ([2026-12-17](odcinki/2026-12-17_-3PlpRFHHnY.md))
- Dodać sub-moduł Whale Capitulation Tracker śledzący nietypowe transfery wielorybów w relacji do historycznych minimów cenowych. ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))
- Implementacja wskaźnika dywergencji nastrojów opartego na 'information for the classes' (analiza techniczna/struktura) vs 'masses' (sentyment w mediach). ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))

## On-chain
- Dodać automatyczny alert i oznaczenie wizualne na wykresie on-chain w momencie, gdy zagregowane ryzyko on-chain spada poniżej 0,10. ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))

## Pomysły ogólne
- [wysoki] Wskaźnik Post-Capitulation Drift: mierzenie średniego czasu trwania (2-4 tygodnie) i głębokości osuwania się ceny po świecy o wolumenie przekraczającym 2 odchylenia standardowe. · dane: TradingView / Yahoo Finance / CoinGecko (darmowe dane OHLCV) ([2026-12-17](odcinki/2026-12-17_-3PlpRFHHnY.md))
- [sredni] Social Risk vs Volume Matrix: dwuwymiarowy wykres punktowy kategoryzujący kapitulacje na 'paniczne' (wysoki Social Risk) i 'apatyczne' (niski Social Risk). · dane: Google Trends API (pytrends) + wolumen giełdowy ([2026-12-17](odcinki/2026-12-17_-3PlpRFHHnY.md))
- [wysoki] Zagregowany wskaźnik 'Whale Activity Capitulation Index' łączący wolumen dużych transakcji z napływami monet na giełdy w celu sygnalizowania makro dołków. · dane: Blockchain.com API / mempool.space / Glassnode tier darmowy ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))
- [sredni] Kalkulator strategii 'Midterm December Accumulator' badający stopę zwrotu z zakupów dokonywanych w IV kwartale lat wyborów środka kadencji w USA. · dane: Yahoo Finance (historyczne dzienne świece BTC) ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))
- [wysoki] Zintegrowany panel 'Historical Summary Risk' łączący wagowo 50% metryk cenowych, 30% metryk on-chain i 20% wskaźników sentymentu/społecznościowych. · dane: Własne modele CycleMetric (kalkulacje wewnętrzne na bazie darmowych danych CoinGecko + Google Trends) ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))
- [sredni] Interaktywny model Cyklu Bennera z naniesionymi punktami zwrotnymi dla Bitcoina i S&P 500 · dane: Historyczne dane Bennera (domena publiczna) ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))
- [wysoki] Detektor sygnałów sprzedaży Teorii Dowa (przełamanie dołków wtórnych na SPX i DJI) · dane: Yahoo Finance API / Stooq ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))
- [wysoki] Wskaźnik odchylenia '50 SMA Stretch' (>10%) dla wyznaczania stref kapitulacji · dane: Darmowe feedy cenowe (Binance / Yahoo Finance) ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))
- [sredni] Pulpit 'Hard Money vs Fiat Debt' monitorujący relację złota, srebra i BTC do podaży M2 i długu USA · dane: FRED API ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))

## Ryzyko
- Wprowadzić tabelę Key Risks z automatycznym przeliczaniem cen BTC odpowiadających krokom ryzyka co 0,05. ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))
- Stworzenie wskaźnika 'Liquidity Flush Risk Index' mierzącego prawdopodobieństwo wymuszonego delewarowania Bitcoina. ([2026-12-16](odcinki/2026-12-16_3dueKjG3bXo.md))

## Terminal/DCA
- Wdrożyć kalkulator 'Dynamic Risk-Weighted DCA', który automatycznie zwiększa wielkość transzy zakupowej, gdy BTC wchodzi w pasma ryzyka poniżej 0,3 / 0,25 / 0,20. ([2026-12-17](odcinki/2026-12-17_oGzMA9J2Qr0.md))
