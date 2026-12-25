# Automat: od sugestii do nowej wersji aplikacji, bez Claude'a

Działa w całości w GitHub Actions na darmowych modelach AI. Wystarczy sekret `GEMINI_API_KEY`, ten sam co do filmów.

```
film / artykuł → sugestia → „Akceptuj” w aplikacji (issue) → AI pisze kod → testy → przeglądarka → scalenie → nowa wersja
```

## Wdrażanie sugestii (`automat-sugestie.yml`)

Rusza od razu po zaakceptowaniu sugestii, po każdej wydanej wersji, dopóki coś czeka, i co godzinę, żeby złapać odnowiony limit.
Zużywa cały darmowy limit, czeka na odnowienie i rusza dalej.

1. Bierze zgłoszenia właściciela `[Sugestia …]`, od najstarszego. Pakiet dzieli na punkty, do 3 na jedną wersję.
2. Model dostaje mapę aplikacji i zasady z `CLAUDE.md`, wybiera pliki i pisze zmianę z testem. Widzi też 40 ostatnich nowości, żeby nie robić drugi raz tego samego z innego filmu. Gdy aplikacja już to ma albo nie ma darmowych danych, pomija punkt i pisze dlaczego.
3. Typy, wszystkie testy i budowanie. Po błędzie model poprawia kod, najwyżej 5 razy. Potem inny model ocenia zmianę jak recenzent, a werdykt małego recenzenta (zgodę i odrzucenie) sprawdza drugi, mocniejszy model.
   Formalne pomyłki (dopisek do słownika nie tam, gdzie trzeba, zajęta nazwa testu, inne wcięcia we fragmencie) naprawia skrypt, bez zużywania próby.
   Przyczyny nieudanych prób trafiają na listę lekcji, którą AI czyta przed następną sugestią.
   Na koniec gotowe punkty przechodzą na aktualny main i jeszcze raz przez testy, żeby PR nie wpadł w konflikt.
4. Powstaje PR. Wszystkie karty otwierają się na prawdziwych danych przed zmianą i po niej. Nowy błąd = PR się zamyka.
5. PR scala się sam, buduje się APK, a aplikacja pokazuje aktualizację.

W zgłoszeniu zostaje komentarz, co się stało z każdym punktem. Po dwóch nieudanych próbach punkt czeka na programistę.
Gdy automat dostaje usprawnienie, które usuwa przyczynę porażek, podnieś `SILNIK` w `zgloszenia.py`: nieudane punkty dostaną nowe próby.

## Instrukcja i lekcje

- `scripts/automat/instrukcja.md`: stałe zasady dla AI, które pisze kod. Co wpisać do którego pliku, skąd brać dane, uczciwe nazwy, testy. Zmienia ją człowiek.
- `lekcje.json` na gałęzi `automat-stan` (`scripts/automat/lekcje.py`): do 25 lekcji z prawdziwych porażek, z licznikiem powtórek. Automat uzupełnia je sam
  po każdym przebiegu, kosztem jednego zapytania. Złą lekcję można tam skasować.
- Punkt, który padł, pamięta przyczynę w komentarzu zgłoszenia i dostaje ją przy następnej próbie.
- Nazwy pól i opcji wykresu (`TYPY` w `wdrazaj.py`) skrypt wyjmuje wprost z kodu.

## Przegląd tygodnia (`automat-przeglad.yml`)

W piątki aplikacja otwiera wszystkie swoje karty, szuka zepsutych lub starych danych i proponuje do 5 usprawnień w jednym zgłoszeniu.
Etykieta `wdrazaj` na zgłoszeniu = zgoda, automat je wdroży.

Przestarzałe rzeczy (Saz, 24.12.2026): karta bez aktualnych danych przez 3 tygodnie z rzędu dostaje zgłoszenie „naprawa”, automat szuka
nowego darmowego źródła i wdraża je, jeśli odpowiada i karta naprawdę pokazuje dane. Gdy się nie uda, próbuje znowu co kwartał.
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
| Cofnąć zmianę | w scalonym PR przycisk **Revert**, potem scalić to, co powstanie |
| Wyłączyć automat | Actions → „Automat wdraża sugestie” → „…” → Disable workflow |
| Wyłączyć samo akceptowanie | Actions → „Automat wybiera sugestie” → „…” → Disable workflow |
| Uruchomić teraz | Actions → „Automat wdraża sugestie” → Run workflow (można podać numer zgłoszenia) |
| Pozwolić na nowe źródło danych | etykieta `nowe-zrodlo` na zgłoszeniu |
| Ponowić punkt | nowe zgłoszenie z tą sugestią |
| Inny model | zmienna repo `GEMINI_MODEL_KOD` |

Jednorazowo potrzebne: Settings → Actions → General → **Allow GitHub Actions to create and approve pull requests**.

## Zabezpieczenia

Repo jest publiczne, a treść sugestii pochodzi z cudzych filmów, więc:
- liczą się tylko zgłoszenia i etykiety właściciela oraz wybór z `automat-wybor.yml`, komentarze są ignorowane,
- kod od modelu uruchamia się w kontenerze bez internetu i sekretów, a zadanie z prawem zapisu nigdy go nie uruchamia,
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
