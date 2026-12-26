"""Testy automatu badań: python3 scripts/badania/test_badania.py"""
import copy, sys, tempfile, unittest, unittest.mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import analyze, zrodla  # noqa: E402

TEKST = "This paper studies returns. We find that tax-loss selling explains a large part of the January effect in small stocks. " * 3
PRACA = {"tytul": "Tax", "rok": 2006, "cytowania": 5, "url": "https://doi.org/x", "gdzie": "J", "tekst": TEKST, "preprint": False, "data": "2006-01-01"}
CYTAT = "tax-loss selling explains a large part of the January effect"
PLAN = {"nr": 1, "tytul": "T", "zaleznosc": "Z", "kontrteza": {"nazwa": "K", "mechanizm": "m", "szukaj": ["a b"]},
        "przyczyny": [{"nazwa": "P1", "mechanizm": "m", "szukaj": ["c d"]}, {"nazwa": "P2", "mechanizm": "m", "szukaj": ["e f"]}]}
EP = {"id": "e1", "title": "Film", "teza": "Teza", "ch": "X", "url": "https://y", "date": "2026-12-25"}


def praca(nr, cytat=CYTAT, strona="za"):
    return {"nr": nr, "strona": strona, "dotyczy": "akcje", "wynik": "Wynik", "cytat": cytat}


class AI:
    used = ["m"]

    def __init__(self, *odp, recenzja=None):
        self.odp, self.recenzja, self.recenzji = [copy.deepcopy(x) for x in odp], recenzja or {"ok": True, "usun": []}, 0

    def ask(self, prompt):
        return self.odp.pop(0)

    def ocen(self, prompt):
        self.recenzji += 1
        return self.recenzja


def zbadaj(ocena, recenzja=None, prace=None):
    ai = AI(PLAN, ocena, recenzja=recenzja)
    prace = [PRACA, {**PRACA, "tytul": "Dwa"}, {**PRACA, "tytul": "Trzy"}] if prace is None else prace
    return analyze.zbadaj(ai, [EP], [], "mapa", lambda q: prace)[0], ai


class Badania(unittest.TestCase):
    def test_cytat_musi_byc_w_streszczeniu(self):
        self.assertTrue(analyze.cytat_ok("Tax–loss selling explains a large PART of", TEKST))
        self.assertFalse(analyze.cytat_ok("tax-loss selling explains all of the January effect", TEKST))
        self.assertFalse(analyze.cytat_ok("January effect", TEKST))   # za krótki, pasuje do wszystkiego
        self.assertFalse(analyze.cytat_ok(None, TEKST))

    def test_stan_liczy_skrypt(self):
        w, _ = zbadaj({"przyczyny": [{"nr": 1, "prace": [praca(1), praca(2, strona="przeciw")]}, {"nr": 2, "prace": [praca(3, "zmyślony cytat, którego tam na pewno nie ma")]}], "wniosek": "W"})
        self.assertEqual([x["stan"] for x in w["przyczyny"]], ["spor", "brak"])
        self.assertEqual(w["kontrteza"]["stan"], "brak")
        self.assertEqual(w["wniosek"], "W")

    def test_bez_badan_nie_ma_wniosku_modelu(self):
        w, ai = zbadaj({"przyczyny": [], "wniosek": "Udowodnione!"}, prace=[])
        self.assertIn("przypuszczenia", w["wniosek"])
        self.assertEqual(ai.recenzji, 0)

    def test_recenzent_usuwa_i_poprawia(self):
        w, _ = zbadaj({"przyczyny": [{"nr": 1, "prace": [praca(1), praca(2)]}], "wniosek": "Udowodnione!"}, {"ok": False, "usun": [2, 99, "x"], "poprawiony": "Ostrożnie."})
        self.assertEqual([p["t"] for p in w["przyczyny"][0]["prace"]], ["Tax"])
        self.assertEqual(w["wniosek"], "Ostrożnie.")

    def test_dziwne_odpowiedzi_nie_psuja(self):
        w, _ = zbadaj({"przyczyny": [None, {"nr": 9}, {"nr": 1, "prace": [None, praca(0), praca(77), praca(True), praca(1), praca(1)]}], "wniosek": 5, "sugestie": ["x", {"sugestia": "A", "status": "juz_jest"}]})
        self.assertEqual(len(w["przyczyny"][0]["prace"]), 1)
        self.assertEqual(w["sekcje"], [])

    def test_zadna_teza_i_zly_plan(self):
        self.assertEqual(analyze.zbadaj(AI({"nr": 0}), [EP], [], "")[0], None)
        self.assertRaises(ValueError, analyze.zbadaj, AI({"nr": 1, "zaleznosc": "Z", "przyczyny": []}), [EP], [], "")

    def test_nowe_badania(self):
        w = analyze.nowe_badania(AI({"prace": [{**praca(1), "teza": 1}, praca(2, "nie ma takiego zdania w tej pracy")], "wniosek": "W"}), [EP], [PRACA, PRACA])
        self.assertEqual([p.get("mowi") for p in w["nowe"]], ["X: Teza"])
        self.assertIsNone(analyze.nowe_badania(AI({"prace": []}), [EP], [PRACA]))

    def test_zapis(self):
        with tempfile.TemporaryDirectory() as d, unittest.mock.patch.multiple(analyze, OUT=Path(d), FEED=Path(d) / "feed.json"):
            feed = {"badania": []}
            for i in range(analyze.FEED_MAX + 2):
                analyze.zapisz(feed, {"title": f"T{i}"}, 1e9 + i, ["m"])
            self.assertEqual(len(feed["badania"]), analyze.FEED_MAX)
            self.assertEqual(feed["badania"][0]["title"], f"T{analyze.FEED_MAX + 1}")


class Zrodla(unittest.TestCase):
    def test_streszczenie_z_indeksu(self):
        self.assertEqual(zrodla.z_indeksu({"b": [1], "a": [0, 2]}), "a b a")

    def test_zapas_i_brak_sieci(self):
        def padla(q):
            raise OSError("429")
        padla.__name__ = "openalex"
        zapas = unittest.mock.Mock(return_value=[PRACA], __name__="crossref")
        with unittest.mock.patch.multiple(zrodla, openalex=padla, crossref=zapas), unittest.mock.patch.object(zrodla.time, "sleep"):
            self.assertEqual(len(zrodla.szukaj(["a", "b"])), 1)
        with unittest.mock.patch.multiple(zrodla, openalex=padla, crossref=padla), unittest.mock.patch.object(zrodla.time, "sleep"):
            self.assertRaises(OSError, zrodla.szukaj, ["a"])   # brak sieci to nie „brak badań”


if __name__ == "__main__":
    unittest.main()
