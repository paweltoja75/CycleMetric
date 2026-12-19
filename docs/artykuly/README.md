# Automat artykułów (osobny od YouTube)

Co 3 godziny GitHub Actions (`.github/workflows/articles-watcher.yml`) czyta darmowe kanały RSS z
[zrodla.json](zrodla.json), a darmowy model na **Groq** (sekret `GROQ_API_KEY`, osobny limit od Gemini)
robi notatki i sugestie usprawnień aplikacji. Wynik trafia do skrzynki **Wiadomości → Artykuły**
w aplikacji, a sugestie do wspólnej listy **Sugestie** (Akceptuj/Odrzuć, nic nie wchodzi samo).

- **Raporty Benjamina Cowena** (Free research memos z benjamincowen.com/reports): strona nie ma RSS, więc automat czyta listę raportów, otwiera każdy i bierze pełny tekst z dołączonego PDF. Starsze raporty nadrabia po 2 na przebieg.
- **Analizy** (Lyn Alden, Glassnode Research, Checkonchain, Ecoinometrics, przemówienia Fed): każdy nowy tekst osobno.
- **Przegląd newsów** raz na dobę: nagłówki Bitcoin Magazine, Bitcoin.com News, CoinDesk, Cointelegraph.
- Do każdej analizy automat dokłada bieżący stan rynku z aplikacji (`stan-rynku.json`: cena, średnie 20/200 tyg., spadek od szczytu, Fear & Greed, dominacja, dni od halvingu). AI ocenia, czy tekst zgadza się z naszymi danymi, i zgłasza dane, których mu brakowało: trafiają do Sugestii jako „Dane dla automatu”. Akceptacja = dopisać je do `market_snapshot`.
- Limit: do 12 zapytań do Groq na dobę, najwyżej 3 artykuły na przebieg, przerwa 1 h po limicie.

## Dlaczego nie X (Twitter)

API X jest płatne: ok. 0,005 USD za każdy przeczytany post (stan na 12.2026), darmowego poziomu do czytania nie ma.
Darmowe obejścia (Nitter i podobne) przestały działać. Dlatego czytamy te same treści u źródła: serwisy,
które publikują na X (Bitcoin Magazine, Bitcoin.com News, CoinDesk, Cointelegraph), mają własne RSS.
Konta bez strony (Bitcoin Archive, The Bitcoin Historian, Simply Bitcoin) tylko przedrukowują newsy i nie da się ich podpiąć za darmo.

Pliki: `wpisy/*.md` (notatki), `wpisy/*.json` (surowe), `feed.json` (dla aplikacji), [SUGESTIE.md](SUGESTIE.md), `stan.json`.

## Dodawanie i usuwanie źródeł z aplikacji

Wiadomości → Artykuły → **Źródła automatu** (tryb twórcy): wklej link do bloga, newslettera albo RSS, wybierz
„Analizy” lub „Newsy” i stuknij **Do automatu**. Otworzy się zgłoszenie `[źródło+] …`; po „Create” workflow
`articles-sources.yml` sam znajdzie RSS strony, dopisze ją do `zrodla.json` i zamknie zgłoszenie (albo napisze w nim,
co poszło nie tak). „Usuń” działa tak samo (`[źródło-] Nazwa`). Limit 20 źródeł.
