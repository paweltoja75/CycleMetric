# Architektura CycleMetric (stan 15.12.2026)

```
src/
  main.ts              – składa aplikację: pobiera dane, karmi magazyn, ładuje powłokę i moduły
  core/                – dane i stan (bez widoków)
    dataClient.ts      – Binance (świece, ceny), mempool.space, alternative.me, CoinGecko, cache
    history.ts         – historia BTC 2011–2017 z Bitstamp, łączenie i świece tygodniowe
    macroData.ts       – 22 serie FRED (CSV bez klucza, API z kluczem), cache 3 h
    liveModel.ts       – model dla powłoki (ryzyko Power Law, średnie, faza)
    store.ts           – wspólny magazyn danych dla modułów (subscribe / setData)
  math/                – czyste obliczenia, pokryte testami (tests/*.test.ts)
    stats.ts           – korelacja, zwroty, r/r, zmiany
    liquidity.ts       – płynność netto Fed
    cycleStats.ts      – halvingi, szczyty/dna cykli, Benner, cykl prezydencki, sezonowość
    powerLaw.ts, riskEngine.ts, conditionEngine.ts … – silniki z v2 (bez zmian)
  data/
    macroSchedule.ts   – oficjalne terminy Fed/BLS/BEA, przeliczanie czasu Nowego Jorku
  features/            – moduły ekranów, każdy w osobnym pliku
    index.ts           – rejestr: montuje moduły w miejscach <div data-feat="…">
    macro/             – kalendarz, płynność, korelacje
    cycles/            – porównywarka cykli, „Gdzie jesteśmy”
    start/             – „Dziś w skrócie”, najbliższe wydarzenie, Market Replay
    search/            – indeks i wyszukiwarka w panelu bocznym
  ui/
    shell.js           – powłoka z makiety „baza wyglądu” (nawigacja, karty, arkusze)
    chart/             – silnik Chart Lab (świece, rysunki) i lekki wykres wieloseryjny
```

Zasady:

- Nowe funkcje trafiają do `features/` i `math/`, nie do `shell.js`. Powłoka tylko wstawia `data-feat`.
- `math/` nie dotyka DOM i ma testy. CI uruchamia `npm test` przed budową APK.
- Każda wartość pokazuje źródło i świeżość. Brak danych to „—”.
- Żadnych kluczy w repo. Klucz FRED użytkownik wpisuje w Centrum danych, zapis lokalny.

Układ ekranów (zakładki, podzakładki, przełączniki) opisuje jeden plik `src/features/layout.ts`; `shell.js` tylko go rysuje. Zasady dokładania nowych modułów: `CLAUDE.md`.

Kierunek: kolejne części `shell.js` przenosimy do `features/` po jednej na wydanie.
