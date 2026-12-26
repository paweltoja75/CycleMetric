# Automat: darmowe modele piszą propozycje, Claude sprawdza

Od 26.12.2026 (decyzja Saz) automat **niczego nie scala i nie wydaje**. Działa w GitHub Actions na darmowych modelach AI.

```
film / artykuł → sugestia → „Akceptuj” w aplikacji (issue) → darmowe AI pisze kod → testy → propozycja na gałęzi
                                                                    → Claude sprawdza i poprawia → PR → scala Saz → nowa wersja
```

## Pisanie propozycji (`automat-sugestie.yml`)

Rusza po zaakceptowaniu sugestii i co godzinę, żeby złapać odnowiony limit.

1. Bierze zgłoszenia właściciela `[Sugestia …]`, od najstarszego, bez tych z etykietą `claude`. Pakiet dzieli na punkty, do 3 na przebieg.
2. Model dostaje mapę aplikacji i zasady z `CLAUDE.md`, wybiera pliki i pisze zmianę z testem. Widzi też 40 ostatnich nowości i czekające propozycje, żeby nie robić drugi raz tego samego. Gdy aplikacja już to ma albo nie ma darmowych danych, pomija punkt i pisze dlaczego.
3. Typy, wszystkie testy i budowanie. Po błędzie model poprawia kod, najwyżej 5 razy. Potem inny model ocenia zmianę jak recenzent, a werdykt małego recenzenta (zgodę i odrzucenie) sprawdza drugi, mocniejszy model.
   Formalne pomyłki (dopisek do słownika nie tam, gdzie trzeba, zajęta nazwa testu, inne wcięcia we fragmencie) naprawia skrypt, bez zużywania próby.
   Przyczyny nieudanych prób trafiają na listę lekcji, którą AI czyta przed następną sugestią.
4. Gotowe punkty lądują na gałęzi `automat/propozycja-<nr przebiegu>`, każdy jako osobny commit bez zmian wersji. Karty otwierają się w przeglądarce przed zmianą i po niej.
5. Lista propozycji jest w `propozycje.json` na gałęzi `automat-stan`. Obok kodu ma rozpoznanie: plan, pliki, podobne karty, dane, ryzyka i zarzuty recenzenta. Gdy kod się nie udał, zostaje samo rozpoznanie z przyczyną. Czeka najwyżej 10 naraz (`NAJWYZEJ` w `propozycje.py`), potem automat przestaje pisać. Zamknięcie zgłoszenia zdejmuje jego propozycje z listy.

Jak Claude je sprawdza: `CLAUDE.md`, „Automat sugestii”. Bez Claude'a propozycje po prostu czekają, a aplikacja się nie zmienia.
W zgłoszeniu zostaje komentarz, co się stało z każdym punktem. Po dwóch nieudanych próbach punkt czeka na programistę.
Gdy automat dostaje usprawnienie, które usuwa przyczynę porażek, podnieś `SILNIK` w `zgloszenia.py`: nieudane punkty dostaną nowe próby.

Żeby kiedyś wrócić do samodzielnego wydawania (tylko za zgodą Saz): zadanie `wydaj` i `wydaj.py` są w historii repo, wersja 1.60.21.

## Instrukcja i lekcje

- `scripts/automat/instrukcja.md`: stałe zasady dla AI, które pisze kod. Co wpisać do którego pliku, skąd brać dane, uczciwe nazwy, testy. Zmienia ją człowiek.
- `lekcje.json` na gałęzi `automat-stan` (`scripts/automat/lekcje.py`): do 25 lekcji z prawdziwych porażek, z licznikiem powtórek. Automat uzupełnia je sam
  po każdym przebiegu, kosztem jednego zapytania. Złą lekcję można tam skasować.
- Punkt, który padł, pamięta przyczynę w komentarzu zgłoszenia i dostaje ją przy następnej próbie.
- Nazwy pól i opcji wykresu (`TYPY` w `wdrazaj.py`) skrypt wyjmuje wprost z kodu.

## Przegląd tygodnia (`automat-przeglad.yml`)

W piątki aplikacja otwiera wszystkie swoje karty, szuka zepsutych lub starych danych i proponuje do 5 usprawnień w jednym zgłoszeniu.
Etykieta `wdrazaj` na zgłoszeniu = zgoda, automat napisze do nich kod.

Przestarzałe rzeczy (Saz, 24.12.2026): karta bez aktualnych danych przez 3 tygodnie z rzędu dostaje zgłoszenie „naprawa”, automat szuka
nowego darmowego źródła i pisze propozycję naprawy. Gdy się nie uda, próbuje znowu co kwartał.
**Sam niczego nie usuwa**, bo rzecz nieprzydatna dziś może się przydać w następnym cyklu. Dopiero karta bez danych nieprzerwanie przez 8 lat trafia na
listę do usunięcia w przeglądzie cyklu i czeka na zgodę Saz. Karty z giełd blokujących serwery w USA i karty z danymi użytkownika są wyłączone
(`scripts/automat/zdrowie.py`).
Biblioteki kodu aktualizuje Dependabot.

Raz na 4 lata ten sam przebieg robi przegląd cyklu: `docs/przeglad-cykli.md`.

## Obserwator limitów

Każdy przebieg zapisuje na gałęzi `automat-stan`, czy dostawcy działają (`scripts/automat/stan_ai.py`). Aplikacja pokazuje to autorowi
w Wiadomości → Sugestie. Gdy darmowy dostęp zniknie u wszystkich, pętla stoi, po dobie na Starcie pojawia się alert „potrzebna płatna wersja”,
a automat przy każdym przebiegu pyta, czy darmowy limit wrócił.

Pomoc i aktualizacje: autor widzi notkę tylko wtedy, gdy jest kłopot (brak darmowego dostępu, zły klucz, długie przeciążenie, zmniejszony
limit przez tydzień, co najmniej połowa nieudanych prób). Zmniejszenie wykrywamy z liczby, którą dostawca podaje przy odmowie.

## Automat badań (`badania-watcher.yml`)

Szuka przyczyn, kontrtezy i prac naukowych do zależności z filmów i artykułów. Opis: `docs/badania/README.md`.

## Dane z życia (`zycie-watcher.yml`)

Codzienny opis dla państwa Smith i Kowalskich, otwierany z „Rano w 30 s” → „Więcej”. Opis: `docs/zycie/README.md`.

## Automat sam wybiera najlepsze sugestie

Co godzinę i zaraz po analizie filmu albo artykułów `automat-wybor.yml` (`scripts/automat/wybor.py`) ocenia nowe sugestie z filmów i artykułów. Dwa różne modele oceniają niezależnie.
Przechodzi tylko sugestia z oceną co najmniej 8/10 od obu, która działa w każdym cyklu, używa danych już obecnych w aplikacji i niczego nie usuwa.
Do 3 na dobę (`NA_DOBE`, potwierdził Saz 24.12.2026) i tylko, gdy w kolejce czeka mniej niż 20 punktów, czyli ok. 2 dni pracy darmowych AI.
Gdy limit się skończy, próbuje w następnej godzinie. Sugestie o tym samym łączy w jeden punkt, który liczy się do limitu raz. Ten sam przebieg odświeża licznik „w kolejce” w aplikacji. Sugestie sprzed 24.12.2026 zostają do jego decyzji.
Automat widzi tylko sugestie z notatek w repo. Filmy przeanalizowane przez telefon (kanały spoza listy automatu) zostają w telefonie: żeby ich
sugestie też akceptowały się same, dodaj kanał w Obserwowani → „Do automatu”. Reszta czeka w aplikacji jak dotąd. Wybrane trafiają do zgłoszenia „[Sugestia wybrana]”; zamknięcie zgłoszenia je odrzuca.

## Sterowanie

| Co | Jak |
|---|---|
| Wyłączyć automat | Actions → „Automat pisze propozycje kodu” → „…” → Disable workflow |
| Wyłączyć samo akceptowanie | Actions → „Automat wybiera sugestie” → „…” → Disable workflow |
| Robi to Claude, automat ma pominąć | etykieta `claude` na zgłoszeniu |
| Uruchomić teraz | Actions → „Automat pisze propozycje kodu” → Run workflow (można podać numer zgłoszenia) |
| Pozwolić na nowe źródło danych | etykieta `nowe-zrodlo` na zgłoszeniu |
| Ponowić punkt | nowe zgłoszenie z tą sugestią |
| Inny model | zmienna repo `GEMINI_MODEL_KOD` |

## Zabezpieczenia

Repo jest publiczne, a treść sugestii pochodzi z cudzych filmów, więc:
- liczą się tylko zgłoszenia i etykiety właściciela oraz wybór z `automat-wybor.yml`, komentarze są ignorowane,
- kod od modelu uruchamia się w kontenerze bez internetu i sekretów, a zadanie z prawem zapisu nigdy go nie uruchamia,
- automat nie ma prawa do PR ani do uruchamiania budowania, a test pilnuje, żeby nikt mu go nie oddał przypadkiem,
- automat zmienia tylko `src/` i dodaje nowe testy (`scripts/automat/zasady.py`): nie rusza automatów, bibliotek, istniejących testów, aktualizacji aplikacji, kluczy ani kopii zapasowej,
- automat używa tylko darmowych modeli i nigdy nie przechodzi na płatne (Saz, 24.12.2026: „Tylko darmowe ma zezwolenie na działanie samemu, a płatne nie”). Klucze zakładaj na kontach bez podpiętej karty, wtedy nie ma jak nic naliczyć,
- aplikacja nie połączy się z nowym adresem bez etykiety `nowe-zrodlo`. Naprawy przestarzałych danych mają tę zgodę z góry.

## Zespół darmowych modeli

Pracują przy jednej kolejce, po kolei, więc dwa nigdy nie robią tej samej sugestii i nie psują sobie kodu. Kod: `scripts/automat/model.py`.

| Kto | Rola | Darmowy limit (12.2026, bywa zmieniany) | Sekret w repo |
|---|---|---|---|
| Gemini Flash | pisze pierwszy | ok. 20 zapytań dziennie na każdy model | `GEMINI_API_KEY` (jest) |
| OpenRouter, modele `:free` | pisze, gdy Gemini ma limit lub jest przeciążony | 50 zapytań dziennie | `OPENROUTER_API_KEY`, z openrouter.ai/keys |
| NVIDIA Build | trzeci do pisania | ok. 40 zapytań na minutę, tylko do prób i prototypów | `NVIDIA_API_KEY`, z build.nvidia.com |
| Groq | recenzuje małe zmiany | 8 tys. tokenów na minutę, za mało na pisanie kodu | `GROQ_API_KEY` (jest) |

Dostawca bez klucza jest pomijany. Jedna sugestia zużywa 3–8 zapytań. Najnowszy Gemini jest zostawiony dla filmów, automat bierze starsze.
Darmowe modele są słabsze od Claude'a: małe rozbudowy kart robią, większych przebudów nie.
