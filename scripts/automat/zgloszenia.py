"""Kolejka automatu: zaakceptowane sugestie z issues.

Bierzemy tylko zgłoszenia właściciela repo („[Sugestia …”) albo te, którym właściciel dał etykietę `wdrazaj`
(tak akceptuje się propozycje z cotygodniowego przeglądu). Repo jest publiczne: zgłoszenia i komentarze
innych osób są pomijane. Stan punktów leży w komentarzach automatu, w ukrytym znaczniku.
"""
import json, os, re, urllib.error, urllib.request

API = "https://api.github.com"
BOT = "github-actions[bot]"
TYTUL = re.compile(r"^\s*\[Sugestia\b", re.I)
ETYKIETA = "wdrazaj"
ZGODA = "nowe-zrodlo"   # właściciel zgadza się, żeby sugestie z tego zgłoszenia łączyły aplikację z nowymi adresami
ZNACZNIK = re.compile(r"<!-- automat:(\{.*?\}) -->", re.S)
GALAZ = "automat/sugestie"
MAX_PROB = 2
# Podnieś, gdy automat zaczyna radzić sobie z czymś, na czym wcześniej padał: nieudane punkty dostają wtedy nowe próby.
SILNIK = 3


def gh(method, path, data=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(data).encode() if data is not None else None, headers={
        "Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "Accept": "application/vnd.github+json", "User-Agent": "automat-sugestii"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"null")


def strony(path):
    out, sep = [], "&" if "?" in path else "?"
    for page in range(1, 21):
        rows = gh("GET", f"{path}{sep}per_page=100&page={page}")
        out += rows
        if len(rows) < 100:
            break
    return out


def przyjete(issue, owner):
    if "pull_request" in issue:
        return False
    autor = issue["user"]["login"]
    if autor.lower() == owner.lower():
        return bool(TYTUL.match(issue["title"]))
    return autor == BOT and bool(TYTUL.match(issue["title"])) and any(l["name"] == ETYKIETA for l in issue["labels"])


def punkty(title, body):
    """Pakiet „### 1. …” na osobne punkty; pojedyncza sugestia to jeden punkt. Zwraca {nr: tekst}."""
    body = (body or "").replace("\r\n", "\n")
    main, _, zrodla = body.partition("\n## Źródła")
    parts = re.split(r"(?m)^### (\d+)\. ", main)
    if len(parts) < 3:
        return {"1": f"{title}\n{body}".strip()[:6000]}
    out = {}
    for n, txt in zip(parts[1::2], parts[2::2]):
        src = [s.strip() for m in sorted(set(re.findall(r"\[(\d+)\]", txt))) for s in re.findall(rf"(?s)\*\*\[{m}\].*?(?=\n\*\*\[|\n_|\Z)", zrodla)]
        out[n] = (txt.strip() + ("\n\nŹródło:\n" + "\n".join(src) if src else ""))[:6000]
    return out


def stan(comments, los_pr):
    """Stan punktów z komentarzy automatu. los_pr(nr) -> otwarty | scalony | odrzucony | ponow (zamknięty przez automat)."""
    out = {}
    for c in comments:
        if c["user"]["login"] != BOT:
            continue
        for raw in ZNACZNIK.findall(c["body"] or ""):
            for n, s in json.loads(raw).items():
                s["prob"] = out.get(n, {}).get("prob", 0) + (s["w"] == "nieudany" and s.get("v", 1) == SILNIK)
                out[n] = s
    for n, s in list(out.items()):
        if s["w"] == "pr":
            los = los_pr(s["pr"])
            if los == "ponow":
                del out[n]
            else:
                s["los"] = los
    return out


def zalatwiony(s, zgoda=False):
    if not s or (s["w"] == "zgoda" and zgoda):
        return False
    return s["w"] != "nieudany" or s.get("prob", 1) >= MAX_PROB


def los_pr(repo):
    cache = {}

    def f(nr):
        if nr not in cache:
            i = gh("GET", f"/repos/{repo}/issues/{nr}")
            merged = (i.get("pull_request") or {}).get("merged_at")
            bot = (i.get("closed_by") or {}).get("login") == BOT
            cache[nr] = "scalony" if merged else "otwarty" if i["state"] == "open" else "ponow" if bot else "odrzucony"
        return cache[nr]
    return f


def kolejka(repo, tylko=None):
    """[{nr, tytul, punkty, stan}] od najstarszego zgłoszenia."""
    owner, los, out = repo.split("/")[0], los_pr(repo), []
    for i in strony(f"/repos/{repo}/issues?state=open&sort=created&direction=asc"):
        if not przyjete(i, owner) or (tylko and i["number"] != tylko):
            continue
        out.append({"nr": i["number"], "tytul": i["title"], "zgoda": any(l["name"] == ZGODA for l in i["labels"]), "punkty": punkty(i["title"], i["body"]),
                    "stan": stan(strony(f"/repos/{repo}/issues/{i['number']}/comments"), los)})
    return out


def ile_czeka(zgl):
    return sum(not zalatwiony(z["stan"].get(n), z["zgoda"]) for z in zgl for n in z["punkty"])


def etykieta(repo, nazwa, opis):
    try:
        gh("POST", f"/repos/{repo}/labels", {"name": nazwa, "color": "0e8a16", "description": opis})
    except urllib.error.HTTPError as e:
        if e.code != 422:  # 422: etykieta już jest
            raise


def otwarty_pr(repo):
    rows = gh("GET", f"/repos/{repo}/pulls?state=open&head={repo.split('/')[0]}:{GALAZ}")
    return rows[0] if rows else None
