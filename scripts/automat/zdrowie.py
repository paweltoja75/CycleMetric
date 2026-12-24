#!/usr/bin/env python3
"""Przestarzałe rzeczy: karta bez danych albo ze starymi danymi. Najpierw nowe źródło, a gdy go nie ma, usunięcie (Saz, 24.12.2026).

3 kolejne tygodnie zepsuta → zgłoszenie „naprawa” (automat szuka darmowego źródła i wdraża). Kolejne 4 tygodnie nadal zepsuta →
zgłoszenie „usunięcie”. Działa znowu → licznik znika. Stan: zdrowie.json na gałęzi automat-stan.

Użycie:  python scripts/automat/zdrowie.py krok RAPORT.txt POMYSLY.json   # GITHUB_TOKEN z prawem do issues i zapisu
"""
import json, os, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import stan_ai, zgloszenia  # noqa: E402
from porownaj import czytaj  # noqa: E402
from publikuj import czysty  # noqa: E402

PLIK = "zdrowie.json"
NAPRAWA, USUNIECIE = 3, 4   # tygodnie do naprawy, a potem do usunięcia
AWARIA = re.compile(r"(?i)[^.:·]{0,80}(nie udało się|niedostępn\w+|brak danych|nie odpowiada)[^.·]{0,80}")
# Giełdy odmawiają serwerom GitHuba w USA, a w telefonie w Polsce działają. Tych kart automat sam nie ocenia.
BLOKADA_REGIONU = {"leverage", "options", "altseason", "altrisk", "dvol"}
KAPRYSNE = re.compile(r"(?i)gdelt|deribit|binance|bybit|okx")   # odmawiają serwerom, nie telefonom: to nie dowód, że dane umarły
# Karty z danymi użytkownika: puste u robota, pełne u właściciela.
UZYTKOWNIKA = {"ledger", "goals", "lifegoals", "snow", "notify", "holdadd", "backup", "workspace", "strategy"}


def zepsute(raport, stare=()):
    """{klucz karty: co widać}. Gdy naraz leży ponad 1/4 kart, to awaria sieci robota, a nie kart: pusty wynik."""
    karty = {k: v for k, v in czytaj(raport)[0].items() if not k.startswith("szczegóły ")}
    out = {}
    for k, v in karty.items():
        if k in BLOKADA_REGIONU | UZYTKOWNIKA:
            continue
        m = next((x for x in AWARIA.finditer(v) if not KAPRYSNE.search(x.group(0))), None)
        if m:
            out[k] = m.group(0).strip()
    if len(karty) < 30 or len(out) * 4 > len(karty):
        return None
    for x in stare:
        if isinstance(x, dict) and x.get("karta") in karty and x["karta"] not in BLOKADA_REGIONU | UZYTKOWNIKA:
            out.setdefault(x["karta"], str(x.get("co", "stare dane"))[:300])
    return out


def krok(stan, zle):
    """Nowy stan i zgłoszenia do założenia: [(rodzaj, klucz, co widać)]."""
    nowy, akcje = {}, []
    for k, co in zle.items():
        s = dict(stan.get(k) or {"tyg": 0})
        s["tyg"] += 1
        s["co"] = co
        if not s.get("naprawa") and s["tyg"] >= NAPRAWA:
            s["naprawa"] = s["tyg"]
            akcje.append(("naprawa", k, co))
        elif s.get("naprawa") and not s.get("usuniecie") and s["tyg"] - s["naprawa"] >= USUNIECIE:
            s["usuniecie"] = s["tyg"]
            akcje.append(("usunięcie", k, co))
        nowy[k] = s
    return nowy, akcje


def zgloszenie(rodzaj, klucz, co, gdzie):
    zad = ("Napraw te dane. Najpierw sprawdź, czy obecne źródło zmieniło adres lub format. Jeśli nie da się go uratować, podłącz inne darmowe źródło "
           "tych samych danych, bez klucza. Jeśli takiego nie ma, a podobne dane są już w aplikacji, użyj ich." if rodzaj == "naprawa" else
           "Tych danych nie da się już zdobyć za darmo. Usuń z aplikacji to, co nie działa. Gdy nie działa cała karta, usuń kartę z układu, rejestru modułów, "
           "opisu i wyszukiwarki. Gdy nie działa jeden wiersz lub seria, usuń tylko to. Nie ruszaj danych, z których korzysta coś innego.")
    body = (f"**Sugestia:** {zad}\n**Co widać na karcie:** {czysty(co, 400)}\n**Gdzie w aplikacji:** {czysty(gdzie, 200)}\n"
            f"**Forma:** {rodzaj}\n**Karta:** `{klucz}`\n\n_Założone przez przegląd tygodnia: karta nie ma aktualnych danych od kilku tygodni._")
    etykiety = [zgloszenia.ETYKIETA] + ([zgloszenia.ZGODA] if rodzaj == "naprawa" else [])
    return {"title": f"[Sugestia {rodzaj}] {czysty(gdzie, 100)}", "body": body, "labels": etykiety}


def karta(tekst):
    """(rodzaj, klucz) ze zgłoszenia założonego przez ten skrypt albo None."""
    m = re.search(r"\*\*Forma:\*\* (naprawa|usunięcie)\n\*\*Karta:\*\* `([\w-]+)`", tekst)
    return m.groups() if m else None


def main(raport, pomysly):
    repo = os.environ["GITHUB_REPOSITORY"]
    p = Path(pomysly)
    d = json.loads(p.read_text()) if p.exists() else {}
    zle = zepsute(Path(raport).read_text(), d.get("stare") or [])
    if zle is None:
        print("Za dużo kart bez danych naraz: to raczej awaria sieci, tego tygodnia nie liczę.")
        return
    stan, akcje = krok(stan_ai.pobierz(repo, PLIK), zle)
    print("Bez aktualnych danych:", {k: s["tyg"] for k, s in stan.items()})
    mapa = json.loads((Path(__file__).resolve().parents[2] / "docs/cowen/mapa-aplikacji.json").read_text())
    nazwy = {k.get("id"): f"{s.get('sciezka', '')} → {k.get('nazwa', '')}" for s in mapa.get("sekcje", []) for k in s.get("karty") or []}
    if akcje:
        zgloszenia.etykieta(repo, zgloszenia.ETYKIETA, "Automat może to wdrożyć")
        zgloszenia.etykieta(repo, zgloszenia.ZGODA, "Automat może połączyć aplikację z nowym źródłem danych")
    for rodzaj, k, co in akcje:
        r = zgloszenia.gh("POST", f"/repos/{repo}/issues", {**zgloszenie(rodzaj, k, co, nazwy.get(k, k)), "assignees": [repo.split("/")[0]]})
        print("Zgłoszenie", r["number"], rodzaj, k)
    stan_ai.zapisz(repo, stan, PLIK, "Zdrowie kart")


if __name__ == "__main__":
    if sys.argv[1:2] == ["krok"] and len(sys.argv) == 4:
        main(*sys.argv[2:])
    else:
        sys.exit(__doc__)
