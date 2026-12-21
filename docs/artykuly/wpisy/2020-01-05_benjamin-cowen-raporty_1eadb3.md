# Bitcoin Letters (2020)

Źródło: Benjamin Cowen: raporty · 2020-01-05 · [oryginał](https://benjamincowen.com/reports/bitcoin-letters-2020) · model: openai/gpt-oss-120b

**Teza:** W miarę dojrzewania Bitcoina zwroty marginalne maleją, a zmienność spada, co wymaga zarządzania ryzykiem opartego na reżimach ryzyka, a nie na narracjach cenowych.
**Nastawienie:** neutralny · **Horyzont:** miesiące / cykl

Raport z początku 2020 roku podkreśla, że wraz z dojrzewaniem Bitcoina maleją zwroty marginalne i spada zmienność, co wymusza zmianę podejścia do zarządzania ryzykiem. Autor odrzuca prognozowanie krótkoterminowych ruchów cenowych na rzecz identyfikacji reżimów ryzyka, w których stosunek zwrotu do ryzyka jest bardziej korzystny. W raporcie wprowadzono ramy oparte na zwrotach czasowych, trendzie logarytmicznego wzrostu i miarach zmienności, aby ocenić pozycję Bitcoina w szerszym kontekście rynkowym. Zauważono, że od 2020 roku struktura rynku uległa zmianie – pojawiły się głębsze rynki instrumentów pochodnych i większa wrażliwość makro, ale kluczowe koncepcje ryzyka i zmniejszania zwrotów pozostają aktualne. Autor zachęca do redukcji ekspozycji w okresach podwyższonego ryzyka i zwiększania jej, gdy oczekiwane długoterminowe wartości rosną.

**Na tle danych CycleMetric:** Tezy raportu o malejących zwrotach i spadającej zmienności są spójne z aktualnym stanem rynku w CycleMetric (niska cena względem średniej 200‑tygodniowej, wysoki poziom strachu). Nie ma istotnych rozbieżności, jedynie brak szczegółowych liczbowych wskaźników w raporcie, które aplikacja już posiada.

## Kluczowe punkty
- Zmienność Bitcoina systematycznie maleje, co obniża marginalny zwrot na jednostkę ryzyka
- Autor proponuje ramy oparte na reżimach ryzyka zamiast prognozowania konkretnych poziomów cenowych
- Rynek od 2020 roku stał się bardziej zależny od instrumentów pochodnych i czynników makroekonomicznych
- Kluczowe miary to realized price, liczba miesięcy poniżej tego poziomu w poprzednich bessach oraz kompresja zmienności
- Strategia polega na ograniczaniu ekspozycji w wysokich reżimach ryzyka i zwiększaniu w korzystnych reżimach

## Liczby
- (brak)

## Wskaźniki
- **Realized price**: brak konkretnej wartości w raporcie · Dłuższy okres poniżej realized price wskazuje na wyższe ryzyko i niższą atrakcyjność inwestycyjną
- **Volatility compression**: brak liczbowego wskaźnika · Mniejsza zmienność sugeruje stabilizację rynku, ale jednocześnie obniża potencjalny zwrot marginalny
- **Risk‑adjusted return regime**: brak konkretnej klasyfikacji · Identyfikacja reżimu pozwala na dynamiczne dostosowanie ekspozycji – zwiększenie w reżimach o wysokim stosunku zwrot/ryzyko, redukcję w odwrotnych

## Scenariusze
- (brak)

## Sugestie dla CycleMetric
- **Ryzyko**: dodaj przełącznik "Reżim ryzyka" z opcjami: wysoki, średni, niski, oparty na połączeniu realized price, volatility compression i risk metric · gdzie: Analiza → Ryzyko → Ryzyko → Ryzyko w czasie · łączy z: Wskaźnik ryzyka, DCA ważone ryzykiem · forma: przełącznik w istniejącej karcie
- **On-chain i ETF**: rozbuduj kartę "Realized price" o wykres miesięcznej liczby dni poniżej tego poziomu oraz historię bear marketów · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: MVRV Z‑Score, Koszt nabycia holderów · forma: nowa seria na istniejącym wykresie
- **Cykle**: dodaj sekcję "Reżimy cyklu" prezentującą prawdopodobieństwo korzystnego reżimu na podstawie historycznych wskaźników (volatility, realized price) · gdzie: Analiza → Cykle → Gdzie jesteśmy · łączy z: Zegar cyklu, Porównywarka cykli BTC · forma: rozbudowa istniejącej karty

## Pomysły
- [wysoki] Wprowadzenie wskaźnika "Realized Price Gap" – różnicy między bieżącą ceną a realized price, z darmowymi danymi z CoinMetrics · dane: CoinMetrics (free tier) · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: MVRV Z‑Score · forma: nowa seria na istniejącym wykresie
- [sredni] Dodanie opcji wyświetlania "Kompresji zmienności" – 30‑dniowa zmienność / 90‑dniowa zmienność, darmowe dane z Binance API · dane: Binance public API · gdzie: Analiza → Ryzyko → Ryzyko → Wskaźnik ryzyka · łączy z: Wskaźnik ryzyka · forma: przełącznik/opcja w karcie

## Dane, których brakowało AI
- szczegółowa historia realized price oraz liczba miesięcy poniżej tego poziomu w poprzednich bessach · po co: lepsza ocena reżimów ryzyka i porównanie z aktualnym stanem rynku · źródło: CoinMetrics (free tier)
- historical volatility (30‑d, 90‑d) dla BTC · po co: obliczenie wskaźnika kompresji zmienności używanego w raporcie · źródło: Binance public API

_Notatkę zrobił automat artykułów (Groq). Liczby warto sprawdzić w oryginale._
