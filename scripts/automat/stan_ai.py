"""Obserwator darmowych limitów: czy pętla ma czym pisać kod. Aplikacja czyta wynik (src/core/automatStan.ts).

Plik stan.json leży na osobnej gałęzi `automat-stan`, żeby cogodzinne wpisy nie zaśmiecały historii aplikacji.
Dostawca: ok | limit (odnowi się) | przeciazony | platne (darmowy dostęp zniknął) | klucz (klucz nie działa) | brak (nie ma klucza).
Pętla: dziala | czeka (limit albo przeciążenie) | platne | klucz.
"""
import base64, json, time, urllib.error

from zgloszenia import gh

GALAZ, PLIK = "automat-stan", "stan.json"
PISZA = ("gemini", "openrouter", "nvidia")
SEKRETY = {"gemini": "GEMINI_API_KEY", "openrouter": "OPENROUTER_API_KEY", "nvidia": "NVIDIA_API_KEY", "groq": "GROQ_API_KEY"}
CO_ILE = 20 * 3600   # bez pracy pytamy raz na dobę; gdy darmowy dostęp zniknął, przy każdym przebiegu


def iso(t):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


def sek(s):
    try:
        return time.mktime(time.strptime(s, "%Y-%m-%dT%H:%M:%SZ")) - time.timezone
    except (TypeError, ValueError):
        return 0


def pobierz(repo, plik=PLIK):
    try:
        return json.loads(base64.b64decode(gh("GET", f"/repos/{repo}/contents/{plik}?ref={GALAZ}")["content"]))
    except (urllib.error.URLError, KeyError, ValueError):
        return {}


def do_sprawdzenia(stary, ai, teraz):
    out = []
    for d, sekret in SEKRETY.items():
        s = stary.get("dostawcy", {}).get(d, {})
        if ai.k.get(sekret) and (s.get("stan") in ("platne", "klucz", "brak", None) or teraz - sek(s.get("sprawdzono")) > CO_ILE):
            out.append(d)
    return out


def ocena(wyniki):
    """Stan dostawcy po przebiegu. Jeden działający model wystarcza, żeby nie wołać o płatną wersję."""
    if wyniki[-1] == "ok":
        return "ok"
    for x in ("limit", "chwilowo"):
        if x in wyniki:
            return "przeciazony" if x == "chwilowo" else x
    if "ok" in wyniki:
        return "limit"
    return "platne" if "platne" in wyniki else "klucz"


def zmniejszone(s, limity, teraz):
    """Porównuje limit podany w odmowie z zapamiętanym. Zmniejszenie zostaje w raporcie, aplikacja pokazuje je przez tydzień."""
    znane = dict(s.get("limity") or {})
    for m, n in limity.items():
        if znane.get(m) and n < znane[m]:
            s["zmniejszono"] = {"model": m, "z": znane[m], "na": n, "kiedy": iso(teraz)}
        znane[m] = n
    if znane:
        s["limity"] = znane


def nowy(stary, ai, kolejka, teraz, punkty=()):
    dost = {}
    for d, sekret in SEKRETY.items():
        s = dict(stary.get("dostawcy", {}).get(d) or {})
        w = [x for x in ai.wyniki.get(d, []) if x != "nie_ma"]
        stan = "brak" if not ai.k.get(sekret) else ocena(w) if w else s.get("stan", "ok") if s.get("stan") != "brak" else "ok"
        if stan != s.get("stan"):
            s.update(stan=stan, od=iso(teraz))
        if w:
            s["sprawdzono"] = iso(teraz)
        if "ok" in w:
            s["ostatnio_ok"] = iso(teraz)
        zmniejszone(s, ai.limity.get(d, {}), teraz)
        dost[d] = s
    st = [dost[d]["stan"] for d in PISZA if dost[d]["stan"] != "brak"]
    petla = "dziala" if "ok" in st else "czeka" if {"limit", "przeciazony"} & set(st) else "platne" if "platne" in st else "klucz"
    return {"at": iso(teraz), "petla": petla, "od": stary["od"] if stary.get("petla") == petla and stary.get("od") else iso(teraz),
            "kolejka": kolejka, "dostawcy": dost,
            # jak AI radzi sobie z kodem: ostatnie 10 prób napisania sugestii (pominięte się nie liczą)
            "proby": ((stary.get("proby") or []) + [w == "pr" for w in punkty if w in ("pr", "nieudany")])[-10:]}


def zapisz(repo, stan, plik=PLIK, opis="Stan automatu"):
    try:
        gh("GET", f"/repos/{repo}/git/ref/heads/{GALAZ}")
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        gh("POST", f"/repos/{repo}/git/refs", {"ref": f"refs/heads/{GALAZ}", "sha": gh("GET", f"/repos/{repo}/git/ref/heads/main")["object"]["sha"]})
    dane = {"message": opis, "branch": GALAZ, "content": base64.b64encode(json.dumps(stan, ensure_ascii=False, indent=1).encode()).decode()}
    try:
        dane["sha"] = gh("GET", f"/repos/{repo}/contents/{plik}?ref={GALAZ}")["sha"]
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
    gh("PUT", f"/repos/{repo}/contents/{plik}", dane)
