# Nastrój ulicy: źródła i co odrzuciliśmy (17.12.2026)

Cel (Saz): obok ryzyka i zainteresowania pokazać, co myśli zwykły człowiek, a nie instytucje i wieloryby.

## Użyte (darmowe, bez klucza)
| Źródło | Co mierzy | Uwagi |
|---|---|---|
| Wikipedia (Wikimedia REST) | wyszukiwania hasła „Bitcoin”, historia od 2015 | percentyl 7-dniowej średniej |
| YouTube RSS (`/feeds/videos.xml?channel_id=`) | wyświetlenia 15 ostatnich filmów 10 największych kanałów krypto | sprawdzone 17.12. Brak historii, więc aplikacja zapisuje odczyt raz dziennie (cm_street_hist_v1), a percentyl liczy po 7 dniach |
| Tytuły filmów | słowa strachu i chciwości z 7 dni | prosty słownik EN, bez słów dwuznacznych (over, sell, bottom) |
| GDELT DOC 2.0 (`timelinetone`, `timelinevol`, 3 mies.) | ton i ilość artykułów prasowych o Bitcoinie z całego świata (BBC, CNBC, Reuters, Bloomberg i tysiące innych) | z serwera testowego nie odpowiadał 17.12 (reset połączenia), dlatego parser jest sprawdzony tylko na formacie z dokumentacji, a wartości spoza zakresu są odrzucane. Na telefonie karta pokaże „chwilowo nie odpowiada”, jeśli GDELT nie działa |

## Odrzucone
- Google Trends: brak oficjalnego darmowego API (zamiennik: Wikipedia).
- X/Twitter, Reddit: API płatne albo wymaga klucza i logowania.
- YouTube Data API: darmowe, ale wymaga klucza Google (RSS wystarcza).
- Rankingi aplikacji Coinbase/Binance w sklepach: brak darmowego API.
- Agregacja RSS BBC/CNBC własnym słownikiem: GDELT robi to lepiej i na większej próbie.

## Pomysły na później
- Polskie kanały krypto jako osobny „Kowalski”.
- Liczba subskrybentów kanałów (strona kanału, bez API) jako wolny trend.
