# CycleMetric by SAZ

Mobilna aplikacja analityczna do obserwacji cyklu rynku BTC: cena, ryzyko 0–1, Dynamic DCA, Chart Lab, Macro i dziennik BRIEF.
Stack: Vite + TypeScript (strict) + Capacitor 6 (Android).

## Pobierz APK (debug)

Każdy push na `main` buduje `app-debug.apk` w GitHub Actions i publikuje go w wydaniu
[debug-latest](../../releases/tag/debug-latest). Otwórz ten link na telefonie, pobierz
`CycleMetric-by-SAZ-debug.apk` i zainstaluj (Android poprosi o zgodę na instalację z nieznanego źródła).

## Struktura

- `index.html`, `src/styles/app.css`, `src/ui/shell.js` — interfejs przeniesiony z makiety „baza wyglądu” (Calm Intelligence, motyw systemowy/jasny/ciemny).
- `src/main.ts` — start aplikacji: cache → sieć → interfejs, odświeżanie cen co 60 s.
- `src/core/dataClient.ts` — notowania BTC/USD i ceny aktywów z publicznego API Binance (bez klucza), z timeoutem i cache.
- `src/core/liveModel.ts` — liczy ryzyko, syntezę, fazę cyklu i dystanse silnikami z `src/math` (przeniesionymi z CycleMetric-by-SAZ-v2 bez zmian).
- `android/` — projekt Capacitor (ikona i splash wygenerowane z `assets/`).
- `docs/specyfikacja-finalna-v1.md`, `design/baza-wygladu.html` — specyfikacja i makieta źródłowa.

## Dane

- Realne: cena, zmiana 24h i świece BTC/USD (tygodniowe i dzienne), ceny ETH, SOL, LINK, XRP, ADA, DOGE, AVAX.
- Przykładowe (oznaczone w aplikacji): ETF, on-chain, sentyment, makro, kalendarz, pozostałe pary.
- Status danych na górze ekranu Start: „Dane aktualne”, „Dane z cache” albo „Dane przykładowe”.

## Lokalnie

```bash
npm ci
npm run dev            # podgląd w przeglądarce
npm run android:sync   # build + kopiowanie do android/
```

## Zasady

- Żadnych kluczy API ani sekretów w tym publicznym repozytorium.
- Aplikacja jest narzędziem analitycznym. Nie wydaje poleceń inwestycyjnych i nie składa zleceń.


## Struktura i testy

Opis warstw: [docs/architektura.md](docs/architektura.md). Propozycje rozwoju: [docs/propozycje.md](docs/propozycje.md).

`npm test` uruchamia testy jednostkowe (Vitest) obliczeń, harmonogramu makro i wyszukiwarki. CI uruchamia je przed budową APK.
