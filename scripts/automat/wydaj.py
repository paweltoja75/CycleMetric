#!/usr/bin/env python3
"""Koniec pętli: scala PR automatu i uruchamia budowanie nowej wersji aplikacji, a po nieudanej próbie w przeglądarce wycofuje PR.

Użycie:  python scripts/automat/wydaj.py PR SHA success|failure [tak = w kolejce jest coś jeszcze]
Zmienne: GITHUB_TOKEN, GITHUB_REPOSITORY
"""
import json, os, re, sys, urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import zgloszenia  # noqa: E402
from zgloszenia import gh  # noqa: E402


def wycofaj(repo, pr):
    """Punkty z tego PR dostają nieudaną próbę (po drugiej automat odpuszcza), a PR się zamyka."""
    tresc = gh("GET", f"/repos/{repo}/pulls/{pr}")["body"] or ""
    punkty = {}
    for nr, n in re.findall(r"\(#(\d+), punkt (\d+)\)", tresc):
        punkty.setdefault(int(nr), {})[n] = {"w": "nieudany", "v": zgloszenia.SILNIK, "co": "Testy przeszły, ale po tej zmianie aplikacja w przeglądarce pokazała błąd, zepsutą kartę albo się zawiesiła."}
    for nr, p in punkty.items():
        gh("POST", f"/repos/{repo}/issues/{nr}/comments", {"body": f"Automat sugestii: próba w przeglądarce wykryła błąd, więc #{pr} nie wszedł do aplikacji (punkty: {', '.join(p)}).\n\n<!-- automat:{json.dumps(p)} -->"})
    gh("PATCH", f"/repos/{repo}/pulls/{pr}", {"state": "closed"})


def nastepny(repo):
    try:
        gh("POST", f"/repos/{repo}/actions/workflows/automat-sugestie.yml/dispatches", {"ref": "main"})
    except urllib.error.HTTPError as e:  # wyłączony workflow (422) to nie błąd
        print(f"Następny przebieg nie ruszył (HTTP {e.code}).")


def main():
    pr, sha, wynik = sys.argv[1:4]
    repo = os.environ["GITHUB_REPOSITORY"]
    if wynik != "success":
        wycofaj(repo, pr)
        print("Próba w przeglądarce nie przeszła: PR zamknięty, aplikacja bez zmian.")
        return
    try:
        gh("PUT", f"/repos/{repo}/pulls/{pr}/merge", {"merge_method": "squash", "sha": sha})
    except urllib.error.HTTPError as e:
        # Najczęściej konflikt, bo main poszedł do przodu. Następny przebieg zrobi te punkty od nowa.
        gh("PATCH", f"/repos/{repo}/pulls/{pr}", {"state": "closed"})
        if e.code in (405, 409):
            nastepny(repo)
        sys.exit(f"Nie dało się scalić (HTTP {e.code}: {e.read().decode()[:300]}). Automat robi to od nowa.")
    # Scalenie zrobione przez automat nie uruchamia budowania samo z siebie (zasada GitHuba), więc robimy to wprost.
    gh("POST", f"/repos/{repo}/actions/workflows/build-android.yml/dispatches", {"ref": "main"})
    if sys.argv[4:5] == ["tak"]:  # od razu następne sugestie, póki starcza darmowego limitu
        nastepny(repo)
    print("Scalone, nowa wersja aplikacji się buduje.")


if __name__ == "__main__":
    main()
