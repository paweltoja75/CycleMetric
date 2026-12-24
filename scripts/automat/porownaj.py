#!/usr/bin/env python3
"""Porównuje raporty z przeglądarki (scripts/smoke/realData.cjs): przed zmianą i po niej.
Blokuje wydanie, gdy doszedł błąd JavaScript, zepsuta liczba albo zniknęła karta.
Użycie:  python scripts/automat/porownaj.py PRZED.txt PO.txt [naprawa:karta,usunięcie:karta]
"""
import re, sys
from pathlib import Path


def czytaj(t):
    karty = {m[1]: m[2] for m in re.finditer(r"(?m)^[✓⚠] (szczegóły \S+ \S*?|[\w-]+(?: \(\d+ pkt linii\))?): (.*)$", t)}
    return {re.sub(r" \(.*", "", k): v for k, v in karty.items()}, set(re.findall(r"(?m)^JS: .*$", t))


def bledy(przed, po, zlecone=""):
    (k0, js0), (k1, js1) = czytaj(przed), czytaj(po)
    zepsuta = re.compile(r"\b(NaN|undefined|Infinity)\b|\(brak karty\)")
    zlec = [x.split(":", 1) for x in zlecone.split(",") if ":" in x]
    usun = {k for r, k in zlec if r == "usunięcie"}
    out = sorted(js1 - js0) + [f"zniknęła karta {k}" for k in k0 if k not in k1 and re.sub(r"^szczegóły (\S+).*", r"\1", k) not in usun]
    # naprawiana karta ma naprawdę pokazać dane, inaczej próba się nie liczy
    out += [f"karta {k}: nadal bez danych" for r, k in zlec if r == "naprawa" and re.search(r"(?i)nie udało się|niedostępn|brak danych|nie odpowiada", k1.get(k, "brak danych"))]
    out += [f"karta {k}: zepsute dane" for k, v in k1.items() if zepsuta.search(v) and not zepsuta.search(k0.get(k, ""))]
    return out if len(k1) > 30 else out + ["aplikacja się nie otworzyła"]


if __name__ == "__main__":
    zle = bledy(*(Path(p).read_text() if Path(p).exists() else "" for p in sys.argv[1:3]), *sys.argv[3:4])
    print("\n".join(zle) or "Przeglądarka: bez nowych błędów.")
    sys.exit(1 if zle else 0)
