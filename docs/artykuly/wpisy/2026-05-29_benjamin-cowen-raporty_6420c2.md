# Asymmetric Tail Curvature in Bitcoin Price Quantiles

Źródło: Benjamin Cowen: raporty · 2026-05-29 · [oryginał](https://benjamincowen.com/reports/asymmetric-tail-curvature-in-bitcoin-price-quantiles) · model: openai/gpt-oss-120b

**Teza:** Asymetryczna krzywizna ogonów rozkładu cen Bitcoina lepiej opisuje historyczne zachowanie cen niż tradycyjne modele jednorodnej elastyczności.
**Nastawienie:** niedzwiedzi · **Horyzont:** cały okres 2010‑2026 (cztery cykle halvingu)

Artykuł wprowadza asymetryczną kwadratową regresję kwantylową, pozwalającą na odrębne krzywizny ogonów rozkładu cen Bitcoina. Autor znajduje istotną asymetrię Δb = -0.302, przy czym krzywizna górnego ogona (bᴴᴵ = -0.326) jest statystycznie istotna, a dolnego (bᴸᴼ = -0.024) nieodróżnialna od zera. Tradycyjne modele (OLS power‑law, S2F, S2FX) wykazują systematyczne, optymistyczne błędy prognoz, nawet do +1 699 %. Asymetryczna specyfikacja redukuje błąd check‑loss w górnym ogonie o 26‑29 % w porównaniu do liniowego modelu. Wyniki sugerują, że spekulacyjny górny ogon jest coraz bardziej „ściśliwy”, co może tłumaczyć spadek cen względem długoterminowych średnich. Autor podkreśla, że parametry krzywizny są identyfikowane na całej próbce czterech cykli halvingu, a nie na podokresach.

**Na tle danych CycleMetric:** (brak)

## Kluczowe punkty
- Δb = bᴴᴵ − bᴸᴼ = -0.302, przy czym bᴴᴵ = -0.326 jest istotne statystycznie, a bᴸᴼ = -0.024 nieodróżnialne od zera.
- Trzy popularne modele (OLS power‑law, S2F, S2FX) mają systematyczny optymistyczny błąd prognozy: +32.1 %, +294.5 % i +1 699 % odpowiednio.
- Asymetryczna specyfikacja zmniejsza check‑loss w górnym ogonie o 26.7‑29.1 % przy kwantylach Q75‑Q99.
- Testy bootstrap wykazują istotność asymetrii (p‑wartość pełnego bootstrapu = 0.012, skoncentrowane ≤0.006).
- Model jest oparty na 5 788 dziennych obserwacjach od 2010 do 2026 i obejmuje cztery cykle halvingu.
- Dolny ogon zachowuje się prawie liniowo, co wspiera wcześniejsze modele power‑law dla niskich kwantyli.
- Metodologia jest przenośna na inne długoterminowe procesy cenowe, gdzie strukturalne i spekulacyjne reżimy różnią się w ogonach.

## Liczby
- Δb (różnica krzywizny): -0.302 (2026‑05‑29)
- bᴴᴵ (krzywizna górnego ogona): -0.326 (2026‑05‑29)
- bᴸᴼ (krzywizna dolnego ogona): -0.024 (2026‑05‑29)
- Pełny bootstrap p‑value: 0.012
- Skoncentrowany bootstrap p‑value (14‑90 dni): ≤0.006
- Check‑loss improvement (Q75‑Q99): +26.7 % do +29.1 %
- Geometric mean error OLS power‑law (2019‑2026): +32.1 %
- Geometric mean error S2F (2019‑2026): +294.5 %
- Geometric mean error S2FX (2019‑2026): +1 699 %
- Liczba obserwacji dziennych: 5 788 (2010‑2026)

## Wskaźniki
- **Δb (asymetryczna krzywizna)**: -0.302 · Ujemna wartość wskazuje silniejszą krzywiznę górnego ogona, co sugeruje malejącą zdolność spekulacyjnego kapitału do wywoływania dużych ruchów cenowych
- **bᴴᴵ (krzywizna górnego ogona)**: -0.326 · Statystycznie istotna, wskazuje na coraz mniejsze przyrosty cen przy rosnącym kapitale spekulacyjnym
- **bᴸᴼ (krzywizna dolnego ogona)**: -0.024 · Nieodróżnialny od zera, co oznacza prawie liniowy zachowanie przy spadkach cen

## Scenariusze
- Jeśli Δb < -0.25 → Spadkowy scenariusz – dalsze osłabienie ceny BTC
- Jeśli Δb > -0.05 → Neutralny scenariusz – brak wyraźnej asymetrii, ceny mogą oscylować wokół średniej 200‑tygodniowej

## Sugestie dla CycleMetric
- (brak)

## Pomysły
- (brak)

## Dane, których brakowało AI
- (brak)

_Notatkę zrobił automat artykułów (Groq). Liczby warto sprawdzić w oryginale._
