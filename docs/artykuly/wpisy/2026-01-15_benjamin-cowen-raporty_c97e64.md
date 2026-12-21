# Crypto Macro Risk Memo - Q1 2026

Źródło: Benjamin Cowen: raporty · 2026-01-15 · [oryginał](https://benjamincowen.com/reports/crypto-macro-risk-memo-q1-2026) · model: openai/gpt-oss-120b

**Teza:** Bitcoin znajduje się w późnokcyklowym, ryzykownym środowisku apatii, co wymaga ochrony kapitału i ostrożnych, taktycznych pozycji.
**Nastawienie:** niedzwiedzi · **Horyzont:** miesiące

Memo z 15 stycznia 2026 r. opisuje, że Bitcoin po szczycie w Q4 2025 wszedł w fazę późnokcyklowego trawienia, napędzaną apatią uczestników, ograniczoną płynnością i dystrybucją przez długoterminowych posiadaczy. Autor wskazuje, że obecny klimat jest „risk‑off”, co uzasadnia postawę ochrony kapitału i jedynie taktyczne pozycje. Podobieństwa do połowy 2019 r. – słaba szerokość rynku, niska aktywność społeczna i brak euforii – sugerują, że dalsze wzrosty będą krótkotrwałe, a strukturalny upside pozostaje ograniczony do momentu odnowienia płynności i uczestnictwa. Autor podkreśla, że model ryzyka on‑chain nie osiągnął poziomu euforii, co potwierdza fazę dystrybucji.

**Na tle danych CycleMetric:** Tezy Cowena (ryzyko‑off, niska szerokość rynku, apatia) są spójne z aktualnym stanem CycleMetric (F&G 14, dominacja 54 %, cena 46 k poniżej 200‑tygodniowej średniej). Różnica polega jedynie na wycenie – autor używa ceny ~97 k, co odzwierciedla szczyt z Q4 2025, natomiast obecna cena jest niższa, co potwierdza jego prognozę dalszych spadków.

## Kluczowe punkty
- Szczyt BTC w Q4 2025 był napędzany apatią, a nie euforią, co ogranicza szerokość rynku.
- Warunki makro – ograniczona ekspansja płynności i zakończenie luzowania ilościowego w grudniu 2025 – przypominają sytuację z 2019 r.
- Model ryzyka on‑chain nie osiągnął euforycznego poziomu, wskazując na dystrybucję przez długoterminowych holderów.
- Indeks Social Risk Index wykazuje najniższe wartości w historii względem ceny, potwierdzając brak szerokiego zainteresowania.
- Rynkowe wskaźniki (F&G 14 – skrajny strach) oraz niska dominacja BTC (54 %) potwierdzają klimat risk‑off.
- Rallye będą raczej taktyczne niż początek nowego, trwałego trendu byczego.

## Liczby
- Cena BTC (referencyjna): 97 153 USD (15 01 2026)
- Data szczytu BTC: Q4 2025
- Data zakończenia luzowania ilościowego (QT): grudzień 2025
- F&G Index: 14 (Extreme Fear, 2026‑12‑21)
- Dominacja BTC: 54.2 % (2026‑12‑21)

## Wskaźniki
- **Social Risk Index**: najniższy w historii względem ceny · Wskazuje na apatię rynku i ograniczoną szerokość uczestnictwa
- **On‑chain Composite Risk Model**: poziom poniżej euforii, w strefie dystrybucji · Potwierdza fazę późnokcyklowego rozproszenia i brak silnego popytu marginalnego
- **Advance‑Decline Index (crypto breadth)**: niskie wartości, wskazujące słabą szerokość rynku · Dodatkowy sygnał ryzyka, podobny do Social Risk Index

## Scenariusze
- Jeśli btc_ryzyko > 0.6 → Możliwość krótkotrwałych rallye, ale strukturalny trend pozostaje risk‑off
- Jeśli realna_10y < 0.5 i plynnosc_ryzyko < 0.3 → Poprawa makro‑płynności może umożliwić przejście do fazy byczej

## Sugestie dla CycleMetric
- **Ryzyko → On-chain i ETF → Szczegóły on-chain**: Rozbudowa karty o wykres Social Risk Index z możliwością nakładania na wykres ceny · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: On-chain Composite Risk Model · forma: rozbudowa istniejącej karty
- **Ryzyko → Sentyment → Nastroje**: Nowy przełącznik „Social Risk” w sekcji Nastroje · gdzie: Analiza → Ryzyko → Sentyment → Nastroje · łączy z: F&G Index · forma: przełącznik/opcja w karcie
- **Kompas → Teraz → Szczegóły**: Dodanie krótkiego podsumowania „Post‑Cycle Digestion” z odnośnikiem do analogii 2019 · gdzie: Analiza → Kompas → Teraz → Szczegóły · łączy z: Obserwacja dna i szczytu · forma: nowa seria na istniejącym wykresie

## Pomysły
- [wysoki] Integracja darmowego wskaźnika Social Risk Index z danych LunarCRUSH (API darmowe do 500 zapytań/dzień) · dane: LunarCRUSH API · gdzie: Analiza → Ryzyko → Sentyment → Nastroje · łączy z: F&G Index · forma: rozbudowa istniejącej karty
- [sredni] Uzupełnienie On‑chain Composite Risk Model o darmowe dane z Glassnode (free tier) – realized price, cost basis dispersion, HODL waves · dane: Glassnode Free API · gdzie: Analiza → Ryzyko → On-chain i ETF → Szczegóły on-chain · łączy z: On-chain Composite Risk Model · forma: nowa seria na istniejącym wykresie

## Dane, których brakowało AI
- Aktualny poziom Social Risk Index · po co: Porównanie z historycznymi minimami i weryfikacja apatii rynku · źródło: LunarCRUSH API

_Notatkę zrobił automat artykułów (Groq). Liczby warto sprawdzić w oryginale._
