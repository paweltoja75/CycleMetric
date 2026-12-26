"""Wspólna wiedza automatów sugestii o aplikacji (prośba Saz, 21.12.2026: „boty znają aplikację
i nie powtarzają sugestii”). Używają jej automat YouTube (scripts/cowen) i artykułów (scripts/artykuly).

- Co już jest: lista ostatnich wydań z docs/cowen/mapa-aplikacji.json (pole ostatnio_dodane, generowane
  z src/data/changelog.ts przez `npm run mapa`).
- Co już zgłoszono: sugestie z feedów obu automatów, żeby kolejny odcinek nie proponował tego samego.
- Każda sugestia dostaje status: nowe | rozszerza | juz_jest. „juz_jest” nie trafia do aplikacji.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAP_FILE = ROOT / "docs" / "cowen" / "mapa-aplikacji.json"
FEEDS = [ROOT / "docs" / "cowen" / "feed.json", ROOT / "docs" / "artykuly" / "feed.json", ROOT / "docs" / "badania" / "feed.json"]

STATUS_FIELDS = ('"status":"nowe | rozszerza | juz_jest (porównaj z MAPĄ APLIKACJI, JUŻ W APLIKACJI i JUŻ ZGŁOSZONE)",'
                 '"istnieje":"nazwa istniejącej karty/funkcji, którą to dubluje lub rozszerza, albo pusto"')

STATUS_RULE = """Zanim zaproponujesz cokolwiek, sprawdź MAPĘ APLIKACJI, JUŻ W APLIKACJI i JUŻ ZGŁOSZONE poniżej.
- Jeśli aplikacja to już ma albo to już zgłoszono: NIE dodawaj tej sugestii. Gdy mimo to ją wpiszesz, daj "status":"juz_jest".
- Jeśli to rozbudowa czegoś, co istnieje: "status":"rozszerza", w "istnieje" nazwa tej karty, a w sugestii napisz
  wyłącznie to, co dochodzi (nowy próg, nowa seria, nowe źródło), bez opisywania tego, co już jest.
- "status":"nowe" tylko dla rzeczy, których w aplikacji naprawdę nie ma.
Lepiej zero sugestii niż powtórka."""

# Zasady Saz (24.12.2026), pełny opis: docs/przeglad-cykli.md. Czytają je wszystkie automaty, które coś sugerują.
CYCLE_RULE = """Każda sugestia ma działać w każdym cyklu Bitcoina, przy 50 tys. i przy 250 tys. USD.
- Nie proponuj stałych kwot ani zakresów (np. strefa 45–50 tys. USD). Podaj miarę względną: odległość od szczytu cyklu, wielokrotność
  ceny realizowanej lub średniej 200-tygodniowej, percentyl, ryzyko 0–1. Gdy się nie da, nie rób z tego sugestii.
- Nie proponuj usuwania wskaźników ani danych, nawet gdy teraz słabo trafiają: mogą się przydać w następnym cyklu. Proponuj naprawę lub przeróbkę.
Nie przepisuj tezy autora do aplikacji (Saz, 26.12.2026). Samo „ktoś zauważył, że X zwykle dzieje się w Y” albo „prawdopodobnie tak będzie” to nie sugestia.
Zaproponuj dane, które pokażą, czy działa PRZYCZYNA tej zależności: co robią wtedy ludzie, firmy, płynność lub polityka. Przyczyn i badań szuka osobny automat."""


def norm_calosc(t):
    """Tekst do porównań: małe litery, bez znaków i liczb w nawiasach."""
    t = re.sub(r"\[[^\]]*\]|\([^)]*\)", " ", (t or "").lower())
    return re.sub(r"[^a-ząćęłńóśźż0-9]+", " ", t).strip()


def norm(t):
    """Jak wyżej, pierwsze 80 znaków."""
    return norm_calosc(t)[:80]


def built_text(limit=3500):
    """Ostatnie wydania aplikacji: czego automaty mają już nie proponować."""
    try:
        rel = json.loads(MAP_FILE.read_text()).get("ostatnio_dodane") or []
    except Exception:
        return ""
    lines = []
    for r in rel:
        lines.append(f"- {r.get('wersja', '')} ({r.get('data', '')}) {r.get('tytul', '')}: " + " ".join(p[:240] for p in r.get("punkty") or []))
    return ("JUŻ W APLIKACJI (ostatnie wydania; tego nie proponuj ponownie):\n" + "\n".join(lines))[:limit] if lines else ""


def asked_texts(n=45):
    """Sugestie już zgłoszone przez oba automaty, od najnowszych, bez powtórek."""
    out, seen = [], set()
    for f in FEEDS:
        try:
            raw = json.loads(f.read_text())
        except Exception:
            continue
        for e in raw.get("episodes") or raw.get("articles") or raw.get("badania") or []:
            for x in (e.get("sekcje") or []) + (e.get("pomysly") or []):
                t = (x.get("sugestia") or x.get("pomysl") or "").strip()
                k = norm(t)
                if t and k and k not in seen and x.get("status") != "juz_jest":
                    seen.add(k)
                    out.append((e.get("date") or "", t))
    out.sort(key=lambda p: p[0], reverse=True)
    return [t for _, t in out[:n]]


def asked_text(n=45, limit=5000):
    ts = asked_texts(n)
    if not ts:
        return ""
    return ("JUŻ ZGŁOSZONE SUGESTIE (nie powtarzaj ich; gdy masz do którejś coś naprawdę nowego, daj status rozszerza):\n" +
            "\n".join(f"- {t[:150]}" for t in ts))[:limit]


def known_text(short=False):
    """Blok do promptu: zasada statusu + co już jest + co już zgłoszono (short: mniejszy, dla modeli z małym limitem tokenów)."""
    parts = (STATUS_RULE, CYCLE_RULE, built_text(1800 if short else 3500), asked_text(25 if short else 45, 2500 if short else 5000))
    return "\n".join(x for x in parts if x)


def drop_known(items):
    """Usuwa sugestie oznaczone jako już istniejące (i puste)."""
    return [x for x in items or [] if isinstance(x, dict) and str(x.get("status", "")).strip().lower() not in ("juz_jest", "już_jest", "juz jest", "już jest")]
