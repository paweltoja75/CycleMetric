# Macro Risk Memo (May 2026)

Źródło: Benjamin Cowen: raporty · 2026-05-18 · [oryginał](https://benjamincowen.com/reports/macro-risk-memo-may-2026) · model: openai/gpt-oss-120b

**Teza:** Gospodarka USA wykazuje późnokcyklową rezyliencję, ale rosnąca inflacja może doprowadzić do pułapki, w której Fed będzie zmuszony wybierać między rynkiem pracy a stabilnością cen.
**Nastawienie:** neutralny · **Horyzont:** 1-2 lata

Raport Benjamina Cowena z 18 maja 2026 r. ocenia obecną sytuację makroekonomiczną jako późnokcyklową rezyliencję przy jednoczesnym powrocie presji inflacyjnej. Autor podkreśla, że rynek pracy pozostaje względnie stabilny, a wskaźniki zatrudnienia nie wykazują gwałtownego pogorszenia, co hamuje natychmiastowy recesyjny zwrot. Jednocześnie rosną ceny ropy i producentów, co może wywołać podażowo‑napędzaną inflację, utrudniającą Fedowi jednoczesne wsparcie rynku pracy i cen. Cowen prognozuje, że pełny koniec cyklu może nastąpić dopiero za 1‑2 lata, a w krótkim terminie zaleca defensywną pozycję z taktycznym wykorzystaniem słabości rynku. Wskazuje na potrzebę monitorowania początkowych roszczeń o zasiłek, wskaźników otwarć miejsc pracy oraz dynamiki inflacji, aby ocenić, czy gospodarka przejdzie w fazę samonapędzającej się recesji.

**Na tle danych CycleMetric:** (brak)

## Kluczowe punkty
- Rynek pracy pozostaje stosunkowo odporny – początkowe roszczenia o zasiłek wynoszą 211 tys., a wskaźniki zatrudnienia nie wykazują gwałtownego spadku.
- Inflacja zaczyna ponownie rosnąć, napędzana głównie przez ceny energii i producentów, co zwiększa ryzyko późnokcyklowej stagnacji.
- Polityka Fed pozostaje restrykcyjna, a jednoczesne utrzymanie wysokich stóp procentowych i rosnącej inflacji może stworzyć tzw. "late‑cycle trap".
- Ceny aktywów pozostają wysokie – S&P 500 ≈ 7 378, złoto ≈ 4 542 USD, Bitcoin ≈ 76 433 USD.
- Autor prognozuje, że pełny koniec cyklu może nastąpić dopiero za 1‑2 lata, zalecając defensywną pozycję z taktycznym wykorzystaniem słabości rynku.

## Liczby
- S&P 500: 7,378 (May 18, 2026)
- Gold: $4,542 (May 18, 2026)
- Bitcoin: $76,433 (May 18, 2026)
- Initial claims: 211k (May 2026)

## Wskaźniki
- **btc_cena**: 76,433 · Wysoka cena wskazuje na utrzymującą się wycenę aktywów, co wspiera defensywną postawę, ale jednocześnie podkreśla ryzyko korekty przy dalszej inflacji

## Scenariusze
- Jeśli inflacja CPI roczna > 3% i initial_claims > 250k → spadek ceny BTC i zwiększone ryzyko recesji
- Jeśli inflacja CPI roczna < 2% i initial_claims stabilne < 200k → utrzymanie wysokiej ceny BTC i dalsza rezyliencja rynku

## Sugestie dla CycleMetric
- **Makro → Płynność**: Dodaj wskaźnik "Inflacja energii (EIA)" jako dodatkową serię w wykresie płynności · gdzie: Analiza → Makro → Płynność · łączy z: Płynność netto Fed · forma: nowa seria na istniejącym wykresie
- **Ryzyko → Ryzyko**: Wprowadź dodatkowy parametr "Late‑Cycle Risk" oparty na kombinacji CPI i initial claims · gdzie: Analiza → Ryzyko → Ryzyko · łączy z: Wskaźnik ryzyka · forma: rozbudowa istniejącej karty
- **Cykle → Gdzie jesteśmy**: Uzupełnij opis aktualnego etapu o wskaźnik "Late‑Cycle Fragility" wyliczany z danych inflacji i rynku pracy · gdzie: Analiza → Cykle → Gdzie jesteśmy · łączy z: Zegar cyklu · forma: przełącznik/opcja w karcie

## Pomysły
- [wysoki] Dodanie wykresu początkowych roszczeń o zasiłek (initial claims) jako wskaźnika wczesnego ostrzegania recesji · dane: US Department of Labor (FRED) · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: Wykres ryzyka · forma: nowa seria na istniejącym wykresie
- [sredni] Wprowadzenie wskaźnika "Inflacja energii" (EIA) jako komponentu oceny późnokcyklowej inflacji · dane: U.S. Energy Information Administration (EIA) · gdzie: Analiza → Makro → Płynność · łączy z: Płynność netto Fed · forma: nowa seria na istniejącym wykresie

## Dane, których brakowało AI
- (brak)

_Notatkę zrobił automat artykułów (Groq). Liczby warto sprawdzić w oryginale._
