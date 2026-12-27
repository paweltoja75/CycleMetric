#!/usr/bin/env python3
"""„Więcej” w „Rano w 30 s”: życie pana i pani Smith oraz pana i pani Kowalskich prostymi słowami (Saz, 26.12.2026).

dane.py liczy, darmowy model (najpierw OpenRouter) pisze z tego po 1-3 zdania, a skrypt pilnuje liczb: zdanie z liczbą, której nie ma w danych,
nie przechodzi. Drugi model szuka zdań, które mówią co innego niż dane. Tam, gdzie tekst odpadł, i wtedy, gdy darmowe AI nie działa,
aplikacja pokazuje same fakty ze skryptu, więc panel działa też bez AI. Dobry tekst zostaje, dopóki jego fakty się nie zmienią: model pisze tylko to, co nowe. Wynik: docs/zycie/feed.json. Opis: docs/zycie/README.md.

Użycie:  python scripts/zycie/opis.py
"""
import datetime as dt, json, re, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent), str(ROOT / "scripts" / "automat")]
import dane  # noqa: E402

FEED = ROOT / "docs" / "zycie" / "feed.json"
CZAS = 15 * 60
JAK = {"lzej": "jest lżej niż rok temu", "ciezej": "jest ciężej niż rok temu", "podobnie": "jest podobnie jak rok temu"}

PROMPT = """Piszesz dla kogoś, kto nie zna się na ekonomii i często SŁUCHA tekstu zamiast czytać. Z FAKTÓW niżej opisz zwykłe życie czterech osób:
- pan Smith (USA) i pan Kowalski (Polska): etat, zakupy, kredyt, rachunki,
- pani Smith (USA) i pani Kowalska (Polska): prowadzą małe firmy, więc patrzą na klientów, kredyt firmowy, pracowników i koszty.

Zasady:
- Do każdego tematu 1-3 krótkie zdania, razem najwyżej 320 znaków. Pokaż zwykłą sytuację („idzie po mleko i płaci…”, „chce wziąć kredyt i słyszy w banku…”), a nie wskaźnik.
- Przy kredycie powiedz wprost, czy jest droższy, czy tańszy niż rok temu.
- Liczby TYLKO z faktów tego tematu, przepisane dokładnie, najwyżej 3 w temacie. Nie licz niczego sam i nie dodawaj przyczyn, których nie ma w faktach.
- Trzymaj się oceny przy temacie (lżej, ciężej, podobnie). Nie mieszaj krajów.
- "wstep": 1-2 zdania o tym, co u tej osoby zmieniło się najbardziej, bez liczb.
- "bitcoin": 2-4 zdania prostym językiem o tym, co teraz dzieje się z Bitcoinem, z faktów BITCOIN. Bez porad, bez „warto kupić”, bez prognoz.
- Nie przepisuj oceny jako zdania. Źle: „Płaci rachunki i widzi, że jest ciężej niż rok temu. Benzyna kosztuje…”. Dobrze: „Na stacji płaci 3,32 dolara za galon benzyny, a rok temu 2,84. Prąd zdrożał tylko trochę.”
- Nie łącz rzeczy, które nie są ze sobą związane, i nie podawaj punktów wskaźników: powiedz, co znaczą. Zła odmiana: „Pani Kowalskiej najbardziej zmieniły się koszty”. Dobra: „U pani Kowalskiej najbardziej zmieniły się koszty”.
- Gdy przy temacie stoi POPRZEDNI TEKST, zachowaj jego styl i popraw w nim tylko to, co się zmieniło.
- Poprawna polszczyzna, bez trudnych słów, skrótów i wykrzykników. Zamiast „%” pisz „procent”.

{fakty}

Odpowiedz WYŁĄCZNIE JSON-em:
{{"osoby":{{"smith":{{"wstep":"...","tematy":{{"zakupy":"..."}}}}}},"bitcoin":"..."}}
Klucze osób i tematów dokładnie takie, jak w nawiasach kwadratowych. Pisz tylko o tym, co jest wyżej; bez faktów BITCOIN pomiń "bitcoin"."""

RECENZJA = """Sprawdź teksty napisane na podstawie faktów. Numer pozycji wpisz do "usun", gdy tekst mówi coś sprzecznego z faktami, dodaje przyczynę lub liczbę, której w nich nie ma,
myli „drożej” z „taniej” albo namawia do kupna lub sprzedaży. Drobne różnice w stylu i zwykłe scenki z życia są w porządku.
{lista}
Odpowiedz WYŁĄCZNIE JSON-em: {{"ok":true,"usun":[numery]}} ("ok": false, gdy coś usuwasz)"""

LICZBA = re.compile(r"\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?")
ZAKAZ = re.compile(r"(?i)\b(warto (kupi|sprzeda|zainwest)|kup teraz\b|sprzedaj\b|zainwestuj\b|gwarant|na pewno)|https?:|[<>{}]")


# Ocena przepisana jako zdanie („widzi, że jest lżej niż rok temu”) nic nie mówi: aplikacja i tak pokazuje ją obok tematu
DREWNO = re.compile(r"(?i)\b(jest|ma|czuje się|pracuje mu się)\b[^.,;]{0,20}\b(lżej|ciężej|podobnie)( niż| jak)? rok temu")


def liczby(t):
    return [float(re.sub(r"[ \u00a0\u202f]", "", x).replace(",", ".")) for x in LICZBA.findall(t)]


def tekst_ok(t, fakty, limit=420):
    """Krótki tekst bez porad, w którym każda liczba stoi w faktach (dokładnie albo zaokrąglona do całości)."""
    if not isinstance(t, str) or not 20 <= len(t.strip()) <= limit or ZAKAZ.search(t) or DREWNO.search(t):
        return False
    znane = {x for f in fakty for x in liczby(f)}
    znane |= {float(round(x)) for x in znane}
    return all(x in znane for x in liczby(t))


def przenies(d, stary):
    """Teksty z poprzedniego pliku: przy tych samych faktach zostają, przy zmienionych są wzorem dla modelu. Zwraca wzory {(osoba, temat): tekst}."""
    wzory, osoby = {}, {o["id"]: o for o in stary.get("osoby") or []}
    for o in d["osoby"]:
        so = osoby.get(o["id"]) or {"tematy": []}
        st = {t["id"]: t for t in so["tematy"]}
        for t in o["tematy"]:
            x = st.get(t["id"]) or {}
            if x.get("tekst"):
                if (x["jak"], x["fakty"]) == (t["jak"], t["fakty"]):
                    t["tekst"] = x["tekst"]
                else:
                    wzory[o["id"], t["id"]] = x["tekst"]
        if so.get("wstep") and [(t["id"], t["jak"]) for t in so["tematy"]] == [(t["id"], t["jak"]) for t in o["tematy"]]:
            o["wstep"] = so["wstep"]
    b = stary.get("bitcoin") or {}
    if b.get("tekst"):
        if b["fakty"] == d["bitcoin"]["fakty"]:
            d["bitcoin"]["tekst"] = b["tekst"]
        else:
            wzory["bitcoin", ""] = b["tekst"]
    return wzory


def brakuje(d):
    """Ile tekstów trzeba napisać."""
    return sum("wstep" not in o for o in d["osoby"]) + sum("tekst" not in t for o in d["osoby"] for t in o["tematy"]) + (bool(d["bitcoin"]["fakty"]) and "tekst" not in d["bitcoin"])


def lista_faktow(d, wzory=None):
    """Tylko to, czego brakuje. Osoba bez wstępu dostaje całą listę ocen, żeby model wiedział, co zmieniło się najbardziej."""
    out, wzory = [], wzory or {}
    for o in d["osoby"]:
        nowe = [t for t in o["tematy"] if "tekst" not in t]
        if not nowe and "wstep" in o:
            continue
        out.append(f"\n[{o['id']}] {o['imie']} ({o['kraj']}), {o['kto']}")
        if "wstep" not in o:
            out.append("  Do wstępu: " + "; ".join(f"{t['t']}: {JAK[t['jak']]}" for t in o["tematy"]))
        for t in nowe:
            out.append(f"  [{t['id']}] {t['t']}: {JAK[t['jak']]}")
            out += [f"    - {f}" for f in t["fakty"]]
            if (o["id"], t["id"]) in wzory:
                out.append(f"    POPRZEDNI TEKST (stare liczby): {wzory[o['id'], t['id']]}")
    if d["bitcoin"]["fakty"] and "tekst" not in d["bitcoin"]:
        out += ["\nBITCOIN", *[f"  - {f}" for f in d["bitcoin"]["fakty"]]]
        if ("bitcoin", "") in wzory:
            out.append(f"  POPRZEDNI TEKST (stare liczby): {wzory['bitcoin', '']}")
    return "\n".join(out)


def opisz(ai, d, wzory=None):
    """Dopisuje do danych teksty, które przeszły sprawdzenie. Zwraca, ile ich zostało."""
    r = ai.ask(PROMPT.format(fakty=lista_faktow(d, wzory)))
    osoby = r.get("osoby") if isinstance(r.get("osoby"), dict) else {}
    poz = []   # (gdzie wpisać, klucz, tekst, fakty)
    for o in d["osoby"]:
        x = osoby.get(o["id"]) if isinstance(osoby.get(o["id"]), dict) else {}
        tematy = x.get("tematy") if isinstance(x.get("tematy"), dict) else {}
        for t in (t for t in o["tematy"] if "tekst" not in t):
            poz.append((t, "tekst", tematy.get(t["id"]), [f"{t['t']}: {JAK[t['jak']]}", *t["fakty"]]))
        if "wstep" not in o:
            poz.append((o, "wstep", x.get("wstep"), [f"{t['t']}: {JAK[t['jak']]}" for t in o["tematy"]]))
    if d["bitcoin"]["fakty"] and "tekst" not in d["bitcoin"]:
        poz.append((d["bitcoin"], "tekst", r.get("bitcoin"), d["bitcoin"]["fakty"]))
    dobre = [p for p in poz if tekst_ok(p[2], p[3], 600 if p[0] is d["bitcoin"] else 420)]
    print(f"Teksty: {len(dobre)} z {len(poz)} z prawdziwymi liczbami")
    if len(dobre) < len(poz) / 2:
        raise ValueError("za dużo zmyślonych liczb")
    zle = set()
    for i in range(0, len(dobre), 9):   # mały recenzent przyjmuje mało tekstu naraz
        w = ai.ocen(RECENZJA.format(lista="\n".join(f"{i + n}. FAKTY: {' | '.join(p[3])}\n   TEKST: {p[2]}" for n, p in enumerate(dobre[i:i + 9], 1))))
        zle |= {x - 1 for x in w.get("usun") or [] if isinstance(x, int) and not isinstance(x, bool)}
    dobre = [p for n, p in enumerate(dobre) if n not in zle]
    print(f"Po recenzji zostało: {len(dobre)}")
    for gdzie, klucz, tekst, _ in dobre:
        gdzie[klucz] = re.sub(r"\s+", " ", tekst).strip()
    return len(dobre)


def main():
    dzis = dt.datetime.now(dt.timezone.utc)
    try:
        stary = json.loads(FEED.read_text())
    except (OSError, ValueError):
        stary = {}
    if stary.get("gotowe") and stary.get("updated", "")[:10] == dzis.strftime("%Y-%m-%d"):
        print("Dziś już opisane.")
        return
    d = dane.zbierz(dane.wszystkie(dzis.date()), dzis.date())
    if sum(len(o["tematy"]) for o in d["osoby"]) < 10:
        sys.exit("Za mało danych z FRED, zostaje poprzedni opis.")
    wzory = przenies(d, stary)
    modele, gotowe = list(stary.get("modele") or []), not brakuje(d)
    print(f"Do napisania: {brakuje(d)}")
    if not gotowe:
        from model import BrakModelu, Zespol
        ai = Zespol(time.time() + CZAS)   # najpierw Gemini flash: 1-2 krótkie zapytania na dobę, a polszczyznę ma najlepszą
        for proba in range(3):   # druga i trzecia próba piszą tylko to, co odpadło
            try:
                opisz(ai, d, wzory)
                gotowe = True
                modele = list(ai.used)
                if not brakuje(d):
                    break
            except BrakModelu as e:
                print("Bez AI, zostają teksty bez zmian i same fakty:", e)
                break
            except (ValueError, TypeError, AttributeError, KeyError) as e:
                print("Zły opis:", e, file=sys.stderr)
    zapisz(d, dzis, modele, gotowe)


def zapisz(d, kiedy, modele, gotowe=True):
    FEED.parent.mkdir(parents=True, exist_ok=True)
    FEED.write_text(json.dumps({"updated": kiedy.strftime("%Y-%m-%dT%H:%M:%SZ"), "modele": modele, "gotowe": gotowe, **d}, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
