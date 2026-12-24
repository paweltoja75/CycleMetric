#!/usr/bin/env python3
"""Automat wdrażający sugestie, zadanie 2 z 2: gałąź, PR i komentarze w zgłoszeniach.

Ma prawo zapisu, więc nie uruchamia kodu napisanego przez model: tylko sprawdza listę plików w łatce i ją nakłada.
Użycie:  python scripts/automat/publikuj.py KATALOG_WYNIKU
Zmienne: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID
"""
import json, os, re, subprocess, sys, urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import lekcje, stan_ai, zasady, zgloszenia  # noqa: E402
from zgloszenia import GALAZ, gh  # noqa: E402

BAZA = os.environ.get("AUTOMAT_BAZA") or "main"
ROOT = Path(__file__).resolve().parents[2]
NAZWY = {"juz_jest": "pominięte, aplikacja już to ma", "brak_danych": "pominięte, brak darmowych danych",
         "czlowiek": "zostawione dla programisty", "nieudany": "nie udało się",
         "zgoda": f"potrzebne nowe źródło danych, dodaj etykietę `{zgloszenia.ZGODA}`, jeśli się zgadzasz"}


def git(*a):
    r = subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"git {a[0]}: {r.stderr[-1500:]}")
    return r.stdout


def czysty(s, n=400):
    """Tekst od modelu w PR i komentarzach: bez wzmianek @, znaczników HTML i słów zamykających zgłoszenia."""
    s = re.sub(r"\s+", " ", str(s or "")).replace("@", "@\u200b").replace("<", "‹").replace(">", "›")
    return re.sub(r"(?i)\b(close[sd]?|fix(e[sd])?|resolve[sd]?)(:?\s+)#", r"\1 nr ", s)[:n]


def zamyka(wyniki, stany):
    """Zgłoszenia, które ten PR domyka: każdy punkt załatwiony i nic nie zostaje dla człowieka."""
    out = []
    for nr in dict.fromkeys(w["issue"] for w in wyniki if w["w"] == "pr"):
        st = {**stany.get(nr, {}), **{w["punkt"]: w for w in wyniki if w["issue"] == nr}}
        razem = next(w["razem"] for w in wyniki if w["issue"] == nr)
        if len(st) == razem and all(s["w"] in ("pr", "juz_jest", "brak_danych") for s in st.values()):
            out.append(nr)
    return out


def tresc_pr(meta, stany, run):
    zrobione = [w for w in meta["wyniki"] if w["w"] == "pr"]
    linie = ["Zmiany napisały darmowe modele AI na podstawie zaakceptowanych sugestii. Testy, sprawdzenie typów i budowanie przeszły.",
             "Po próbie w przeglądarce na prawdziwych danych ten PR scali się sam i powstanie nowa wersja aplikacji.",
             "Żeby cofnąć tę zmianę po scaleniu, naciśnij **Revert** na dole PR i scal to, co powstanie.", "", "### Co się zmienia"]
    for w in zrobione:
        linie.append(f"- **{czysty(w.get('tytul'), 80)}** (#{w['issue']}, punkt {w['punkt']}): " + " ".join(czysty(x) for x in (w.get("co_nowego") if isinstance(w.get("co_nowego"), list) else [])[:3]))
    if meta.get("nowe_zrodla"):
        linie += ["", "### ⚠️ Nowe adresy w kodzie", "Aplikacja zacznie się z nimi łączyć: " + ", ".join(f"`{czysty(h, 80)}`" for h in meta["nowe_zrodla"])]
    linie += ["", "### Przegląd układu", "Automat nie dodaje zakładek ani podzakładek, a limity ekranów pilnuje test układu.", "",
              f"Wersja {meta['wersja']} · model: {', '.join(meta.get('modele') or [])} · [przebieg automatu]({run})"]
    linie += ["", *[f"Closes #{n}" for n in zamyka(meta["wyniki"], stany)]]
    return "\n".join(linie)


def komentarz(wyniki, pr):
    linie, znak = ["Automat sugestii:"], {}
    for w in wyniki:
        if w["w"] == "pr":
            linie.append(f"- punkt {w['punkt']}: wdrożony w #{pr}")
            znak[w["punkt"]] = {"w": "pr", "pr": pr}
        else:
            linie.append(f"- punkt {w['punkt']}: {NAZWY[w['w']]}. {czysty(w.get('powod'))}")
            znak[w["punkt"]] = {"w": w["w"], **({"v": zgloszenia.SILNIK, "co": re.sub(r"[{}]|--", " ", czysty(w.get("co")))} if w["w"] == "nieudany" else {})}
    return "\n".join(linie) + f"\n\n<!-- automat:{json.dumps(znak)} -->"


def zamknij_pr(repo, nr):
    gh("PATCH", f"/repos/{repo}/pulls/{nr}", {"state": "closed"})
    gh("POST", f"/repos/{repo}/issues/{nr}/comments", {"body": "Ten PR został po przerwanym przebiegu, więc automat robi te punkty od nowa."})


def main():
    kat = Path(sys.argv[1]).resolve()
    if not (kat / "meta.json").exists():
        print("Nic do opublikowania.")
        return
    meta, repo = json.loads((kat / "meta.json").read_text()), os.environ["GITHUB_REPOSITORY"]
    run = f"https://github.com/{repo}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
    owner, los = repo.split("/")[0], zgloszenia.los_pr(repo)
    if meta.get("ai"):
        stan_ai.zapisz(repo, meta["ai"])
    if meta.get("lekcje"):
        stan_ai.zapisz(repo, lekcje.poprawne(meta["lekcje"]), lekcje.PLIK, "Lekcje automatu")
    if meta["zamknij_pr"]:
        zamknij_pr(repo, meta["zamknij_pr"])
    pr = None
    if meta["wersja"]:
        latka = str(kat / "zmiana.patch")
        git("checkout", "-q", "-B", GALAZ, meta["baza"])
        zle = zasady.sprawdz_latke(git("apply", "--numstat", latka), git("apply", "--summary", latka), lambda p: (ROOT / p).exists())
        zle += zasady.grozne(Path(latka).read_text())
        znane = zasady.znane_hosty(git("grep", "-E", "https://", meta["baza"], "--", "src"))
        nowe = zasady.hosty("\n".join(zasady.dodane(Path(latka).read_text()))) - znane
        # Zgodę czytamy z GitHuba, a nie z wyniku zadania, które pracowało z modelem.
        zgody = [any(l["name"] == zgloszenia.ZGODA for l in gh("GET", f"/repos/{repo}/issues/{nr}")["labels"]) for nr in {w["issue"] for w in meta["wyniki"] if w["w"] == "pr"}]
        if nowe and not any(zgody):
            zle.append("nowe adresy bez zgody: " + ", ".join(sorted(nowe)))
        if zle:
            sys.exit("Łatka zmienia coś, czego automat nie może ruszać:\n" + "\n".join(zle))
        git("apply", "--index", latka)
        git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
            "commit", "-q", "-m", f"Automat: wdrożone sugestie ({meta['wersja']})")
        # Nowa gałąź zamiast nadpisywania starej: nadpisanie GitHub odrzuca, gdy w międzyczasie zmieniły się pliki automatów.
        try:
            gh("DELETE", f"/repos/{repo}/git/refs/heads/{GALAZ}")
        except urllib.error.HTTPError as e:
            if e.code not in (404, 422):
                raise
        git("push", "-q", "origin", GALAZ)
        stany = {nr: zgloszenia.stan(zgloszenia.strony(f"/repos/{repo}/issues/{nr}/comments"), los) for nr in {w["issue"] for w in meta["wyniki"]}}
        tytuly = "; ".join(czysty(w.get("tytul"), 60) for w in meta["wyniki"] if w["w"] == "pr")
        try:
            pr = gh("POST", f"/repos/{repo}/pulls", {"title": f"Automat: {tytuly}"[:200], "head": GALAZ, "base": BAZA, "body": tresc_pr(meta, stany, run)})["number"]
        except urllib.error.HTTPError as e:
            sys.exit(f"Kod jest gotowy na gałęzi {GALAZ}, ale GitHub nie pozwolił otworzyć PR (HTTP {e.code}: {e.read().decode()[:300]}).\n"
                     "Włącz: Settings → Actions → General → „Allow GitHub Actions to create and approve pull requests” i uruchom automat jeszcze raz.")
        gh("POST", f"/repos/{repo}/issues/{pr}/assignees", {"assignees": [owner]})
        print("Otwarty PR", pr)
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"pr={pr}\nsha={git('rev-parse', 'HEAD').strip()}\nbaza={meta['baza']}\nkarty={','.join(':'.join(w['karta']) for w in meta['wyniki'] if w['w'] == 'pr' and w.get('karta'))}\ndalej={'tak' if meta['kolejka'] and (meta.get('ai') or {}).get('petla') == 'dziala' else ''}\n")
    if any(w["w"] == "zgoda" for w in meta["wyniki"]):
        zgloszenia.etykieta(repo, zgloszenia.ZGODA, "Automat może połączyć aplikację z nowym źródłem danych")
    for nr in dict.fromkeys(w["issue"] for w in meta["wyniki"]):
        gh("POST", f"/repos/{repo}/issues/{nr}/comments", {"body": komentarz([w for w in meta["wyniki"] if w["issue"] == nr], pr)})
    for nr in meta["zamknij_issue"]:
        gh("PATCH", f"/repos/{repo}/issues/{nr}", {"state": "closed"})


if __name__ == "__main__":
    main()
