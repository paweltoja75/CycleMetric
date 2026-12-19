# Krytyczny przegląd aplikacji (19.12.2026)

Prośba Saz: spojrzeć na CycleMetric jak analityk wysokiego szczebla i zaproponować, co poprawić, dodać,
usunąć, przenieść i lepiej zorganizować. **To propozycja do zatwierdzenia, nic nie jest jeszcze wdrożone.**
Wszystko według `CLAUDE.md` („integruj, nie dokładaj”): żadnej nowej zakładki, raczej mniej kart niż więcej.

Równolegle powstaje dzielony Start z **agregatem rynku** (6 filarów: cena BTC, on-chain, nastroje, płynność,
stres i recesja, cykl; średnia 0–1). Ten przegląd go nie dubluje, tylko ustawia wokół niego resztę.

## Diagnoza w trzech zdaniach

1. **Danych jest dużo i są dobre, ale aplikacja mówi kilkoma głosami naraz.** Jest pięć liczb „ogólnych”
   w różnych skalach i sześć miejsc z podsumowaniem dnia. Początkujący nie wie, której wierzyć.
2. **Brakuje hierarchii.** Każda karta jest równie głośna. Analityk czyta od góry: jedna liczba → 2–3 filary →
   składniki → surowe wykresy. U nas ta piramida istnieje w kodzie (Kompas), ale nie w układzie.
3. **Za mało „dla mnie”, za mało „skąd wiadomo”.** Aplikacja rzadko mówi, co to znaczy dla mojego planu,
   i rzadko pokazuje, jak często dany sygnał miał rację w historii.

## 1. Spójność i błędy (małe, bezpieczne, od razu)

| Co | Gdzie | Poprawka |
|---|---|---|
| „Dziś w skrócie” pisze **„Ryzyko Power Law”**, a liczba pochodzi z wybranego modelu (domyślnie w stylu Cowena) | `src/features/start/todayView.ts:28`, `src/math/realReadings.ts:53` (karmione `riskNow` z `liveModel.ts:110`) | Nazwa z wybranego modelu |
| **Trzy różne skale tej samej liczby ryzyka**: etykiety „Niskie < 0,30 / Umiarkowane < 0,60” (`shell.js:6`), pasma DCA (kupno < 0,45, HOLD 0,45–0,55), strefy powiadomień (głęboka akumulacja … wysokie) | shell.js, todayView.ts, notify | Jedna skala 5 stref z kolorami w jednym pliku, używana wszędzie |
| Mapa cieplna liczy ryzyko **Power Law**, choć główne ryzyko jest w stylu Cowena | `src/features/risk/heatmapView.ts` | Model z wyboru użytkownika |
| Martwy kod z makiety: losowe świece `chartSvg`, ilustracyjne sinusy `cycl`, `mcard`, nieużywane `rows` w Centrum danych, toast „Wybrano … (demo)” | `src/ui/shell.js` | Usunąć |
| Przełącznik **„Samouczek”** w Pomocy nic nie robi | `shell.js` (helpcard) | Podpiąć albo usunąć |
| Radar bez danych pokazuje zmyślone zdanie „Cena testuje pasmo 20W/21W.” | `shell.js` (radar) | Pokazać „brak danych” albo schować kartę |
| Gdy FRED nie odpowiada (np. świeża instalacja), karty makro to ściana kresek „brak danych” | Płynność, Stopy, Krzywa, Stres (widać w przeglądzie CI) | Jedno zdanie „FRED nie odpowiada, ostatnie dane z …” zamiast 15 pustych wierszy |

## 2. Jeden głos: hierarchia wskaźników

**Problem:** dziś obok siebie żyją: Ryzyko (model ceny, 0–1), Indeks syntezy (−100…+100), Ryzyko łączne
„łódka” (0–1), Ryzyko płynności „przypływ” (0–1), Faza cyklu (%), a za chwilę Agregat rynku (0–1).

**Propozycja:** piramida, którą widać w układzie.

- **Góra (Start):** Agregat rynku jako jedyna liczba nagłówkowa + **rozrzut filarów** (np. „filary zgodne”
  albo „łódka tania, przypływ ciasny”). Średnia ukrywa rozbieżności, a rozbieżność to najcenniejsza informacja.
- **Filary (Kompas):** łódka, przypływ, cykl. Każdy z odnośnikiem do składników.
- **Składniki i wykresy:** Ryzyko, Sentyment, On-chain, Makro, Cykle (bez zmian).
- **Indeks syntezy** schodzi ze Startu i staje się składnikiem „struktura techniczna” w filarze ceny
  (dziś liczony głównie z tych samych średnich co ryzyko, więc dubluje).
- Każda karta składnika dostaje mały dopisek „składnik łódki · waga 30%”, żeby było jasne, co na co wpływa.

## 3. Jedno podsumowanie dnia zamiast sześciu

Dziś: Rano w 30 s (Start), Dziś w skrócie (Start), Radar strukturalny (Start), Memo dnia (Kompas),
pasek alertów, ostatnia notatka BRIEF (Start).

**Propozycja:** jeden silnik = **Memo dnia**, trzy formy:
- Start: 3 zdania + „Co się zmieniło od wczoraj” (to już liczy Memo),
- Kompas: pełne Memo,
- „Rano w 30 s”: czyta na głos to samo Memo (bez osobnego tekstu).

Usunąć ze Startu: **Dziś w skrócie**, **Radar strukturalny**, **Ostatnia notatka BRIEF** (zostaje przycisk
„+ Zapisz migawkę”). Pasek alertów: maksymalnie 3 najważniejsze, ułożone wg wagi.

## 4. Personalizacja: „co to znaczy dla mnie”

- **„Mój plan dziś”** na górze Startu: łączy kartę Dynamic DCA, skrót Kuli Śnieżnej i „DCA dziś” z Rejestru
  (dziś ta sama sugestia jest w 4 miejscach). Treść: czy dziś dzień zakupu, kwota z pasma, ile kupiono w miesiącu
  wobec planu, średnia cena wobec obecnej, postęp do celu. Jedna karta zamiast trzech.
- **Profil inwestora ustawia też Start**: początkujący dostaje spokojną gęstość i ukryte instrumenty dla
  zaawansowanych (dźwignia, opcje, krzywa), zaawansowany pełną. Dziś profil zmienia tylko strategię.
- **Lekcja przy karcie**: przy trudnych kartach (krzywa, MVRV, DVOL) link „?” do konkretnej lekcji Akademii.

## 5. Wiarygodność: „skąd wiadomo”

- **Skuteczność sygnałów**: każdy warunek z Obserwacji dna i szczytu oraz każdy alert Startu pokazuje,
  ile razy wystąpił w historii i jaki był średni wynik BTC po 90/180/365 dniach. Mamy to tylko dla F&G ≤ 10.
  Bez tego lista warunków to opinia, z tym to narzędzie analityka.
- **Scenariusze z wyzwalaczami z danych**: dziś prawdopodobieństwa ustawia się suwakiem. Propozycja: każdy
  scenariusz ma warunek z danych (np. „ryzyko łączne > 0,6”, „krzywa wraca nad zero”), który aplikacja sama
  odhacza. Łączy to Raporty z Obserwacją dna/szczytu.
- **Świeżość przy liczbie**: wiek danych przy każdej liczbie nagłówkowej, ostrzeżenie, gdy seria jest starsza
  niż jej normalne opóźnienie publikacji.

## 6. Porządek układu (przesunięcia, bez nowych zakładek)

| Zmiana | Dlaczego |
|---|---|
| **Akademia** z Kompasu do Raportów: „Trening i bot” → „Nauka i trening” (Lekcje, Wnioski ITC, Decyzja w ciemno, Market Replay, Bot) | Kompas ma być do decyzji, nie do nauki. Nauka i gry treningowe to jedna rodzina. *Wymaga zgody Saz (zmiana podzakładki).* |
| **Jeden zegar cyklu**: kafelek „Faza cyklu” (Start), wiersz „Zegar cyklu” w Szczegółach wyceny, karta „Zegar cyklu” i „Gdzie jesteśmy” w Cyklach | Ta sama informacja w czterech miejscach. Zostaje „Gdzie jesteśmy” z tarczą; reszta linkuje. |
| **Mapa cykli**: „Fale cykli” i „Katalog cykli” w jedną kartę z przełącznikiem „Fazy teraz / Katalog” | Dwie karty o tych samych cyklach. |
| **Ryzyko w czasie** (6/6, na limicie): „Pasma” rozdzielić: ceny dla poziomów ryzyka do „Poziomów do obserwacji”, czas w pasmach do „Historii i średnich” | Zwalnia miejsce, ceny-klucze w jednym miejscu. |
| **Kalkulator** z Kompasu do karty „Mój plan dziś” | Ilość BTC za kwotę to część planu, nie analizy. |
| **Ustawienia w jednym miejscu**: zębatka (gęstość, język, wyciąg AI, kopia) i Więcej → Ustawienia (Strategia, Powiadomienia, Pulpit, Dane, Co nowego) to dziś dwa miejsca | Zębatka otwiera Więcej → Ustawienia. „Pulpit” (profile Terminal/Makro/…) scalić z gęstością Startu: Spokojny / Standard / Pełny / Własny. |
| **Kolejność dołków**: jej wynik jako wiersz w Obserwacji dna | Potwierdzenie w istniejącej liście, wykres zostaje. |

## 7. Dług techniczny

- `src/ui/shell.js` to 54 kB długich jednolinijkowców z resztkami makiety. Start i nagłówki przenieść do modułów
  TypeScript (było na liście od 16.12). Ułatwi to każdą zmianę Startu, także agregatu.

## Proponowana kolejność (paczki do zatwierdzenia)

1. **Spójność i błędy** (punkt 1). Mała, bezpieczna, jeden PR.
2. **Jeden głos i jedno podsumowanie** (punkty 2, 3), po wejściu agregatu rynku.
3. **Personalizacja** (punkt 4).
4. **Wiarygodność** (punkt 5): skuteczność sygnałów, scenariusze z wyzwalaczami.
5. **Porządek układu** (punkt 6), w tym Akademia → Raporty po zgodzie.
6. **Dług techniczny** (punkt 7), najlepiej razem z paczką 2.

Czego **nie** proponuję: nowych źródeł danych i nowych wskaźników. Aplikacji nie brakuje danych,
brakuje jej porządku w tym, co już ma.
