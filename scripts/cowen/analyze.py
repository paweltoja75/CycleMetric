#!/usr/bin/env python3
"""Watcher twórców: znajduje nowe odcinki obserwowanych kanałów YouTube (docs/cowen/kanaly.json,
domyślnie Benjamin Cowen) i każe
Gemini obejrzeć je (obraz + dźwięk). Zapisuje notatkę .md, surowy JSON
i odświeża zbiorcze pliki w docs/cowen/.

Użycie:
  python scripts/cowen/analyze.py                # nowe odcinki z RSS kanału
  python scripts/cowen/analyze.py --video ID     # jeden konkretny odcinek
  python scripts/cowen/analyze.py --ponawiaj 45  # tylko filmy z linku odrzucone przez przeciążenie, do 45 minut
Filmy wrzucone linkiem z aplikacji: scripts/cowen/filmy.py (mają pierwszeństwo przed odcinkami z RSS).
Zmienne: GEMINI_API_KEY (wymagana), GEMINI_MODEL, COWEN_MAX (ile na raz, dom. 2)
"""
import argparse, json, os, re, sys, time, urllib.request, urllib.error
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import filmy  # noqa: E402  kolejka filmów wrzuconych linkiem
import znane  # noqa: E402  wspólna wiedza automatów: co już jest w aplikacji i co już zgłoszono
OUT = ROOT / "docs" / "cowen"
EP_DIR = OUT / "odcinki"
STATE = OUT / "stan.json"
HANDLE = "benjaminjcowen"
CHANNEL_ID = "UCRvqjQPSeaWn-uEx-w0XOIg"  # @benjaminjcowen
CHANNELS = ROOT / "docs" / "cowen" / "kanaly.json"
MAX_CHANNELS = 15
DAILY_MAX = int(os.environ.get("COWEN_DAILY_MAX", "12"))  # analiz na dobę (darmowy Gemini: ~8 h YouTube dziennie)
FRESH_DAYS = 7  # nowy kanał: bierzemy tylko odcinki z ostatnich 7 dni, bez zaległości
REPO_BLOB = "https://github.com/paweltoja75/CycleMetric/blob/main/docs/cowen/"
FEED_MAX = 40
UA = {"User-Agent": "Mozilla/5.0 (CycleMetric cowen-watcher)"}
FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3-flash", "gemini-2.5-flash"]


def model_rank(name):
    """Kolejność: najnowsza wersja; przy tej samej flash > pro > flash-lite (flash ma darmowy limit i dobrze ogląda wideo)."""
    m = re.match(r"gemini-(\d+(?:\.\d+)?)-(flash-lite|flash|pro)(?:-(.+))?$", name)
    if not m or (m.group(3) and not m.group(3).startswith("preview")):
        return None
    kind = {"flash": 0, "pro": 1, "flash-lite": 2}[m.group(2)]
    return (-float(m.group(1)), kind, 1 if m.group(3) else 0)


def pick_models(key):
    """Google co jakiś czas wyłącza stare modele, więc pytamy API, które są dostępne."""
    env = [m for m in [os.environ.get("GEMINI_MODEL")] if m]
    try:
        raw = json.loads(http("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", headers={"x-goog-api-key": key}, timeout=30))
        names = [m["name"].split("/")[-1] for m in raw.get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]
        ranked = sorted((n for n in names if model_rank(n)), key=model_rank)
        # różne rodzaje, nie 4 wersje tego samego: gdy flash jest przeciążony, pro/lite często działają
        pick = []
        for kind in (0, 0, 1, 2):
            n = next((x for x in ranked if model_rank(x)[1] == kind and x not in pick), None)
            if n:
                pick.append(n)
        if pick:
            return env + pick
    except Exception as e:
        print("Lista modeli niedostępna:", e, file=sys.stderr)
    return env + FALLBACK_MODELS

PROMPT = """Jesteś analitykiem pracującym dla aplikacji CycleMetric (cykle Bitcoina,
ryzyko, makro). Obejrzyj CAŁY film (obraz i dźwięk) twórcy: {kanal}.
Zwróć WYŁĄCZNIE JSON zgodny z tym schematem (teksty opisowe po polsku,
cytaty i transkrypcja w oryginalnym języku filmu):
{
 "streszczenie": "5-8 zdań: teza odcinka i wniosek",
 "teza_glowna": "1 zdanie",
 "nastawienie": "byczy|niedzwiedzi|neutralny|mieszany",
 "horyzont": "np. tygodnie / miesiące / cykl",
 "os_czasu": [{"czas":"mm:ss","co_mowi":"...","co_widac":"dokładny opis ekranu: jaki wykres, symbol/para, interwał, zakres dat, wskaźniki i ich ustawienia, linie/strefy które rysuje lub zaznacza, liczby widoczne na osi","wniosek":"..."}],
 "wykresy": [{"nazwa":"...","zrodlo":"TradingView / ITC app / FRED / inne","symbol":"...","interwal":"...","wskazniki":["..."],"co_pokazuje":"...","czas":"mm:ss"}],
 "wskazniki": [{"nazwa":"np. 20W SMA, Bull Market Support Band, risk metric","definicja":"jak liczony, jeśli powiedział lub widać","odczyt_teraz":"wartość/strefa w odcinku","interpretacja":"co z tego wynika wg autora","nowy":true}],
 "poziomy_cenowe": [{"aktywo":"BTC","poziom":"np. 74000","rola":"wsparcie/opór/cel/realized price..."}],
 "daty_i_analogie": ["np. porównanie do 2014/2018/2022, miesiące roku, cykl midterm"],
 "makro": ["stopy, płynność, DXY, akcje, bezrobocie... co mówi"],
 "warunki_scenariusze": [{"jesli":"...","to":"...","prawdopodobienstwo":"jeśli podał","kierunek":"byczy|niedzwiedzi|neutralny (dla ceny BTC)","mierniki":[{"m":"klucz z MIERNIKÓW SCENARIUSZY","op":">|<","prog":0}]}],
 "cytaty": [{"czas":"mm:ss","tekst":"dosłowny cytat EN"}],
 "co_nowego": ["rzeczy, których wcześniej raczej nie pokazywał / nowe narzędzia"],
 "kluczowe_punkty": ["5-10 najważniejszych rzeczy, które tłumaczy, każda 1-2 zdania"],
 "sekcje_aplikacji": [{"sekcja":"jedna z: Pulpit, Terminal/DCA, Chart Lab, Ryzyko, Nastroje, On-chain, Makro, Cykle, Kompas, Akademia, BRIEF, Surowce, Nowa sekcja","co_wyjasnia":"co z odcinka wyjaśnia lub uzupełnia tę sekcję","sugestia":"konkretne usprawnienie tej sekcji","gdzie":"DOKŁADNA ścieżka z MAPY APLIKACJI: zakładka → podzakładka → nazwa karty","laczy_z":"istniejąca karta/wskaźnik z mapy, który to wspiera, uzupełnia albo dubluje","forma":"rozbudowa istniejącej karty | przełącznik/opcja w karcie | nowa seria na istniejącym wykresie | scalenie lub średnia z istniejącym wskaźnikiem | nowa karta obok wskazanej | nowa sekcja (tylko gdy nic nie pasuje)","status":"nowe | rozszerza | juz_jest","istnieje":"istniejąca karta/funkcja, którą to dubluje lub rozszerza, albo pusto"}],
 "pomysly_dla_cyclemetric": [{"pomysl":"...","dane_darmowe":"skąd wziąć dane za darmo albo 'brak'","priorytet":"wysoki|sredni|niski","gdzie":"jak wyżej","laczy_z":"jak wyżej","forma":"jak wyżej","status":"jak wyżej","istnieje":"jak wyżej"}],
 "potrzebne_dane": [{"dane":"jakich danych brakuje aplikacji CycleMetric, żeby odtworzyć analizę z filmu (np. konkretna seria on-chain, wskaźnik, rynek)","po_co":"co by to poprawiło w aplikacji","zrodlo_darmowe":"skąd wziąć za darmo albo 'brak'","gdzie":"miejsce z MAPY APLIKACJI"}],
 "transkrypcja": "PEŁNA dosłowna transkrypcja całego odcinka w oryginalnym języku, z znacznikiem [mm:ss] co ok. 30 s"
}
Opisuj tylko to, co faktycznie słychać i widać. Gdy czegoś nie da się odczytać, napisz 'nieczytelne'.
Przy KAŻDEJ sugestii i pomyśle wskaż miejsce w aplikacji według MAPY APLIKACJI poniżej. Najpierw szukaj istniejącej
karty, którą to wspiera lub dubluje, i proponuj rozbudowę, przełącznik, dodatkową serię albo scalenie (np. średnią)
w tym samym miejscu lub tuż obok. Nową kartę lub sekcję proponuj tylko, gdy nic podobnego nie istnieje.
Jeśli film NIE dotyczy rynków, inwestowania, ekonomii ani krypto, zwróć puste "sekcje_aplikacji" i "pomysly_dla_cyclemetric".
{mierniki}
{mapa}
{znane}"""

MAP_FILE = ROOT / "docs" / "cowen" / "mapa-aplikacji.json"

METRICS_FILE = ROOT / "src" / "data" / "scenarioMetrics.json"  # wspólna lista mierników z aplikacją


def metric_keys():
    try:
        return [x for x in json.loads(METRICS_FILE.read_text())["mierniki"] if x.get("m")]
    except Exception:
        return []


def metrics_text():
    """Lista mierników do warunków scenariuszy (aplikacja liczy, jak blisko są spełnienia)."""
    ms = metric_keys()
    if not ms:
        return ""
    return ("MIERNIKI SCENARIUSZY (klucz: co to, jednostka). Przy każdym scenariuszu w \"mierniki\" podaj 1-3 warunki "
            "z tej listy, które musiałyby zajść, żeby scenariusz się spełnił, z progiem liczbowym w podanej jednostce "
            "(np. cpi_rr > 3.5, btc_cena < 60000, plynnosc_ryzyko < 0.4). Bierz progi z wypowiedzi autora, a gdy ich nie podał, "
            "z jego logiki. Gdy żaden miernik nie pasuje, zostaw \"mierniki\": [].\n" +
            "\n".join(f"- {x['m']}: {x['n']} ({x['u']})" for x in ms))


def scen_feed(d):
    """Scenariusze dla aplikacji: jeśli → to, kierunek i tylko poprawne warunki ze znanych mierników."""
    keys = {x["m"] for x in metric_keys()}
    out = []
    for x in d.get("warunki_scenariusze") or []:
        if not isinstance(x, dict):
            continue
        conds = []
        for c in x.get("mierniki") or []:
            try:
                if isinstance(c, dict) and c.get("m") in keys and c.get("op") in (">", "<"):
                    conds.append({"m": c["m"], "op": c["op"], "prog": float(c.get("prog"))})
            except (TypeError, ValueError):
                pass
        out.append({"jesli": x.get("jesli", ""), "to": x.get("to", ""), "kierunek": x.get("kierunek", ""), "mierniki": conds[:4]})
    return out[:6]


def app_map_text(limit=14000):
    """Zwięzła mapa zakładek i kart aplikacji (docs/cowen/mapa-aplikacji.json, generowana z układu aplikacji)."""
    try:
        raw = json.loads(MAP_FILE.read_text())
    except Exception:
        return "MAPA APLIKACJI: niedostępna, użyj nazw sekcji z listy powyżej."
    secs = raw.get("sekcje", raw) if isinstance(raw, dict) else raw
    lines = []
    for sec in secs if isinstance(secs, list) else []:
        cards = []
        for k in sec.get("karty") or []:
            n = k.get("nazwa") or k.get("id") or ""
            d = k.get("co_pokazuje") or k.get("opis") or ""
            cards.append(n + (f" ({d[:200]})" if d else ""))
        lines.append(f"- {sec.get('sciezka', '?')}: " + "; ".join(cards))
    txt = "MAPA APLIKACJI (zakładka → podzakładka: karty):\n" + "\n".join(lines)
    return txt[:limit]


def http(url, data=None, headers=None, timeout=900):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def channel_id():
    env = os.environ.get("COWEN_CHANNEL_ID") or CHANNEL_ID
    if env:
        return env
    html = http(f"https://www.youtube.com/@{HANDLE}", timeout=60).decode("utf-8", "ignore")
    m = re.search(r'"(?:channelId|externalId)":"(UC[\w-]{22})"', html)
    if not m:
        sys.exit("Nie znalazłem channelId kanału")
    return m.group(1)


def channels():
    try:
        lst = [c for c in json.loads(CHANNELS.read_text()) if re.fullmatch(r"UC[\w-]{22}", c.get("id", ""))]
    except (OSError, ValueError):
        lst = []
    return (lst or [{"id": CHANNEL_ID, "name": "Benjamin Cowen"}])[:MAX_CHANNELS]


def feed(cid):
    ns = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015",
          "media": "http://search.yahoo.com/mrss/"}
    root = ET.fromstring(http(f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}", timeout=60))
    out = []
    for e in root.findall("a:entry", ns):
        link = e.find("a:link", ns).get("href")
        out.append({"id": e.find("yt:videoId", ns).text, "title": e.find("a:title", ns).text,
                    "published": e.find("a:published", ns).text[:10], "published_at": e.find("a:published", ns).text, "url": link,
                    "short": "/shorts/" in link})
    return out


TRANSCRIPT_PROMPT = """Transcribe this ENTIRE video word for word in the original spoken language.
Do not summarize, shorten or skip anything: every sentence the speaker says, from the first to the last second.
Put a timestamp [mm:ss] at the start of each paragraph (about every 20-30 seconds).
Output plain text only."""


def analysis_prompt(kanal, bez_transkrypcji=False):
    base = PROMPT
    if bez_transkrypcji:  # bardzo długi film: transkrypcja w tym samym JSON-ie ucina odpowiedź
        base = re.sub(r'"transkrypcja": ".*"', '"transkrypcja": ""', base)
    return base.replace("{kanal}", kanal).replace("{mierniki}", metrics_text()).replace("{mapa}", app_map_text()).replace("{znane}", znane.known_text())


def gemini(video_url, key, models, prompt=None, as_json=True, kanal="Benjamin Cowen", dodatki=None, niska=False):
    prompt = prompt or analysis_prompt(kanal)
    cfg = {"temperature": 0.2 if as_json else 0.0, "maxOutputTokens": 65536}
    if as_json:
        cfg["responseMimeType"] = "application/json"
    if niska:  # mniejszy obraz: ok. 3 razy mniej tokenów, a dźwięk bez zmian
        cfg["mediaResolution"] = "MEDIA_RESOLUTION_LOW"
    body = {"contents": [{"parts": [*([{"file_data": {"file_uri": video_url}}] if video_url else []), *(dodatki or []), {"text": prompt}]}],
            "generationConfig": cfg}
    last = None
    for model in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        for attempt in range(3):
            try:
                raw = http(url, json.dumps(body).encode(), {"Content-Type": "application/json",
                                                            "x-goog-api-key": key})
                res = json.loads(raw)
                text = "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"])
                if not as_json:
                    if len(text) < 500:
                        raise ValueError("za krótka transkrypcja")
                    return {"text": text.strip(), "_model": model}
                data = json.loads(text)
                if isinstance(data, list):  # czasem model zawija wynik w listę
                    data = data[0]
                data["_model"] = model
                return data
            except urllib.error.HTTPError as e:
                why = e.read()
                last = f"{model}: HTTP {e.code} {why[:300]!r}"
                print("  próba", attempt + 1, last[:200], *sorted(set(re.findall(r'"quota(?:Id|Value)": "([^"]+)"', why.decode("utf-8", "ignore")))), file=sys.stderr)
                if e.code == 429 and b"PerDay" in why:
                    break  # dobowy limit tego modelu: czekanie nic nie da, próbujemy następny
                if e.code in (429, 500, 503):
                    time.sleep(30 * (attempt + 1)); continue
                if e.code == 400 and b"token count" in why.lower() and "mediaResolution" not in cfg:
                    cfg["mediaResolution"] = "MEDIA_RESOLUTION_LOW"  # film dłuższy niż ok. godzina: mniejszy obraz mieści się w limicie
                    continue
                break  # 400/403/404 -> następny model
            except (KeyError, ValueError, IndexError) as e:
                last = f"{model}: zła odpowiedź {e}"
                print("  ", last[:200], file=sys.stderr); break
            except (TimeoutError, OSError) as e:
                last = f"{model}: brak odpowiedzi {e}"
                print("  ", last[:200], file=sys.stderr); break
    raise RuntimeError(last)


def lst(items, fmt):
    return "\n".join(fmt(i) for i in items or []) or "_brak_"


def to_md(v, d):
    tl = lst(d.get("os_czasu"), lambda t: f"| {t.get('czas','')} | {t.get('co_mowi','')} | {t.get('co_widac','')} | {t.get('wniosek','')} |")
    return f"""# {v['title']}

- Twórca: {v.get('ch', 'Benjamin Cowen')} · Data: {v['published']} · [YouTube]({v['url']}) · model: {d.get('_model')}
- Nastawienie: **{d.get('nastawienie','?')}** · horyzont: {d.get('horyzont','?')}
- Teza: {d.get('teza_glowna','')}

## Streszczenie
{d.get('streszczenie','')}

## Oś czasu (co mówi i co widać)
| Czas | Co mówi | Co widać na ekranie | Wniosek |
|---|---|---|---|
{tl}

## Wykresy
{lst(d.get('wykresy'), lambda w: f"- **{w.get('nazwa')}** ({w.get('zrodlo','')}, {w.get('symbol','')}, {w.get('interwal','')}) [{w.get('czas','')}]: {w.get('co_pokazuje','')} · wskaźniki: {', '.join(w.get('wskazniki') or [])}")}

## Wskaźniki
{lst(d.get('wskazniki'), lambda w: f"- **{w.get('nazwa')}**{' 🆕' if w.get('nowy') else ''}: {w.get('definicja','')} · teraz: {w.get('odczyt_teraz','')} · {w.get('interpretacja','')}")}

## Poziomy cenowe
{lst(d.get('poziomy_cenowe'), lambda p: f"- {p.get('aktywo')} {p.get('poziom')}: {p.get('rola')}")}

## Analogie i daty
{lst(d.get('daty_i_analogie'), lambda x: f"- {x}")}

## Makro
{lst(d.get('makro'), lambda x: f"- {x}")}

## Scenariusze
{lst(d.get('warunki_scenariusze'), lambda s: f"- Jeśli {s.get('jesli')} → {s.get('to')} {('(' + s['prawdopodobienstwo'] + ')') if s.get('prawdopodobienstwo') else ''}")}

## Co nowego
{lst(d.get('co_nowego'), lambda x: f"- {x}")}

## Najważniejsze punkty
{lst(d.get('kluczowe_punkty'), lambda x: f"- {x}")}

## Powiązanie z sekcjami aplikacji
{lst(d.get('sekcje_aplikacji'), lambda x: f"- **{x.get('sekcja')}**: {x.get('co_wyjasnia','')} → sugestia: {x.get('sugestia','')}" + (f" · gdzie: {x.get('gdzie')}" if x.get('gdzie') else '') + (f" · łączy z: {x.get('laczy_z')}" if x.get('laczy_z') else '') + (f" · forma: {x.get('forma')}" if x.get('forma') else ''))}

## Pomysły dla CycleMetric
{lst(d.get('pomysly_dla_cyclemetric'), lambda p: f"- [{p.get('priorytet')}] {p.get('pomysl')} · dane: {p.get('dane_darmowe')}")}

## Jakich danych brakuje aplikacji
{lst(d.get('potrzebne_dane'), lambda x: f"- {x.get('dane')} · po co: {x.get('po_co','')} · źródło: {x.get('zrodlo_darmowe','')}")}

## Cytaty
{lst(d.get('cytaty'), lambda c: f"- [{c.get('czas')}] “{c.get('tekst')}”")}

## Transkrypcja (dosłowna)
{d.get('transkrypcja','')}
"""


def write_feed(eps):
    """Lekki plik dla aplikacji (ikonka wiadomości): najnowsze odcinki z podsumowaniem i sugestiami."""
    items = []
    for d in eps[:FEED_MAX]:
        v = d["_video"]
        items.append({
            "id": v["id"], "title": v["title"], "date": v["published"], "pub": v.get("published_at") or v["published"], "ch": v.get("ch", "Benjamin Cowen"), "chId": v.get("chId") or ("" if v.get("dodano") else CHANNEL_ID), "url": f"https://www.youtube.com/watch?v={v['id']}",
            **({"dodano": v["dodano"], "bezDaty": bool(v.get("bez_daty"))} if v.get("dodano") else {}),
            "thumb": f"https://i.ytimg.com/vi/{v['id']}/hqdefault.jpg", "note": REPO_BLOB + v["file"],
            "teza": d.get("teza_glowna", ""), "nastawienie": d.get("nastawienie", ""), "horyzont": d.get("horyzont", ""),
            "streszczenie": d.get("streszczenie", ""), "punkty": d.get("kluczowe_punkty") or [],
            "wskazniki": [{"n": w.get("nazwa", ""), "o": w.get("odczyt_teraz", ""), "i": w.get("interpretacja", ""), "nowy": bool(w.get("nowy"))} for w in d.get("wskazniki") or []],
            "scenariusze": [f"Jeśli {x.get('jesli','')} → {x.get('to','')}" for x in d.get("warunki_scenariusze") or []],
            "scen": scen_feed(d),
            "sekcje": znane.drop_known(d.get("sekcje_aplikacji")),
            "pomysly": znane.drop_known(d.get("pomysly_dla_cyclemetric")),
            "dane": d.get("potrzebne_dane") or [],
        })
    (OUT / "feed.json").write_text(json.dumps({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "kolejka": filmy.public(load_state()["filmy"]), "episodes": items}, ensure_ascii=False, indent=0))
    by = {}
    for d in eps:
        v = d["_video"]
        for x in znane.drop_known(d.get("sekcje_aplikacji")):
            if x.get("sugestia"):
                where = "".join(f" · {lab}: {x.get(k)}" for k, lab in (("gdzie", "gdzie"), ("laczy_z", "łączy z"), ("forma", "forma"), ("istnieje", "rozszerza")) if x.get(k))
                by.setdefault(x.get("sekcja") or "Inne", []).append(f"- {x['sugestia']}{where} ([{v['published']}]({v['file']}))")
        for x in d.get("potrzebne_dane") or []:
            if x.get("dane"):
                by.setdefault("Dane do pozyskania", []).append(f"- {x['dane']} · po co: {x.get('po_co','?')} · źródło: {x.get('zrodlo_darmowe','?')} ([{v['published']}]({v['file']}))")
        for x in znane.drop_known(d.get("pomysly_dla_cyclemetric")):
            by.setdefault("Pomysły ogólne", []).append(f"- [{x.get('priorytet','?')}] {x.get('pomysl','')} · dane: {x.get('dane_darmowe','?')} ([{v['published']}]({v['file']}))")
    (OUT / "SUGESTIE.md").write_text("# Sugestie usprawnień CycleMetric z odcinków twórców\n\nGenerowane automatycznie.\n\n" +
                                     "\n\n".join(f"## {k}\n" + "\n".join(v) for k, v in sorted(by.items())) + "\n")


def rebuild_aggregates():
    eps = []
    for f in sorted(EP_DIR.glob("*.json")):
        d = json.loads(f.read_text())
        eps.append(d)
    eps.sort(key=lambda d: d["_video"].get("dodano") or d["_video"].get("published_at") or d["_video"]["published"], reverse=True)
    ind, charts = {}, {}
    for d in eps:
        v = d["_video"]
        for w in d.get("wskazniki") or []:
            k = (w.get("nazwa") or "?").strip()
            e = ind.setdefault(k.lower(), {"nazwa": k, "ile": 0, "ostatnio": v["published"], "odczyt": w.get("odczyt_teraz", ""), "def": w.get("definicja", ""), "odc": []})
            e["ile"] += 1; e["odc"].append(f"[{v['published']}]({v['file']})")
        for w in d.get("wykresy") or []:
            k = (w.get("nazwa") or "?").strip()
            charts.setdefault(k.lower(), {"nazwa": k, "ile": 0})["ile"] += 1
    rows = "\n".join(f"| {e['nazwa']} | {e['ile']} | {e['ostatnio']} | {e['odczyt']} | {e['def']} | {', '.join(e['odc'][:5])} |"
                     for e in sorted(ind.values(), key=lambda e: -e["ile"]))
    (OUT / "WSKAZNIKI.md").write_text("# Wskaźniki używane przez obserwowanych twórców\n\nGenerowane automatycznie z odcinków.\n\n| Wskaźnik | Ile razy | Ostatnio | Ostatni odczyt | Definicja | Odcinki |\n|---|---|---|---|---|---|\n" + rows + "\n\n## Wykresy\n" +
                                  "\n".join(f"- {c['nazwa']} ({c['ile']}×)" for c in sorted(charts.values(), key=lambda c: -c["ile"])) + "\n")
    write_feed(eps)
    lines = []
    for d in eps:
        v = d["_video"]
        lines.append(f"## {v['published']} · {v.get('ch', 'Benjamin Cowen')} · [{v['title']}]({v['file']})\n- {d.get('nastawienie','?')}: {d.get('teza_glowna','')}\n" +
                     "".join(f"- 💡 {p.get('pomysl')}\n" for p in (d.get('pomysly_dla_cyclemetric') or []) if p.get('priorytet') == 'wysoki'))
    (OUT / "README.md").write_text("# Odcinki obserwowanych twórców (automatyczne notatki)\n\nLista kanałów: [kanaly.json](kanaly.json).\n\n"
        "Notatki robi Gemini, który ogląda film (obraz i dźwięk). Szczegóły w `odcinki/`, "
        "zbiór wskaźników w [WSKAZNIKI.md](WSKAZNIKI.md), surowe dane w `odcinki/*.json`.\n\n" + "\n".join(lines))


def process(v, key, models):
    url = v["url"].replace("/shorts/", "/watch?v=")
    ch = v.get("ch", "Benjamin Cowen")
    try:
        d = gemini(url, key, models, kanal=ch)
    except RuntimeError as e:
        if "zła odpowiedź" not in str(e):
            raise
        d = gemini(url, key, models, analysis_prompt(ch, bez_transkrypcji=True))
    # Osobne zapytanie tylko o dosłowną transkrypcję: w jednym JSON-ie model ją skraca.
    try:
        t = gemini(url, key, models, TRANSCRIPT_PROMPT, as_json=False)
        if len(t["text"]) > len(d.get("transkrypcja") or ""):
            d["transkrypcja"], d["_model_transkrypcji"] = t["text"], t["_model"]
    except Exception as e:
        print("  transkrypcja: zostaje wersja z analizy,", str(e)[:200], file=sys.stderr)
        d["transkrypcja"] = "(UWAGA: możliwe skróty, pełna transkrypcja się nie udała)\n" + (d.get("transkrypcja") or "")
    name = f"{v['published']}_{v['id']}"
    v = {**v, "file": f"odcinki/{name}.md"}
    d["_video"] = v
    (EP_DIR / f"{name}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1))
    (EP_DIR / f"{name}.md").write_text(to_md(v, d))
    # Pełna transkrypcja jako osobny .txt nazwany jak tytuł odcinka
    # (znaki niedozwolone w nazwach plików Windows/Android zamieniane: ":" -> " -", reszta usuwana)
    safe = re.sub(r'[\\/*?"<>|]', "", v["title"].replace(":", " -")).strip().rstrip(".") or v["id"]
    tdir = OUT / "transkrypcje"; tdir.mkdir(exist_ok=True)
    (tdir / f"{safe}.txt").write_text(f"{v['title']}\n{v['url']}\n{v['published']}\n\n{d.get('transkrypcja','')}\n")
    print("OK", name, v["title"])


def load_state():
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    for k, d in (("zrobione", []), ("bledy", {}), ("proby", {}), ("dzis", []), ("filmy", {})):
        state.setdefault(k, d)
    return state


def save_state(state):
    state["dzis"] = [t for t in state["dzis"] if time.time() - t < 86400]
    state["zrobione"] = state["zrobione"][-500:]
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1))


def video_meta(vid):
    """Tytuł i kanał filmu z oEmbed (bez klucza). None, gdy YouTube go nie pokazuje."""
    try:
        o = json.loads(http(f"https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v={vid}", timeout=30))
        return {"title": o["title"], "ch": o.get("author_name") or "YouTube"}
    except Exception as e:
        print("oEmbed:", vid, e, file=sys.stderr)
        return None


def room_today(state):
    return max(0, DAILY_MAX - len([t for t in state["dzis"] if time.time() - t < 86400]))


def run_links(state, key, limit):
    """Filmy z linku, na które przyszła pora. Zwraca liczbę prób; zatrzymuje się na limicie Google."""
    todo = filmy.due(state["filmy"], time.time())[: min(limit, room_today(state))]
    models = pick_models(key) if todo else []
    for n, vid in enumerate(todo, 1):
        q = state["filmy"][vid]
        try:
            process(filmy.video(vid, q), key, models)
            state["filmy"].pop(vid)
            if vid not in state["zrobione"]:
                state["zrobione"].append(vid)
            state["dzis"].append(time.time())
        except Exception as e:
            now = time.time()
            if "HTTP 429" in str(e):
                state["pauza_do"] = now + 3 * 3600
            why = filmy.failed(q, str(e), now, state.get("pauza_do", 0))
            print("BŁĄD filmu z linku", vid, why, e, file=sys.stderr)
            if why == "limit":
                return n
    return len(todo)


def retry_links(state, key, minutes):
    """Przeciążenie Google zwykle mija: czekamy i ponawiamy tylko filmy z linku. Reszta idzie co godzinę."""
    end = time.time() + minutes * 60
    while time.time() < end:
        state["filmy"] = filmy.sync(state["filmy"], filmy.requests(), video_meta)
        waiting = [q.get("nastepna", 0) for q in state["filmy"].values() if q.get("powod") in (None, "przeciazenie")]
        if not waiting or time.time() < state.get("pauza_do", 0) or not room_today(state):
            return
        wait = min(waiting) - time.time()
        if wait > 0:
            if time.time() + wait > end:
                return
            print(f"Przeciążenie Google: następna próba za {wait / 60:.0f} min", flush=True)
            time.sleep(wait)
        run_links(state, key, 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video"); ap.add_argument("--title", default="")
    ap.add_argument("--date", default=time.strftime("%Y-%m-%d"))
    ap.add_argument("--channel", default="Benjamin Cowen")
    ap.add_argument("--ponawiaj", type=float, metavar="MINUTY")
    a = ap.parse_args()
    key = os.environ.get("GEMINI_API_KEY") or sys.exit("Brak GEMINI_API_KEY")
    EP_DIR.mkdir(parents=True, exist_ok=True)
    state = load_state()
    if a.ponawiaj:
        retry_links(state, key, a.ponawiaj)
        save_state(state)
        rebuild_aggregates()
        return
    if a.video:
        title = a.title
        if not title:
            try:
                title = json.loads(http("https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=" + a.video, timeout=30))["title"]
            except Exception:
                title = a.video
        todo = [{"id": a.video, "title": title, "published": a.date, "ch": a.channel, "chId": "",
                 "url": f"https://www.youtube.com/watch?v={a.video}", "short": False}]
    else:
        state["filmy"] = filmy.sync(state["filmy"], filmy.requests(), video_meta)
        if time.time() >= state.get("pauza_do", 0):
            run_links(state, key, 3)
            save_state(state)
        now, tries = time.time(), state["proby"]
        if now < state.get("pauza_do", 0):
            print("Przerwa po limicie Google do", time.strftime("%H:%M", time.gmtime(state["pauza_do"])), "UTC")
            todo = []
        else:
            fresh = time.strftime("%Y-%m-%d", time.gmtime(now - FRESH_DAYS * 86400))
            vids = []
            for c in channels():
                try:
                    vids += [{**v, "ch": c["name"], "chId": c["id"]} for v in feed(c["id"])]
                except Exception as e:
                    print("RSS niedostępny:", c["name"], e, file=sys.stderr)
            # film z błędem (np. "Members first") ponawiamy najwyżej co 3 godziny
            todo = [v for v in vids if not v["short"] and v["id"] not in state["zrobione"] and v["id"] not in state["filmy"] and v["published"] >= fresh
                    and now - tries.get(v["id"], 0) > 3 * 3600]
            room = room_today(state)
            # Cowen (pierwszy na liście) ma pierwszeństwo, potem najnowsze
            first = channels()[0]["id"]
            todo = sorted(todo, key=lambda v: v["published"], reverse=True)
            todo = sorted(todo, key=lambda v: v["chId"] != first)[: min(room, int(os.environ.get("COWEN_MAX", "2")))]
            if not room:
                print("Dobowy limit analiz wykorzystany:", DAILY_MAX)
    models = pick_models(key) if todo else []
    if todo:
        print("Modele:", models)
    for v in todo:
        try:
            process(v, key, models)
            if v["id"] not in state["zrobione"]:
                state["zrobione"].append(v["id"])
            state["bledy"].pop(v["id"], None)
            state["dzis"].append(time.time())
        except Exception as e:  # np. "Members first" - film jeszcze niepubliczny, spróbujemy jutro
            if "HTTP 429" in str(e):  # Google obniżył limit: przerwa 3 h, reszta czeka w kolejce
                state["pauza_do"] = time.time() + 3 * 3600
            state["proby"][v["id"]] = time.time()
            state["bledy"][v["id"]] = f"{time.strftime('%Y-%m-%d')}: {e}"[:400]
            print("BŁĄD", v["id"], e, file=sys.stderr)
    save_state(state)
    rebuild_aggregates()


if __name__ == "__main__":
    main()
