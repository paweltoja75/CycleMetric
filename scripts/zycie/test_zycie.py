"""Testy danych z życia: python3 scripts/zycie/test_zycie.py"""
import copy, datetime as dt, sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import dane, opis  # noqa: E402

DZIS = dt.date(2026, 12, 26)


def serie(teraz=103, rok=100):
    """Wszystkie serie takie same: rok temu 100, teraz 103."""
    return {s: [(dt.date(2025, 11, 1), rok), (dt.date(2026, 6, 1), rok), (dt.date(2026, 11, 20), teraz)] for s in dane.SERIE}


def zbierz(s):
    return dane.zbierz(s, DZIS, "/nie/ma")


class AI:
    def __init__(self, odp, usun=()):
        self.odp, self.usun, self.n = odp, usun, 0

    def ask(self, p):
        return copy.deepcopy(self.odp)

    def ocen(self, p):
        self.n += 1
        return {"ok": not self.usun, "usun": list(self.usun) if self.n == 1 else []}


class Dane(unittest.TestCase):
    def test_cztery_osoby(self):
        d = zbierz(serie())
        self.assertEqual([o["id"] for o in d["osoby"]], ["smith", "smithowa", "kowalski", "kowalska"])
        self.assertTrue(all(t["fakty"] and t["jak"] in opis.JAK for o in d["osoby"] for t in o["tematy"]))
        self.assertEqual(d["bitcoin"]["fakty"], [])

    def test_martwa_seria_wypada(self):
        s = serie()
        s["MORTGAGE30US"] = [(dt.date(2024, 1, 1), 6.0), (dt.date(2025, 1, 1), 7.0)]
        s["CP0110PLM086NEST"] = []
        ids = {o["id"]: [t["id"] for t in o["tematy"]] for o in zbierz(s)["osoby"]}
        self.assertNotIn("dom", ids["smith"])
        self.assertNotIn("zakupy", ids["kowalski"])
        self.assertIn("praca", ids["smith"])
        self.assertEqual(zbierz({k: [] for k in s})["osoby"], [])

    def test_ocena(self):
        s = serie()
        s["CES0500000003"] = [(dt.date(2025, 11, 20), 100), (dt.date(2026, 11, 20), 110)]
        s["UNRATE"] = [(dt.date(2025, 11, 20), 4), (dt.date(2026, 11, 20), 4)]
        jaki = lambda d, o, t: next(x["jak"] for y in d["osoby"] if y["id"] == o for x in y["tematy"] if x["id"] == t)
        d = zbierz(s)
        self.assertEqual(jaki(d, "smith", "praca"), "lzej")       # płace rosną szybciej niż ceny
        self.assertEqual(jaki(d, "smithowa", "ludzie"), "ciezej")  # ta sama podwyżka to koszt firmy
        self.assertEqual(jaki(d, "kowalski", "kredyt"), "ciezej")

    def test_liczby_i_rata(self):
        self.assertEqual([dane.l(x, m) for x, m in ((1234.5, 1), (3.0, 1), (-2.25, 2), (2040, 0))], ["1 234,5", "3", "2,25", "2 040"])
        self.assertAlmostEqual(dane.rata(300_000, 6, 30), 1798.65, 1)


class Opis(unittest.TestCase):
    def test_liczby_tylko_z_faktow(self):
        f = ["Rata: 2 040 dolarów, rok wcześniej 1 830", "Mleko: 4,19 dolara"]
        self.assertTrue(opis.tekst_ok("Rata to 2040 dolarów, a mleko kosztuje około 4 dolary.", f))
        for zly in ("Rata to 2 100 dolarów miesięcznie, czyli dużo.", "Mleko 4,29 dolara za cały galon.", "krótki", None, "Mleko drożeje, więc warto kupić Bitcoina.", "Mleko <b>drożeje</b> i drożeje dalej."):
            self.assertFalse(opis.tekst_ok(zly, f), zly)
        self.assertTrue(opis.tekst_ok("Firmy sprzedają za granicę więcej niż rok temu.", f))

    def test_zle_teksty_odpadaja_fakty_zostaja(self):
        d = zbierz(serie())
        odp = {"osoby": {o["id"]: {"wstep": "Żyje się podobnie jak dawniej.", "tematy": {t["id"]: "Tu jest zwykłe zdanie bez liczb." for t in o["tematy"]}} for o in d["osoby"]}}
        odp["osoby"]["smith"]["tematy"]["zakupy"] = "Zapłaci 999 dolarów za mleko w sklepie."
        n = opis.opisz(AI(odp, usun=[1]), d)
        smith = d["osoby"][0]["tematy"]
        self.assertNotIn("tekst", smith[0])   # zmyślona liczba
        self.assertNotIn("tekst", smith[1])   # odrzucił recenzent
        self.assertIn("tekst", smith[2])
        self.assertTrue(smith[0]["fakty"])
        self.assertEqual(n, sum("tekst" in t for o in d["osoby"] for t in o["tematy"]) + 4)

    def test_ocena_przepisana_jako_zdanie_odpada(self):
        for zly in ("Płaci rachunki i widzi, że jest ciężej niż rok temu.", "Idzie na zakupy i ma lżej niż rok temu.", "Rozmawia z klientami i widzi, że jest podobnie jak rok temu."):
            self.assertFalse(opis.tekst_ok(zly, []), zly)
        self.assertTrue(opis.tekst_ok("Zakupy kosztują prawie tyle samo co rok temu.", []))

    def test_dobry_tekst_zostaje_dopoki_fakty_te_same(self):
        stary = zbierz(serie())
        for o in stary["osoby"]:
            o["wstep"] = "Wstęp bez zmian."
            for t in o["tematy"]:
                t["tekst"] = "Stary tekst " + t["id"]
        d = zbierz(serie())
        self.assertEqual((opis.przenies(d, stary), opis.brakuje(d)), ({}, 0))
        s = serie()
        s["GASREGW"] = [(a, v * 1.001) for a, v in s["GASREGW"][:-1]] + [(dt.date(2026, 11, 20), 104)]
        d = zbierz(s)
        wzory = opis.przenies(d, stary)
        self.assertEqual(set(wzory), {("smith", "rachunki"), ("smithowa", "koszty")})
        f = opis.lista_faktow(d, wzory)
        self.assertIn("Stary tekst rachunki", f)
        self.assertNotIn("[zakupy]", f)
        self.assertNotIn("kowalski", f)

    def test_smieci_od_modelu(self):
        for odp in ({}, {"osoby": []}, {"osoby": {"smith": {"tematy": "x"}}}):
            self.assertRaises(ValueError, opis.opisz, AI(odp), zbierz(serie()))


if __name__ == "__main__":
    unittest.main()
