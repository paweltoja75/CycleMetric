#!/usr/bin/env python3
"""Kolejka pojedynczych filmów wrzuconych linkiem z aplikacji (Saz, 24.12.2026).

Kolejką są otwarte zgłoszenia właściciela repo „[film+] ID ID …”. Zgłoszenie zamyka się dopiero, gdy
notatka jest zapisana w repo, więc film nie może zginąć: przeciążenie Google, limit dnia albo przerwany
przebieg tylko przesuwają kolejną próbę. Ręczne zamknięcie zgłoszenia usuwa film z kolejki.

Użycie:  python scripts/cowen/filmy.py zamknij   # zamyka zgłoszenia, których filmy mają już notatkę
Zmienne: GITHUB_TOKEN, GITHUB_REPOSITORY (daje je GitHub Actions)
"""
import json, os, re, sys, time, urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "docs" / "cowen"
API = "https://api.github.com"
ID = r"[\w-]{11}"
TITLE = re.compile(r"\s*\[film\+\]\s+(.+)$")
# Problem samego filmu (prywatny, „Members first”, usunięty): próbujemy co 6 h, a po 14 dniach mówimy, że się nie da.
FILM_RETRY = 6 * 3600
GIVE_UP_DAYS = 14
REASONS = {"przeciazenie": "serwery Google były przeciążone", "limit": "dzienny limit Gemini był wyczerpany",
           "film": "Google nie udostępnił filmu (prywatny, „Members first”, transmisja na żywo) albo odpowiedź była niepełna"}


def parse_ids(title):
    m = TITLE.match(title or "")
    return list(dict.fromkeys(x for x in m.group(1).split() if re.fullmatch(ID, x))) if m else []


def parse_dates(body):
    """Aplikacja dopisuje w treści datę publikacji: „ID · 2026-12-01 · tytuł” (YouTube nie podaje jej automatowi)."""
    out = {}
    for i, d in re.findall(rf"(?m)^[-*\s]*({ID}) · (\d{{4}}-\d{{2}}-\d{{2}})\b", body or ""):
        try:
            time.strptime(d, "%Y-%m-%d")
        except ValueError:
            continue
        if d <= time.strftime("%Y-%m-%d", time.gmtime(time.time() + 86400)):
            out[i] = d
    return out


def gh(method, path, data=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(data).encode() if data else None, headers={
        "Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "Accept": "application/vnd.github+json", "User-Agent": "cowen-watcher"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"null")


def requests():
    """Otwarte zgłoszenia „[film+]” właściciela repo, od najstarszego. None = GitHub nie odpowiedział."""
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not repo or not os.environ.get("GITHUB_TOKEN"):
        return None
    owner, out = repo.split("/")[0], []
    try:
        for page in range(1, 11):
            rows = gh("GET", f"/repos/{repo}/issues?state=open&creator={owner}&sort=created&direction=asc&per_page=100&page={page}")
            for r in rows:
                ids = parse_ids(r["title"])
                if ids and "pull_request" not in r and r["user"]["login"].lower() == owner.lower():
                    out.append({"nr": r["number"], "ids": ids, "daty": parse_dates(r.get("body")), "dodano": r["created_at"]})
            if len(rows) < 100:
                break
    except Exception as e:
        print("Kolejka filmów: GitHub nie odpowiada,", e, file=sys.stderr)
        return None
    return out


def note_of(vid):
    """Zapisana notatka filmu (surowy JSON) albo None."""
    return next((f for f in (OUT / "odcinki").glob("*.json") if f.stem[11:] == vid), None)


def sync(queue, reqs, meta):
    """Uzgadnia kolejkę w stan.json ze zgłoszeniami. meta(id) -> {title, ch} (oEmbed YouTube)."""
    if reqs is None:
        return queue
    out = {}
    for r in reqs:
        for vid in r["ids"]:
            if vid in out:
                continue
            f = note_of(vid)
            if f:  # już przeanalizowany (np. z obserwowanego kanału): tylko oznaczamy jako dodany z linku
                d = json.loads(f.read_text())
                if not d["_video"].get("dodano"):
                    d["_video"]["dodano"] = r["dodano"]
                    f.write_text(json.dumps(d, ensure_ascii=False, indent=1))
                continue
            q = queue.get(vid) or {"proby": 0, "nastepna": 0}
            if not q.get("title"):
                q.update(meta(vid) or {})
            q.update(nr=r["nr"], dodano=r["dodano"])
            if r["daty"].get(vid):
                q["data"] = r["daty"][vid]
            out[vid] = q
    return out


def due(queue, now):
    """Filmy, na które przyszła pora, w kolejności dodania."""
    ready = [(v, q) for v, q in queue.items() if not q.get("odrzucony") and q.get("nastepna", 0) <= now]
    return [v for v, _ in sorted(ready, key=lambda x: (x[1].get("proby", 0) > 0 and x[1].get("powod") == "film", x[1]["dodano"]))]


def classify(err):
    if "HTTP 429" in err:
        return "limit"
    return "przeciazenie" if re.search(r"HTTP 50\d|brak odpowiedzi", err) else "film"


def failed(q, err, now, pause_until=0):
    """Nieudana próba: przeciążenie i limit ponawiamy bez końca, problem samego filmu przez 14 dni."""
    why = classify(err)
    q["proby"] = q.get("proby", 0) + 1
    q["powod"], q["blad"] = why, err[:300]
    q["nastepna"] = {"limit": max(pause_until, now + 3600), "przeciazenie": now + 600, "film": now + FILM_RETRY}[why]
    if why == "film":
        q.setdefault("film_od", now)
        if now - q["film_od"] > GIVE_UP_DAYS * 86400:
            q["odrzucony"] = True
    else:
        q.pop("film_od", None)
    return why


def video(vid, q):
    """Wpis filmu w tej samej postaci co odcinek z RSS. Bez daty publikacji liczy się dzień dodania."""
    v = {"id": vid, "title": q.get("title") or vid, "ch": q.get("ch") or "YouTube", "chId": "", "url": f"https://www.youtube.com/watch?v={vid}",
         "short": False, "published": q.get("data") or q["dodano"][:10], "dodano": q["dodano"]}
    if not q.get("data"):
        v["bez_daty"] = True
    return v


def public(queue):
    """Stan kolejki dla aplikacji (feed.json)."""
    return [{"id": v, "title": q.get("title") or "", "ch": q.get("ch") or "", "dodano": q["dodano"], "proby": q.get("proby", 0),
             "powod": q.get("powod", ""), "odrzucony": bool(q.get("odrzucony"))} for v, q in queue.items()]


def close_done():
    repo, state = os.environ["GITHUB_REPOSITORY"], json.loads((OUT / "stan.json").read_text())
    queue = state.get("filmy", {})
    for r in requests() or []:
        notes = {v: note_of(v) for v in r["ids"]}
        if not all(notes[v] or queue.get(v, {}).get("odrzucony") for v in r["ids"]):
            continue
        lines = [f"- [{json.loads(f.read_text())['_video']['title']}](https://github.com/{repo}/blob/main/docs/cowen/odcinki/{f.stem}.md): gotowe" if f
                 else f"- https://www.youtube.com/watch?v={v}: nie udało się przez {GIVE_UP_DAYS} dni, {REASONS['film']}." for v, f in notes.items()]
        try:
            gh("POST", f"/repos/{repo}/issues/{r['nr']}/comments", {"body": "Analiza filmów z linku:\n" + "\n".join(lines)})
            gh("PATCH", f"/repos/{repo}/issues/{r['nr']}", {"state": "closed"})
            print("Zamknięte zgłoszenie", r["nr"])
        except Exception as e:  # zostaje otwarte, następny przebieg spróbuje znowu
            print("Nie zamknąłem zgłoszenia", r["nr"], e, file=sys.stderr)


if __name__ == "__main__":
    if sys.argv[1:] == ["zamknij"]:
        close_done()
    else:
        sys.exit(__doc__)
