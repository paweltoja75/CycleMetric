"""Testy szans scenariuszy Cowena: python3 scripts/cowen/test_szanse.py"""
import datetime as dt, math, random, sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import prognozy, szanse  # noqa: E402

PUB = dt.date(2026, 6, 1)
DNI = [dt.date(2022, 1, 1) + dt.timedelta(days=i) for i in range(1826)]


def seria(f):
    return szanse.Seria([(d, f(d) * 0.99, f(d) * 1.01, f(d)) for d in DNI])


def los(ziarno=1):
    r, x, m = random.Random(ziarno), 100.0, {}
    for d in DNI:
        x *= math.exp(r.gauss(0, 0.03)); m[d] = x
    return seria(m.get)


def pr(typ="dotknie_nizej", prog=90, od="2026-06-02", do="2026-07-01", **k):
    return {"co": "x", "scenariusz": "btc_nizszy_dolek", "strona": "tak", "stosunek": "wierzy", "slowo": "prawdopodobne", "p_podane": None, "cytat": "c", "czas": "01:00",
            "od": od, "do": do, "okno_z": "podal", "warunek": "", "sprawdz": {"a": "btc", "typ": typ, "prog": prog}, **k}


def ep(vid, pub, ps, **k):
    return {"_video": {"id": vid, "title": "Bitcoin", "published": pub}, "mowi_cowen": True, "typ": "glowna_teza", "nastroj": {"tygodnie": -50, "cykl": 20}, "prognozy": ps, "wzorce": [], "analogie": [], "zmieni_zdanie": [], "rozliczenia": [], **k}


class Wynik(unittest.TestCase):
    # cena 100, tylko 10.06 spada do 80, a od 20.06 wynosi 120
    R = {"btc": seria(lambda d: 80 if d == dt.date(2026, 6, 10) else 120 if d >= dt.date(2026, 6, 20) else 100)}

    def w(self, p, dzis=dt.date(2026, 12, 1)):
        return szanse.wynik(self.R, p, PUB, dzis)

    def test_dotkniecie(self):
        self.assertEqual(self.w(pr()), (True, dt.date(2026, 6, 10)))
        self.assertEqual(self.w(pr("nie_zejdzie_nizej")), (False, dt.date(2026, 6, 10)))
        self.assertEqual(self.w(pr("dotknie_wyzej", 130)), (False, dt.date(2026, 7, 1)))
        self.assertEqual(self.w(pr("nie_wyjdzie_wyzej", 130)), (True, dt.date(2026, 7, 1)))

    def test_koniec_okna(self):
        self.assertEqual(self.w(pr("koniec_wyzej", 110))[0], True)
        self.assertEqual(self.w(pr("koniec_nizej", 90))[0], False)

    def test_trwajace_okno_nie_jest_porazka(self):
        self.assertEqual(self.w(pr("dotknie_wyzej", 130), dt.date(2026, 6, 15)), (None, None))
        self.assertEqual(self.w(pr("nie_wyjdzie_wyzej", 130), dt.date(2026, 6, 15)), (None, None))

    def test_dzien_filmu_sie_nie_liczy(self):
        p = pr(od="2026-06-10")
        self.assertEqual(szanse.wynik(self.R, p, dt.date(2026, 6, 10), dt.date(2026, 12, 1))[0], False)


class Rynek(unittest.TestCase):
    def test_bazowa(self):
        R = {"btc": los()}
        teraz = R["btc"].na(PUB)
        b = lambda x, typ="dotknie_nizej", dni=60: szanse.bazowa(R, {"a": "btc", "typ": typ, "prog": teraz * x}, PUB + dt.timedelta(days=1), PUB + dt.timedelta(days=dni), PUB)
        self.assertGreater(b(0.95), b(0.7))
        self.assertGreater(b(0.8, dni=120), b(0.8, dni=15))
        self.assertAlmostEqual(b(0.8) + b(0.8, "nie_zejdzie_nizej"), 1)
        self.assertGreater(b(0.8), b(0.8, "koniec_nizej"))

    def test_bez_zagladania_w_przyszlosc(self):
        a = los()
        b = szanse.Seria([(d, l, h, c) if d <= PUB else (d, 1, 1, 1) for d, l, h, c in zip(a.d, a.lo, a.hi, a.c)])
        c = {"a": "btc", "typ": "dotknie_nizej", "prog": a.na(PUB) * 0.8}
        f = lambda s: szanse.bazowa({"btc": s}, c, PUB + dt.timedelta(days=1), PUB + dt.timedelta(days=60), PUB)
        self.assertEqual(f(a), f(b))


class Nauka(unittest.TestCase):
    def test_malo_danych_malo_zmienia(self):
        self.assertEqual(szanse.kalibracja([]), (0.0, 1.0))
        a, b = szanse.kalibracja([(szanse.logit(0.73), 0, 1)])
        self.assertGreater(szanse.sig(a + b * szanse.logit(0.73)), 0.6)

    def test_uczy_sie_ze_slowa_sa_za_mocne(self):
        h = [(szanse.logit(0.87), int(i % 2 == 0), 1) for i in range(100)]
        a, b = szanse.kalibracja(h)
        self.assertAlmostEqual(szanse.sig(a + b * szanse.logit(0.87)), 0.5, delta=0.05)

    def test_waga(self):
        dobry = [(0.9, 0.5, 1, 1)] * 30 + [(0.1, 0.5, 0, 1)] * 30
        zly = [(0.9, 0.5, 0, 1)] * 30 + [(0.1, 0.5, 1, 1)] * 30
        self.assertEqual((szanse.waga_cowena([]), szanse.waga_cowena(dobry), szanse.waga_cowena(zly)), (0.5, 1.0, 0.0))

    def test_powtorzenia_licza_sie_raz(self):
        ps = [pr(prog=90), pr(prog=91), pr(prog=90, do="2026-07-10"), pr(prog=70)]
        self.assertEqual(szanse.grupuj(ps), 2)
        self.assertAlmostEqual(sum(p["_w"] for p in ps), 2)


class Scenariusz(unittest.TestCase):
    def s(self, *xs):
        wzm = [{"pub": PUB - dt.timedelta(days=d), "koniec": PUB + dt.timedelta(days=90), "tak": t, "p": 0.87, "w": 1} for d, t in xs]
        return szanse.szansa_scenariusza(wzm, PUB, (0, 1))[0]

    def test_nowsze_waza_wiecej_i_kierunek_sie_odwraca(self):
        self.assertGreater(self.s((0, True), (60, False)), 0.5)
        self.assertLess(self.s((60, True), (0, False)), 0.5)

    def test_wiecej_odcinkow_przybliza_do_jego_zdania_ale_go_nie_przekracza(self):
        jeden, piec = self.s((0, True)), self.s(*[(i, True) for i in range(5)])
        self.assertTrue(0.5 < jeden < piec < 0.87)

    def test_po_terminie_wypada(self):
        self.assertEqual(szanse.szansa_scenariusza([{"pub": PUB, "koniec": PUB, "tak": True, "p": .9, "w": 1}], PUB + dt.timedelta(days=1), (0, 1)), (None, 0))


class Calosc(unittest.TestCase):
    def test_zloz(self):
        R = {"btc": seria(lambda d: 100 if d < dt.date(2026, 6, 10) else 80)}
        eps = [ep("a", "2026-06-01", [pr()]), ep("b", "2026-06-03", [pr(), pr(prog=60, do="2027-03-01")], wzorce=[{"klucz": "midterm_q4_slabosc", "lata_tak": [2014, 2018, 2022], "lata_nie": [], "cytat": ""}]),
               ep("c", "2026-06-25", [pr(prog=61, do="2027-03-05", warunek=""), pr(prog=50, do="2027-03-01", warunek="jeśli akcje spadną")]), ep("gosc", "2026-06-26", [], mowi_cowen=False)]
        w = szanse.zloz(eps, R, dt.date(2026, 12, 1))
        self.assertEqual((w["odcinki"], w["ocena"]["n"], w["ocena"]["wszystkie"], w["ocena"]["trafione"]), (3, 1, 2, 1))
        self.assertEqual([(p["prog"], p["razy"]) for p in w["otwarte"]], [(61, 2)])
        self.assertEqual(w["wzorce"][0]["p"], 0.8)
        self.assertEqual(len(w["rozliczone"]), 1)
        self.assertIn("✓ 2026-06-10", szanse.markdown(w))


class Oczyszczanie(unittest.TestCase):
    V = {"id": "a", "title": "t", "published": "2026-06-01"}
    R = {"btc": seria(lambda d: 100)}

    def o(self, tekst="", **k):
        return prognozy.oczysc({"prognozy": [pr(**k)]}, self.V, tekst, self.R)["prognozy"]

    def test_prog_juz_spelniony_nie_jest_prognoza(self):
        self.assertIsNone(self.o(prog=110)[0]["sprawdz"])
        self.assertIsNone(self.o(typ="dotknie_wyzej", prog=95)[0]["sprawdz"])
        self.assertIsNotNone(self.o(prog=90)[0]["sprawdz"])
        self.assertIsNone(self.o(prog=5)[0]["sprawdz"])

    def test_smieci_wypadaja(self):
        self.assertEqual(self.o(slowo="może kiedyś"), [])
        self.assertEqual(self.o(do="2026-01-01"), [])
        self.assertEqual(self.o(do="wkrótce")[0]["okno_z"], "domysl")

    def test_cytat(self):
        t = "[00:01] I think that bitcoin will likely go lower in the fourth quarter. " * 30
        self.assertTrue(self.o(t, cytat="Bitcoin will likely go lower in the fourth quarter")[0]["cytat_ok"])
        self.assertFalse(self.o(t, cytat="Ethereum is going to ten thousand dollars")[0]["cytat_ok"])
        self.assertIsNone(self.o(cytat="cokolwiek bez transkrypcji")[0]["cytat_ok"])

    def test_wymyslony_prog_wypada(self):
        t = "[00:01] Bitcoin could still fall into the 70 to 85k range or so, my guess is weakness persists. " * 20
        R = {"btc": seria(lambda d: 100_000)}
        f = lambda typ, prog: prognozy.oczysc({"prognozy": [pr(typ, prog, cytat="Bitcoin could still fall into the 70 to 85k range")]}, self.V, t, R)["prognozy"][0]["sprawdz"]
        self.assertIsNotNone(f("dotknie_nizej", 85_000))
        self.assertIsNotNone(f("dotknie_nizej", 70_000))
        self.assertIsNone(f("dotknie_nizej", 60_000))       # takiej liczby nie powiedział
        self.assertIsNotNone(f("koniec_nizej", 100_500))    # sam kierunek: cena z dnia filmu
        self.assertEqual(prognozy.liczby("106 to 107, 57K, $48,000, 30 thousand") & {106, 57000, 48000, 30000}, {106, 57000, 48000, 30000})

    def test_goscie(self):
        self.assertTrue(prognozy.gosc("Mike McGlone: The Great Reversion - ITC Conference 2026"))
        self.assertFalse(prognozy.gosc("Benjamin Cowen: Investing Through the Cycles Keynote - ITC Conference 2026"))


if __name__ == "__main__":
    unittest.main()
