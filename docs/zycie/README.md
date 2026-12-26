# Państwo Smith i Kowalscy: dane z życia prostymi słowami

Pomysł Saz (26.12.2026). „Rano w 30 s” na Starcie zostaje bez zmian, a przycisk „Więcej” otwiera opis dla czterech osób:
pan Smith i pan Kowalski (etat, zakupy, kredyt), pani Smith i pani Kowalska (mała firma). Można czytać albo słuchać.

- `scripts/zycie/dane.py`: pobiera ok. 55 serii z FRED bez klucza (w tym Eurostat dla Polski), porównuje z odczytem sprzed roku i ocenia „lżej / ciężej / podobnie”.
  Ceny porównuje z płacami, a oszczędności z cenami, więc nie ma progów na jeden cykl. Martwa seria wypada razem ze swoim zdaniem.
- `scripts/zycie/opis.py`: darmowy model (najpierw OpenRouter) pisze zdania. Skrypt odrzuca zdanie z liczbą, której nie ma w faktach, a drugi model zdania sprzeczne z faktami.
  Bez AI powstaje plik z samymi faktami i aplikacja pokazuje je zamiast zdań.
- `feed.json`: wynik dla aplikacji (`src/core/lifeFeed.ts`, `src/features/start/lifeView.ts`).
- Workflow `zycie-watcher.yml`: w nocy, żeby opis był gotowy przed 6:00 w Polsce; najwyżej jeden na dobę (2–5 zapytań do darmowych modeli).

Nowy temat dopisuje się w `dane.py`: seria do `SERIE` z terminem ważności i `o.temat(...)` u właściwej osoby.
Granice: to średnie krajowe. Płace w Polsce dotyczą przemysłu, raty to przykłady, a „stopa między bankami” to nie oferta banku.
Testy: `python3 scripts/zycie/test_zycie.py`.

Z listy Gemini (26.12.2026) weszły: mediana płac, udział rat w dochodzie, opóźnione spłaty, zdrowie i zwolnienia w USA oraz stałe różnice między krajami (`LIFE_DIFF` w `lifeFeed.ts`).
Bez źródła w FRED na dziś: mediana płac, ceny prądu dla firm i upadłości w Polsce. Biurokracja i siła nabywcza (PPP) zmieniają się raz w roku, więc nie nadają się do codziennego opisu.
