"""Testy automatu wdrażającego: python3 scripts/automat/test_automat.py"""
import datetime as dt, io, json, os, re, shutil, subprocess, sys, tempfile, unittest, unittest.mock, urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import cykle, lekcje, propozycje, wybor, publikuj, stan_ai, wdrazaj, zasady, zdrowie, zgloszenia  # noqa: E402
from model import BrakModelu, ROOT, Zespol, limit_dnia, powod_bledu, rank_gemini, rank_inni, wytnij_json  # noqa: E402

BOT = {"login": zgloszenia.BOT}
PAKIET = """Zgłoszenie zbiorcze: 2 sugestii.

### 1. Makro
**Sugestia:** Rezerwy % PKB
**Źródło:** [2] Film B

### 2. Cykle
**Sugestia:** Seria
**Źródło:** [1] Film A

## Źródła
**[1] Odcinek:** Film A
Teza: a

**[2] Odcinek:** Film B
Teza: b

_Zaakceptowane_"""


def issue(login, title, labels=()):
    return {"user": {"login": login}, "title": title, "labels": [{"name": l} for l in labels]}


class Zgloszenia(unittest.TestCase):
    def test_tylko_wlasciciel(self):
        p = zgloszenia.przyjete
        self.assertTrue(p(issue("Saz", "[Sugestia Cowen] x"), "saz"))
        self.assertFalse(p(issue("saz", "[film+] x"), "saz"))
        self.assertFalse(p(issue("obcy", "[Sugestia Cowen] x", ["wdrazaj"]), "saz"))
        self.assertFalse(p(issue(zgloszenia.BOT, "[Sugestia automat] x"), "saz"))
        self.assertTrue(p(issue(zgloszenia.BOT, "[Sugestia automat] x", ["wdrazaj"]), "saz"))
        self.assertFalse(p({**issue("saz", "[Sugestia] x"), "pull_request": {}}, "saz"))

    def test_punkty(self):
        r = zgloszenia.punkty("[Sugestia Cowen] Pakiet", PAKIET)
        self.assertEqual(list(r), ["1", "2"])
        self.assertIn("Rezerwy", r["1"])
        self.assertIn("Teza: b", r["1"])
        self.assertNotIn("Teza: a", r["1"])
        self.assertEqual(list(zgloszenia.punkty("[Sugestia Cowen] jedna", "treść")), ["1"])

    def test_stan(self):
        def k(d, user=BOT):
            return {"user": user, "body": f"x\n<!-- automat:{json.dumps(d)} -->"}
        losy = {1: "scalony", 2: "odrzucony", 3: "ponow"}
        s = zgloszenia.stan([k({"1": {"w": "pr", "pr": 1}, "2": {"w": "pr", "pr": 2}, "3": {"w": "pr", "pr": 3}, "4": {"w": "nieudany"}}),
                             k({"5": {"w": "juz_jest"}}, {"login": "obcy"})], losy.get)
        self.assertEqual({n: zgloszenia.zalatwiony(s.get(n)) for n in "12345"}, {"1": True, "2": True, "3": False, "4": False, "5": False})
        zle = {"w": "nieudany", "v": zgloszenia.SILNIK}
        self.assertTrue(zgloszenia.zalatwiony(zgloszenia.stan([k({"4": zle})] * 2, losy.get)["4"]))
        # porażki starszej wersji automatu się nie liczą: punkt dostaje nowe próby
        self.assertFalse(zgloszenia.zalatwiony(zgloszenia.stan([k({"4": {"w": "nieudany"}})] * 2 + [k({"4": zle})], losy.get)["4"]))
        # wdrożony, ale dwa razy odrzucony przez próbę w przeglądarce: koniec prób
        s = zgloszenia.stan([k({"4": x}) for x in ({"w": "pr", "pr": 1}, zle, {"w": "pr", "pr": 1}, zle)], losy.get)
        self.assertTrue(zgloszenia.zalatwiony(s["4"]))
        self.assertTrue(zgloszenia.zalatwiony({"w": "zgoda"}))
        self.assertFalse(zgloszenia.zalatwiony({"w": "zgoda"}, True))


class Zasady(unittest.TestCase):
    def test_pliki(self):
        for p, jest, ok in [("src/math/a.ts", True, True), ("tests/nowy.test.ts", False, True), ("tests/math.test.ts", True, False),
                            ("src/features/layout.test.ts", True, False), (".github/workflows/x.yml", False, False), ("package.json", True, False),
                            ("scripts/cowen/analyze.py", True, False), ("src/../scripts/x.ts", False, False), ("src/core/updateCheck.ts", True, False)]:
            self.assertEqual(zasady.wolno(p, jest) is None, ok, p)

    def test_grozne(self):
        self.assertEqual(zasady.grozne("+const a = 1;\n-eval(x)"), [])
        self.assertEqual(zasady.grozne("+eval(x)"), ["eval"])
        self.assertTrue(zasady.grozne("+  it.skip('x')"))
        self.assertEqual(zasady.grozne("+const re = /a/.exec(x); // retrieval (x)"), [])

    def test_grozne_dostep(self):
        for zle in ("import x from 'axios'", "const e = process.env.X", "fetch('https:' + h)", "fetch(`https://${h}/x`)", "fetch('//zly.pl')", "atob(x)", "import 'node:fs'"):
            self.assertTrue(zasady.grozne("+" + zle), zle)
        for ok in ("import { a } from '../math/a';", "import { it } from 'vitest';", "const u = 'https://api.binance.com/x'; // opis", "https://mempool.space/api"):
            self.assertEqual(zasady.grozne("+" + ok), [], ok)

    def test_hosty(self):
        g = "abc:src/a.ts:const u = 'https://api.binance.com/x'\nabc:src/a.test.ts:'https://x.pl'"
        self.assertEqual(zasady.znane_hosty(g), {"api.binance.com"})
        self.assertEqual(zasady.hosty("+'https://api.binance.com@zly.pl/x'"), {"api.binance.com@zly.pl"})

    def test_latka(self):
        f = zasady.sprawdz_latke
        self.assertEqual(f("1\t0\tsrc/a.ts\n2\t2\tpackage.json", " create mode 100644 tests/a.test.ts", lambda p: True), [])
        self.assertTrue(f("1\t0\t.github/workflows/a.yml", "", lambda p: True))
        self.assertTrue(f("1\t0\tsrc/a.ts", " create mode 120000 src/a.ts", lambda p: False))
        self.assertTrue(f("0\t9\ttests/a.test.ts", " delete mode 100644 tests/a.test.ts", lambda p: True))


class Kod(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup)
        self.r = Path(t.name)
        for p in ("src/data/changelog.ts", "src/i18n/dict.txt", "package.json", "package-lock.json"):
            (self.r / p).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / p, self.r / p)
        (self.r / "src/a.ts").write_text("a\nb\nb\n")

    def test_naloz(self):
        bl = wdrazaj.naloz({"edycje": [{"plik": "src/a.ts", "szukaj": "a", "zamien": "c"}, {"plik": "src/a.ts", "szukaj": "b", "zamien": "x"},
                                       {"plik": "package.json", "szukaj": "vite", "zamien": "x"}],
                            "nowe_pliki": [{"plik": "tests/n.test.ts", "tresc": "x"}, {"plik": "src/a.ts", "tresc": "x"}],
                            "slownik": ["Zupełnie nowy tekst|Brand new text", "zły wiersz", "Linia|Line"]}, self.r)
        self.assertEqual(len(bl), 3, bl)
        self.assertEqual((self.r / "src/a.ts").read_text(), "c\nb\nb\n")
        self.assertTrue((self.r / "src/i18n/dict.txt").read_text().endswith("\nZupełnie nowy tekst|Brand new text\n"))

    def test_formalne_pomylki(self):
        """Prawdziwe pomyłki modeli z 24.12.2026, na których padały próby, choć kod był dobry."""
        (self.r / "tests").mkdir()
        (self.r / "tests/a.test.ts").write_text("stary")
        (self.r / "src/b.ts").write_text("export const a = 1;\nexport function f() {\n    return a;\n}\n")
        d = {"edycje": [{"plik": "src/i18n/dict.txt", "szukaj": "Linia|Line", "zamien": "Linia|Line\nTekst z edycji|Edited text"},
                        {"plik": "tests/a.test.ts", "szukaj": "stary", "zamien": "x"},
                        {"plik": "src/b.ts", "szukaj": "export function f() {\n  return a;\n}", "zamien": "export function f() {\n  return a + 1;\n}"}],
             "nowe_pliki": [{"plik": "tests/a.test.ts", "tresc": "nowy"}]}
        self.assertEqual(wdrazaj.naloz(d, self.r), [])
        self.assertEqual((self.r / "tests/a.test.ts").read_text(), "stary")
        self.assertEqual((self.r / "tests/a-2.test.ts").read_text(), "nowy\n")
        self.assertIn("return a + 1;", (self.r / "src/b.ts").read_text())
        self.assertIn("\nTekst z edycji|Edited text\n", (self.r / "src/i18n/dict.txt").read_text())
        # poprawka trafia do tego samego nowego testu, a edycja, która już weszła, nie jest błędem
        d["nowe_pliki"][0]["tresc"], d["_nowe"] = "poprawiony", {"tests/a-2.test.ts"}
        self.assertEqual(wdrazaj.naloz(d, self.r), [])
        self.assertEqual((self.r / "tests/a-2.test.ts").read_text(), "poprawiony\n")
        # pełna nowa wersja pliku wchodzi, skrót gubiący eksporty nie
        pelny = "export const a = 2;\nexport function f() {\n    return a + 10;\n}\n"
        self.assertEqual(wdrazaj.naloz({"nowe_pliki": [{"plik": "src/b.ts", "tresc": pelny}]}, self.r), [])
        self.assertTrue(wdrazaj.naloz({"nowe_pliki": [{"plik": "src/b.ts", "tresc": "export const a = 2;"}]}, self.r))
        self.assertEqual((self.r / "src/b.ts").read_text(), pelny)
        self.assertIn("return a + 10;", wdrazaj.naloz({"edycje": [{"plik": "src/b.ts", "szukaj": "return a + 99; // x", "zamien": "y"}]}, self.r)[0])
        self.assertEqual(wdrazaj.znajdz("const wynik = foo(1);\n", "  wynik = foo(1);  "), "wynik = foo(1);")

    def test_na_swiezy_main(self):
        zdalne, r = self.r / "zdalne", self.r / "kopia"
        g = lambda k, *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=k, check=True, capture_output=True, text=True).stdout.strip()

        def zapis(k, **p):
            for n, t in p.items():
                f = k / {"dic": wdrazaj.DICT, "mapa": wdrazaj.MAPA}.get(n, f"src/{n}.ts")
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(t)
            g(k, "add", "-A"); g(k, "commit", "-qm", "x")
        zdalne.mkdir(); g(zdalne, "init", "-qb", "main")
        zapis(zdalne, a="1\n", dic="A|A\n", mapa="{}\n")
        g(self.r, "clone", "-q", "--depth=1", f"file://{zdalne}", "kopia")
        baza = g(r, "rev-parse", "HEAD")
        zapis(r, b="punkt 1\n", dic="A|A\nB|B\n", mapa="{1}\n")
        zapis(r, a="punkt 2\n")
        zapis(zdalne, a="ktoś inny\n", dic="A|A\nC|C\n", mapa="{2}\n")
        opisy = [{"tytul": "1", "nr_opisu": 0}, {"tytul": "2", "nr_opisu": 2}]
        wyniki = [{"nr_opisu": 0}, {"w": "juz_jest"}, {"nr_opisu": 2}]
        stary, wdrazaj.ROOT = wdrazaj.ROOT, r
        try:
            with unittest.mock.patch.dict("os.environ", {"GITHUB_REF_NAME": "main"}):
                nowa = wdrazaj.na_swiezy_main(opisy, wyniki, baza)
        finally:
            wdrazaj.ROOT = stary
        self.assertEqual(nowa, g(zdalne, "rev-parse", "HEAD"))
        self.assertEqual(([o["tytul"] for o in opisy], len(wyniki)), (["1"], 2))     # punkt 2 koliduje: wraca do kolejki
        self.assertEqual(((r / "src/a.ts").read_text(), (r / "src/b.ts").read_text()), ("ktoś inny\n", "punkt 1\n"))
        self.assertEqual(sorted((r / wdrazaj.DICT).read_text().split()), ["A|A", "B|B", "C|C"])
        self.assertEqual(g(r, "status", "--porcelain"), "")

    def test_instrukcja(self):
        """Instrukcja dla AI nie może wskazywać plików, których już nie ma, a typy muszą się dać wyjąć z kodu."""
        t = wdrazaj.instrukcja()
        for p in re.findall(r"`(src/[\w./-]+\.\w+)`", t):
            self.assertTrue((ROOT / p).exists() or p == "src/math/nazwa.ts", p)
        self.assertEqual(wdrazaj.typy().count("export "), len(wdrazaj.TYPY))
        self.assertIn("hlinesL", wdrazaj.typy())
        w = wdrazaj.WSTEP.format(claude="", zakazane="", zrodla="", instrukcja=t, typy=wdrazaj.typy(), lekcje=lekcje.tekst({}))
        self.assertIn("Co wpisać gdzie", w)
        self.assertIn("Top 5", wdrazaj.uczciwosc())
        self.assertNotIn("## Zmiana widoku", wdrazaj.uczciwosc())
        self.assertEqual(wdrazaj.z_bledu("src/a/b.ts(3,1): error TS1 | tests/x.test.ts: zły"), ["src/a/b.ts", "tests/x.test.ts"])

    def test_seria_fred(self):
        def http(u, headers=None, timeout=0):
            s = re.search(r"id=(\w+)", u)[1]
            if s == "ZMYSLONA":
                raise urllib.error.HTTPError(u, 404, "", {}, None)
            if s == "AWARIA":
                raise OSError("timeout")
            return ("observation_date,X\n" + "2026-01-01,5\n" * (13 if s == "KROTKA" else 100)).encode()
        z = lambda s: f"+  {{ id: '{s}', name: 'x', unit: 'mln', freq: 'M', since: '2015-01-01' }},"
        with unittest.mock.patch.object(wdrazaj.analyze, "http", http):
            zn = {}
            self.assertIn("Nie ma serii FRED ZMYSLONA", wdrazaj.fred(z("ZMYSLONA"), zn))
            self.assertIn("Nie ma serii FRED ZMYSLONA", wdrazaj.fred(z("ZMYSLONA"), zn))
            self.assertIn("tylko 13 odczytów", wdrazaj.fred(z("KROTKA"), zn))
            self.assertEqual([wdrazaj.fred(z(s), zn) for s in ("KROTKA", "DOBRA", "AWARIA")], ["", "", ""])

    def test_lekcje(self):
        class Ai:
            deadline, clock = 9999, staticmethod(lambda: 0)

            def __init__(self, r): self.r = r

            def ask(self, p):
                self.p = p
                if self.r is None:
                    raise BrakModelu("x")
                return self.r
        self.assertEqual(lekcje.skrot("dużo tekstu\n ✓ ok\n FAIL  tests/a.test.ts\n AssertionError: expected 5 to be 1\n"), "FAIL  tests/a.test.ts | AssertionError: expected 5 to be 1")
        s = lekcje.ucz(Ai({"lekcje": [{"nr": 0, "tekst": "Policz <b>elementy</b> https://x.pl przed testem"}, "śmieć", {"nr": 7}]}), {}, ["a", "a"], "2026-12-24")
        self.assertEqual(s["lekcje"], [{"tekst": "Policz belementy/b przed testem", "ile": 1, "ostatnio": "2026-12-24"}])
        s = lekcje.ucz(Ai(None), s, ["b"], "2026-12-25")                      # brak modelu: błąd czeka
        self.assertEqual(s["czeka"], ["b"])
        ai = Ai({"lekcje": [{"nr": 1}, {"nr": 0, "tekst": "Nowa"}]})
        s = lekcje.ucz(ai, s, [], "2026-12-26")
        self.assertEqual(([(x["tekst"], x["ile"]) for x in s["lekcje"]], s["czeka"]), ([("Policz belementy/b przed testem", 2), ("Nowa", 1)], []))
        self.assertIn("1. b", ai.p)
        self.assertEqual(ai.deadline, 9999)
        self.assertIn("zdarzyło się 2 razy", lekcje.tekst(s))
        self.assertEqual(lekcje.poprawne("zły"), {"lekcje": [], "czeka": []})
        self.assertEqual(len(lekcje.poprawne({"lekcje": [{"tekst": f"l{i}"} for i in range(99)]})["lekcje"]), lekcje.ILE)

    def test_przyczyna_wraca_do_nastepnej_proby(self):
        k = publikuj.komentarz([{"punkt": "1", "w": "nieudany", "powod": "x", "co": "error TS1 {a} --> <b>"}], None)
        s = zgloszenia.stan([{"user": BOT, "body": k}], {}.get)["1"]
        self.assertEqual((s["w"], s["prob"]), ("nieudany", 1))
        self.assertIn("error TS1", s["co"])

    def test_drugi_sedzia(self):
        class Ai:
            recenzent = "maly"

            def __init__(self, *o, maly=False): self.o, self.bez, self.maly = list(o), [], maly

            def ocen(self, p, bez=None):
                self.bez.append(bez)
                x = self.o.pop(0)
                if x is None:
                    raise BrakModelu("x")
                return {"ok": bool(x), "powody": [] if x is True else ["zmyślone"]}
        for odp, ok, ile in (((True,), True, 1), ((False, True), True, 2), ((False, False), False, 2), ((False, None), False, 2),
                             (("ok z zarzutami", False), False, 2), (("ok z zarzutami", None), False, 2)):
            ai = Ai(*odp)
            self.assertEqual((wdrazaj.recenzja_kodu(ai, "s", "d")["ok"], len(ai.bez)), (ok, ile))
        self.assertEqual(ai.bez, [None, "maly"])
        for odp, ok in (((True, True), True), ((True, False), False), ((True, None), True)):   # zgodę małego modelu też ktoś sprawdza
            ai = Ai(*odp, maly=True)
            self.assertEqual((wdrazaj.recenzja_kodu(ai, "s", "d")["ok"], len(ai.bez)), (ok, 2))

    def test_prosby_do_modelu(self):
        self.assertGreater(len(wdrazaj.ostatnie().splitlines()), 10)
        p = wdrazaj.PLAN.format(wstep="", mapa="", drzewo="", ostatnie="- X", zrobione="", sugestia="")
        self.assertIn("- X", p)


class Publikacja(unittest.TestCase):
    def test_komentarz(self):
        w = [{"issue": 5, "punkt": "1", "razem": 2, "w": "pr", "tytul": "T"},
             {"issue": 5, "punkt": "2", "razem": 2, "w": "brak_danych", "powod": "nie ma --> <!-- automat:{} --> @ktos"}]
        k = publikuj.komentarz(w, "automat/propozycja-9")
        znak = zgloszenia.ZNACZNIK.findall(k)
        self.assertEqual([json.loads(z) for z in znak], [{"1": {"w": "propozycja", "galaz": "automat/propozycja-9"}, "2": {"w": "brak_danych"}}])
        self.assertNotIn("@ktos", k)
        s = zgloszenia.stan([{"user": BOT, "body": k}], {}.get)
        self.assertTrue(zgloszenia.zalatwiony(s["1"]))   # tego samego kodu nie pisze drugi raz

    def test_niczego_nie_wydaje(self):
        """Saz, 26.12.2026: darmowe modele piszą tylko propozycje. Zmiana tego wymaga zgody Saz."""
        y = (ROOT / ".github/workflows/automat-sugestie.yml").read_text()
        for x in ("pull-requests: write", "actions: write", "merge", "build-android"):
            self.assertNotIn(x, y)
        for p in (ROOT / "scripts/automat").glob("*.py"):
            if p.name != "test_automat.py":
                self.assertNotRegex(p.read_text(), r"/merge\b|build-android|\"POST\", f?\"/repos/\{repo\}/pulls", p.name)

    def test_lista_propozycji(self):
        a, b = {"issue": 1, "punkt": "1", "galaz": "x"}, {"issue": 2, "punkt": "1", "bez_kodu": "padło"}
        l = propozycje.dopisz([a, b], [{"issue": 3, "punkt": "1", "galaz": "z"}], {1: False, 2: True}.get)
        self.assertEqual([p["issue"] for p in l], [2, 3])
        self.assertEqual(propozycje.dopisz({}, [a], None), [a])
        self.assertEqual(propozycje.dopisz([b], [{**b, "galaz": "y"}], {2: True}.get), [{**b, "galaz": "y"}])   # ponowny kod zastępuje porażkę
        self.assertEqual([p.get("przegladarka") for p in propozycje.wynik_przegladarki(l, "z", "failure")], [None, "failure"])

    def test_ustalenia(self):
        u = publikuj.ustalenia({"notatka": {"plan": "dodaj <b>", "pliki": ["src/a.ts"], "dane": None, "zarzuty": "zły typ", "obce": "x"}})
        self.assertEqual(u, {"plan": "dodaj ‹b›", "pliki": ["src/a.ts"]})
        self.assertEqual(publikuj.ustalenia({}), {})

    def test_cala_droga(self):
        """Od wyniku pisania do gałęzi i listy, na prawdziwym gicie, bez GitHuba."""
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup)
        r, k = Path(t.name) / "r", Path(t.name) / "k"
        k.mkdir(); (r / "src").mkdir(parents=True)
        g = lambda *a, d=r: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=d, check=True, capture_output=True, text=True).stdout
        g("init", "-q", "--bare", "o.git", d=Path(t.name)); g("init", "-q", "-b", "main"); g("remote", "add", "origin", str(Path(t.name) / "o.git"))
        (r / "src/a.ts").write_text("const u = 'https://api.binance.com/x';\n"); g("add", "-A"); g("commit", "-qm", "x")
        baza = g("rev-parse", "HEAD").strip()
        latki = []
        for i in range(2):
            (r / f"src/n{i}.ts").write_text("export const a = 1;\n"); g("add", "-A"); g("commit", "-qm", "p")
            (k / f"{i}.patch").write_text(g("diff", "HEAD^", "HEAD")); latki.append({"plik": f"{i}.patch", "nr_opisu": i})
        w = [{"issue": 5, "punkt": str(i + 1), "w": "pr", "tytul": f"T{i}", "nr_opisu": i, "notatka": {"plan": "p"}} for i in range(2)] + [{"issue": 5, "punkt": "3", "w": "nieudany", "powod": "nie wyszło"}]
        (k / "meta.json").write_text(json.dumps({"baza": baza, "latki": latki, "wyniki": w, "zamknij_issue": [], "ai": {"petla": "dziala"}}))
        zapisane, wywolane = {}, []
        def gh(m, p, d=None):
            wywolane.append((m, p)); return {"labels": [], "state": "open"}
        from unittest import mock
        with mock.patch.multiple(publikuj, ROOT=r, gh=gh), mock.patch.object(publikuj.stan_ai, "pobierz", lambda *a: {}), \
             mock.patch.object(publikuj.stan_ai, "zapisz", lambda repo, s, plik="stan.json", opis="": zapisane.update({plik: s})), \
             mock.patch.object(sys, "argv", ["x", str(k)]), mock.patch.dict(os.environ, {"GITHUB_REPOSITORY": "ja/r", "GITHUB_RUN_ID": "7", "GITHUB_OUTPUT": str(k / "out")}):
            publikuj.main()
        l = zapisane[propozycje.PLIK]
        self.assertEqual([(p["punkt"], bool(p.get("commit"))) for p in l], [("1", True), ("2", True), ("3", False)])
        self.assertEqual(l[1]["zmienione"], ["src/n1.ts +1 -0"])
        self.assertEqual(zapisane["stan.json"]["propozycje"], 2)
        self.assertEqual(g("branch", "--format=%(refname:short)", d=Path(t.name) / "o.git").split(), ["automat/propozycja-7"])   # main nietknięty
        self.assertEqual({p for m, p in wywolane if m != "GET"}, {"/repos/ja/r/issues/5/comments"})

    def test_zgloszenie_claude(self):
        i = {"title": "[Sugestia Cowen] x", "user": {"login": "ja"}, "labels": []}
        self.assertTrue(zgloszenia.przyjete(i, "ja"))
        self.assertFalse(zgloszenia.przyjete({**i, "labels": [{"name": "claude"}]}, "ja"))


class Wybor(unittest.TestCase):
    def test_klucz_jak_w_aplikacji(self):   # te same wartości sprawdza tests/automatStan.test.ts
        self.assertEqual([wybor.klucz("a1", t) for t in ("Dodać linię MVRV", "ż📍 x")], ["a1:1e4ly49", "a1:ta1asl"])

    def test_dwie_zgodne_oceny(self):
        l = [{"klucz": str(i), "tekst": f"t{i}", "sekcja": "Makro"} for i in range(1, 6)]
        czyste = dict.fromkeys(wybor.FLAGI, False)
        o = lambda nr, x, **k: {"nr": nr, "ocena": x, **czyste, **k}
        a = {"oceny": [o(1, 9), o(2, 9), o(3, 10), o(4, 9), o(5, 10)]}
        b = {"oceny": [o(1, 8), o(2, 7), o(3, 10, jeden_cykl=True), {"nr": 5, "ocena": 9}]}
        w = wybor.werdykt(l, a, b)
        self.assertEqual({s["klucz"] for s in w if s["ok"]}, {"1"})          # 2: za niska, 3: flaga, 5: brak flag to nie zgoda
        self.assertNotIn("4", {s["klucz"] for s in w})                        # brak drugiej oceny: wróci następnym razem

    def test_tekst_jak_w_aplikacji(self):
        e = {"id": "a", "dane": [{"dane": "Cena BTC", "po_co": "tabela", "zrodlo_darmowe": "FRED"}], "pomysly": [{"pomysl": "Macierz", "priorytet": "sredni", "dane_darmowe": "BTC"}]}
        self.assertEqual([s["tekst"] for s in wybor.sugestie([e])], ["Cena BTC · po co: tabela · źródło: FRED", "[sredni] Macierz · dane: BTC"])

    def test_powtorki_razem(self):
        l = [{"klucz": str(i), "tekst": f"t{i}", "sekcja": "Cykle", "gdzie": "", "laczy_z": "", "forma": "", "zrodlo": "", "url": "", "data": ""} for i in range(1, 5)]
        o = lambda nr, x, r=0: {"nr": nr, "ocena": x, "razem": r, "powod": "", **dict.fromkeys(wybor.FLAGI, False)}
        a = {"oceny": [o(1, 8), o(2, 8, 1), o(3, 9, 2), o(4, 8, 1)]}
        b = {"oceny": [o(1, 8), o(2, 8, 1), o(3, 9, 1), o(4, 8, 4)]}          # 4 łączy tylko jeden model; „razem” z samą sobą nic nie znaczy
        w = [s for s in wybor.werdykt(l, a, b) if s["ok"]]
        self.assertEqual([(s["klucz"], sorted(r["klucz"] for r in s["razem"])) for s in w], [("3", ["1", "2"]), ("4", [])])
        p = zgloszenia.punkty("[Sugestia wybrana] x", wybor.tresc({"modele": ["a", "b"], "przyjete": w}))
        self.assertEqual(list(p), ["1", "2"])
        self.assertIn("t1", p["1"])
        self.assertEqual(wybor.dzis_przyjete({"a": {"nr": 5, "kiedy": "d"}, "b": {"nr": 5, "kiedy": "d", "razem": True}, "c": {"kiedy": "d"}}, "d"), 1)

    def test_nowe(self):
        t = dt.datetime(2026, 12, 30, tzinfo=dt.timezone.utc).timestamp()
        s = lambda k, d, tx: {"klucz": k, "data": d, "tekst": tx}
        dlugi = "Dodać do karty Stopy procentowe linię średniej z 12 miesięcy"
        r = wybor.nowe([s("a", "2026-12-20", "stara"), s("b", "2026-12-28", "oceniona"), s("c", "2026-12-28", dlugi), s("d", "2026-12-28", "nowa rzecz"), s("e", "2026-12-27", "Nowa rzecz!")],
                       {"b": {}}, ["**Sugestia:** " + dlugi + "."], t)
        self.assertEqual([x["klucz"] for x in r], ["d"])

    def test_zgloszenie_trafia_do_kolejki(self):
        x = {"sekcja": "Makro", "tekst": "Dodaj @x <b>linię", "gdzie": "Analiza → Makro", "laczy_z": "", "forma": "nowa seria", "oceny": [9.0, 8.0], "powod": "ok", "zrodlo": "T", "url": "https://x", "data": "2026-12-24"}
        p = zgloszenia.punkty("[Sugestia wybrana] x", wybor.tresc({"modele": ["a", "b"], "przyjete": [x, x]}))
        self.assertEqual(list(p), ["1", "2"])
        self.assertIsNone(re.search(wdrazaj.POZA, p["1"]))


class Zdrowie(unittest.TestCase):
    def test_tylko_naprawia(self):
        rap = "\n".join(f"✓ karta{i}: ok" for i in range(40)) + "\n⚠ street: Ulica. Ton brak danych\n⚠ leverage: niedostępne\n⚠ ledger: brak danych\n\nSTART: x"
        zle = zdrowie.zepsute(rap, [{"karta": "karta5", "co": "dane z 2025"}, {"karta": "zmyślona"}])
        self.assertEqual(set(zle), {"street", "karta5"})
        self.assertIsNone(zdrowie.zepsute(rap.replace("ok", "brak danych")))   # awaria sieci nie liczy się kartom
        stan, hist = {}, []
        for tydz in range(1, 31):
            stan, ak = zdrowie.krok(stan, {"street": "brak danych"})
            hist += [tydz] * len(ak)
        self.assertEqual(hist, [3, 16, 29])   # tylko naprawy, nigdy usunięcie
        self.assertEqual(zdrowie.martwe(stan), [])
        self.assertEqual(zdrowie.martwe({"street": {"tyg": 416}}), ["street"])
        self.assertEqual(zdrowie.krok(stan, {}), ({}, []))

    def test_zgloszenie_i_przegladarka(self):
        from porownaj import bledy
        z = zdrowie.zgloszenie("street", "brak danych", "Analiza → Ryzyko → Ulica")
        self.assertTrue(zgloszenia.przyjete(issue(zgloszenia.BOT, z["title"], z["labels"]), "saz"))
        self.assertEqual(zdrowie.karta(zgloszenia.punkty(z["title"], z["body"])["1"]), ("naprawa", "street"))
        u = cykle.tresc({"usunac": [{"id": "street", "karta": "street", "gdzie": "Ulica", "co": "x"}], "stan": {}}, True)
        self.assertEqual(zdrowie.karta(zgloszenia.punkty(cykle.tytul(2035, True), u)["1"]), ("usunięcie", "street"))
        self.assertFalse(zgloszenia.przyjete(issue(zgloszenia.BOT, cykle.tytul(2035, True), []), "saz"))   # czeka na zgodę
        a = "\n".join(f"✓ karta{i}: ok" for i in range(40)) + "\n⚠ street: brak danych"
        bez = a.replace("\n⚠ street: brak danych", "")
        self.assertEqual(bledy(a, bez, "usunięcie:street"), [])
        self.assertEqual(bledy(a, bez), ["zniknęła karta street"])
        self.assertEqual(bledy(a, a, "naprawa:street"), ["karta street: nadal bez danych"])
        self.assertEqual(bledy(a, a.replace("brak danych", "ton 5"), "naprawa:street"), [])


class Cykle(unittest.TestCase):
    def test_kiedy(self):
        self.assertEqual([cykle.przeglad_rok(dt.date(*d)) for d in ((2026, 12, 24), (2027, 4, 1), (2027, 5, 1), (2031, 3, 1), (2031, 5, 1), (2035, 5, 1))],
                         [2023, 2023, 2027, 2027, 2031, 2035])
        self.assertEqual(cykle.ktory(dt.date(2026, 12, 25), [], 2026), 2026)
        h = [{"rok": 2026}]
        self.assertIsNone(cykle.ktory(dt.date(2027, 3, 1), h, 2026))
        self.assertEqual(cykle.ktory(dt.date(2027, 5, 1), h, 2026), 2027)
        self.assertIsNone(cykle.ktory(dt.date(2028, 5, 1), h + [{"rok": 2027}], 2026))

    def test_usuwanie_dopiero_po_8_latach(self):
        rz = [{"id": "a", "gdzie": "x --> <!-- y", "co": "45-50k"}, {"id": "b", "gdzie": "y", "co": "z"}]
        zle = {"oceny": [{"id": "a", "sprawdza_sie": False, "przerobka": "p"}, {"id": "b", "sprawdza_sie": False}]}
        hist = []
        for rok, odp in ((2026, zle), (2027, zle), (2031, {"oceny": [zle["oceny"][0], {"id": "b", "sprawdza_sie": True}]}), (2035, zle)):
            w = cykle.ocen_liste(rok, rz, hist, odp)
            hist.append(json.loads(cykle.ZNACZNIK.findall(cykle.tresc(w))[0]))
            self.assertEqual([x["id"] for x in w["usunac"]], ["a"] if rok == 2035 else [])
        self.assertEqual([x["id"] for x in w["przerobic"]], ["b"])  # sprawdziło się w 2031, więc liczy od nowa
        self.assertEqual(cykle.ocen_liste(2035, rz, hist, {})["usunac"], [])  # brak oceny niczego nie usuwa

    def test_zgloszenie_trafia_do_automatu(self):
        rz = json.loads(cykle.LISTA.read_text())["rzeczy"]
        w = cykle.ocen_liste(2026, rz, [], {"oceny": [{"id": r["id"], "sprawdza_sie": False} for r in rz]})
        self.assertTrue(zgloszenia.przyjete(issue(zgloszenia.BOT, cykle.tytul(2026), ["wdrazaj"]), "saz"))
        p = zgloszenia.punkty(cykle.tytul(2026), cykle.tresc(w))
        self.assertEqual(len(p), len(rz))
        self.assertIn("quantileFan", p["1"])
        self.assertFalse(any(re.search(wdrazaj.POZA, x) for x in p.values()))


class Przegladarka(unittest.TestCase):
    def test_porownaj(self):
        from porownaj import bledy
        a = "\n".join(f"✓ karta{i}: ok 1{i}" for i in range(40)) + "\n⚠ aggregate (3 pkt linii): x\n⚠ zla: NaN\n\nSTART: x\n\nJS: stary"
        self.assertEqual(bledy(a, a.replace("ok 11", "ok 12").replace("(3 pkt", "(9 pkt")), [])
        self.assertEqual(bledy(a, a.replace("ok 11\n", "NaN\n") + "\nJS: nowy"), ["JS: nowy", "karta karta1: zepsute dane"])
        self.assertIn("aplikacja się nie otworzyła", bledy(a, ""))


GEM = ("gemini-3.1-pro-preview", "gemini-3.5-flash-lite", "gemini-3.7-flash", "gemini-3.8-flash")
OR = [{"id": "x/kimi-k3:free", "context_length": 200_000, "created": 1}, {"id": "x/kimi-k4", "context_length": 900_000, "created": 9},
      {"id": "x/glm-5:free", "context_length": 30_000, "created": 1}]


class Model(unittest.TestCase):
    def ai(self, odp, deadline=9999, klucze=("GEMINI",)):
        self.t, self.calls = 0, []

        def http(url, data=None, headers=None, timeout=0):
            if data is None:
                return json.dumps({"models": [{"name": f"models/{m}", "supportedGenerationMethods": ["generateContent"]} for m in GEM],
                                   "data": OR if "openrouter" in url else [{"id": "openai/gpt-oss-120b"}]})
            m = url.split("/")[-1].split(":")[0] if "google" in url else json.loads(data)["model"]
            self.calls.append(m)
            r = odp(m, len(self.calls))
            if isinstance(r, tuple):
                raise urllib.error.HTTPError(url, r[0], "", {}, io.BytesIO(r[1].encode()))
            if "google" in url:
                return json.dumps({"candidates": [{"content": {"parts": [{"text": "mysli", "thought": True}, {"text": json.dumps(r)}]}}]})
            return json.dumps({"choices": [{"message": {"content": "Oto:\n```json\n" + json.dumps(r) + "\n```"}}]})

        def sleep(s):
            self.t += s
        return Zespol(deadline, {k + "_API_KEY": "k" for k in klucze}, http, sleep, lambda: self.t)

    def test_kolejnosc_i_limit(self):
        ai = self.ai(lambda m, n: (429, "GenerateRequestsPerDayPerProject") if m == "gemini-3.7-flash" else {"a": 1})
        self.assertEqual([m for _, m, _ in ai.modele], ["gemini-3.7-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"])
        self.assertEqual(rank_gemini(GEM, 5)[0], "gemini-3.8-flash")
        self.assertEqual(ai.ask("x"), {"a": 1})
        ai.ask("x")
        self.assertEqual(self.calls, ["gemini-3.7-flash", "gemini-3.8-flash", "gemini-3.8-flash"])

    def test_przeciazenie(self):
        ai = self.ai(lambda m, n: (503, "") if n < 5 else {"a": n})
        self.assertEqual(ai.ask("x"), {"a": 5})
        self.assertEqual(self.t, 60)
        with self.assertRaises(BrakModelu):
            self.ai(lambda m, n: (503, ""), deadline=500).ask("x")
        with self.assertRaises(BrakModelu):
            self.ai(lambda m, n: (429, "PerDay")).ask("x")

    def test_podzial_pracy(self):
        self.assertEqual(rank_inni("openrouter", OR, 3), [("x/kimi-k3:free", 540_000), ("x/glm-5:free", 30_000)])
        wszyscy = ("GEMINI", "OPENROUTER", "GROQ")
        ai = self.ai(lambda m, n: (429, "PerDay") if "gemini" in m else {"ok": True}, klucze=wszyscy)
        self.assertEqual(ai.ask("x" * 50_000), {"ok": True})        # Gemini ma limit: pisze OpenRouter
        self.assertEqual(ai.autor, "x/kimi-k3:free")
        ai.ocen("x")                                                # mała zmiana: recenzuje Groq
        self.assertEqual(self.calls[-1], "openai/gpt-oss-120b")
        ai = self.ai(lambda m, n: {"ok": True}, klucze=wszyscy)
        ai.ask("x")
        ai.ocen("x" * 20_000)                                       # za duża dla Groq: inny model niż autor
        self.assertEqual(self.calls, ["gemini-3.7-flash", "gemini-3.8-flash"])

    def test_drugi_sedzia_i_zepsute_odpowiedzi(self):
        ai = self.ai(lambda m, n: {"ok": m != "openai/gpt-oss-120b"}, klucze=("GEMINI", "GROQ"))
        ai.ask("x")
        self.assertFalse(ai.ocen("x")["ok"])
        self.assertTrue(ai.ocen("x", bez=ai.recenzent)["ok"])
        self.assertEqual(self.calls, ["gemini-3.7-flash", "openai/gpt-oss-120b", "gemini-3.8-flash"])
        ai = self.ai(lambda m, n: ["lista"] if m == "gemini-3.7-flash" else {"a": 1})
        for _ in range(5):
            ai.ask("x")
        self.assertEqual(self.calls.count("gemini-3.7-flash"), 3)

    def test_powod_bledu(self):
        for kod, t, w in [(429, "You exceeded your current quota, please check your plan and billing details. GenerateRequestsPerDay", "limit"),
                          (429, "Quota exceeded ... GenerateRequestsPerMinutePerProject", "chwilowo"), (429, "limit: 0, model: x", "platne"),
                          (429, "free-models-per-day", "limit"), (402, "Insufficient credits", "platne"), (403, "billing required", "platne"),
                          (401, "no auth", "klucz"), (400, "API key not valid", "klucz"), (404, "model retired", "nie_ma"), (503, "", "chwilowo")]:
            self.assertEqual(powod_bledu(kod, t), w, t)

    def test_obserwator(self):
        platne = self.ai(lambda m, n: (402, "pay"))
        platne.sprawdz_dostep(["gemini", "groq"])
        s1 = stan_ai.nowy({}, platne, 7, 1000)
        self.assertEqual((s1["petla"], s1["od"], s1["dostawcy"]["gemini"]["stan"], s1["dostawcy"]["groq"]["stan"]), ("platne", stan_ai.iso(1000), "platne", "brak"))
        # nadal płatne: data początku zostaje, a obserwator pyta przy każdym przebiegu
        znow = self.ai(lambda m, n: (402, "pay"))
        self.assertEqual(stan_ai.do_sprawdzenia(s1, znow, 1100), ["gemini"])
        znow.sprawdz_dostep(["gemini"])
        s2 = stan_ai.nowy(s1, znow, 7, 9000)
        self.assertEqual(s2["od"], stan_ai.iso(1000))
        # darmowy dostęp wrócił: pętla rusza
        wrocil = self.ai(lambda m, n: {"ok": True})
        wrocil.sprawdz_dostep(["gemini"])
        s3 = stan_ai.nowy(s2, wrocil, 7, 20000)
        self.assertEqual((s3["petla"], s3["od"]), ("dziala", stan_ai.iso(20000)))
        self.assertEqual(stan_ai.do_sprawdzenia(s3, wrocil, 20100), [])
        self.assertEqual(stan_ai.do_sprawdzenia(s3, wrocil, 20000 + 21 * 3600), ["gemini"])
        # koniec dziennego limitu to czekanie, nie brak darmowego dostępu
        limit = self.ai(lambda m, n: {"ok": True} if n == 1 else (429, "PerDay"))
        limit.ask("x")
        with self.assertRaises(BrakModelu):
            limit.ask("x")
        self.assertEqual(stan_ai.nowy(s3, limit, 7, 30000)["petla"], "czeka")

    def test_raport(self):
        self.assertEqual([limit_dnia(t) for t in ("PerDay, limit: 20, model: x", '"X-RateLimit-Limit":"50"', "(TPD): Limit 200,000, Used 1", "za dużo")], [20, 50, 200000, None])
        s, t = {}, 1000
        for n in (20, 20, 10):
            ai = self.ai(lambda m, _: (429, f"PerDay limit: {n}, model"))
            ai.sprawdz_dostep(["gemini"])
            s, t = stan_ai.nowy(s, ai, 1, t, ["pr", "nieudany", "juz_jest"]), t + 9
        z = s["dostawcy"]["gemini"]["zmniejszono"]
        self.assertEqual((z["z"], z["na"]), (20, 10))
        self.assertEqual(s["proby"], [True, False] * 3)

    def test_json(self):
        self.assertEqual(wytnij_json('<think>{"b"}</think> Jasne: {"a": 1} ok'), {"a": 1})


if __name__ == "__main__":
    unittest.main()
