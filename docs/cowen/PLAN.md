# Cowen Watcher: plan

**Cel:** każdy nowy odcinek Benjamina Cowena (YouTube @benjaminjcowen) ma być „obejrzany” przez AI:
dosłowna transkrypcja + opis tego, co widać na ekranie (wykres, symbol, interwał, wskaźniki, linie),
notatka, a wnioski zbierane w jednym miejscu do rozbudowy CycleMetric.

## Jak to działa
1. **Wykrywanie nowych odcinków:** publiczny kanał RSS YouTube (`feeds/videos.xml`), bez klucza. Shorts są pomijane.
2. **Oglądanie:** Gemini API (Google) przyjmuje link do publicznego filmu z YouTube i analizuje obraz + dźwięk
   razem. To jedyna darmowa droga, w której AI naprawdę „widzi” film bez pobierania go.
   Claude nie umie dziś przyjąć filmu, a YouTube blokuje pobieranie z serwerów w chmurze.
3. **Automat:** GitHub Actions `.github/workflows/cowen-watcher.yml`, co godzinę sprawdza RSS (nic nie kosztuje), Gemini rusza tylko przy nowym odcinku; ręcznie też z ID filmu. Film z błędem ponawiany co 3 h.
   Do 2 odcinków na przebieg (limit darmowego Gemini).
4. **Zapis (w repo):**
   - `docs/cowen/odcinki/DATA_ID.md` – notatka: streszczenie, oś czasu „co mówi / co widać”, wykresy, wskaźniki,
     poziomy, scenariusze, cytaty, pomysły dla aplikacji, pełna transkrypcja EN.
   - `docs/cowen/odcinki/DATA_ID.json` – te same dane w formie maszynowej (do agregacji i dla Claude).
   - `docs/cowen/WSKAZNIKI.md` – zbiorcza tabela wskaźników (ile razy, ostatni odczyt, w których odcinkach).
   - `docs/cowen/README.md` – lista odcinków z tezą i pomysłami o wysokim priorytecie.
   - `docs/cowen/transkrypcje/TYTUŁ ODCINKA.txt` – pełna dosłowna transkrypcja, nazwa pliku = tytuł z YouTube (dwukropek zamieniony na „ -”).
   - `docs/cowen/stan.json` – co już zrobione i błędy (np. film „Members first”, jeszcze niepubliczny – ponowi jutro).
5. **Wykorzystanie:** Claude czyta `docs/cowen/` przy rozbudowie aplikacji (wskaźniki, Kompas, Akademia).

## Ograniczenia
- Nowe odcinki Cowena bywają najpierw tylko dla członków kanału („Members first”). Automat przetworzy je, gdy staną się publiczne.
- Gemini czasem myli drobne liczby z osi wykresu – ważne wartości warto sprawdzić na wykresie.
- Commity automatu mają `[skip ci]`, więc nie budują APK.

## Do zrobienia przez właściciela (jednorazowo)
1. Klucz: https://aistudio.google.com/apikey → „Create API key” (darmowy, konto Google).
2. Repo → Settings → Secrets and variables → Actions → New repository secret: `GEMINI_API_KEY`.

## Miejsce sugestii w aplikacji (17.12.2026)

Każda sugestia i pomysł z odcinka ma pola `gdzie` (zakładka → podzakładka → karta), `laczy_z` (istniejąca karta lub wskaźnik, który wspiera albo dubluje) i `forma` (rozbudowa karty, przełącznik, seria na wykresie, scalenie/średnia, nowa karta obok, nowa sekcja). Bot i analiza na telefonie biorą układ z `docs/cowen/mapa-aplikacji.json`, generowanej z układu aplikacji (`npm run mapa`). Zgłoszenie z „Akceptuj” zawiera to miejsce; przy wdrożeniu wystarczy je sprawdzić i ewentualnie przenieść obok podobnych danych.
