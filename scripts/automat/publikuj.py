#!/usr/bin/env python3
"""Automat piszący propozycje, zadanie 2 z 2: gałąź z kodem, lista propozycji i komentarze w zgłoszeniach.
Niczego nie scala, nie otwiera PR i nie wydaje wersji (Saz, 26.12.2026).

Ma prawo zapisu, więc nie uruchamia kodu napisanego przez model: tylko sprawdza listę plików w łatce i ją nakłada.
Użycie:  python scripts/automat/publikuj.py KATALOG_WYNIKU
Zmienne: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID
"""
import json, os, re, subprocess, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import lekcje, propozycje, stan_ai, zasady, zgloszenia  # noqa: E402
from zgloszenia import gh  # noqa: E402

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


def komentarz(wyniki, galaz):
    linie, znak = ["Automat sugestii:"], {}
    for w in wyniki:
        if w["w"] == "pr":
            linie.append(f"- punkt {w['punkt']}: kod czeka na sprawdzenie na gałęzi `{galaz}`. Do aplikacji sam nie wejdzie.")
            znak[w["punkt"]] = {"w": "propozycja", "galaz": galaz}
        else:
            linie.append(f"- punkt {w['punkt']}: {NAZWY[w['w']]}. {czysty(w.get('powod'))}")
            znak[w["punkt"]] = {"w": w["w"], **({"v": zgloszenia.SILNIK, "co": re.sub(r"[{}]|--", " ", czysty(w.get("co")))} if w["w"] == "nieudany" else {})}
    return "\n".join(linie) + f"\n\n<!-- automat:{json.dumps(znak)} -->"


def ustalenia(w):
    n = w.get("notatka") if isinstance(w.get("notatka"), dict) else {}
    out = {k: czysty(n[k], 700) for k in ("plan", "podobne", "dane", "ryzyka") if n.get(k)}
    out.update({k: [czysty(x, 400) for x in n[k]][:12] for k in ("pliki", "fred_istnieje", "zarzuty") if isinstance(n.get(k), list) and n[k]})
    return out


def sprawdz_latke(latka, baza, zgoda):
    """Lista powodów, dla których łatki nie wolno nałożyć."""
    zle = zasady.sprawdz_latke(git("apply", "--numstat", latka), git("apply", "--summary", latka), lambda p: (ROOT / p).exists())
    zle += zasady.grozne(Path(latka).read_text())
    znane = zasady.znane_hosty(git("grep", "-E", "https://", baza, "--", "src"))
    nowe = zasady.hosty("\n".join(zasady.dodane(Path(latka).read_text()))) - znane
    if nowe and not zgoda:
        zle.append("nowe adresy bez zgody: " + ", ".join(sorted(nowe)))
    return zle


def main():
    if sys.argv[1] == "--przegladarka":
        repo, galaz, wynik = os.environ["GITHUB_REPOSITORY"], sys.argv[2], sys.argv[3]
        stan_ai.zapisz(repo, propozycje.wynik_przegladarki(stan_ai.pobierz(repo, propozycje.PLIK) or [], galaz, wynik), propozycje.PLIK, "Propozycje: próba w przeglądarce")
        return
    kat = Path(sys.argv[1]).resolve()
    if not (kat / "meta.json").exists():
        print("Nic do zapisania.")
        return
    meta, repo = json.loads((kat / "meta.json").read_text()), os.environ["GITHUB_REPOSITORY"]
    if meta.get("lekcje"):
        stan_ai.zapisz(repo, lekcje.poprawne(meta["lekcje"]), lekcje.PLIK, "Lekcje automatu")
    galaz, nowe = f"automat/propozycja-{os.environ['GITHUB_RUN_ID']}", []
    if meta["latki"]:
        git("checkout", "-q", "-B", galaz, meta["baza"])
        for l in meta["latki"]:
            w, latka = next(w for w in meta["wyniki"] if w.get("nr_opisu") == l["nr_opisu"]), str(kat / Path(l["plik"]).name)
            # Zgodę czytamy z GitHuba, a nie z wyniku zadania, które pracowało z modelem.
            zgoda = any(e["name"] == zgloszenia.ZGODA for e in gh("GET", f"/repos/{repo}/issues/{w['issue']}")["labels"])
            if (zle := sprawdz_latke(latka, meta["baza"], zgoda)):
                sys.exit("Łatka zmienia coś, czego automat nie może ruszać:\n" + "\n".join(zle))
            pliki = [r.split("\t") for r in git("apply", "--numstat", latka).splitlines()]
            git("apply", "--index", latka)
            git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
                "commit", "-q", "--allow-empty", "-m", f"Propozycja: {czysty(w.get('tytul'), 80)} (zgłoszenie {w['issue']}, punkt {w['punkt']})")
            nowe.append({"issue": w["issue"], "punkt": w["punkt"], "galaz": galaz, "commit": git("rev-parse", "HEAD").strip()[:10], "tytul": czysty(w.get("tytul"), 80),
                         "zmiany": "fix" if w.get("zmiany") == "fix" else "new", "co_nowego": [czysty(x) for x in (w.get("co_nowego") if isinstance(w.get("co_nowego"), list) else [])[:3]],
                         "zmienione": [f"{p} +{d} -{u}" for d, u, p in pliki if p != "docs/cowen/mapa-aplikacji.json"], **ustalenia(w)})
        git("push", "-q", "origin", galaz)
        print("Propozycje na gałęzi", galaz)
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"galaz={galaz}\nsha={git('rev-parse', 'HEAD').strip()}\nbaza={meta['baza']}\nkarty={','.join(':'.join(w['karta']) for w in meta['wyniki'] if w['w'] == 'pr' and w.get('karta'))}\n")
    # Bez kodu, ale z ustaleniami: programista nie zaczyna od zera.
    nowe += [{"issue": w["issue"], "punkt": w["punkt"], "bez_kodu": czysty(w.get("powod")), "przyczyna": czysty(w.get("co")), **ustalenia(w)}
             for w in meta["wyniki"] if w["w"] in ("nieudany", "czlowiek")]
    lista = propozycje.dopisz(stan_ai.pobierz(repo, propozycje.PLIK), nowe, lambda nr: gh("GET", f"/repos/{repo}/issues/{nr}")["state"] == "open")
    stan_ai.zapisz(repo, lista, propozycje.PLIK, "Propozycje do sprawdzenia")
    if meta.get("ai"):
        stan_ai.zapisz(repo, {**meta["ai"], "propozycje": sum(1 for p in lista if p.get("commit"))})
    if any(w["w"] == "zgoda" for w in meta["wyniki"]):
        zgloszenia.etykieta(repo, zgloszenia.ZGODA, "Automat może połączyć aplikację z nowym źródłem danych")
    for nr in dict.fromkeys(w["issue"] for w in meta["wyniki"]):
        gh("POST", f"/repos/{repo}/issues/{nr}/comments", {"body": komentarz([w for w in meta["wyniki"] if w["issue"] == nr], galaz)})
    for nr in meta["zamknij_issue"]:
        gh("PATCH", f"/repos/{repo}/issues/{nr}", {"state": "closed"})


if __name__ == "__main__":
    main()
