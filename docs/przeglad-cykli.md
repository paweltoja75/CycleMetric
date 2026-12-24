# Przegląd cykli: co zostaje, co przerobić, co usunąć

Zasada Saz (24.12.2026): aplikacja jest do danych, wskaźników i wykresów, a nie do trzymania informacji o jednej bessie.

## Przy każdej nowej rzeczy

- Nic nie może działać tylko przy dzisiejszej cenie. Zamiast „45–50 tys. USD”: odległość od szczytu cyklu, wielokrotność ceny
  realizowanej lub średniej 200-tygodniowej, percentyl, strefa ryzyka 0–1. To samo ma działać przy 50 tys. i przy 250 tys. USD.
- Daty szczytów, den i halvingów bierzemy z danych (`src/math/cycleStats.ts`), nie wpisujemy na stałe.

## Co 4 lata, rok przed halvingiem

Termin wybrał Saz (24.12.2026): 3 lata po halvingu znany jest zwykle i szczyt, i dno cyklu, więc widać uczciwie, co się sprawdziło.
Ranking trafności sygnałów jest w aplikacji: Kompas → Dno i szczyt. Przegląd bierze go pod uwagę, ale ocenia tylko rzeczy przywiązane do
jednego cyklu. **Wskaźniki, ich składniki i dane zawsze zostają**, także te o słabej trafności: następna bessa nie musi być taka sama.

| Kiedy | Co się dzieje |
|---|---|
| teraz (12.2026) | Lista startowa. Każdą rzecz próbujemy **przerobić**, żeby działała w każdym cyklu. |
| ok. 04.2027 i ok. 2031 | Sprawdzenie, czy przerobione działa. Co nie działa, dostaje kolejną przeróbkę, nic nie znika. |
| ok. 2035 | Co nie sprawdziło się na wszystkich przeglądach przez co najmniej 8 lat, trafia na listę **do usunięcia**. Usuwa się po zgodzie Saz. |

Rzecz dopisana później ma własne 8 lat od pierwszego przeglądu, na którym się nie sprawdziła.

Przestarzałe dane automat co kwartał próbuje naprawić (`docs/automat.md`). Też nie znikają wcześniej niż po 8 latach bez danych i bez zgody Saz.

## Jak to działa

`scripts/automat/cykle.py` uruchamia się z przeglądem tygodnia i sam liczy, czy nadszedł termin. Wtedy zakłada zgłoszenie
„[Sugestia przegląd cyklu ROK]”: przeróbki idą od razu do automatu, usunięcia czekają na etykietę `wdrazaj`. Lista startowa: `docs/przeglad-cykli.json`.
