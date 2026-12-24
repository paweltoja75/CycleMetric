"""Testy kolejki filmów z linku: python3 scripts/cowen/test_filmy.py"""
import json, os, sys, tempfile, time, unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import analyze, filmy  # noqa: E402

A, B = "N9aNyK85_mA", "M8SuPxnk5Cw"
OWNER = "saz"


def issue(nr, title, body="", login=OWNER):
    return {"number": nr, "title": title, "body": body, "created_at": f"2026-12-24T10:0{nr}:00Z", "user": {"login": login}}


class Kolejka(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup)
        out = Path(t.name); (out / "odcinki").mkdir()
        self.issues, self.closed = [], []

        def gh(method, path, data=None):
            if method == "GET":
                return self.issues
            if method == "PATCH":
                self.closed.append(int(path.rsplit("/", 1)[1]))

        def sleep(s):
            self.clock += s
        self.clock = time.time()
        for p in (mock.patch.object(filmy, "OUT", out), mock.patch.object(filmy, "gh", gh),
                  mock.patch.multiple(analyze, OUT=out, EP_DIR=out / "odcinki", STATE=out / "stan.json", pick_models=lambda k: ["m"],
                                      feed=lambda c: [], video_meta=lambda v: {"title": "Tytuł " + v, "ch": "Kanał"}),
                  mock.patch.dict(os.environ, {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": OWNER + "/r", "GEMINI_API_KEY": "k"}),
                  mock.patch("time.time", lambda: self.clock), mock.patch("time.sleep", sleep)):
            p.start(); self.addCleanup(p.stop)
        self.out = out

    def run_bot(self, gemini, *args):
        with mock.patch.object(analyze, "gemini", gemini), mock.patch.object(sys, "argv", ["analyze.py", *args]):
            analyze.main()
        return json.loads((self.out / "stan.json").read_text()), json.loads((self.out / "feed.json").read_text())

    @staticmethod
    def ok(url, *a, **k):
        return {"text": "t" * 600, "_model": "m"} if k.get("as_json") is False else {"teza_glowna": "T", "_model": "m"}

    @staticmethod
    def fail(msg):
        def f(*a, **k):
            raise RuntimeError(msg)
        return f

    def test_tytul_i_daty(self):
        self.assertEqual(filmy.parse_ids(f"[film+] {A} {B} {A} zły"), [A, B])
        self.assertEqual(filmy.parse_ids("[Sugestia Cowen] x"), [])
        self.assertEqual(filmy.parse_dates(f"- {A} · 2026-12-01 · Tytuł\n- {B} · 2999-01-01 · x"), {A: "2026-12-01"})

    def test_kilka_filmow_z_jednego_zgloszenia(self):
        self.issues = [issue(1, f"[film+] {A} {B}", f"- {A} · 2026-12-01 · x"), issue(2, f"[film+] zzzzzzzzzzz", login="obcy")]
        st, fd = self.run_bot(self.ok)
        self.assertEqual(st["filmy"], {})
        self.assertEqual({e["id"]: (e["date"], e["bezDaty"]) for e in fd["episodes"]}, {A: ("2026-12-01", False), B: ("2026-12-24", True)})
        filmy.close_done()
        self.assertEqual(self.closed, [1])

    def test_przeciazenie_ponawiane_az_do_skutku(self):
        self.issues = [issue(1, f"[film+] {A}")]
        busy = self.fail("m: HTTP 503 overloaded")
        for i in range(60):  # wiele dni przeciążenia
            st, fd = self.run_bot(busy)
            self.clock += 6 * 3600
        self.assertEqual((fd["kolejka"][0]["proby"], fd["kolejka"][0]["odrzucony"]), (60, False))
        filmy.close_done()
        self.assertEqual(self.closed, [])
        n = []

        def third(url, *a, **k):
            n.append(1)
            return self.fail("m: HTTP 503")() if len(n) < 3 else self.ok(url, *a, **k)
        st, fd = self.run_bot(third, "--ponawiaj", "45")
        self.assertEqual((st["filmy"], fd["episodes"][0]["id"]), ({}, A))

    def test_limit_dnia_czeka_na_przerwe(self):
        self.issues = [issue(1, f"[film+] {A} {B}")]
        calls = []

        def f(url, *a, **k):
            calls.append(url); raise RuntimeError("m: HTTP 429 quota")
        self.run_bot(f)
        self.run_bot(f)
        self.assertEqual(len(calls), 1)
        self.clock += 3 * 3600 + 1
        st, _ = self.run_bot(self.ok)
        self.assertEqual(st["filmy"], {})

    def test_niedostepny_film_nie_blokuje_i_konczy_sie_po_14_dniach(self):
        self.issues = [issue(1, f"[film+] {A}"), issue(2, f"[film+] {B}")]

        def f(url, *a, **k):
            return self.fail("m: HTTP 403 private")() if A in url else self.ok(url, *a, **k)
        st, _ = self.run_bot(f)
        self.assertEqual(list(st["filmy"]), [A])
        filmy.close_done()
        self.assertEqual(self.closed, [2])
        self.issues = self.issues[:1]
        for _ in range(16):
            self.clock += 86400
            st, _ = self.run_bot(f)
        self.assertTrue(st["filmy"][A]["odrzucony"])
        filmy.close_done()
        self.assertEqual(self.closed, [2, 1])

    def test_zamkniete_zgloszenie_wycofuje_film_a_awaria_githuba_nie(self):
        self.issues = [issue(1, f"[film+] {A}")]
        self.run_bot(self.fail("m: HTTP 503"))
        with mock.patch.object(filmy, "gh", self.fail("503")):
            self.assertIn(A, self.run_bot(self.fail("m: HTTP 503"))[0]["filmy"])
        self.issues = []
        self.assertEqual(self.run_bot(self.ok)[0]["filmy"], {})

    def test_film_juz_przeanalizowany(self):
        self.issues = [issue(1, f"[film+] {A}")]
        (self.out / "odcinki" / f"2026-12-18_{A}.json").write_text(json.dumps({"_video": {"id": A, "title": "x", "published": "2026-12-18", "file": "f"}}))
        _, fd = self.run_bot(self.fail("nie wolno"))
        self.assertTrue(fd["episodes"][0]["dodano"])
        filmy.close_done()
        self.assertEqual(self.closed, [1])


if __name__ == "__main__":
    unittest.main()
