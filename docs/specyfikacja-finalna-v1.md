# CycleMetric by SAZ — Specyfikacja finalna V1

Wersja robocza do zatwierdzenia · powstała z 8 plików projektu i audytu repozytorium · 12.12.2026

## 1. Jak powstała ta „średnia”

Kolejność ważności źródeł, gdy dokumenty się różnią:

1. **Decyzje \[x\] z Master Checklisty** (S-01…S-22, UI-01…UI-03) — wiążące.
2. **Blueprint 2.0 + Implementation Kit + plik CSS** — nowszy kierunek wizualny i jakościowy.
3. **Master Specification** — pełna lista funkcji.
4. **Wytyczne Redesignu** — tam, gdzie nie przeczą Blueprintowi.
5. **Backlog pomysłów** — nic stąd nie wchodzi do V1 bez Twojej decyzji.

Reguła nadrzędna: **żadna funkcja z Master Specification nie znika**. Zmienia się sposób pokazania, nie matematyka.

## 2. Rozstrzygnięcia sprzeczności

| Temat | Co mówią dokumenty | Decyzja |
| --- | --- | --- |
| Dolna nawigacja | Redesign: 4 obszary. Blueprint: Start / Analiza / Raporty / Więcej | **5 pozycji: Start, Terminal, Chart Lab, Ryzyko, Macro.** BRIEF w górnym pasku, reszta w menu ☰. Zachowuje równoprawność obszarów (S-19) bez dodatkowego kliknięcia, a Start z Blueprintu zostaje |
| Ikony | Redesign: emoji. Blueprint: zero emoji | Jeden zestaw liniowych ikon SVG, bez emoji. Dolny pasek zawsze z podpisem |
| Kolory | #0b0f17 (Redesign) vs #0B1220 (Blueprint) | Tokeny `--cm-*` z pliku cyclemetric-calm-ui.css. Stary #0b0d10 w repo wymieniamy |
| Kropka Live | Redesign: pulsująca. Blueprint: zakaz pulsowania | Statyczna kropka + tekst „Na żywo” |
| Motyw | Redesign: słońce/księżyc. Blueprint: Systemowy/Jasny/Ciemny | Ustawienia → Wygląd: Systemowy (domyślny), Jasny, Ciemny |
| Zaokrąglenia | 12–16 vs 14–18 | Tokeny z pliku CSS (10 / 14 / 18 px) |
| Struktura folderów | Architektura: płaska. Blueprint: features/domain/data | Zostaje płaska struktura z repo. Podział Blueprintu to kierunek, bez przenoszenia plików w V1 |
| Stan aplikacji | W repo są dwa systemy (state.ts + storage.ts oraz appStateStore.ts) | Jeden: `core/appStateStore.ts`. Pliki state.ts i storage.ts usuwamy. Klucze zgodne wstecz z dokumentem Architektury |
| Statusy danych | Kod: network/fallback. Blueprint: 6 statusów | 6 statusów Blueprintu (live, cached, delayed, partial, unavailable, error) **plus `demo`** dla danych przykładowych |
| Klucze API | Blueprint: nie w kodzie. Repo jest publiczne | Żadnych kluczy w repo. Ewentualny klucz wpisuje użytkownik w Ustawieniach, zapis lokalny |
| Viewport | index.html blokuje zoom, Blueprint wymaga obsługi powiększonego tekstu | Usuwamy `maximum-scale` i `user-scalable=no`. Gesty wykresu załatwia `touch-action: none` na canvasie |
| What-If | Master: prosty symulator w Terminalu. Blueprint: osobny What-If Lab | V1: prosty symulator w Terminalu. Pełny Lab w V2 |
| Wyszukiwarka | Redesign: pole w menu ☰. Backlog: Command Search | V1: wyszukiwarka w menu ☰ (moduły, karty, pary). Rozszerzenie później |
| Gęstość widoku, Workspace Manager | Blueprint / Backlog | Gęstość: V2. Workspace Manager: V3 |

## 3. Zawartość produktu

### TERMINAL

- Ryzyko znormalizowane 0,00–1,00 i Indeks Syntezy −100…+100.
- Relacje do 20W SMA, 21W EMA, 50W SMA, 200W SMA i 200D SMA (Mayer Multiple).
- **Dynamic DCA:** 5 stref (DEEP\_ACCUMULATE → ACCUMULATE → NORMAL → CAUTION → DISTRIBUTE), mnożniki konfigurowalne (domyślnie od 2,5x do 0,0x), bufor histerezy, domyślnie ostatnia **zamknięta** świeca z opcjonalnym podglądem na żywo. Wynik modelu jest wyraźnie odróżniony od transakcji, aplikacja nie składa zleceń.
- Szybki kalkulator (kwota → liczba jednostek) i prosty symulator „Co jeśli”, oba oznaczone jako symulacja.
- Radar strukturalny: spokojne, nienachalne sugestie.
- Symulator celu długoterminowego: nominalnie vs realnie, profil realny (ok. 8,5% rocznie) i statystyczny (ok. 3,2%), wartości edytowalne.
- Rejestr Kuli Śnieżnej: wpisy rzeczywiste, średnia cena, saldo, PnL. Osobny ekran z menu ☰ i skróty w Terminalu i na Starcie. Symulacje nigdy nie mieszają się z rejestrem.

### CHART LAB

- Pary: BTC/USD, BTC/XAU, XAU/BTC, ETH/BTC, ALT/BTC, BTC.D, własne (odniesienie: USD, XAU, BTC, S&P 500, Nasdaq, M2).
- Warstwy: świece, SMA/EMA, własne wskaźniki (błędna formuła nie wyłącza wykresu). Tryby ITC: Wszystko / Tylko świece / Tylko rysunki / Czyste tło.
- Rysunki zapisywane **per para**: pomiar, linia pozioma, strefa, linia trendu, etykieta. Magnet OHLC, Lock, Crosshair, pełny ekran, globalne ukrycie rysunków bez kasowania.
- Interwały tylko te, które realnie obsługuje źródło.
- Warstwy i narzędzia w kompaktowym pasku ikon oraz bottom sheet, wykres zajmuje większość ekranu.

### RISK & SENTIMENT

- Zakładki: Ryzyko, Sentyment, On-chain, ETF.
- Wagi składowych (domyślnie 30/30/20/20), reżimy rynku (apathy, accumulation, hype, distribution), kalibracja pod malejące zwroty, BoS z poziomem unieważnienia (fake-out).
- Karty: sieć BTC, przepływy ETF, mapa likwidacji (bursztynowy akcent), Google Trends z wykrywaniem dywergencji.
- Każda karta pokazuje wartość, jednostkę, zmianę, źródło, czas i status kompletności.

### MACRO

- **Kalendarz:** CPI, PPI, PCE, bezrobocie, NFP, Fed/FOMC, M2. Każdy wpis ma Poprzedni / Prognoza / Odczyt, status i strefę czasową. Prognoza zawsze wyraźnie odróżniona od odczytu. Markery na osi wykresu z przełącznikiem widoczności.
- **Wskaźniki:** historia i porównanie odczytów.
- **Cykle:** halving, prezydencki USA, Benner, Kondratiew, Kuznets, Juglar, Kitchin. Teoretyczne z notą ostrzegawczą, nigdy jako gwarancja powtórzenia.

### BRIEF

- Szuflada z prawego górnego rogu, notatki po polsku.
- Automatyczna migawka przy zapisie: para, cena, ryzyko, mnożnik DCA, status BoS.
- Pin, tagi, filtr po parze, autozapis szkicu ze statusem (Zapisano / Zapisywanie / Nie udało się zapisać).
- Zamiast kasowania: archiwum.

### Edukacja i Ustawienia

- Karty „i” w stałym układzie: Co mierzy? / Jak czytać ruch w górę i w dół? / Pułapki i zastrzeżenia.
- Samouczek po grupach (podstawy cyklu, wykresy i dotyk, DCA i Kula Śnieżna, makro) z globalnym przełącznikiem.
- Ustawienia w trzech zakładkach: Aplikacja, Dane, Wygląd. Import JSON z walidacją i podglądem zmian, kopia awaryjna przed nadpisaniem, reset ustawień oddzielnie od resetu danych.

## 4. Nawigacja i ekrany

- **Górny pasek:** ☰ | CycleMetric by SAZ | BRIEF | Ustawienia.
- **Menu ☰:** wyszukiwarka, katalog par, skróty (Dynamic DCA, Kula Śnieżna, Symulator celu, Sieć BTC i ETF, Mapa likwidacji, Porównywarka cykli, Markery makro), na dole status danych i wersja.
- **Dolny pasek:** Start, Terminal, Chart Lab, Ryzyko, Macro. Nie dodajemy drugiej dolnej nawigacji wewnątrz modułów, tylko poziomo przewijane zakładki.
- **Start (domyślny ekran, neutralny, nie narzuca DCA):** pasek stanu danych, karta głównego aktywa, trzy małe metryki (Ryzyko, Indeks Syntezy, Faza cyklu), skrót do Kuli Śnieżnej, ostatnia notatka. Bez bloków tekstu.
- **Zasady ekranów:** trzy poziomy informacji (najważniejsze / kontekst / szczegóły rozwijane), formularze zwinięte pod przyciskiem „+”, bottom sheet tylko do krótkich wyborów, jeden mocny akcent koloru poza wykresem.

## 5. Design system

- Tokeny i komponenty z `cyclemetric-calm-ui.css`: granat/grafit, niebieski jako akcent interakcji, zielony / czerwony / bursztynowy tylko z semantyką.
- Znaczenie nigdy tylko kolorem (zawsze tekst lub ikona). Zielony nie znaczy automatycznie „dobrze”.
- Cele dotykowe min. 48 dp, siatka 4 dp, tekst pomocniczy min. 12 sp, liczby kluczowe 24–32 sp.
- Bez stałych animacji i pulsowania, bez karuzel. Respektowanie „ogranicz animacje”.
- Jasny i ciemny motyw równie dopracowane. Zmiana motywu nie resetuje ekranu, filtrów ani formularzy.
- Wspólne komponenty: AppShell, BottomNav, PageHeader, FreshnessBar, MetricCard, Disclosure, BottomSheet, EmptyState, ErrorState, Skeleton. Jeden formatter liczb dla całej aplikacji.
- Każdy moduł ma stany: ładowanie, odświeżanie, aktualne, z cache, opóźnione, częściowe, brak danych, błąd, offline.

## 6. Dane i Data Health

- Wspólny kontrakt `MetricValue`: wartość, jednostka, źródło, czas obserwacji, czas pobrania, status, kompletność. **`null` nie jest zerem**, brak danych to „—”.
- Każda metryka ma własną tolerancję świeżości. Nie ma jednego globalnego „Dane aktualne”.
- **Źródła w V1:**
  - **Notowania:** jedno realne, publiczne źródło świec dla BTC/USD przez osobny adapter, z timeoutem i cache. Konkretne API wybieramy przy implementacji po sprawdzeniu limitów i dostępu z WebView na Androidzie.
  - **Reszta** (pozostałe pary, ETF, on-chain, likwidacje, Trends, makro): dane przykładowe z etykietą „Przykładowe” albo wpisywane ręcznie / importowane z pliku z etykietą „Ręczne”. Kolejne adaptery dochodzą pojedynczo w V2.
- Instant-boot: interfejs startuje z lokalnego cache przed odpowiedzią sieci. Dane z cache oznaczone „Z cache”.
- **Naprawa istniejącego błędu:** obecny `dataClient.ts` generuje sztuczne świece i oznacza je jako dane z sieci. Od V1 takie dane mają status `demo`.

## 7. Architektura kodu

- Stack bez zmian: Vite + TypeScript (strict) + Capacitor 6, bez ciężkich frameworków.
- **Jeden interfejs widoku**, który implementują wszystkie ekrany: `mount(slot)`, `show()`, `hide()`, `update(model)`, `destroy()`. To usuwa główną przyczynę obecnych błędów budowania. `main.ts` tylko składa aplikację.
- Jeden store z zapisem po krótkim opóźnieniu oraz natychmiast przy przejściu aplikacji w tło.
- Folder `math` pozostaje czysty (bez DOM). Testy jednostkowe (Vitest) dla DCA, histerezy, BoS, średnich, Kuli Śnieżnej, projekcji celu i cykli. Najpierw zamrażają obecne wyniki.
- Canvas: skalowanie z `devicePixelRatio`, `touch-action: none` podczas rysowania, przeliczanie wskaźników tylko przy zmianie danych, nie przy `pointermove`.
- Tryb nawigacji wykresu i tryb rysowania rozdzielone. Narzędzie włącza się świadomie i po użyciu wraca do bezpiecznego trybu.
- Wersjonowany schemat JSON z migracjami. Import nigdy nie nadpisuje danych bez potwierdzenia.
- Android: bezpieczne obszary, klawiatura nie zasłania pól, dolna nawigacja nie zasłania treści, zachowanie stanu po powrocie z tła.

## 8. Zakres wersji

**V1 — pierwszy pełny, użyteczny APK:** zielony build, design system i nawigacja, Start, Terminal (z Kulą Śnieżną i symulatorem celu), Chart Lab, Risk & Sentiment, Macro (kalendarz ręczny + porównywarka cykli), BRIEF z migawką, Ustawienia, eksport/import, status danych, karty „i”, samouczek.

**V2:** Centrum danych, Market Replay, What-If Lab, Intelligence Layer, personalizacja pulpitu i gęstość widoku, kolejne adaptery danych, powiadomienia konfigurowalne.

**V3 (backlog):** Workspace Manager, rozszerzona wyszukiwarka, snapshoty i porównania, szablony raportów, synchronizacja między urządzeniami.

## 9. Plan wdrożenia

Każdy pakiet to jeden push, zielony build w GitHub Actions, APK i test na telefonie.

0. **Naprawa builda:** interfejs widoku, jeden store, nowy `main.ts`, usunięcie martwych plików. Kryterium: `npm run build` bez błędów, APK się buduje, wyniki matematyki bez zmian.
1. **Testy silników `math`** (Vitest), zamrożenie obecnych wyników.
2. **Design system i szkielet:** tokeny, AppShell, górny i dolny pasek, menu ☰, Ustawienia (Wygląd).
3. **Kontrakt danych i Data Health:** `MetricValue`, statusy, adapter świec BTC/USD, cache, etykiety „Przykładowe” i „Ręczne”.
4. **Start i Terminal.**
5. **Chart Lab:** pasek ikon, ostry canvas, rysunki per para.
6. **Risk & Sentiment.**
7. **Macro:** kalendarz i cykle.
8. **BRIEF i Kula Śnieżna.**
9. **Dane i jakość:** eksport/import z walidacją, dostępność, testy na różnych ekranach, powrót z tła, brak internetu.

**Warunek stop:** jeśli zmiana interfejsu zmienia wynik metryki, gubi wpis, psuje format eksportu albo błędnie oznacza świeżość danych, zatrzymujemy wdrożenie i naprawiamy przyczynę.

## 10. Zasady bezwzględne

1. Nie zmieniamy silników matematycznych przy przebudowie wyglądu.
2. Nie usuwamy funkcji bez świadomej decyzji.
3. Nie pokazujemy danych przykładowych, z cache ani opóźnionych jako aktualnych.
4. Brak danych to „—”, nigdy zero.
5. Prognoza to nie odczyt. Symulacja to nie transakcja. Historyczny cykl to nie gwarancja.
6. Kolor niesie informację, a nie dekorację. Kolor to nie rekomendacja inwestycyjna.
7. Aplikacja nie wydaje poleceń inwestycyjnych i nie składa zleceń. To narzędzie analityczne.
8. Żadnych kluczy API ani sekretów w publicznym repo.
9. Importowany JSON nigdy nie wykonuje kodu i jest walidowany.
10. Żadna ważna akcja nie zależy wyłącznie od gestu.
11. Nowy moduł dopiero po ustabilizowaniu poprzednich.

## 11. Do zatwierdzenia przez Ciebie

1. **Dolny pasek z 5 pozycjami** (Start + 4 obszary) zamiast czterech z Blueprintu. Zgoda?
2. **Dane w V1:** jedno realne źródło cen BTC/USD, reszta przykładowa lub ręczna. Zgoda?
3. **Start jako ekran otwierany po uruchomieniu** (zamiast Terminala). Zgoda?
