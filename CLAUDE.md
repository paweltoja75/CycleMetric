# CycleMetric: zasady dla każdej sesji

Aplikacja ma być „delikatna, ale z silnikiem odrzutowca” (Saz, 17.12.2026): spokojna do oglądania,
a wszystko da się w niej znaleźć we właściwym miejscu. Sekcji jest już wystarczająco dużo.

## Integruj, nie dokładaj (obowiązuje przy każdej zmianie, zwłaszcza sugestiach z odcinków)

Dotyczy wdrażania issues `[Sugestia Cowen]` / `sugestia-cowen` i każdego nowego wskaźnika.

1. Najpierw znajdź istniejące miejsce w `src/features/layout.ts` (mapa: zakładka → podzakładka → blok/przełącznik)
   i w `docs/cowen/mapa-aplikacji.json` (opis każdej karty).
2. Kolejność wyboru miejsca:
   - nowa seria lub przełącznik na istniejącym wykresie,
   - nowy wiersz/składnik istniejącej karty (np. składnik ryzyka łącznego, syntezy, Memo dnia),
   - nowa pozycja istniejącego przełącznika (`sw` w layout.ts),
   - dopiero na końcu nowy blok w istniejącej podzakładce. Nowej zakładki lub podzakładki nie dodajemy bez zgody Saz.
3. Jeśli nowe dane są podobne do istniejących, połącz je: średnia, składnik indeksu, wspólny wykres,
   potwierdzenie w istniejącej liście (np. Obserwacja dna/szczytu). Nie duplikuj kart.
4. Nowe dane mają wspierać istniejące: podepnij je tam, gdzie wzmacniają werdykt (Kompas, ryzyko łączne,
   alerty Startu, Memo dnia), a nie tylko jako osobny wykres.
5. Przed zakończeniem zadania zrób przegląd układu: czy coś przenieść, scalić, schować w przełącznik albo
   przemianować. Opisz wynik przeglądu w PR (sekcja „Przegląd układu”).
6. Po zmianie układu: zaktualizuj `src/features/layoutInfo.ts` (nazwa i opis karty), uruchom `npm run mapa`
   i `npm test`. Test `src/features/layout.test.ts` pilnuje limitów, unikalności miejsc i aktualności mapy.
   Gdy test pęka na limicie, przegrupuj zamiast podnosić limit.

## Nawigacja

Linki w aplikacji wskazują moduł, nie indeks: `navAttr({ page: 'analiza', feat: 'etf' })`. Nawigacja sama
znajdzie zakładkę, podzakładkę i pozycję przełącznika. Stare adresy (`rk`, `mc`, `rp`) są tłumaczone w `resolveNav`.

## Inne stałe zasady

- Odpowiadaj Saz po polsku, krótko. Nowy tekst w UI potrzebuje wiersza EN w `src/i18n/dict.txt`.
- Tylko darmowe źródła danych. Bot handlowy żyje w osobnym repo; jego kod nie wchodzi do aplikacji.
  Aplikacja ma tylko podgląd jego publicznych wyników (Raporty → Trening i bot, `src/core/botData.ts`).
  Bot korzysta z danych aplikacji, ale niczego w niej nie zmienia ani nie sugeruje (Saz, 18.12.2026).

## Numeracja wersji (Saz, 19.12.2026)

Wersja aplikacji to `version` najnowszego wpisu w `src/data/changelog.ts`: MAJOR.NOWOŚCI.POPRAWKI.
Każdy PR widoczny dla użytkownika dopisuje na górze wpis z polem `changes` (`'new'`, `'fix'` albo oba):
- nowości (funkcje, karty, wskaźniki, zmiany układu) podnoszą środkową liczbę o 1,
- poprawki błędów podnoszą ostatnią liczbę o 1; ona się NIE zeruje przy nowościach,
- jedno i drugie naraz: rosną obie (1.27.9 → 1.28.10),
- MAJOR (→ 2.0.0) tylko przy przełomowej przebudowie, za zgodą Saz.
To świadomie nie jest czysty SemVer (tam ostatnia liczba się zeruje); Saz chce liczników.
Zaktualizuj też `version` w `package.json` (i `package-lock.json`). Test `tests/changelog.test.ts` pilnuje numerów.
Numer buildu z CI (`run_number`) to osobno versionCode Androida i dopisek „(build N)”; nie wpisujemy go ręcznie.
Gdy dwa PR-y idą równolegle, przy scalaniu main przenumeruj swój wpis na kolejny wolny numer.

## Aplikacja na każdy cykl (Saz, 24.12.2026)

Nic nie może działać tylko przy dzisiejszej cenie BTC: zamiast stałych kwot i dat używaj miar względnych (od szczytu cyklu,
× cena realizowana, percentyl, ryzyko 0–1). Co 4 lata jest przegląd rzeczy jednorazowych; najpierw przeróbka, usunięcie najwcześniej
po 8 latach i za zgodą Saz. Wskaźniki i dane zostają. Zasady: `docs/przeglad-cykli.md`.
Przestarzałe dane (martwe źródło): szukaj nowego darmowego źródła, ale niczego nie usuwaj. Co nie przydaje się dziś, może się przydać w następnym cyklu.

## Automat sugestii (Saz, 24.12.2026)

Zaakceptowane sugestie wdraża sam GitHub Actions z darmowym Gemini, razem ze scaleniem i nową wersją: `docs/automat.md`.
Zanim zaczniesz wdrażać issue, sprawdź w jego komentarzach, które punkty automat już zrobił.
