"""Szanse scenariuszy Benjamina Cowena: liczenie, sprawdzanie z rynkiem i uczenie się na jego trafieniach.

Wejście: docs/cowen/prognozy/odcinki/*.json (co powiedział, robi to prognozy.py) i darmowe dane rynkowe.
Wyjście: docs/cowen/prognozy.json (dla aplikacji) i docs/cowen/PROGNOZY.md (do czytania).

Jak powstaje procent:
1. Słowa Cowena → liczba (SLOWA; z badań nad tym, jak ludzie rozumieją „likely”). Gdy sam poda liczbę, bierzemy ją.
2. Kalibracja: prognozy z datą i progiem sprawdzamy z rynkiem i poprawiamy siłę jego słów (kalibracja()).
3. Rynek: jak często w ostatnich 4 latach zdarzał się ruch tej wielkości w takim czasie (bazowa()).
4. Połączenie obu. Waga Cowena rośnie tylko wtedy, gdy jego prognozy naprawdę poprawiają wynik (waga_cowena()).
Powtórzenie tej samej prognozy w wielu odcinkach to dalej jedna prognoza, więc w ocenie liczy się raz.
"""
import bisect, datetime as dt, json, math, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "cowen"
WARSTWA = OUT / "prognozy" / "odcinki"

# Słowo → szansa. „likely” ok. 0,73 i „unlikely” ok. 0,25 to średnie z badania PMC6469752; reszta ułożona wokół nich.
SLOWA = {"pewne": 0.95, "bardzo_prawdopodobne": 0.87, "prawdopodobne": 0.73, "raczej_tak": 0.62, "mozliwe": 0.45, "malo_prawdopodobne": 0.25, "prawie_wykluczone": 0.07}
STOSUNEK = {"wierzy": 1.0, "rozwaza": 0.5, "druga_strona": 0.3, "cytuje": 0.0}
TYPY = {"glowna_teza": 1.0, "aktualizacja": 1.0, "spekulacja": 0.8, "druga_strona": 0.4, "rozliczenie": 1.0, "edukacja": 0.7}
SPRAWDZ = ("dotknie_nizej", "dotknie_wyzej", "nie_zejdzie_nizej", "nie_wyjdzie_wyzej", "koniec_nizej", "koniec_wyzej")

# Pytania tak/nie, do których pasuje każdy cykl. „tak” i „nie” z różnych odcinków zmieniają ten sam procent.
SCENARIUSZE = {
    "btc_nizszy_dolek": "BTC zejdzie jeszcze poniżej dołka tej bessy",
    "btc_dno_okno": "Dno cyklu BTC wypada między IV kwartałem roku midterm a początkiem następnego roku",
    "btc_odbicie": "BTC mocno odbije w najbliższych tygodniach lub miesiącach",
    "btc_50w": "BTC wróci na stałe nad średnią 50 tygodni",
    "btc_nowy_szczyt": "BTC pobije rekord wszech czasów w ciągu roku",
    "btc_cykl4": "Czteroletni cykl BTC nadal działa",
    "btc_slabszy_od_zlota": "BTC będzie słabszy od złota",
    "alty_slabsze": "Altcoiny będą słabsze od BTC",
    "akcje_korekta": "S&P 500 spadnie o co najmniej 10%",
    "akcje_wyzej": "S&P 500 pójdzie na nowe szczyty",
    "dolar_wyzej": "Dolar (DXY) pójdzie wyżej",
    "zloto_wyzej": "Złoto pójdzie wyżej",
    "fed_podwyzki": "Fed podniesie stopy",
    "fed_ciecia": "Fed obniży stopy",
    "recesja": "Rynek pracy się załamie albo przyjdzie recesja",
}
WZORCE = {
    "midterm_q4_slabosc": "Rok midterm: BTC słabnie w IV kwartale",
    "midterm_dno_q4q1": "Rok midterm: dno cyklu BTC między IV a I kwartałem",
    "midterm_dolek_luty": "Rok midterm: dołek BTC w lutym",
    "midterm_dolek_lato": "Rok midterm: dołek BTC latem",
    "midterm_rajd_lato": "Rok midterm: letnie odbicie BTC",
    "midterm_akcje_korekta": "Rok midterm: korekta akcji",
    "przedwyborczy_wzrost": "Rok przedwyborczy: BTC rośnie",
    "po_podwyzce_spadek": "Po pierwszej podwyżce stóp BTC spada o co najmniej 20%",
    "falszywe_wybicie": "Wybicie szczytu w bessie okazuje się fałszywe",
    "opor_50w": "Odbicie w bessie zatrzymuje średnia 50 tygodni",
    "pod_cena_realizowana": "Bessa kończy się pod ceną realizowaną",
    "po_kapitulacji_dryf": "Po kapitulacji BTC jeszcze kilka tygodni osuwa się w dół",
}

# aktywo: nazwa, jednostka, czy zmiany liczymy względnie (cena) czy w punktach (stopy), opóźnienie danych w dniach
AKTYWA = {
    "btc": ("BTC", "USD", True, 2), "eth": ("ETH", "USD", True, 2), "eth_btc": ("ETH/BTC", "", True, 2), "btc_zloto": ("BTC w uncjach złota", "oz", True, 2),
    "zloto": ("Złoto", "USD", True, 2), "btc_dominacja": ("Dominacja BTC", "%", False, 2), "sp500": ("S&P 500", "pkt", True, 5), "nasdaq": ("Nasdaq", "pkt", True, 5),
    "dxy": ("Dolar DXY", "pkt", True, 12), "stopa_fed": ("Stopa Fed (górna granica)", "%", False, 5), "rent_10y": ("Rentowność 10Y", "%", False, 5),
    "bezrobocie": ("Bezrobocie w USA", "%", False, 45), "cpi_rr": ("Inflacja CPI r/r", "%", False, 50),
}
D = dt.timedelta
LATA4 = 1461


def data(s):
    try:
        return dt.date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def logit(p):
    p = min(0.98, max(0.02, p))
    return math.log(p / (1 - p))


def sig(x):
    return 1 / (1 + math.exp(-max(-30, min(30, x))))


# ---------------------------------------------------------------- dane rynkowe

class Seria:
    """Dni rosnąco z najniższą, najwyższą i ostatnią wartością dnia. Gdy znamy tylko zamknięcie, wszystkie trzy są równe."""

    def __init__(self, wiersze):
        w = sorted(wiersze)
        self.d = [x[0] for x in w]
        self.lo = [x[1] for x in w]
        self.hi = [x[2] for x in w]
        self.c = [x[3] for x in w]

    def do(self, d):
        """Indeks ostatniego dnia nie późniejszego niż d (-1 = brak)."""
        return bisect.bisect_right(self.d, d) - 1

    def na(self, d):
        i = self.do(d)
        return self.c[i] if i >= 0 else None


def curl(url, ua="curl/8.5.0"):
    r = subprocess.run(["curl", "-sf", "--http1.1", "-m", "40", "--retry", "2", "-A", ua, url], capture_output=True, text=True)
    return r.stdout


def fred(sid, od="2014-01-01"):
    out = []
    for w in curl(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={od}").splitlines()[1:]:
        d, _, v = w.partition(",")
        try:
            out.append((data(d), float(v)))
        except ValueError:
            pass
    return out


CMC = "https://api.coinmarketcap.com/data-api/v3/"


def cmc(cid, od, dzis):
    out = {}
    while od < dzis:
        k = min(od + D(days=360), dzis + D(days=1))
        s, e = (int(dt.datetime(x.year, x.month, x.day, tzinfo=dt.timezone.utc).timestamp()) for x in (od, k))
        try:
            for q in json.loads(curl(f"{CMC}cryptocurrency/historical?id={cid}&convertId=2781&timeStart={s}&timeEnd={e}&interval=1d", "Mozilla/5.0"))["data"]["quotes"]:
                x = q["quote"]
                out[data(q["timeOpen"])] = (x["low"], x["high"], x["close"])
        except (ValueError, KeyError, TypeError) as err:
            print("CMC", cid, od, err, file=sys.stderr)
        od = k - D(days=1) if k <= dzis else k
    return [(d, *v) for d, v in out.items()]


def dominacja(dzis):
    e = int(dt.datetime(dzis.year, dzis.month, dzis.day, tzinfo=dt.timezone.utc).timestamp()) + 86400
    try:
        q = json.loads(curl(f"{CMC}global-metrics/quotes/historical?format=chart&interval=1d&timeStart={e - 2190 * 86400}&timeEnd={e}", "Mozilla/5.0"))["data"]["quotes"]
        return [(data(x["timestamp"]), x["btcDominance"]) for x in q]
    except (ValueError, KeyError, TypeError) as err:
        print("dominacja", err, file=sys.stderr)
        return []


def dxy(pary):
    """Oficjalny wzór indeksu DXY z kursów sześciu walut (FRED nie ma samego DXY)."""
    wagi = {"DEXUSEU": -0.576, "DEXJPUS": 0.136, "DEXUSUK": -0.119, "DEXCAUS": 0.091, "DEXSDUS": 0.042, "DEXSZUS": 0.036}
    m = {k: dict(pary[k]) for k in wagi}
    out = []
    for d in sorted(set.intersection(*(set(x) for x in m.values()))):
        out.append((d, 50.14348112 * math.prod(m[k][d] ** w for k, w in wagi.items())))
    return out


def rynek(dzis):
    ids = ["SP500", "NASDAQCOM", "DFEDTARU", "DGS10", "UNRATE", "CPIAUCSL", "DEXUSEU", "DEXJPUS", "DEXUSUK", "DEXCAUS", "DEXSDUS", "DEXSZUS"]
    with ThreadPoolExecutor(6) as p:
        f = dict(zip(ids, p.map(fred, ids)))
        btc, eth, paxg = p.map(lambda a: cmc(a[0], a[1], dzis), [(1, dt.date(2014, 1, 1)), (1027, dt.date(2017, 1, 1)), (4705, dt.date(2020, 1, 1))])
        dom = p.submit(dominacja, dzis).result()
    zam = lambda pts: [(d, v, v, v) for d, v in pts if d]
    b, e, g = ({x[0]: x[3] for x in s} for s in (btc, eth, paxg))
    cpi = dict(f["CPIAUCSL"])
    s = {
        "btc": btc, "eth": eth, "zloto": zam(g.items()), "btc_dominacja": zam(dom),
        "eth_btc": zam((d, e[d] / b[d]) for d in e if d in b), "btc_zloto": zam((d, b[d] / g[d]) for d in g if d in b),
        "sp500": zam(f["SP500"]), "nasdaq": zam(f["NASDAQCOM"]), "dxy": zam(dxy(f)), "stopa_fed": zam(f["DFEDTARU"]), "rent_10y": zam(f["DGS10"]),
        "bezrobocie": zam(f["UNRATE"]), "cpi_rr": zam((d, (v / cpi[d.replace(year=d.year - 1)] - 1) * 100) for d, v in cpi.items() if d.replace(year=d.year - 1) in cpi),
    }
    return {k: Seria(v) for k, v in s.items() if v}


def poziomy(R, d):
    """Stan rynku z dnia filmu: model zamienia nim „nowy dołek” albo „50W” na liczbę."""
    out = []
    for a, (n, u, _, lag) in AKTYWA.items():
        s = R.get(a)
        v = s.na(d - D(days=lag if lag > 12 else 1)) if s else None
        if v is not None:
            out.append(f"{a} ({n}) = {v:.4g} {u}" if v < 100 else f"{a} ({n}) = {v:.0f} {u}")
    s = R.get("btc")
    if s:
        i = s.do(d - D(days=1))
        if i > 400:
            h = max(range(max(0, i - LATA4), i + 1), key=lambda k: s.hi[k])
            lo = min(range(h, i + 1), key=lambda k: s.lo[k])
            out += [f"BTC: szczyt cyklu {s.hi[h]:.0f} ({s.d[h]})", f"BTC: najniższa cena od szczytu cyklu {s.lo[lo]:.0f} ({s.d[lo]})",
                    f"BTC: średnia 50 tygodni {sum(s.c[i - 349:i + 1]) / 350:.0f}"]
            if i >= 1400:
                out.append(f"BTC: średnia 200 tygodni {sum(s.c[i - 1399:i + 1]) / 1400:.0f}")
    s = R.get("sp500")
    if s:
        i = s.do(d - D(days=1))
        if i > 0:
            out.append(f"S&P 500: najwyższe zamknięcie od roku {max(s.c[max(0, i - 251):i + 1]):.0f}")
    return "\n".join(out)


# ---------------------------------------------------------------- sprawdzanie prognozy z rynkiem

def strona(typ):
    """(czy patrzymy na górę, czy liczy się tylko koniec okna, czy zaprzeczamy)"""
    return typ in ("dotknie_wyzej", "nie_wyjdzie_wyzej", "koniec_wyzej"), typ.startswith("koniec"), typ.startswith("nie_")


def wynik(R, p, pub, dzis):
    """(True/False/None, data). None = jeszcze nie wiadomo. Liczymy od dnia po publikacji."""
    s, c = R.get(p["sprawdz"]["a"]), p["sprawdz"]
    if not s or not s.d:
        return None, None
    od, do = max(data(p["od"]), pub + D(days=1)), data(p["do"])
    gora, koniec, neg = strona(c["typ"])
    lag = AKTYWA[c["a"]][3]
    kompletne = dzis > do and s.d[-1] >= do - D(days=min(lag, 31))
    i, j = bisect.bisect_left(s.d, od), s.do(do)
    if koniec:
        if not kompletne or j < 0:
            return None, None
        return (s.c[j] >= c["prog"] if gora else s.c[j] <= c["prog"]), do
    for k in range(i, j + 1):
        if (s.hi[k] >= c["prog"]) if gora else (s.lo[k] <= c["prog"]):
            return not neg, s.d[k]
    return (neg, do) if kompletne else (None, None)


def bazowa(R, c, od, do, dzien):
    """Szansa z samego rynku: w ilu oknach z 4 lat przed `dzien` podobny ruch zdarzył się w takim samym czasie."""
    s = R.get(c["a"])
    if not s:
        return None
    i0 = s.do(dzien)
    if i0 < 0 or not s.c[i0]:
        return None
    gora, koniec, neg = strona(c["typ"])
    wzgl = AKTYWA[c["a"]][2]
    if wzgl and c["prog"] <= 0:
        return None
    ruch = c["prog"] / s.c[i0] if wzgl else c["prog"] - s.c[i0]
    dni = max(1, (s.d[i0] - s.d[max(0, i0 - 250)]).days / min(250, max(1, i0)))  # ile dni kalendarza na jeden wiersz
    a, b = max(1, round((od - dzien).days / dni)), max(1, round((do - dzien).days / dni))
    lewy = max(0, s.do(dzien - D(days=LATA4)))
    n = k = 0
    for x in range(lewy, i0 - b + 1, max(1, (i0 - b - lewy) // 500)):
        cel = s.c[x] * ruch if wzgl else s.c[x] + ruch
        w = s.c[x + b:x + b + 1] if koniec else (s.hi if gora else s.lo)[x + a:x + b + 1]
        n += 1
        k += (max(w) >= cel) if gora else (min(w) <= cel)
    if n < 20:
        return None
    niezalezne = max(1.0, (i0 - lewy) / b)  # okna na siebie zachodzą, więc mamy tylko tyle osobnych prób
    p = (k / n * niezalezne + 0.5) / (niezalezne + 1)
    return 1 - p if neg else p


# ---------------------------------------------------------------- uczenie się na trafieniach

def szansa_slow(p):
    return p["p_podane"] / 100 if p.get("p_podane") is not None else SLOWA[p["slowo"]]


def grupuj(ps):
    """Ta sama prognoza powtarzana w kolejnych odcinkach dostaje razem wagę 1."""
    grupy = {}
    for p in ps:
        c = p["sprawdz"]
        g, k, _ = strona(c["typ"])
        for key, (log, do) in grupy.items():
            blisko = abs(log - (c["prog"])) <= 0.03 * max(abs(log), 1e-9)
            if key[:3] == (c["a"], g, k) and blisko and abs((data(p["do"]) - do).days) <= 21:
                p["_g"] = key
                break
        else:
            p["_g"] = (c["a"], g, k, len(grupy))
            grupy[p["_g"]] = (c["prog"], data(p["do"]))
    ile = {}
    for p in ps:
        ile[p["_g"]] = ile.get(p["_g"], 0) + 1
    for p in ps:
        p["_w"] = 1 / ile[p["_g"]]
    return len(grupy)


def kalibracja(hist, sila=6.0):
    """Poprawka a + b·logit(p) dopasowana do trafień, ściągana do „bez zmian” (a=0, b=1), dopóki danych jest mało."""
    a, b = 0.0, 1.0
    for _ in range(40):
        ga, gb, haa, hbb, hab = sila * a, sila * (b - 1), sila, sila, 0.0
        for x, y, w in hist:
            q = sig(a + b * x)
            r, h = w * (q - y), w * q * (1 - q)
            ga += r; gb += r * x; haa += h; hbb += h * x * x; hab += h * x
        det = haa * hbb - hab * hab
        da, db = (hbb * ga - hab * gb) / det, (haa * gb - hab * ga) / det
        a, b = a - max(-1, min(1, da)), b - max(-1, min(1, db))
        if abs(da) + abs(db) < 1e-6:
            break
    return a, max(0.0, min(1.6, b))


def polacz(cowen, baza, w):
    return cowen if baza is None else sig(w * logit(cowen) + (1 - w) * logit(baza))


def waga_cowena(hist, n0=10.0):
    """Ile wagi dać Cowenowi obok rynku: najmniejszy błąd na rozliczonych prognozach, ściągany do 50%."""
    xs = [h for h in hist if h[1] is not None]
    blad = lambda w: sum(q * (polacz(c, b, w) - y) ** 2 for c, b, y, q in xs) + n0 * 0.1 * (w - 0.5) ** 2
    return min((i / 20 for i in range(21)), key=blad)


def brier(pary):
    s = sum(w for _, _, w in pary)
    return sum(w * (p - y) ** 2 for p, y, w in pary) / s if s else None


def ocen(ps):
    """Uczciwy sprawdzian: każdą prognozę oceniamy tylko z wiedzą z dnia jej publikacji."""
    done = sorted((p for p in ps if p["_wynik"] is not None), key=lambda p: p["_pub"])
    for p in done:
        znane = [q for q in done if q["_kiedy"] < p["_pub"]]
        kal = kalibracja([(logit(szansa_slow(q)), q["_wynik"], q["_w"]) for q in znane])
        w = waga_cowena([(sig(kal[0] + kal[1] * logit(szansa_slow(q))), q["_baza0"], q["_wynik"], q["_w"]) for q in znane])
        p["_kal"] = sig(kal[0] + kal[1] * logit(szansa_slow(p)))
        p["_razem"] = polacz(p["_kal"], p["_baza0"], w)
    return done


# ---------------------------------------------------------------- składanie wyników

def waga_czasu(dni, polowa):
    return 0.5 ** (max(0, dni) / polowa)


def szansa_scenariusza(wzm, dzien, kal, polowa=30.0):
    """Średnia ważona logitów: nowsze, pewniejsze wypowiedzi ważą więcej. Jedna wzmianka zostaje bliżej 50%."""
    licz, waga, n = 0.0, 0.6, 0  # 0.6 = ostrożny start przy 50%
    for m in wzm:
        if m["pub"] > dzien or m["koniec"] < dzien or (dzien - m["pub"]).days > 180:
            continue
        w = waga_czasu((dzien - m["pub"]).days, polowa) * m["w"]
        if w <= 0:
            continue
        x = kal[0] + kal[1] * logit(m["p"])
        licz += w * (x if m["tak"] else -x); waga += w; n += 1
    return (sig(licz / waga), n) if n else (None, 0)


def nastroj(eps, dzien, pole, polowa=21.0):
    s = w = 0.0
    for e in eps:
        dni = (dzien - e["_pub"]).days
        v = (e.get("nastroj") or {}).get(pole)
        if dni < 0 or dni > 120 or v is None:
            continue
        q = waga_czasu(dni, polowa) * TYPY.get(e.get("typ"), 0.7)
        s += q * v; w += q
    return round(s / w) if w else None


def tygodnie(eps, dzis, ile=52):
    od = min(e["_pub"] for e in eps)
    return [d for d in (dzis - D(days=7 * i) for i in range(ile, -1, -1)) if d >= od]


SPEK = re.compile(r"sp\w*ulation", re.I)


def zloz(eps, R, dzis):
    """Wszystkie odcinki + rynek → jeden wynik dla aplikacji."""
    eps = sorted((e for e in eps if e.get("mowi_cowen")), key=lambda e: e["_video"]["published"])
    for e in eps:
        e["_pub"] = data(e["_video"]["published"])
    if not eps:
        return None
    ps = []
    for e in eps:
        for p in e.get("prognozy") or []:
            p["_pub"], p["_e"] = e["_pub"], e
            p["_wynik"] = p["_kiedy"] = None
            if p.get("sprawdz") and not p.get("warunek") and p.get("cytat_ok") is not False and p["stosunek"] != "cytuje" and p["okno_z"] != "domysl":
                y, k = wynik(R, p, p["_pub"], dzis)
                p["_wynik"], p["_kiedy"] = (None if y is None else int(y)), k
                p["_baza0"] = bazowa(R, p["sprawdz"], max(data(p["od"]), p["_pub"] + D(days=1)), data(p["do"]), p["_pub"])
                ps.append(p)
    grupuj(ps)
    done = ocen([p for p in ps if p["stosunek"] == "wierzy"])
    kal = kalibracja([(logit(szansa_slow(p)), p["_wynik"], p["_w"]) for p in done])
    kalibr = lambda p: sig(kal[0] + kal[1] * logit(szansa_slow(p)))
    wc = waga_cowena([(kalibr(p), p["_baza0"], p["_wynik"], p["_w"]) for p in done])

    def para(klucz, xs=None):
        return [(klucz(p), p["_wynik"], p["_w"]) for p in (done if xs is None else xs)]
    zbaza = [p for p in done if p["_baza0"] is not None]
    nw = lambda xs: round(sum(p["_w"] for p in xs), 1)
    traf = lambda xs: round(sum(p["_w"] * p["_wynik"] for p in xs) / sum(p["_w"] for p in xs), 3) if xs else None
    sr = lambda f, xs: round(sum(p["_w"] * f(p) for p in xs) / sum(p["_w"] for p in xs), 3) if xs else None
    grupa = lambda n, xs: {"n": n, "ile": nw(xs), "mowil": sr(szansa_slow, xs), "trafione": traf(xs), "rynek": sr(lambda p: p["_baza0"], [p for p in xs if p["_baza0"] is not None])}
    progi = [(0, 0.5, "do 50%"), (0.5, 0.7, "50–70%"), (0.7, 0.8, "70–80%"), (0.8, 1.01, "ponad 80%")]
    r3 = lambda x: None if x is None else round(x, 3)
    ocena = {
        "n": nw(done), "wszystkie": len(done), "trafione": traf(done), "mowil": sr(szansa_slow, done), "waga": wc, "kal": [round(x, 3) for x in kal],
        "brier": {"slowa": r3(brier(para(szansa_slow, zbaza))), "kal": r3(brier(para(lambda p: p["_kal"], zbaza))), "rynek": r3(brier(para(lambda p: p["_baza0"], zbaza))), "razem": r3(brier(para(lambda p: p["_razem"], zbaza)))},
        "grupy": [g for g in [grupa(n, [p for p in done if a <= szansa_slow(p) < b]) for a, b, n in progi] if g["ile"]],
        "tytul": [g for g in (grupa("„Speculation” w tytule", [p for p in done if SPEK.search(p["_e"]["_video"]["title"])]),
                              grupa("pozostałe odcinki", [p for p in done if not SPEK.search(p["_e"]["_video"]["title"])])) if g["ile"]],
        "aktywa": sorted((g for g in (grupa(AKTYWA[a][0], [p for p in done if p["sprawdz"]["a"] == a]) for a in AKTYWA) if g["ile"] >= 2), key=lambda g: -g["ile"]),
    }

    wzm = {}
    for e in eps:
        for p in e.get("prognozy") or []:
            if p["scenariusz"] in SCENARIUSZE:
                wzm.setdefault(p["scenariusz"], []).append({
                    "pub": e["_pub"], "koniec": min(data(p["do"]), p["_kiedy"] or data(p["do"])), "tak": p["strona"] == "tak", "p": szansa_slow(p),
                    "w": STOSUNEK[p["stosunek"]] * TYPY.get(e.get("typ"), 0.7), "cytat": p["cytat"], "vid": e["_video"]["id"], "tytul": e["_video"]["title"], "czas": p.get("czas", "")})
    tyg = tygodnie(eps, dzis)
    scen = []
    for k, xs in wzm.items():
        p, _ = szansa_scenariusza(xs, dzis, kal)
        if p is None:
            continue
        stare, _ = szansa_scenariusza(xs, dzis - D(days=30), kal)
        zywe = [m for m in xs if m["koniec"] >= dzis and m["w"] > 0]
        if not zywe:
            continue
        o = max(zywe, key=lambda m: (m["pub"], m["w"]))
        scen.append({"k": k, "n": SCENARIUSZE[k], "p": round(p, 2), "bylo": r3(stare), "odc": len({m["vid"] for m in xs if (dzis - m["pub"]).days <= 90}), "ost": o["pub"].isoformat(),
                     "tak": sum(m["tak"] for m in zywe), "nie": sum(not m["tak"] for m in zywe), "cytat": o["cytat"], "strona": "tak" if o["tak"] else "nie", "vid": o["vid"], "tytul": o["tytul"], "czas": o["czas"],
                     "linia": [[d.isoformat(), r3(szansa_scenariusza(xs, d, kal)[0])] for d in tyg]})
    scen.sort(key=lambda s: (-min(s["odc"], 3), -abs(s["p"] - 0.5)))

    def opis(p):
        c = p["sprawdz"]
        return {"co": p["co"], "a": c["a"], "typ": c["typ"], "prog": c["prog"], "od": p["od"], "do": p["do"], "pub": p["_pub"].isoformat(), "slowa": r3(szansa_slow(p)), "liczba": p.get("p_podane") is not None,
                "cytat": p["cytat"], "czas": p.get("czas", ""), "vid": p["_e"]["_video"]["id"], "tytul": p["_e"]["_video"]["title"], "strona2": p["stosunek"] == "druga_strona" or p["_e"].get("typ") == "druga_strona"}
    otw, byly = [], set()
    for p in sorted(ps, key=lambda p: p["_pub"], reverse=True):  # najnowsza wersja każdej prognozy
        if p["_wynik"] is not None or p["_g"] in byly or data(p["do"]) < dzis:
            continue
        byly.add(p["_g"])
        b = bazowa(R, p["sprawdz"], max(data(p["od"]), dzis + D(days=1)), data(p["do"]), dzis)
        w = wc * waga_czasu((dzis - p["_pub"]).days, 60) * STOSUNEK[p["stosunek"]]
        otw.append({**opis(p), "cowen": r3(kalibr(p)), "rynek": r3(b), "p": r3(polacz(kalibr(p), b, w)), "razy": sum(q["_g"] == p["_g"] for q in ps)})
    rozl, byly = [], set()
    for p in sorted(done, key=lambda p: (p["_kiedy"], p["_pub"]), reverse=True):
        if p["_g"] in byly:
            continue
        byly.add(p["_g"])
        rozl.append({**opis(p), "wynik": p["_wynik"], "kiedy": p["_kiedy"].isoformat(), "rynek": r3(p["_baza0"])})

    wz = {}
    for e in eps:
        for w in e.get("wzorce") or []:
            if w["klucz"] in WZORCE:
                g = wz.setdefault(w["klucz"], {})
                for lata, v in ((w["lata_tak"], 1), (w["lata_nie"], -1)):
                    for r in lata:
                        g[r] = g.get(r, 0) + v
    wzorce = []
    for k, g in wz.items():
        tak, nie = sorted(r for r, v in g.items() if v > 0), sorted(r for r, v in g.items() if v < 0)
        if len(tak) + len(nie) >= 2:
            wzorce.append({"k": k, "n": WZORCE[k], "tak": tak, "nie": nie, "p": round((len(tak) + 1) / (len(tak) + len(nie) + 2), 2)})
    wzorce.sort(key=lambda w: (-w["p"], -len(w["tak"])))

    an, suma = {}, 0.0
    for e in eps:
        dni = (dzis - e["_pub"]).days
        if dni <= 60:
            for x in e.get("analogie") or []:
                w = waga_czasu(dni, 21) * x["waga"]
                an[x["rok"]] = an.get(x["rok"], 0) + w; suma += w
    swieze = [e for e in reversed(eps) if (dzis - e["_pub"]).days <= 45]
    zr = lambda e: {"vid": e["_video"]["id"], "tytul": e["_video"]["title"], "data": e["_video"]["published"]}
    nast = {k: nastroj(eps, dzis, k) for k in ("tygodnie", "cykl")}
    return {
        "dzien": dzis.isoformat(), "odcinki": len(eps), "od": eps[0]["_video"]["published"], "prognozy": sum(len(e.get("prognozy") or []) for e in eps),
        "nastroj": {**nast, "bylo": {k: nastroj(eps, dzis - D(days=30), k) for k in nast}, "linia": [[d.isoformat(), nastroj(eps, d, "tygodnie"), nastroj(eps, d, "cykl")] for d in tyg]},
        "scenariusze": scen[:12], "otwarte": sorted(otw, key=lambda p: p["do"])[:25], "rozliczone": rozl[:25], "ocena": ocena, "wzorce": wzorce,
        "analogie": [{"rok": r, "udzial": round(w / suma, 2)} for r, w in sorted(an.items(), key=lambda x: -x[1])[:5]] if suma else [],
        "zmieni": [{**zr(e), "co": x} for e in swieze for x in (e.get("zmieni_zdanie") or [])[:2]][:6],
        "lekcje": [{**zr(e), **x} for e in reversed(eps) for x in e.get("rozliczenia") or []][:12],
        "typy": {e["_video"]["id"]: {"typ": e["typ"], "dlaczego": e.get("typ_dlaczego", ""), "pewnosc": e.get("pewnosc")} for e in eps[-40:]},
    }


def pct(x):
    return "–" if x is None else f"{round(x * 100)}%"


def markdown(w):
    o = w["ocena"]
    b = o["brier"]
    wiersz = lambda *x: "| " + " | ".join(str(y).replace("|", "/") for y in x) + " |"
    yt = lambda x: f"[{x['tytul']}](https://youtu.be/{x['vid']})"
    return "\n".join([
        "# Szanse scenariuszy Benjamina Cowena", "", f"Stan na {w['dzien']}. Generowane automatycznie (`scripts/cowen/szanse.py`), {w['odcinki']} odcinków od {w['od']}.", "",
        "## Scenariusze", "", "| Pytanie | Szansa wg Cowena | 30 dni temu | Odcinki z 90 dni | Ostatnio |", "|---|---|---|---|---|",
        *[wiersz(s["n"], pct(s["p"]), pct(s["bylo"]), s["odc"], f"„{s['cytat']}” ({s['ost']}, {yt(s)})") for s in w["scenariusze"]], "",
        "## Prognozy z datą", "", "| Co | Do kiedy | Cowen | Rynek | Razem |", "|---|---|---|---|---|",
        *[wiersz(p["co"], p["do"], pct(p["cowen"]), pct(p["rynek"]), pct(p["p"])) for p in w["otwarte"]], "",
        "## Rozliczone", "", "| Co | Powiedział | Szansa ze słów | Rynek | Wynik |", "|---|---|---|---|---|",
        *[wiersz(p["co"], p["pub"], pct(p["slowa"]), pct(p["rynek"]), ("✓ " if p["wynik"] else "✗ ") + p["kiedy"]) for p in w["rozliczone"]], "",
        "## Jak trafia", "", f"Rozliczone prognozy: {o['n']} (bez powtórzeń). Trafione {pct(o['trafione'])}, ze słów wychodziło {pct(o['mowil'])}.",
        f"Błąd (Brier, mniej = lepiej): słowa {b['slowa'] or '–'}, po kalibracji {b['kal'] or '–'}, sam rynek {b['rynek'] or '–'}, razem {b['razem'] or '–'}. Waga Cowena: {pct(o['waga'])}.", "",
        "## Powtarzalne wydarzenia", "", "| Wzorzec | Zadziałał | Nie zadziałał | Szansa |", "|---|---|---|---|",
        *[wiersz(x["n"], ", ".join(map(str, x["tak"])) or "–", ", ".join(map(str, x["nie"])) or "–", pct(x["p"])) for x in w["wzorce"]], ""])


def zbuduj(dzis=None, R=None):
    dzis = dzis or dt.datetime.now(dt.timezone.utc).date()
    eps = [json.loads(f.read_text()) for f in sorted(WARSTWA.glob("*.json"))]
    w = zloz(eps, R or rynek(dzis), dzis) if eps else None
    if not w:
        return None
    (OUT / "prognozy.json").write_text(json.dumps(w, ensure_ascii=False, separators=(",", ":")))
    (OUT / "PROGNOZY.md").write_text(markdown(w))
    return w


if __name__ == "__main__":
    w = zbuduj()
    print(json.dumps((w or {}).get("ocena"), ensure_ascii=False, indent=1))
