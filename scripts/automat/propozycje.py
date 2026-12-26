"""Lista propozycji kodu od darmowych modeli, które czekają na sprawdzenie (Saz, 26.12.2026: modele piszą, Claude sprawdza).

Leży w propozycje.json na gałęzi `automat-stan`, żeby sprawdzający widział wszystko jednym poleceniem:
    git fetch origin automat-stan && git show FETCH_HEAD:propozycje.json
Wpis ma kod (galaz, commit) i ustalenia, które oszczędzają szukania: plan, pliki, podobne karty, dane, ryzyka, zarzuty recenzenta.
Sugestie, z którymi modele sobie nie poradziły, też tu są: bez kodu, ale z ustaleniami i przyczyną porażki.
"""
PLIK = "propozycje.json"
NAJWYZEJ = 10   # tyle czeka naraz; potem automat przestaje pisać, bo stary kod przestaje pasować do aplikacji


def dopisz(lista, nowe, otwarte):
    """Znikają wpisy z zamkniętych zgłoszeń: zrobione albo odrzucone. `otwarte(nr)` mówi, czy zgłoszenie jeszcze czeka."""
    klucze = {(p["issue"], p["punkt"]) for p in nowe}   # ponowiony punkt zastępuje swój stary wpis
    stare = [p for p in lista if (p["issue"], p["punkt"]) not in klucze and otwarte(p["issue"])] if isinstance(lista, list) else []
    return stare + nowe


def wynik_przegladarki(lista, galaz, wynik):
    for p in lista:
        if p.get("galaz") == galaz:
            p["przegladarka"] = wynik
    return lista
