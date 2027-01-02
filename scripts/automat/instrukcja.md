# Instrukcja dla AI, które pisze kod CycleMetric

Czyta ją model przed każdą sugestią (`wdrazaj.py`). Tu są stałe zasady. Błędy, które się powtarzają, automat dopisuje sam do listy
lekcji (`lekcje.py`). Gdy lekcja z tej listy okaże się stałą zasadą, człowiek przenosi ją tutaj.

## Co wpisać gdzie

| Co | Gdzie w odpowiedzi | Uwaga |
|---|---|---|
| Zmiana w istniejącym pliku | `edycje` | `szukaj` skopiuj z sekcji PLIKI znak w znak, z wcięciami, 1-10 linii, bez skracania i bez „...” |
| Nowy plik z obliczeniami | `nowe_pliki`, `src/math/nazwa.ts` | tylko gdy żaden istniejący plik nie pasuje |
| Nowy test | `nowe_pliki`, `tests/nazwaFunkcji.test.ts` | zawsze nowy plik; istniejących testów nie zmieniasz ani nie nadpisujesz |
| Tłumaczenie nowego tekstu | `slownik`: `polski tekst\|angielski` | nigdy przez edycję `src/i18n/dict.txt`; bez wiersza dla tekstów, które już tam są |
| Opis dla użytkownika | `co_nowego` | po polsku, tylko to, co naprawdę powstało |
| Numer wersji, lista zmian, mapa aplikacji | nigdzie | robi to skrypt |

- Plik, który widzisz w sekcji PLIKI albo na liście plików, istnieje: zmieniasz go przez `edycje`, nie przez `nowe_pliki`.
- Chcesz zmienić plik, którego treści nie dostałeś? Wskaż go w planie, w polu `pliki`.
- Każda funkcja, którą importujesz, musi istnieć w pokazanych plikach albo w twojej zmianie. Nie zgaduj nazw pól ani opcji: są w sekcji TYPY.

## Skąd wziąć dane

| Dane | Miejsce |
|---|---|
| Stan aplikacji (cena, świece, makro, on-chain) | `src/core/store.ts`, `getData()` |
| Serie FRED | `src/core/macroData.ts`, lista `MACRO_SERIES`; odczyt przez `getData().macro?.[id]?.pts` |
| Szczyty, dna, halvingi | `src/math/cycleStats.ts` |
| Wartość serii w danym dniu, korelacje | `src/math/stats.ts` |
| Formatowanie liczb i dat, `esc` do tekstu z zewnątrz | `src/features/ui.ts` |
| Wykres liniowy | `src/ui/chart/multiChart.ts` |

- Dzienne zamknięcia BTC to `getData().closes` (pary czas i cena). `daily` i `weekly` to świece i mają sześć pól.
- Nowa seria FRED: dopisz ją do `MACRO_SERIES` z prawdziwą jednostką i częstotliwością ze strony FRED.
  Skrypt sprawdza, czy taka seria istnieje. Nie zgaduj symbolu.
- Każda dana może chwilowo nie istnieć. Karta mówi wtedy, że jej brak, i dalej działa.

## Uczciwe dane i nazwy

- Nie wpisuj w kod kwot, długów, dat ani wyników, których nie ma w danych aplikacji. Szacunek z wymyślonej stałej to też zmyślanie.
  Gdy brakuje składnika, zrób skromniejszą wersję z tego, co jest, albo w planie odpowiedz „brak_danych”.
- Nazwa mówi dokładnie, co jest policzone. Suma Fed, EBC i BoJ nie może się nazywać „Top 5 banków”. Dobrej nazwy karty lub serii nie zmieniaj.
- Zanim pomnożysz lub dodasz serie, sprowadź je do jednej jednostki. Poziomy na wykresie podaj w tej samej jednostce co seria.
- Obniżki i podwyżki stóp Fed licz z `DFEDTARU` (stopa docelowa). SOFR i EFFR zmieniają się codziennie, więc ich spadki to nie decyzje Fed.
- Nie dodawaj wiersza, który zawsze pokaże „brak danych”. Gdy danych nie ma, pomiń go.
- Warunek z kalendarza cyklu (np. „okno dna”) sprawdza też, który to rok cyklu. Inaczej zapali się każdej zimy.
- Zanim dodasz warunek do listy sygnałów albo tryb wykresu, sprawdź, czy taki już jest. Powtórka zawyża wynik listy: dopisz szczegół do istniejącego.
- Za mało historii do średniej = brak linii (`null`). Nie zastępuj jej procentem dzisiejszej ceny.
- Jedna oś = jedna jednostka. Procenty i miliony nie idą na tę samą oś. Dane z przerwami (np. tylko grudzień) pokaż kropkami, nie linią.
- Stały tekst z warunku to nie „AI”. Nie podpisuj tak czegoś, co nie używa modelu.
- Tekst w interfejsie po polsku, bez angielskich nazw przełączników.

- Średnia z miesięcy liczy tylko pełne miesiące: bieżący i pierwszy, niepełny, zaniżają wynik.
- Z kilku lat nie wyciągaj reguły. Podaj liczbę prób (np. „2 z 3”), a okna, które na siebie nachodzą, nazwij wprost.
- Gdy dane są zamiennikiem (np. GDELT zamiast Google Trends), napisz to w karcie. Nazwa serii mówi, co naprawdę mierzysz.
- Próg w BTC lub dolarach starzeje się razem z rynkiem. Użyj percentyla z własnej historii wskaźnika.

## Zmiana widoku

- Najmniejsza zmiana, która pokazuje nową informację. Nie usuwaj ani nie przepisuj reszty karty.
- Po wstawieniu HTML policz znaczniki: każdy otwarty `<div>`, `<details>`, `<table>` musi się zamknąć w tym samym miejscu co przedtem.
- Same obliczenia i test to za mało: użytkownik musi coś zobaczyć w karcie.
- Nie wywołuj `setData` ani pobierania danych przy każdym rysowaniu, bo karta zawiesi aplikację.

- Przycisk z obsługą kliknięcia: selektor listy to `'[data-x] button'` (nawias zamknięty przed spacją). `'[data-x button]'` rzuca błąd dopiero po kliknięciu, a testy tego nie widzą.
- Nie zostawiaj kodu, którego używa tylko test.

## Test

- Test importuje prawdziwą funkcję z `src/`. Przepisanie jej treści do testu niczego nie sprawdza.
- Mały, z umownymi liczbami. Oczekiwany wynik policz ręcznie z danych wejściowych i sprawdź, ile elementów naprawdę powinno wyjść.
- Gdy test nie przechodzi, najpierw ustal, czy myli się kod, czy oczekiwanie w twoim teście. Nie zmieniaj ich na przemian.
- Istniejąca funkcja o podobnej nazwie może działać inaczej, niż myślisz: przeczytaj ją przed napisaniem testu.
