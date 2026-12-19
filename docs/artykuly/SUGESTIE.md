# Sugestie dla CycleMetric z artykułów i newsów

Generowane automatycznie (automat artykułów, Groq).

## Analiza → Makro → Płynność
- dodanie wskaźnika "Miner Cost Impact" uwzględniającego opłaty ERCOT · gdzie: Analiza → Makro → Płynność · łączy z: Płynność netto Fed · forma: rozbudowa istniejącej karty ([2026-12-19 · Przegląd newsów](wpisy/2026-12-19_przegl-d-news-w_news-2.md))

## Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain
- dodanie serii "Quantum Risk Indicator" prezentującej stopień zagrożenia kwantowego · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: MVRV Z-Score i Hash Ribbons · forma: nowa seria na istniejącym wykresie ([2026-12-19 · Przegląd newsów](wpisy/2026-12-19_przegl-d-news-w_news-2.md))
- dodanie wykresu "Whale Address Migration Tracker" pokazującego przepływy między typami adresów · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: Przepływy ETF i Podaż stablecoinów · forma: nowa seria na istniejącym wykresie ([2026-12-19 · Przegląd newsów](wpisy/2026-12-19_przegl-d-news-w_news-2.md))

## Cykle
- dodaj marker "Cryptographic Risk Phase" w zakładce "Gdzie jesteśmy" wskazujący na potrzebę aktualizacji protokołu · gdzie: Analiza → Cykle → Gdzie jesteśmy · łączy z: Zegar cyklu, Porównywarka cykli BTC · forma: przełącznik/opcja w karcie ([2026-12-18 · Checkonchain](wpisy/2026-12-18_checkonchain_07fc5f.md))

## Cykle → Gdzie jesteśmy
- Uzupełnij opis aktualnego etapu o wskaźnik "Late‑Cycle Fragility" wyliczany z danych inflacji i rynku pracy · gdzie: Analiza → Cykle → Gdzie jesteśmy · łączy z: Zegar cyklu · forma: przełącznik/opcja w karcie ([2026-05-18 · Benjamin Cowen: raporty](wpisy/2026-05-18_benjamin-cowen-raporty_6456ef.md))

## Makro
- rozbuduj kartę "Stopy i stres" o wskaźnik "Global Debt Refinancing Pressure" oparty na danych IMF (darmowe) oraz wykres siły dolara (DXY) · gdzie: Analiza → Makro → Płynność → Stopy i stres · łączy z: Stopy i spready, Krzywa rentowności USA · forma: rozbudowa istniejącej karty ([2026-12-18 · Checkonchain](wpisy/2026-12-18_checkonchain_07fc5f.md))

## Makro → Płynność
- Dodaj wskaźnik "Inflacja energii (EIA)" jako dodatkową serię w wykresie płynności · gdzie: Analiza → Makro → Płynność · łączy z: Płynność netto Fed · forma: nowa seria na istniejącym wykresie ([2026-05-18 · Benjamin Cowen: raporty](wpisy/2026-05-18_benjamin-cowen-raporty_6456ef.md))

## Pomysły ogólne
- [wysoki] Zintegrować darmowe dane z raportów ERCOT o opłatach sieciowych w Teksasie w module analizy kosztów wydobycia · dane: raporty ERCOT (publiczne) ([2026-12-19 · Przegląd newsów](wpisy/2026-12-19_przegl-d-news-w_news-2.md))
- [sredni] Wykorzystać darmowe API explorerów blockchain (np. Blockchair) do monitorowania migracji adresów wielkich posiadaczy i wyświetlać je w sekcji On-chain · dane: Blockchair API (darmowy plan) ([2026-12-19 · Przegląd newsów](wpisy/2026-12-19_przegl-d-news-w_news-2.md))
- [wysoki] zintegruj darmowe dane CryptoQuant dotyczące wskaźnika "Hash Rate Volatility" jako dodatkowy element oceny ryzyka kryptograficznego · dane: CryptoQuant (public API) ([2026-12-18 · Checkonchain](wpisy/2026-12-18_checkonchain_07fc5f.md))
- [sredni] dodaj darmowy wskaźnik siły dolara (DXY) z Federal Reserve H.15 do sekcji Makro → Płynność → Stopy i stres, aby lepiej powiązać wpływ USD na BTC · dane: Fed H.15 (public) ([2026-12-18 · Checkonchain](wpisy/2026-12-18_checkonchain_07fc5f.md))
- [wysoki] Dodanie wykresu początkowych roszczeń o zasiłek (initial claims) jako wskaźnika wczesnego ostrzegania recesji · dane: US Department of Labor (FRED) ([2026-05-18 · Benjamin Cowen: raporty](wpisy/2026-05-18_benjamin-cowen-raporty_6456ef.md))
- [sredni] Wprowadzenie wskaźnika "Inflacja energii" (EIA) jako komponentu oceny późnokcyklowej inflacji · dane: U.S. Energy Information Administration (EIA) ([2026-05-18 · Benjamin Cowen: raporty](wpisy/2026-05-18_benjamin-cowen-raporty_6456ef.md))

## Ryzyko
- dodaj serię "Capitulation Index" wyliczaną jako stosunek realized price do market price, z progami ostrzegawczymi · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: MVRV Z-Score i koszt nabycia holderów · forma: nowa seria na istniejącym wykresie ([2026-12-18 · Checkonchain](wpisy/2026-12-18_checkonchain_07fc5f.md))

## Ryzyko → On-chain i ETF → Szczegóły on-chain
- Dodaj serię realizowanej ceny Bitcoina oraz wskaźnik stabilizacji zamknięć · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: Wskaźnik realizowanej ceny Bitcoina · forma: rozbudowa istniejącej karty ([2026-11-28 · Benjamin Cowen: raporty](wpisy/2026-11-28_benjamin-cowen-raporty_94c5c7.md))

## Ryzyko → Ryzyko
- Dodaj wykres spreadów CCC i broad high-yield w czasie · gdzie: Analiza → Ryzyko → Ryzyko · łączy z: Wskaźnik spreadów wysokiego ryzyka · forma: rozbudowa istniejącej karty ([2026-11-28 · Benjamin Cowen: raporty](wpisy/2026-11-28_benjamin-cowen-raporty_94c5c7.md))
- Wprowadź dodatkowy parametr "Late‑Cycle Risk" oparty na kombinacji CPI i initial claims · gdzie: Analiza → Ryzyko → Ryzyko · łączy z: Wskaźnik ryzyka · forma: rozbudowa istniejącej karty ([2026-05-18 · Benjamin Cowen: raporty](wpisy/2026-05-18_benjamin-cowen-raporty_6456ef.md))
