"""Co automat może zmieniać. Sprawdzane dwa razy: przy pisaniu kodu i drugi raz przy publikacji (osobne zadanie)."""
import re

NOWY_TEST = re.compile(r"^(src|tests)/[\w./-]+\.test\.ts$")
KOD = re.compile(r"^src/[\w./-]+\.(ts|js|css|json)$")
# Pliki, których model nie dotyka: aktualizacja aplikacji, prywatność i klucze, wersje (robi je skrypt).
ZAKAZANE = {"src/core/updateCheck.ts", "src/features/settings/updateView.ts", "src/features/settings/privacy.ts",
            "src/core/creators.ts", "src/core/backup.ts", "src/core/native.ts", "src/data/changelog.ts"}
# Te pliki zmienia sam skrypt, nie model.
SKRYPT = {"src/data/changelog.ts", "src/i18n/dict.txt", "docs/cowen/mapa-aplikacji.json", "package.json", "package-lock.json"}
GROZNE = [(r"\beval\s*\(", "eval"), (r"\bnew\s+Function\b", "new Function"), (r"@ts-(ignore|nocheck|expect-error)", "wyłączanie sprawdzania typów"),
          (r"\b(describe|it|test)\.(skip|only|todo)\b", "pomijanie testów"), (r"http://(?!localhost|www\.w3\.org)", "adres bez szyfrowania"),
          (r"\bimport\s*\(\s*[^'\"\s]", "import z adresu"), (r"(?i)<script|<iframe", "wstawianie obcego kodu"),
          (r"(?i)gemini.{0,20}key|api[_-]?key['\"]?\s*\)", "sięganie po klucze"),
          (r"\bprocess\s*[.\[]|child_process|\brequire\s*\(|globalThis\s*\[", "dostęp do systemu"),
          (r"\bfrom\s*['\"](?!\.|vitest['\"]|@capacitor/)", "nowa biblioteka"), (r"^\s*import\s*['\"](?!\.)", "nowa biblioteka"),
          (r"\b(atob|fromCharCode|sendBeacon|WebSocket|EventSource|importScripts)\b", "ukryty kod albo stałe połączenie"),
          (r"https:(?!//)|https://(?![a-zA-Z0-9])|['\"`]//[a-zA-Z0-9]", "adres sklejany z kawałków")]


def wolno(path, istnieje):
    """None = model może zmienić ten plik, inaczej powód odmowy."""
    if ".." in path or path.startswith("/") or "//" in path:
        return "zła ścieżka"
    if path in ZAKAZANE:
        return "ten plik zmienia tylko człowiek"
    if NOWY_TEST.match(path):
        return "istniejących testów nie wolno zmieniać, dodaj nowy plik testu" if istnieje else None
    if KOD.match(path):
        return None
    return "automat zmienia tylko kod aplikacji w src/ i nowe testy w tests/"


def dodane(diff):
    return [l[1:] for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++")]


def grozne(diff):
    return sorted({nazwa for l in dodane(diff) for wz, nazwa in GROZNE if re.search(wz, l)})


def hosty(text):
    return {h.lower() for h in re.findall(r"https://([^/\s'\"`?#<>)]+)", text)}


def znane_hosty(grep):
    """Adresy, z którymi aplikacja już się łączy: wynik `git grep https:// main -- src` bez testów."""
    return hosty("\n".join(l for l in grep.splitlines() if ".test.ts:" not in l))


def sprawdz_latke(numstat, summary, istnieje):
    """Druga kontrola, na gotowej łatce. numstat i summary z `git apply`, istnieje(path) -> bool."""
    zle = []
    for l in numstat.splitlines():
        p = l.split("\t", 2)[2]
        why = None if p in SKRYPT else wolno(p, istnieje(p))
        if why:
            zle.append(f"{p}: {why}")
    for l in summary.splitlines():
        if not re.match(r"^ create mode 100644 ", l):
            zle.append("niedozwolona zmiana: " + l.strip())
    return zle
