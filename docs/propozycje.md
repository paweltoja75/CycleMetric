# Co dalej: propozycje (inwestor długoterminowy, horyzont 20 lat)

## Najważniejsze (następne wydanie)
1. **Powiadomienia** (Capacitor Local Notifications): przypomnienie przed CPI/FOMC, zmiana strefy ryzyka, cena przy markerze, dzień DCA.
2. **Prawdziwy rejestr DCA i Kuli Śnieżnej**: wpisy zakupów/sprzedaży z datą i ceną, średnia cena, PnL, eksport CSV. Wynik modelu oddzielony od transakcji.
3. **Eksport/Import JSON** z walidacją, podglądem i kopią awaryjną (spec. pkt 9).
4. **Przycisk Wstecz Androida**: zamyka arkusz/panel zamiast wychodzić z aplikacji.
5. **Market Replay → migawka do BRIEF** i porównanie „wtedy vs dziś”.

## Dane
6. On-chain bez klucza: MVRV, cena realizowana, SOPR (np. z publicznych API, do sprawdzenia limitów).
7. ETF Spot: automatyczne przepływy, jeśli znajdzie się darmowe źródło; dziś wpis ręczny.
8. Globalna płynność: bilanse EBC, BoJ, PBoC + kursy walut (FRED ma część serii).
9. Złoto (XAU) i para BTC/XAU z darmowego źródła.
10. Dominacja BTC w czasie i ETH/BTC, sezon altcoinów.

## Analiza
11. Chart Lab: interwał 4H i 1M, RSI, Fibonacci, kanał równoległy, etykieta tekstowa, magnes OHLC.
12. Wskaźnik ryzyka z wagami (cena, struktura, on-chain, sentyment) i historią na wykresie.
13. Porównywarka cykli: nakładanie cykli prezydenckich/Bennera na wykres BTC, cykl płynności 65 mies.
14. Scenariusze „co jeśli” na 5/10/20 lat (Power Law, malejące zwroty, inflacja) dla celu Kuli Śnieżnej.
15. Dziennik decyzji: przy każdej decyzji zapis stanu rynku i powodu, potem ocena po roku.

## Jakość
16. Przeniesienie reszty `shell.js` do modułów TypeScript i testy ekranów (Playwright).
17. Tryb offline z jasnym oznaczeniem wieku danych na każdej karcie.
18. Synchronizacja między urządzeniami (V3) i kopia w chmurze użytkownika.
