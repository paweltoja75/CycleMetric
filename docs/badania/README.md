# Badania: skąd bierze się zależność

Pomysł Saz (26.12.2026): gdy ktoś w filmie powie „w latach midterm dno wypada koło Świąt”, nie zapisujemy tego jako sugestii. Pytamy **dlaczego**.
Pisze to `scripts/badania/analyze.py` w GitHub Actions (`badania-watcher.yml`), głównie na darmowych modelach OpenRouter.

1. Model wybiera jedną zależność z nowych filmów i artykułów. Wymyśla 3–4 przyczyny z różnych dziedzin (psychologia, zakupy, podatki, polityka, płynność) i kontrtezę.
2. Skrypt szuka prac w OpenAlex, a w razie odmowy w Crossref. Obie bazy działają bez klucza. Model nie podaje prac z pamięci.
3. Model mówi, które prace są za, a które przeciw, i cytuje zdanie ze streszczenia. **Praca bez prawdziwego cytatu wypada**, sprawdza to skrypt.
4. Drugi model odrzuca naciągane przypisania. Stan przyczyny („badania wspierają / podważają / się spierają / przypuszczenie”) liczy skrypt.
5. Powstaje 0–2 sugestii danych, które pokażą, czy przyczyna teraz działa. Idą na wspólną listę Sugestie i przechodzą tę samą ocenę co inne.

Raz w tygodniu dochodzi wpis „Nowe badania” (arXiv i OpenAlex, ostatnie 45 dni).

Limity: do 3 tez na dobę (`NA_DOBE`), ok. 3 zapytania na tezę. OpenRouter daje 50 darmowych zapytań na dobę, wspólnych z pisaniem kodu.
Gemini zostaje filmom, tu wchodzi tylko model „lite”, gdy reszta nie odpowiada.

Pliki: `feed.json` (czyta go aplikacja, 40 ostatnich), `stan.json` (zbadane tezy, licznik dnia). Wpis z `"modele": ["Claude"]` zrobił ręcznie Claude na tych samych zasadach.
Wyłącznik: Actions → „Automat badań” → „…” → Disable workflow. Testy: `python3 scripts/badania/test_badania.py`.
Granice: model widzi streszczenia, nie całe prace. Większość badań dotyczy akcji, więc każda praca ma napis, czego dotyczyła.
