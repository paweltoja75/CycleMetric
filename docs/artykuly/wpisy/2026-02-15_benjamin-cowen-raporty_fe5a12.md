# Macro Risk Memo February 2026

Źródło: Benjamin Cowen: raporty · 2026-02-15 · [oryginał](https://benjamincowen.com/reports/macro-risk-memo-feb-2026) · model: openai/gpt-oss-120b

**Teza:** Środowisko makro w pierwszym kwartale 2026 jest restrykcyjne i wymaga ochrony kapitału oraz selektywnego wdrażania, a szerokie ryzyko spekulacyjne pozostaje ograniczone.
**Nastawienie:** niedzwiedzi · **Horyzont:** miesiące

Benjamin Cowen w raporcie Macro Risk Memo z 15 lutego 2026 ocenia bieżący makro‑regim jak późnokcyklowy, restrykcyjny i ograniczający płynność. Wskazuje, że realne stopy są wysokie, polityka monetarna pozostaje powyżej neutralnego poziomu, a dolar może ponownie się umocnić, co dodatkowo zacieśnia warunki finansowe. Bitcoin, którego cena w raporcie wynosi 69 799 USD, znajduje się w fazie późnokcyklowego spadku i wymaga ostrożnego, selektywnego alokowania kapitału. Autor podkreśla, że bez wyraźnego impulsu płynnościowego lub silnego spadku akcji, ryzyko rozszerzenia się jest ograniczone. W konsekwencji zaleca postawę ochrony kapitału i selektywne inwestycje, dopóki warunki nie staną się bardziej wspierające.

**Na tle danych CycleMetric:** Tekst podkreśla wysoką restrykcyjność i brak impulsu płynnościowego, co jest spójne z aktualnym wysokim wskaźnikiem ryzyka (F&G 13) i niską ceną BTC w CycleMetric, ale różni się pod względem prognozowanej ceny BTC (69 799 USD vs. 46 799 USD).

## Kluczowe punkty
- Restrukturyzacja płynności po zakończeniu luzowania ilościowego w grudniu 2025, ale poziom restrykcyjności pozostaje wysoki.
- Realne stopy są podwyższone, co podnosi koszt kapitału i ogranicza apetyt na ryzyko.
- Silny dolar może dodatkowo zacieśnić globalne warunki płynnościowe.
- Rynek pracy wykazuje rozproszone osłabienie, ale brak masowych zwolnień, co opóźnia przełomowy spadek zatrudnienia.
- Bitcoin osiągnął szczyt w Q4 2025 (69 799 USD) i obecnie znajduje się w fazie późnokcyklowego spadku, wymagając ostrożności.

## Liczby
- S&P 500: 6 836 (15‑02‑2026)
- Gold: 5 042 USD (15‑02‑2026)
- Bitcoin: 69 799 USD (15‑02‑2026)

## Wskaźniki
- **Liquidity Risk Score**: górna ćwiartka historycznego zakresu (regim "tight"/"very tight") · Wskazuje na ograniczoną dostępność płynności, co hamuje szeroką ekspansję ryzyka
- **Real Yield 10‑Year**: elevated (brak liczby) · Podnosi koszt kapitału i zmniejsza atrakcyjność aktywów niegenerujących dochodu, w tym BTC
- **DXY (Dollar Index)**: nieokreślony, ale autor ostrzega przed potencjalnym wzmocnieniem · Silny dolar zwiększa presję na płynność globalną i może obniżać ceny BTC

## Scenariusze
- Jeśli dolar wzmocni się (DXY > aktualny poziom) → spadek BTC
- Jeśli nastąpi wyraźny impuls płynnościowy (Liquidity Risk Score spadnie poniżej dolnej połowy zakresu) → wzrost BTC

## Sugestie dla CycleMetric
- **Makro → Płynność → Stopy i stres**: dodaj przełącznik wyświetlający aktualny Liquidity Risk Score jako liczbową wartość · gdzie: Analiza → Makro → Płynność → Stopy i stres → karta "Liquidity Risk Score" · łączy z: wskaźnik ryzyka w sekcji Ryzyko → Ryzyko · forma: przełącznik/opcja w karcie
- **Makro → Płynność → Stopy i stres**: dodaj serię DXY (darmowe dane z FRED) do istniejącego wykresu DXY w tej karcie · gdzie: Analiza → Makro → Płynność → Stopy i stres → karta "DXY" · łączy z: wskaźnik DXY w sekcji Ryzyko → Sentyment → Dźwignia i opcje · forma: nowa seria na istniejącym wykresie
- **Cykle → Cykle BTC → Cykle BTC**: rozbuduj kartę o sekcję "Historia szczytów/ dołków" z automatycznym zaznaczaniem daty szczytu z raportów Cowena · gdzie: Analiza → Cykle → Cykle BTC → Cykle BTC → karta "Obserwacja dna i szczytu" · łączy z: karta "Poziomy do obserwacji" w Kompas → Teraz · forma: rozbudowa istniejącej karty

## Pomysły
- [wysoki] Wprowadzenie wskaźnika "Liquidity Risk Score" opierającego się na darmowych danych Fed (balance sheet, policy rate) i M2 · dane: FRED (Federal Reserve Economic Data) – balance sheet, policy rate, M2 · gdzie: Analiza → Makro → Płynność → Stopy i stres → nowa karta "Liquidity Risk Score" · łączy z: istniejący wskaźnik ryzyka w sekcji Ryzyko → Ryzyko · forma: nowa karta obok wskazanej
- [sredni] Dodanie automatycznego importu DXY (Dollar Index) z FRED do sekcji Makro → Płynność · dane: FRED – DXY (US Dollar Index) · gdzie: Analiza → Makro → Płynność → Stopy i stres → karta "DXY" · łączy z: wskaźnik DXY w sekcji Ryzyko → Sentyment → Dźwignia i opcje · forma: nowa seria na istniejącym wykresie

## Dane, których brakowało AI
- dokładna wartość Liquidity Risk Score (liczbowo) · po co: ocena, czy warunek "Score < dolna połowa" jest spełniony · źródło: FRED – dane o bilansie Fed, realne stopy i M2 (można wyliczyć)

_Notatkę zrobił automat artykułów (Groq). Liczby warto sprawdzić w oryginale._
