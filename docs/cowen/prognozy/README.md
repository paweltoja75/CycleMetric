# Prognozy Cowena: skąd biorą się procenty

- `odcinki/<id>.json`: jedna warstwa z odcinka. Tylko prognozy, ich siła, okno czasu, próg do sprawdzenia i to, po co powstał odcinek (`scripts/cowen/prognozy.py`).
- `transkrypcje/<id>.txt`: starsze odcinki spisane słowo w słowo z filmu.
- `lista.json`: starsze odcinki z 2026 roku do uzupełnienia. Automat robi najpierw nowe, potem zaległe od najnowszego.
- `../prognozy.json` i `../PROGNOZY.md`: wynik (`scripts/cowen/szanse.py`), przeliczany raz dziennie i po każdym nowym odcinku.

## Skąd się biorą

Starszy odcinek przechodzi dwa kroki. Model Gemini „lite” ma duży darmowy limit, więc odsłuchuje film i tylko go spisuje. Dobry model „flash” czyta po 4 transkrypcje naraz z miniaturami i wyciąga prognozy. Sam „lite” wymyślał progi, dlatego nie wyciąga prognoz.
Skrypt odrzuca próg, którego nie ma w cytacie ani w transkrypcji. Gdy Cowen mówi tylko o kierunku, progiem jest cena z dnia odcinka.
Darmowy limit to ok. 20 zapytań na dobę na model, więc zaległe odcinki z 2026 dochodzą przez kilka dni. Ręcznie: workflow `cowen-watcher.yml`, pole `prognozy`.

## Liczenie

1. **Słowa → liczba.** „Likely” to ok. 73%, „unlikely” ok. 25% ([badanie](https://pmc.ncbi.nlm.nih.gov/articles/PMC6469752)). Pozostałe słowa ułożyliśmy wokół tych dwóch. Gdy Cowen sam poda procent, bierzemy jego.
2. **Sprawdzanie.** Prognozę z datą i progiem rozlicza cena, nie model AI. Prognoza warunkowa („jeśli…”), bez terminu albo z cytatem, którego nie ma w transkrypcji, nie wchodzi do statystyki.
3. **Kalibracja.** Gdy „likely” spełnia się rzadziej niż w 73%, przyszłe „likely” dostaje mniej. Przy małej liczbie prognoz poprawka jest mała.
4. **Rynek.** Jak często w 4 latach przed daną datą zdarzył się ruch tej wielkości w takim czasie.
5. **Razem.** Średnia obu głosów. Waga Cowena zaczyna od 50% i zmienia się z jego trafnością. Ocena (Brier) każdej prognozy używa tylko wiedzy z dnia jej publikacji.

## Scenariusze

Pytania są tak/nie, więc odcinek na „tak” podnosi procent, a na „nie” obniża. Waga wypowiedzi spada o połowę co 30 dni. Mniej waży luźna spekulacja, a jeszcze mniej odcinek nagrany celowo, żeby pokazać drugą stronę medalu.
Wiele odcinków na ten sam temat przybliża wynik do zdania Cowena, ale nigdy go nie przekracza: powtórzenie nie jest nowym dowodem.

„Dubious Speculation” to nazwa stałej serii, więc sam tytuł nie obniża szansy. Karta „Trafność” sprawdza na danych, czy te odcinki trafiają rzadziej.
