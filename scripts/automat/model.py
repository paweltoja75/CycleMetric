"""Zespół darmowych modeli, które piszą i sprawdzają kod (Saz, 24.12.2026).

Pracują po kolei przy jednej kolejce, więc nie wchodzą sobie w drogę. Podział:
- pisze: Gemini, a gdy ma limit albo jest przeciążony, OpenRouter (modele „:free”), potem NVIDIA,
- recenzuje: inny model niż ten, który pisał. Najpierw Groq: jest szybki, ale przyjmuje mało tekstu naraz, więc kodu nie pisze.
Dostawca bez klucza w sekretach repo jest po prostu pomijany.
"""
import json, os, re, sys, time, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "scripts" / "cowen"), str(ROOT / "scripts")]
import analyze  # noqa: E402  wspólne: http, ranking modeli, mapa aplikacji

GEMINI = "https://generativelanguage.googleapis.com/v1beta/models"
# Bez „pro”: na darmowym kluczu ma limit 0. flash-lite pisze słabiej, więc jest dopiero na końcu.
GEMINI_ZAPAS = ["gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"]
# nazwa: (adres, sekret, ile znaków naraz, gdy dostawca nie podaje, ile modeli)
INNI = {"openrouter": ("https://openrouter.ai/api/v1", "OPENROUTER_API_KEY", 0, 3),
        "nvidia": ("https://integrate.api.nvidia.com/v1", "NVIDIA_API_KEY", 300_000, 3),
        "groq": ("https://api.groq.com/openai/v1", "GROQ_API_KEY", 14_000, 2)}
# Rodziny dobre w kodzie, od najlepszej. Dokładne nazwy zmieniają się co tydzień, więc bierzemy je z listy dostawcy.
RODZINY = ["kimi-k", "glm-", "deepseek-v", "qwen.*coder", "minimax-m", "qwen3", "gpt-oss-120b", "nemotron.*ultra", "nemotron.*super", "devstral"]


def powod_bledu(kod, tresc):
    """Co znaczy błąd HTTP: limit (odnowi się) | platne | klucz | chwilowo | nie_ma (ten model zniknął)."""
    # Gemini przy każdym 429 pisze „check your plan and billing”, więc samo „billing” przy 429 nic nie znaczy; liczy się „limit: 0”.
    if kod == 402 or (kod == 429 and re.search(r"limit: 0\b", tresc)) or \
            (kod in (400, 403) and re.search(r"(?i)billing|payment|purchase|insufficient.{0,20}(credit|balance)|free (tier|plan)", tresc)):
        return "platne"
    if kod == 401 or (kod in (400, 403) and re.search(r"(?i)api.?key", tresc)):
        return "klucz"
    if kod == 429:
        return "limit" if re.search(r"(?i)per.?day|\(TPD\)|\(RPD\)|quota", tresc) and not re.search(r"(?i)per.?minute", tresc) else "chwilowo"
    return "chwilowo" if kod >= 500 or kod == 408 else "nie_ma"


def limit_dnia(tresc):
    """Dzienny limit, który dostawca sam podaje w odmowie (np. „limit: 20”, „Limit 200000”, „X-RateLimit-Limit: 50”), albo None."""
    m = re.search(r"(?i)(?:X-RateLimit-Limit\W+|\blimit:?\s+)(\d[\d,]*)", tresc)
    return int(m.group(1).replace(",", "")) or None if m else None


class BrakModelu(Exception):
    """Limit dnia albo przeciążenie wszystkich modeli: to nie wina sugestii, próbujemy następnym razem."""


def rank_gemini(names, godzina):
    ok = sorted((n for n in names if analyze.model_rank(n)), key=analyze.model_rank)
    flash = [n for n in ok if analyze.model_rank(n)[1] == 0][:4]
    # Każdy model ma osobny dzienny limit. Najnowszy zostawiamy analizie filmów, a sami bierzemy go na końcu kolejki;
    # tuż przed odnowieniem limitu (ok. 8:00 UTC) to, co zostało, i tak by przepadło, więc wtedy idzie pierwszy.
    if len(flash) > 1 and not 2 <= godzina < 8:
        flash = flash[1:] + flash[:1]
    return flash + [n for n in ok if analyze.model_rank(n)[1] == 2][:1]


def rank_inni(dostawca, rows, ile):
    """Modele dostawcy z API → [(nazwa, limit znaków)]: najlepsza rodzina, w niej najnowszy, po jednym z rodziny."""
    out = []
    for i, r in enumerate(RODZINY):
        pas = []
        for m in rows:
            n = m["id"]
            if dostawca == "openrouter" and not n.endswith(":free") or not re.search(r, n.split("/")[-1].lower()):
                continue
            znaki = int((m.get("context_length") or 0) - 20_000) * 3 or 0
            pas.append((-(m.get("created") or 0), n, znaki))
        for _, n, znaki in sorted(pas)[:1]:
            if n not in [x[0] for x in out]:
                out.append((n, znaki))
    return out[:ile]


def wytnij_json(text):
    """JSON z odpowiedzi: czysty, w bloku ``` albo z tekstem dookoła."""
    text = re.sub(r"(?s)<think>.*?</think>", "", text).strip()
    try:
        d = json.loads(text)
    except ValueError:
        d = json.loads(text[text.index("{"):text.rindex("}") + 1])
    if not isinstance(d, dict):
        raise ValueError("odpowiedź nie jest obiektem JSON")
    return d


class Zespol:
    def __init__(self, deadline, klucze=None, http=analyze.http, sleep=time.sleep, clock=time.time):
        self.k = os.environ if klucze is None else klucze
        self.deadline, self.http, self.sleep, self.clock = deadline, http, sleep, clock
        self.used, self.autor, self.recenzent = [], None, None
        self.limity = {}  # dostawca -> {model: dzienny limit podany w odmowie}
        self.wyniki = {}  # dostawca -> powody kolejnych odpowiedzi („ok”, „limit”, …): dla obserwatora limitów
        self.maly = False  # czy ostatnią recenzję zrobił mały model (Groq)
        self.zle = {}     # model -> ile razy oddał zepsutą odpowiedź
        self.modele = []  # (dostawca, model, limit znaków), w kolejności pisania
        lite = []
        if self.k.get("GEMINI_API_KEY"):
            g = self._gemini_lista()
            lite = [("gemini", m, 700_000) for m in g if "lite" in m]
            self.modele += [("gemini", m, 700_000) for m in g if "lite" not in m]
        for d in ("openrouter", "nvidia"):
            self.modele += self._inni_lista(d)
        self.modele += lite
        self.recenzenci = self._inni_lista("groq")
        print("Piszą:", [f"{d}:{m}" for d, m, _ in self.modele], "| recenzują najpierw:", [m for _, m, _ in self.recenzenci])

    def _gemini_lista(self):
        env = self.k.get("GEMINI_MODEL_KOD")
        try:
            raw = json.loads(self.http(GEMINI + "?pageSize=200", headers={"x-goog-api-key": self.k["GEMINI_API_KEY"]}, timeout=30))
            names = [m["name"].split("/")[-1] for m in raw.get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]
            lista = rank_gemini(names, time.gmtime(self.clock()).tm_hour)
        except Exception as e:
            print("Lista modeli Gemini niedostępna:", e, file=sys.stderr)
            lista = []
        return ([env] if env else []) + [m for m in lista or GEMINI_ZAPAS if m != env]

    def _inni_lista(self, d):
        url, sekret, znaki, ile = INNI[d]
        if not self.k.get(sekret):
            return []
        try:
            rows = json.loads(self.http(url + "/models", headers={"Authorization": "Bearer " + self.k[sekret]}, timeout=30))["data"]
        except Exception as e:
            print(f"Lista modeli {d} niedostępna:", e, file=sys.stderr)
            return []
        return [(d, n, znaki or z) for n, z in rank_inni(d, rows, ile)]

    def _zapytaj(self, d, m, prompt, cfg):
        if d == "gemini":
            body = {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": cfg}
            res = json.loads(self.http(f"{GEMINI}/{m}:generateContent", json.dumps(body).encode(),
                                       {"Content-Type": "application/json", "x-goog-api-key": self.k["GEMINI_API_KEY"]}, timeout=600))
            return "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"] if not p.get("thought"))
        url, sekret, _, _ = INNI[d]
        body = {"model": m, "max_tokens": 2500 if d == "groq" else 16_000, "messages": [{"role": "user", "content": prompt}]}
        res = json.loads(self.http(url + "/chat/completions", json.dumps(body).encode(),
                                   {"Content-Type": "application/json", "Authorization": "Bearer " + self.k[sekret]}, timeout=600))
        if res.get("error"):  # OpenRouter potrafi oddać błąd z kodem 200
            raise OSError(str(res["error"])[:200])
        return res["choices"][0]["message"].get("content") or ""

    def _call(self, d, m, prompt):
        """Zwraca (JSON, None) albo (None, powód z powod_bledu)."""
        r, why = self._call2(d, m, prompt)
        self.wyniki.setdefault(d, []).append("ok" if r is not None else why)
        return r, why

    def _call2(self, d, m, prompt):
        cfg = {"maxOutputTokens": 65536, "responseMimeType": "application/json", "thinkingConfig": {"thinkingLevel": "HIGH"}}
        for _ in range(2):
            try:
                return wytnij_json(self._zapytaj(d, m, prompt, cfg)), None
            except urllib.error.HTTPError as e:
                why = e.read().decode("utf-8", "ignore")
                print(f"  {d}:{m}: HTTP {e.code} {why[:200]!r}", file=sys.stderr)
                if e.code == 400 and "thinking" in why.lower() and "thinkingConfig" in cfg:
                    cfg.pop("thinkingConfig")
                    continue
                powod = powod_bledu(e.code, why)
                if powod == "limit" and limit_dnia(why):
                    self.limity.setdefault(d, {})[m] = limit_dnia(why)
                return None, powod
            except (KeyError, IndexError, TypeError, ValueError) as e:
                print(f"  {d}:{m}: zła odpowiedź {e!r}", file=sys.stderr)
                self.zle[m] = self.zle.get(m, 0) + 1   # po trzeciej szkoda czasu przebiegu na ten model
                return None, "nie_ma" if self.zle[m] >= 3 and len(self.modele) > 1 else "chwilowo"
            except OSError as e:
                print(f"  {d}:{m}: brak odpowiedzi {e}", file=sys.stderr)
                return None, "chwilowo"
        return None, "nie_ma"

    def _usun(self, d, m):
        for l in (self.modele, self.recenzenci):
            l[:] = [x for x in l if x[:2] != (d, m)]

    def _uzyty(self, d, m):
        if m not in self.used:
            self.used.append(m)

    def ask(self, prompt):
        """Najlepszy dostępny model. Przy przeciążeniu kolejny, a gdy leżą wszystkie: przerwa i od nowa, do końca czasu."""
        wait = 60
        for _ in range(8):
            for d, m, znaki in list(self.modele):
                if len(prompt) > znaki:
                    continue
                if self.clock() > self.deadline:
                    raise BrakModelu("skończył się czas przebiegu")
                r, why = self._call(d, m, prompt)
                if r is not None:
                    self.autor = m
                    self._uzyty(d, m)
                    return r
                if why != "chwilowo":
                    self._usun(d, m)
            if not any(len(prompt) <= z for _, _, z in self.modele):
                raise BrakModelu("darmowe limity na dziś są wyczerpane")
            if self.clock() + wait > self.deadline:
                break
            self.sleep(wait)
            wait = min(wait * 2, 600)
        raise BrakModelu("darmowe modele są przeciążone")

    def ocen(self, prompt, bez=None):
        """Recenzja: Groq, a gdy zmiana się w nim nie mieści albo ma limit, inny model niż autor, na końcu autor.
        `bez`: drugi sędzia, czyli najmocniejsze modele od pisania, bez autora i bez pierwszego recenzenta."""
        autor = self.autor
        for d, m, znaki in ([] if bez else self.recenzenci) + [x for x in self.modele if x[1] not in (autor, bez)]:
            if len(prompt) > znaki or self.clock() > self.deadline:
                continue
            r, why = self._call(d, m, prompt)
            if r is not None and isinstance(r.get("ok"), bool):
                self._uzyty(d, m)
                self.recenzent, self.maly = m, d == "groq"
                print(f"  recenzja ({m}):", r)
                return r
            if why != "chwilowo":
                self._usun(d, m)
        if bez:
            raise BrakModelu("nie ma wolnego drugiego sędziego")
        r = self.ask(prompt)
        self.recenzent, self.autor = self.autor, autor
        return r

    def sprawdz_dostep(self, dostawcy):
        """Obserwator: krótkie pytanie do dostawców, z którymi ten przebieg nie rozmawiał. Zużywa po jednym zapytaniu."""
        for d in dostawcy:
            if self.wyniki.get(d):
                continue
            for x, m, _ in [y for y in self.modele + self.recenzenci if y[0] == d]:
                r, why = self._call(x, m, 'Odpowiedz dokładnie tym JSON-em: {"ok":true}')
                if r is not None or why == "chwilowo":
                    break
