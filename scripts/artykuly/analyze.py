#!/usr/bin/env python3
"""Automat artykułów: drugi, osobny od YouTube (scripts/cowen) automat sugestii dla CycleMetric.

Czyta darmowe kanały RSS analityków i serwisów (docs/artykuly/zrodla.json), a darmowy model
na Groq (api.groq.com, osobny limit od Gemini) robi z nich notatki i sugestie usprawnień aplikacji.
  - typ "analiza": każdy nowy artykuł analityka dostaje własną notatkę,
  - typ "news": nagłówki z ostatniej doby idą raz dziennie do jednego „Przeglądu newsów”.
Wynik: docs/artykuly/wpisy/*.json + .md, docs/artykuly/feed.json (dla skrzynki Wiadomości w aplikacji),
docs/artykuly/SUGESTIE.md, docs/artykuly/stan.json.

Użycie:
  python scripts/artykuly/analyze.py            # nowe artykuły + przegląd newsów, gdy minęła doba
  python scripts/artykuly/analyze.py --dry      # tylko pokaż, co by przeanalizował (bez klucza)
Zmienne: GROQ_API_KEY (wymagana poza --dry), GROQ_MODEL (opcjonalnie), ART_DAILY_MAX (dom. 12)
"""
import argparse, hashlib, html, json, os, re, sys, time, urllib.request, urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import unquote, urljoin

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import znane  # noqa: E402  wspólna wiedza automatów: co już jest w aplikacji i co już zgłoszono
OUT = ROOT / "docs" / "artykuly"
ENTRY_DIR = OUT / "wpisy"
STATE = OUT / "stan.json"
SOURCES = OUT / "zrodla.json"
MAP_FILE = ROOT / "docs" / "cowen" / "mapa-aplikacji.json"  # tylko do odczytu: wspólna mapa aplikacji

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
REPO_BLOB = "https://github.com/paweltoja75/CycleMetric/blob/main/docs/artykuly/"
API = "https://api.groq.com/openai/v1"
DAILY_MAX = int(os.environ.get("ART_DAILY_MAX", "12"))  # zapytań do Groq na dobę (darmowy limit to ok. 100+)
PER_RUN = int(os.environ.get("ART_PER_RUN", "3"))
FRESH_DAYS = 4          # starszych artykułów nie nadrabiamy
DIGEST_EVERY = 20 * 3600
FEED_MAX = 40
ARTICLE_CHARS = 9000    # ok. 2,5 tys. tokenów: mieści się w darmowym limicie na minutę
UA = {"User-Agent": "Mozilla/5.0 (CycleMetric articles-watcher; +https://github.com/paweltoja75/CycleMetric)"}
# Kolejność wyboru, gdy GROQ_MODEL nie jest ustawiony; i tak sprawdzamy, które są dostępne
PREFERRED = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "moonshotai/kimi-k2-instruct", "qwen/qwen3-32b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"]

PLACE = ('"gdzie":"DOKŁADNA ścieżka z MAPY APLIKACJI: zakładka → podzakładka → nazwa karty",'
         '"laczy_z":"istniejąca karta/wskaźnik z mapy, który to wspiera, uzupełnia albo dubluje",'
         '"forma":"rozbudowa istniejącej karty | przełącznik/opcja w karcie | nowa seria na istniejącym wykresie | '
         'scalenie lub średnia z istniejącym wskaźnikiem | nowa karta obok wskazanej",' + znane.STATUS_FIELDS)

SCHEMA = """{
 "streszczenie": "4-7 zdań po polsku: teza i wniosek",
 "teza_glowna": "1 zdanie",
 "nastawienie": "byczy|niedzwiedzi|neutralny|mieszany",
 "horyzont": "np. tygodnie / miesiące / cykl",
 "kluczowe_punkty": ["3-8 najważniejszych rzeczy, każda 1-2 zdania"],
 "liczby": [{"co":"np. realized price STH, napływy do ETF, stopa Fed","wartosc":"liczba z jednostką i datą, dokładnie jak w tekście"}],
 "wskazniki": [{"nazwa":"...","definicja":"jak liczony, jeśli podano","odczyt_teraz":"wartość/strefa","interpretacja":"co z tego wynika wg autora","nowy":false}],
 "warunki_scenariusze": [{"jesli":"...","to":"...","kierunek":"byczy|niedzwiedzi|neutralny (dla ceny BTC)","mierniki":[{"m":"klucz z MIERNIKÓW SCENARIUSZY","op":">|<","prog":0}]}],
 "sekcje_aplikacji": [{"sekcja":"jedna z: Pulpit, Terminal/DCA, Chart Lab, Ryzyko, Nastroje, On-chain, Makro, Cykle, Kompas, Akademia, BRIEF, Surowce","co_wyjasnia":"co z tekstu wyjaśnia lub uzupełnia tę sekcję","sugestia":"konkretne usprawnienie tej sekcji",%s}],
 "pomysly_dla_cyclemetric": [{"pomysl":"...","dane_darmowe":"skąd wziąć dane za darmo albo 'brak'","priorytet":"wysoki|sredni|niski",%s}],
 "zgodnosc_z_aplikacja": "1-2 zdania: czy tezy tekstu zgadzają się ze STANEM RYNKU WG CYCLEMETRIC, a jeśli nie, w czym się różnią",
 "potrzebne_dane": [{"dane":"jakich danych z aplikacji brakowało, żeby lepiej ocenić ten tekst (np. risk metric, koszt bazowy STH, napływy ETF)","po_co":"co dzięki nim lepiej ocenisz","zrodlo_darmowe":"skąd aplikacja może je wziąć za darmo albo 'brak'"}]
}""" % (PLACE, PLACE)

RULES = """Zasady:
- Opisuj tylko to, co jest w tekście. Liczby przepisuj dokładnie, bez zgadywania. Nic nie zmyślaj.
- Aplikacja ma już wystarczająco dużo sekcji. Przy KAŻDEJ sugestii najpierw szukaj istniejącej karty w MAPIE
  APLIKACJI, którą to wspiera lub dubluje, i proponuj rozbudowę, przełącznik, dodatkową serię albo scalenie
  (np. średnią) w tym samym miejscu. Nowej sekcji nie proponuj.
- Tylko darmowe dane. Jeśli czegoś nie da się zdobyć za darmo, napisz to w "dane_darmowe" ('brak').
- Porównaj tekst ze STANEM RYNKU WG CYCLEMETRIC (poniżej). "potrzebne_dane": najwyżej 2, tylko dane, których
  naprawdę brakowało, i których nie ma w STANIE RYNKU.
- Najwyżej 3 sugestie i 2 pomysły; lepiej mniej, ale konkretnie. Gdy tekst nie wnosi nic do aplikacji
  (reklama, wywiad bez danych, tekst nie o rynkach), zwróć puste "sekcje_aplikacji" i "pomysly_dla_cyclemetric".
Zwróć WYŁĄCZNIE obiekt JSON zgodny ze schematem."""

ARTICLE_PROMPT = """Jesteś analitykiem aplikacji CycleMetric (cykle Bitcoina, ryzyko, on-chain, makro, płynność).
Przeczytaj artykuł z: {src} ({opis}). Tytuł: {title}. Data: {date}.
Schemat odpowiedzi:
{schema}
{rules}
{mierniki}
{rynek}
{mapa}
{znane}

ARTYKUŁ:
{text}"""

DIGEST_PROMPT = """Jesteś analitykiem aplikacji CycleMetric (cykle Bitcoina, ryzyko, on-chain, makro, płynność).
Poniżej nagłówki i zajawki newsów o Bitcoinie z ostatniej doby z kilku serwisów (te same, które publikują
na X/Twitterze). Wybierz, co naprawdę ma znaczenie dla Bitcoina (ETF, regulacje, Fed, płynność, duzi
kupujący, górnicy, on-chain), pomiń szum i powtórki. Do schematu dodaj pole
"najwazniejsze": [{{"tytul":"po polsku","dlaczego":"1 zdanie","url":"link z listy"}}] (3-6 pozycji).
Schemat odpowiedzi:
{schema}
{rules}
{mierniki}
{rynek}
{mapa}
{znane}

NEWSY:
{text}"""


def http(url, data=None, headers=None, timeout=60):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def app_map_text(limit=6000):
    """Zwięzła mapa zakładek i kart (ten sam plik, którego używa automat YouTube; tu tylko czytamy)."""
    try:
        raw = json.loads(MAP_FILE.read_text())
    except Exception:
        return "MAPA APLIKACJI: niedostępna, użyj nazw sekcji z listy powyżej."
    secs = raw.get("sekcje", raw) if isinstance(raw, dict) else raw
    lines = []
    for sec in secs if isinstance(secs, list) else []:
        cards = [(k.get("nazwa") or k.get("id") or "") for k in sec.get("karty") or []]
        lines.append(f"- {sec.get('sciezka', '?')}: " + "; ".join(cards))
    return ("MAPA APLIKACJI (zakładka → podzakładka: karty):\n" + "\n".join(lines))[:limit]


def strip_html(s):
    s = re.sub(r"(?is)<(script|style|figure|figcaption|nav|footer|header|aside)\b.*?</\1>", " ", s or "")
    s = re.sub(r"(?i)<br\s*/?>|</p>|</li>|</h\d>", "\n", s)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"[ \t\r\f\v]+", " ", re.sub(r"\n\s*\n+", "\n\n", s)).strip()


def page_text(url):
    """Pełny tekst strony, gdy RSS ma tylko zajawkę (np. przemówienia Fed): akapity <p> z HTML."""
    raw = http(url, timeout=40).decode("utf-8", "ignore")
    body = re.search(r"(?is)<article\b.*?</article>", raw) or re.search(r"(?is)<main\b.*?</main>", raw)
    paras = re.findall(r"(?is)<p\b[^>]*>(.*?)</p>", body.group(0) if body else raw)
    return "\n\n".join(t for t in (strip_html(p) for p in paras) if len(t) > 40)


def to_iso(s):
    try:
        d = parsedate_to_datetime(s)
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(d.timestamp()))
    except Exception:
        pass
    try:  # Atom: 2026-12-18T10:00:00+00:00 albo sama data
        v = (s or "").strip().replace("Z", "+00:00")
        d = datetime.fromisoformat(v if "T" in v else v + "T12:00:00+00:00")
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(d.timestamp()))
    except Exception:
        return ""


def parse_feed(xml_bytes, src):
    """RSS 2.0 i Atom. Zwraca listę {id,title,url,pub,text}."""
    root = ET.fromstring(xml_bytes)
    ns = {"a": "http://www.w3.org/2005/Atom", "c": "http://purl.org/rss/1.0/modules/content/"}
    out = []
    for it in root.iter("item"):
        link = (it.findtext("link") or "").strip()
        body = it.findtext("c:encoded", namespaces=ns) or it.findtext("description") or ""
        out.append({"title": strip_html(it.findtext("title") or ""), "url": link, "pub": to_iso(it.findtext("pubDate") or it.findtext("{http://purl.org/dc/elements/1.1/}date") or ""),
                    "guid": (it.findtext("guid") or link).strip(), "text": strip_html(body)})
    for it in root.iter("{http://www.w3.org/2005/Atom}entry"):
        ln = it.find("a:link[@rel='alternate']", ns)
        if ln is None:
            ln = it.find("a:link", ns)
        link = ln.get("href", "") if ln is not None else ""
        body = it.findtext("a:content", namespaces=ns) or it.findtext("a:summary", namespaces=ns) or ""
        out.append({"title": strip_html(it.findtext("a:title", namespaces=ns) or ""), "url": link,
                    "pub": to_iso(it.findtext("a:published", namespaces=ns) or it.findtext("a:updated", namespaces=ns) or ""),
                    "guid": (it.findtext("a:id", namespaces=ns) or link).strip(), "text": strip_html(body)})
    for x in out:
        x["src"] = src["name"]
        x["id"] = "a-" + hashlib.sha1((src["name"] + "|" + (x["guid"] or x["url"] or x["title"])).encode()).hexdigest()[:12]
    return out


MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec"
DATE_RE = re.compile(r"\b(?:%s)[a-z]*\.? \d{1,2}, \d{4}\b" % MONTHS)


def date_in(text):
    m = DATE_RE.search(text or "")
    if not m:
        return ""
    try:
        return time.strftime("%Y-%m-%dT12:00:00Z", time.strptime(re.sub(r"^(\w{3})\w*\.?", r"\1", m.group(0)), "%b %d, %Y"))
    except ValueError:
        return ""


def parse_listing(raw, src):
    """Strona bez RSS (np. lista raportów): linki pasujące do wzorca "linki", z datą z otoczenia linku."""
    page = raw.decode("utf-8", "ignore") if isinstance(raw, bytes) else raw
    out, seen = [], set()
    for m in re.finditer(r'(?is)<a\b[^>]*href\s*=\s*["\']([^"\']+)["\'][^>]*>(.*?)</a>', page):
        url = urljoin(src["strona"], m.group(1)).split("#")[0].rstrip("/")
        if not re.search(src["linki"], url) or url in seen:
            continue
        seen.add(url)
        title = re.sub(r"\s+", " ", DATE_RE.sub("", strip_html(m.group(2)))).strip()
        # data najbliższa linkowi (w obrębie jego karty), a nie pierwsza z sąsiedniej karty
        dates = [(abs(d.start() - (m.start() + m.end()) // 2), d.group(0)) for d in DATE_RE.finditer(page, max(0, m.start() - 600), m.end() + 600)]
        near = min(dates)[1] if dates else ""
        if len(title) < 8 or len(title) > 120 or re.fullmatch(r"(?i)(get|download|read)( the)? report|read more|more", title):
            title = ""
        out.append({"title": title, "url": url, "pub": date_in(near), "guid": url, "text": "", "zaleglosc": True})
    for i, x in enumerate(out):
        x["src"], x["kol"] = src["name"], i
        x["id"] = "a-" + hashlib.sha1((src["name"] + "|" + x["url"]).encode()).hexdigest()[:12]
    return out


def pdf_text(url):
    """Tekst z PDF (raporty z wykresami i tabelami); pypdf instaluje workflow."""
    from io import BytesIO
    from pypdf import PdfReader
    r = PdfReader(BytesIO(http(url, timeout=90)))
    return "\n\n".join((pg.extract_text() or "") for pg in r.pages[:30]).strip()


def report_page(url):
    """Strona raportu: tytuł, data, tekst ze strony i, gdy jest, pełny tekst z dołączonego PDF."""
    raw = http(url, timeout=40).decode("utf-8", "ignore")
    h1 = re.search(r"(?is)<h1\b[^>]*>(.*?)</h1>", raw) or re.search(r"(?is)<title>(.*?)</title>", raw)
    title = strip_html(h1.group(1)) if h1 else ""
    text = "\n\n".join(t for t in (strip_html(p) for p in re.findall(r"(?is)<p\b[^>]*>(.*?)</p>", raw)) if len(t) > 40)
    pdf = ""
    for href in re.findall(r'(?i)href\s*=\s*["\']([^"\']+)', raw):
        h = html.unescape(href)
        inner = re.search(r"[?&]url=([^&]+)", h)
        h = unquote(inner.group(1)) if inner else h
        if re.search(r"(?i)\.pdf(\?|$)", h):
            pdf = urljoin(url, h)
            break
    if pdf:
        try:
            t = pdf_text(pdf)
            if len(t) > len(text):
                text = t
            print("  PDF:", pdf, len(t), "znaków")
        except Exception as e:
            print("  PDF nieczytelny, zostaje tekst strony:", e, file=sys.stderr)
    return title, date_in(strip_html(raw[:20000])), text


def keep(item, src):
    t = item["title"] + " " + item["text"][:400]
    if src.get("tylko") and not re.search(src["tylko"], t, re.I):
        return False
    if src.get("pomin") and re.search(src["pomin"], item["title"], re.I):
        return False
    return bool(item["title"])


def sources():
    raw = json.loads(SOURCES.read_text())
    return [s for s in raw.get("zrodla", []) if s.get("wlaczone", True) and (s.get("rss") or (s.get("strona") and s.get("linki")))]


def fetch_all(srcs):
    items, errors = [], {}
    for s in srcs:
        try:
            got = parse_listing(http(s["strona"]), s) if s.get("strona") else [x for x in parse_feed(http(s["rss"]), s) if keep(x, s)]
            for x in got:
                x["typ"], x["opis"] = s.get("typ", "analiza"), s.get("opis", "")
            items += got
            print(f"RSS {s['name']}: {len(got)}")
        except Exception as e:
            errors[s["name"]] = f"{time.strftime('%Y-%m-%d')}: {e}"[:300]
            print("RSS niedostępny:", s["name"], e, file=sys.stderr)
    return items, errors


MARKET = OUT / "stan-rynku.json"
RYNEK = "STAN RYNKU: brak danych."


def interest_snapshot():
    """Zainteresowanie Bitcoinem na tle ostatnich 3 lat (sugestia #269.1). Wskaźnik społeczny ITC jest płatny,
    więc bierzemy odsłony artykułu „Bitcoin” w angielskiej Wikipedii, tak jak aplikacja."""
    day = lambda t: time.strftime("%Y%m%d", time.gmtime(t))
    end = time.time() - 86400
    r = json.loads(http("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/"
                        f"Bitcoin/daily/{day(end - 3 * 365 * 86400)}/{day(end)}", timeout=30))
    v = [float(x["views"]) for x in r.get("items", [])]
    if len(v) < 400:
        return {}
    avg = [sum(v[i - 6:i + 1]) / 7 for i in range(6, len(v))]
    return {"zainteresowanie_percentyl_3_lata": round(_pct_rank(avg, avg[-1]) * 100),
            "zainteresowanie_do_sredniej_roku": round(avg[-1] / (sum(avg[-365:]) / 365), 2)}


def market_snapshot():
    """Bieżący stan rynku z tych samych darmowych źródeł co aplikacja. Groq porównuje z nim tezy artykułu.
    Każdy element osobno: gdy jedno źródło nie działa, reszta zostaje."""
    snap = {"czas": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime())}
    try:  # świece tygodniowe BTC z Krakena (ok. 13 lat)
        r = json.loads(http("https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=10080", timeout=30))
        closes = [float(c[4]) for c in next(v for k, v in r["result"].items() if k != "last")]
        px = closes[-1]
        snap["btc_usd"] = round(px)
        if len(closes) >= 200:
            sma200 = sum(closes[-200:]) / 200
            snap["btc_do_sma200w"] = round(px / sma200, 2)
            snap["sma200w_usd"] = round(sma200)
        if len(closes) >= 20:
            snap["sma20w_usd"] = round(sum(closes[-20:]) / 20)
        snap["spadek_od_szczytu_proc"] = round((px / max(closes) - 1) * 100, 1)
        snap["zmiana_4tyg_proc"] = round((px / closes[-5] - 1) * 100, 1)
    except Exception as e:
        print("stan rynku, Kraken:", e, file=sys.stderr)
    try:
        f = json.loads(http("https://api.alternative.me/fng/?limit=1", timeout=20))["data"][0]
        snap["fear_greed"] = f"{f['value']} ({f['value_classification']})"
    except Exception as e:
        print("stan rynku, F&G:", e, file=sys.stderr)
    try:
        g = json.loads(http("https://api.coingecko.com/api/v3/global", timeout=20))["data"]
        snap["dominacja_btc_proc"] = round(g["market_cap_percentage"]["btc"], 1)
        snap["stablecoiny_usdt_usdc_proc"] = round(g["market_cap_percentage"].get("usdt", 0) + g["market_cap_percentage"].get("usdc", 0), 1)
    except Exception as e:
        print("stan rynku, CoinGecko:", e, file=sys.stderr)
    try:  # dni od ostatniego halvingu (20.04.2024), do porównań cykli
        snap["dni_od_halvingu"] = int((time.time() - 1713571200) // 86400)
    except Exception:
        pass
    try:  # sugestia #332.5: S&P 500 do średniej z 200 tygodni (ostatnia sesja każdego tygodnia)
        wk = {}
        for d, v in _fred("SP500", time.strftime("%Y-%m-%d", time.gmtime(time.time() - 1700 * 86400))):
            wk[time.strftime("%G-%V", time.strptime(d, "%Y-%m-%d"))] = v
        sp = list(wk.values())
        if len(sp) >= 200:
            snap["sp500_do_sma200w"] = round(sp[-1] / (sum(sp[-200:]) / 200), 2)
    except Exception as e:
        print("stan rynku, S&P 500:", e, file=sys.stderr)
    # sugestie 21.12.2026 (#243.3–#243.6): ETH, przepływy ETF, ryzyko płynności, skarbiec Strategy
    try:
        snap.update(eth_snapshot())
    except Exception as e:
        print("stan rynku, ETH:", e, file=sys.stderr)
    try:
        snap.update(interest_snapshot())
    except Exception as e:
        print("stan rynku, zainteresowanie:", e, file=sys.stderr)
    try:
        snap.update(etf_snapshot())
    except Exception as e:
        print("stan rynku, ETF:", e, file=sys.stderr)
    try:
        lr = liquidity_score()
        if lr is not None:
            snap["ryzyko_plynnosci_0_1"] = lr
    except Exception as e:
        print("stan rynku, płynność:", e, file=sys.stderr)
    try:
        t = json.loads(http("https://api.coingecko.com/api/v3/companies/public_treasury/bitcoin", timeout=20))
        m = next((c for c in t.get("companies", []) if str(c.get("symbol", "")).upper().startswith("MSTR")), None)
        if m:
            snap["strategy_btc"] = round(m["total_holdings"])
        if t.get("total_holdings"):
            snap["spolki_btc_razem"] = round(t["total_holdings"])
    except Exception as e:
        print("stan rynku, skarbce:", e, file=sys.stderr)
    # sugestie 22.12.2026 (#249.3–#249.6): cena realizowana, zmienność, soft forki
    snap.update(realized_snapshot(snap.get("btc_usd")))
    try:
        snap.update(vol_snapshot([c for _, c in _kraken_closes("XBTUSD", 1440)]))
    except Exception as e:
        print("stan rynku, zmienność:", e, file=sys.stderr)
    try:
        snap.update(bip_snapshot())
    except Exception as e:
        print("stan rynku, BIP:", e, file=sys.stderr)
    MARKET.write_text(json.dumps(snap, ensure_ascii=False, indent=1) + "\n")
    return snap


def _bg_series(name):
    """Seria BGeometrics jako lista (data, wartość)."""
    raw = json.loads(http(f"https://bitcoin-data.com/v1/{name}", timeout=30))
    rows = []
    for r in raw if isinstance(raw, list) else [raw]:
        k = next((x for x in r if x not in ("d", "unixTs") and r[x] is not None), None)
        if k and r.get("d"):
            rows.append((r["d"][:10], float(r[k])))
    return sorted(rows)


def realized_snapshot(px):
    """Cena realizowana i koszt nowych kupujących (STH) oraz odległość ceny od nich (sugestie #249.3–#249.5)."""
    out = {}
    for name, key in (("realized-price", "cena_realizowana"), ("sth-realized-price", "koszt_sth")):
        try:
            v = _bg_series(name)[-1][1]
            out[f"{key}_usd"] = round(v)
            if px and v:
                out[f"cena_do_{key}_proc"] = round((px / v - 1) * 100, 1)
        except Exception as e:
            print(f"stan rynku, {name}:", e, file=sys.stderr)
    return out


def vol_snapshot(closes):
    """Zmienność roczna 30 i 90 dni oraz kompresja 30/90 z dziennych zamknięć (sugestia #249.4)."""
    import math
    r = [math.log(b / a) for a, b in zip(closes, closes[1:])]
    if len(r) < 90:
        return {}

    def vol(n):
        w = r[-n:]
        m = sum(w) / n
        return math.sqrt(sum((x - m) ** 2 for x in w) / (n - 1) * 365)

    v30, v90 = vol(30), vol(90)
    return {"zmiennosc_30d_proc": round(v30 * 100), "zmiennosc_90d_proc": round(v90 * 100), "kompresja_zmiennosci_30_90": round(v30 / v90, 2)}


BIPS = {54: "naprawa konsensusu", 110: "limit danych", 119: "CTV", 347: "OP_CAT", 348: "CSFS", 360: "ochrona kwantowa", 361: "migracja kwantowa"}


def bip_snapshot():
    """Status soft forków z listy bitcoin/bips. Bez dat aktywacji, bo lista ich nie podaje (sugestia #249.6)."""
    txt = http("https://raw.githubusercontent.com/bitcoin/bips/master/README.mediawiki", timeout=30)
    txt = txt.decode("utf-8") if isinstance(txt, bytes) else txt
    out = []
    for row in txt.split("\n|-"):
        m = re.search(r"\[\[bip-0*(\d+)\.", row)
        if m and int(m.group(1)) in BIPS:
            cells = [c.strip() for c in row.strip().split("\n|") if c.strip()]
            out.append(f"BIP {m.group(1)} ({BIPS[int(m.group(1))]}): {cells[-1].lstrip('| ')}")
    return {"soft_forki_status": "; ".join(out)} if out else {}


def _kraken_closes(pair, interval):
    r = json.loads(http(f"https://api.kraken.com/0/public/OHLC?pair={pair}&interval={interval}", timeout=30))
    rows = next(v for k, v in r["result"].items() if k != "last")
    return [(int(c[0]), float(c[4])) for c in rows]


def _vol30(closes):
    import math
    r = [math.log(closes[i] / closes[i - 1]) for i in range(len(closes) - 30, len(closes))]
    m = sum(r) / len(r)
    return math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1)) * math.sqrt(365) * 100


def eth_snapshot():
    """ETH: cena, zmienność 30 dni na tle BTC, obsunięcie od szczytu (zamknięcia tygodni), ETH/BTC."""
    out = {}
    ed = [c for _, c in _kraken_closes("ETHUSD", 1440)]
    bd = [c for _, c in _kraken_closes("XBTUSD", 1440)]
    ew = [c for _, c in _kraken_closes("ETHUSD", 10080)]
    out["eth_usd"] = round(ed[-1])
    out["eth_zmiennosc_30d_proc"] = round(_vol30(ed))
    out["btc_zmiennosc_30d_proc"] = round(_vol30(bd))
    out["eth_od_szczytu_proc"] = round((ed[-1] / max(ew + ed) - 1) * 100, 1)
    out["eth_btc"] = round(ed[-1] / bd[-1], 5)
    out["eth_btc_zmiana_90d_proc"] = round(((ed[-1] / bd[-1]) / (ed[-91] / bd[-91]) - 1) * 100, 1)
    return out


def etf_snapshot():
    """Przepływy ETF spot BTC (BGeometrics): ostatnie 5 sesji i 4 tygodnie, w BTC."""
    raw = json.loads(http("https://bitcoin-data.com/v1/etf-flow-btc", timeout=30))
    rows = []
    for r in raw if isinstance(raw, list) else [raw]:
        k = next((x for x in r if x not in ("d", "unixTs") and r[x] is not None), None)
        if k and r.get("d"):
            rows.append((r["d"], float(r[k])))
    rows.sort()
    if not rows:
        return {}
    out = {"etf_przeplyw_5_sesji_btc": round(sum(v for _, v in rows[-5:])), "etf_przeplyw_20_sesji_btc": round(sum(v for _, v in rows[-20:]))}
    weeks = {}
    import datetime as _dt
    # sugestia #288.1: suma z 30 dni kalendarzowych (Glassnode „30-day net flow”)
    od = (_dt.date.fromisoformat(rows[-1][0][:10]) - _dt.timedelta(days=30)).isoformat()
    out["etf_przeplyw_30_dni_btc"] = round(sum(v for d, v in rows if d[:10] > od))
    for d, v in rows[-40:]:
        dt = _dt.date.fromisoformat(d[:10])
        wk = (dt - _dt.timedelta(days=dt.weekday())).isoformat()
        weeks[wk] = weeks.get(wk, 0) + v
    out["etf_tygodnie_btc"] = ", ".join(f"{k}: {round(v):+d}" for k, v in sorted(weeks.items())[-4:])
    return out


def _fred(series_id, since):
    txt = http(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}&cosd={since}", timeout=30).decode()
    out = []
    for line in txt.strip().splitlines()[1:]:
        d, _, v = line.partition(",")
        try:
            out.append((d, float(v)))
        except ValueError:
            pass
    return out


def _pct_rank(vals, v):
    return sum(1 for x in vals if x < v) / len(vals) if vals else None


def liquidity_score():
    """Ryzyko płynności 0–1 jak w Kompasie (bez EBC/BoJ i S&P 500): percentyle 10 lat dolara, spreadu HY,
    rentowności 10Y (nominalnej i realnej) i odwrócony percentyl zmiany r/r płynności netto (bilans Fed − TGA − RRP)."""
    since = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 11 * 365 * 86400))
    parts = []
    for sid in ("DTWEXBGS", "BAMLH0A0HYM2"):
        s = [v for _, v in _fred(sid, since)]
        if s:
            parts.append(_pct_rank(s[-2520:], s[-1]))
    ys = [[v for _, v in _fred(sid, since)] for sid in ("DGS10", "DFII10")]
    yr = [_pct_rank(s[-2520:], s[-1]) for s in ys if s]
    if yr:
        parts.append(sum(yr) / len(yr))
    w, g, r = (dict(_fred(sid, since)) for sid in ("WALCL", "WTREGEN", "RRPONTSYD"))
    net = []
    for d in sorted(w):
        if d in g and d in r:
            tga = g[d] / 1000 if g[d] > 20000 else g[d]
            net.append(w[d] / 1000 - tga - r[d])
    yoy = [net[i] - net[i - 52] for i in range(52, len(net))]
    if yoy:
        parts.append(1 - _pct_rank(yoy[-520:], yoy[-1]))
    parts = [p for p in parts if p is not None]
    return round(sum(parts) / len(parts), 2) if len(parts) >= 2 else None


def market_text(snap):
    names = {"btc_usd": "BTC (USD)", "btc_do_sma200w": "cena / średnia 200-tyg.", "sma200w_usd": "średnia 200-tyg.", "sp500_do_sma200w": "S&P 500 / średnia 200-tyg.", "sma20w_usd": "średnia 20-tyg.",
             "spadek_od_szczytu_proc": "od szczytu (%)", "zmiana_4tyg_proc": "zmiana 4 tyg. (%)", "fear_greed": "Fear & Greed",
             "dominacja_btc_proc": "dominacja BTC (%)", "stablecoiny_usdt_usdc_proc": "udział USDT+USDC (%)", "dni_od_halvingu": "dni od halvingu",
             "eth_usd": "ETH (USD)", "eth_zmiennosc_30d_proc": "zmienność ETH 30 dni (%, rocznie)", "btc_zmiennosc_30d_proc": "zmienność BTC 30 dni (%, rocznie)",
             "eth_od_szczytu_proc": "ETH od szczytu (%)", "eth_btc": "ETH/BTC", "eth_btc_zmiana_90d_proc": "ETH/BTC zmiana 90 dni (%)",
             "etf_przeplyw_5_sesji_btc": "ETF BTC: przepływ 5 sesji (BTC)", "etf_przeplyw_20_sesji_btc": "ETF BTC: przepływ 20 sesji (BTC)",
             "etf_przeplyw_30_dni_btc": "ETF BTC: przepływ netto 30 dni kalendarzowych (BTC)",
             "etf_tygodnie_btc": "ETF BTC: ostatnie tygodnie (BTC)", "ryzyko_plynnosci_0_1": "ryzyko płynności 0–1 (Liquidity Risk Score, Kompas)",
             "strategy_btc": "BTC w skarbcu Strategy", "zainteresowanie_percentyl_3_lata": "zainteresowanie BTC (Wikipedia), percentyl z 3 lat",
             "zainteresowanie_do_sredniej_roku": "zainteresowanie BTC do średniej z roku (×)", "spolki_btc_razem": "BTC wszystkich spółek giełdowych"}
    rows = [f"- {names.get(k, k)}: {v}" for k, v in snap.items() if k != "czas"]
    return ("STAN RYNKU WG CYCLEMETRIC (" + snap.get("czas", "") + "):\n" + "\n".join(rows)) if rows else "STAN RYNKU: brak danych."


class RateLimited(Exception):
    pass


def pick_models(key):
    env = [m for m in [os.environ.get("GROQ_MODEL")] if m]
    try:
        have = {m["id"] for m in json.loads(http(API + "/models", headers={"Authorization": "Bearer " + key}, timeout=30)).get("data", []) if m.get("active", True)}
        pick = [m for m in PREFERRED if m in have]
        if pick:
            return env + pick[:3]
    except Exception as e:
        print("Lista modeli Groq niedostępna:", e, file=sys.stderr)
    return env + PREFERRED[:3]


def groq(prompt, key, models):
    last = None
    for m in models:
        body = {"model": m, "temperature": 0.2, "max_tokens": 2500, "response_format": {"type": "json_object"},
                "messages": [{"role": "system", "content": "Odpowiadasz wyłącznie poprawnym JSON. Teksty opisowe po polsku."},
                             {"role": "user", "content": prompt}]}
        try:
            r = json.loads(http(API + "/chat/completions", json.dumps(body).encode(), {"Authorization": "Bearer " + key, "Content-Type": "application/json"}, timeout=120))
            txt = r["choices"][0]["message"]["content"]
            d = json.loads(re.sub(r"^```(?:json)?|```$", "", txt.strip()).strip())
            d["_model"] = m
            return d
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:300]
            last = f"HTTP {e.code} {m}: {msg}"
            if e.code == 429 and "per day" in msg.lower():
                raise RateLimited(last)
            if e.code == 429:
                time.sleep(20)
            print("  Groq:", last, file=sys.stderr)
        except Exception as e:
            last = f"{m}: {e}"
            print("  Groq:", last, file=sys.stderr)
    if last and "HTTP 429" in last:
        raise RateLimited(last)
    raise RuntimeError(last or "brak modelu")


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:50] or "wpis"


def lst(items, fmt):
    return "\n".join(f"- {fmt(x)}" for x in items or []) or "- (brak)"


def to_md(e, d):
    where = lambda x: "".join(f" · {lab}: {x.get(k)}" for k, lab in (("gdzie", "gdzie"), ("laczy_z", "łączy z"), ("forma", "forma")) if x.get(k))
    top = ""
    if d.get("najwazniejsze"):
        top = "\n## Najważniejsze\n" + lst(d["najwazniejsze"], lambda x: f"[{x.get('tytul','')}]({x.get('url','')}): {x.get('dlaczego','')}") + "\n"
    return f"""# {e['title']}

Źródło: {e['ch']} · {e['date']} · [oryginał]({e['url']}) · model: {d.get('_model','?')}

**Teza:** {d.get('teza_glowna','')}
**Nastawienie:** {d.get('nastawienie','?')} · **Horyzont:** {d.get('horyzont','?')}

{d.get('streszczenie','')}

**Na tle danych CycleMetric:** {d.get('zgodnosc_z_aplikacja','') or '(brak)'}
{top}
## Kluczowe punkty
{lst(d.get('kluczowe_punkty'), str)}

## Liczby
{lst(d.get('liczby'), lambda x: f"{x.get('co','')}: {x.get('wartosc','')}")}

## Wskaźniki
{lst(d.get('wskazniki'), lambda x: f"**{x.get('nazwa','')}**: {x.get('odczyt_teraz','')} · {x.get('interpretacja','')}")}

## Scenariusze
{lst(d.get('warunki_scenariusze'), lambda x: f"Jeśli {x.get('jesli','')} → {x.get('to','')}")}

## Sugestie dla CycleMetric
{lst(d.get('sekcje_aplikacji'), lambda x: f"**{x.get('sekcja','')}**: {x.get('sugestia','')}{where(x)}")}

## Pomysły
{lst(d.get('pomysly_dla_cyclemetric'), lambda x: f"[{x.get('priorytet','?')}] {x.get('pomysl','')} · dane: {x.get('dane_darmowe','?')}{where(x)}")}

## Dane, których brakowało AI
{lst(d.get('potrzebne_dane'), lambda x: f"{x.get('dane','')} · po co: {x.get('po_co','')} · źródło: {x.get('zrodlo_darmowe','?')}")}

_Notatkę zrobił automat artykułów (Groq). Liczby warto sprawdzić w oryginale._
"""


def save(e, d):
    name = f"{e['date']}_{slug(e['ch'])}_{e['id'][2:8]}"
    e = {**e, "file": f"wpisy/{name}.md"}
    d["_wpis"] = e
    (ENTRY_DIR / f"{name}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1))
    (ENTRY_DIR / f"{name}.md").write_text(to_md(e, d))
    print("OK", name, e["title"])


def analyze_article(it, key, models, mapa):
    text = it["text"]
    if it.get("zaleglosc"):
        title, pub, text = report_page(it["url"])
        it["title"] = it["title"] or title or it["url"].rsplit("/", 1)[-1]
        it["pub"] = it["pub"] or pub or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        if len(text) < 300:
            raise RuntimeError("pusta strona raportu")
    elif len(text) < 1500 and it["url"]:
        try:
            full = page_text(it["url"])
            if len(full) > len(text):
                text = full
        except Exception as ex:
            print("  strona niedostępna, zostaje zajawka:", ex, file=sys.stderr)
    prompt = ARTICLE_PROMPT.format(src=it["src"], opis=it.get("opis", ""), title=it["title"], date=it["pub"][:10],
                                   schema=SCHEMA, rules=RULES, mierniki=metrics_text(), rynek=RYNEK, mapa=mapa, znane=znane.known_text(short=True), text=text[:ARTICLE_CHARS])
    d = groq(prompt, key, models)
    save({"id": it["id"], "kind": "art", "title": it["title"], "ch": it["src"], "date": it["pub"][:10], "pub": it["pub"], "url": it["url"]}, d)


def analyze_digest(news, key, models, mapa):
    lines = []
    for x in sorted(news, key=lambda x: x["pub"], reverse=True)[:60]:
        lines.append(f"- [{x['src']}] {x['title']} :: {x['text'][:220]} :: {x['url']}")
    today = time.strftime("%Y-%m-%d")
    d = groq(DIGEST_PROMPT.format(schema=SCHEMA, rules=RULES, mierniki=metrics_text(), rynek=RYNEK, mapa=mapa, znane=znane.known_text(short=True), text="\n".join(lines)[:ARTICLE_CHARS]), key, models)
    srcs = sorted({x["src"] for x in news})
    save({"id": "a-news-" + today, "kind": "digest", "title": f"Przegląd newsów o Bitcoinie, {today}", "ch": "Przegląd newsów",
          "date": today, "pub": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "url": REPO_BLOB + "wpisy/", "zrodla": srcs}, d)


def data_requests(d):
    """Dane, o które prosi AI, jako sugestie „Dane dla automatu” (Akceptuj = dopisać je do stan-rynku.json)."""
    out = []
    for x in (d.get("potrzebne_dane") or [])[:2]:
        if x.get("dane"):
            src = x.get("zrodlo_darmowe") or "?"
            out.append({"sekcja": "Dane dla automatu", "co_wyjasnia": x.get("po_co", ""),
                        "sugestia": f"Podawaj automatowi: {x['dane']}" + (f" (po co: {x['po_co']})" if x.get("po_co") else "") + f" · źródło: {src}",
                        "gdzie": "scripts/artykuly/analyze.py → market_snapshot", "forma": "dane wejściowe automatu"})
    return out


def rebuild():
    entries = []
    for f in sorted(ENTRY_DIR.glob("*.json")):
        try:
            entries.append(json.loads(f.read_text()))
        except Exception:
            pass
    entries.sort(key=lambda d: d["_wpis"].get("pub") or d["_wpis"]["date"], reverse=True)
    items = []
    for d in entries[:FEED_MAX]:
        e = d["_wpis"]
        items.append({
            "id": e["id"], "kind": e.get("kind", "art"), "title": e["title"], "date": e["date"], "pub": e.get("pub") or e["date"],
            "ch": e["ch"], "url": e["url"], "note": REPO_BLOB + e["file"],
            "teza": d.get("teza_glowna", ""), "nastawienie": d.get("nastawienie", ""), "horyzont": d.get("horyzont", ""),
            "streszczenie": d.get("streszczenie", ""), "punkty": d.get("kluczowe_punkty") or [],
            "liczby": [f"{x.get('co','')}: {x.get('wartosc','')}" for x in d.get("liczby") or [] if x.get("wartosc")],
            "najwazniejsze": [{"t": x.get("tytul", ""), "w": x.get("dlaczego", ""), "u": x.get("url", "")} for x in d.get("najwazniejsze") or []],
            "wskazniki": [{"n": w.get("nazwa", ""), "o": w.get("odczyt_teraz", ""), "i": w.get("interpretacja", ""), "nowy": bool(w.get("nowy"))} for w in d.get("wskazniki") or []],
            "scenariusze": [f"Jeśli {x.get('jesli','')} → {x.get('to','')}" for x in d.get("warunki_scenariusze") or []],
            "scen": scen_feed(d),
            "zgodnosc": d.get("zgodnosc_z_aplikacja", ""),
            "sekcje": znane.drop_known(d.get("sekcje_aplikacji")) + data_requests(d),
            "pomysly": znane.drop_known(d.get("pomysly_dla_cyclemetric")),
        })
    (OUT / "feed.json").write_text(json.dumps({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "articles": items}, ensure_ascii=False, indent=0))
    by = {}
    for d in entries:
        e = d["_wpis"]
        ref = f"([{e['date']} · {e['ch']}]({e['file']}))"
        for x in znane.drop_known(d.get("sekcje_aplikacji")):
            if x.get("sugestia"):
                where = "".join(f" · {lab}: {x.get(k)}" for k, lab in (("gdzie", "gdzie"), ("laczy_z", "łączy z"), ("forma", "forma")) if x.get(k))
                by.setdefault(x.get("sekcja") or "Inne", []).append(f"- {x['sugestia']}{where} {ref}")
        for x in znane.drop_known(d.get("pomysly_dla_cyclemetric")):
            by.setdefault("Pomysły ogólne", []).append(f"- [{x.get('priorytet','?')}] {x.get('pomysl','')} · dane: {x.get('dane_darmowe','?')} {ref}")
        for x in data_requests(d):
            by.setdefault("Dane dla automatu", []).append(f"- {x['sugestia']} {ref}")
    (OUT / "SUGESTIE.md").write_text("# Sugestie dla CycleMetric z artykułów i newsów\n\nGenerowane automatycznie (automat artykułów, Groq).\n\n" +
                                     "\n\n".join(f"## {k}\n" + "\n".join(v) for k, v in sorted(by.items())) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    key = os.environ.get("GROQ_API_KEY", "")
    if not key and not a.dry:
        print("Brak GROQ_API_KEY: dodaj sekret w ustawieniach repo. Automat nic nie robi.")
        return
    ENTRY_DIR.mkdir(parents=True, exist_ok=True)
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    for k, v in (("zrobione", []), ("bledy", {}), ("dzis", []), ("proby", {})):
        state.setdefault(k, v)
    now = time.time()
    items, rss_err = fetch_all(sources())
    state["rss_bledy"] = rss_err
    fresh = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now - FRESH_DAYS * 86400))
    day = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now - 86400))
    done = set(state["zrobione"])
    seen_titles, todo = set(), []
    for x in sorted((x for x in items if x["typ"] == "analiza" and not x.get("zaleglosc")), key=lambda x: x["pub"], reverse=True):
        t = x["title"].lower()
        if x["id"] in done or t in seen_titles or not x["pub"] or x["pub"] < fresh or now - state["proby"].get(x["id"], 0) < 6 * 3600:
            continue
        seen_titles.add(t)
        todo.append(x)
    # Strony z listą raportów (bez RSS): nadrabiamy też starsze, od najnowszego, najwyżej 2 na przebieg
    backlog = [x for x in items if x.get("zaleglosc") and x["id"] not in done and now - state["proby"].get(x["id"], 0) > 6 * 3600]
    backlog.sort(key=lambda x: (x["pub"] or "0", -x["kol"]), reverse=True)
    todo += backlog[:2]
    news = [x for x in items if x["typ"] == "news" and x["pub"] >= day]
    want_digest = len(news) >= 5 and now - state.get("przeglad_at", 0) > DIGEST_EVERY
    state["dzis"] = [t for t in state["dzis"] if now - t < 86400]
    room = max(0, DAILY_MAX - len(state["dzis"]))
    if now < state.get("pauza_do", 0):
        print("Przerwa po limicie Groq do", time.strftime("%H:%M", time.gmtime(state["pauza_do"])), "UTC")
        room = 0
    todo = todo[: max(0, min(PER_RUN, room - (1 if want_digest else 0)))]
    print(f"Do analizy: {len(todo)} artykułów, przegląd newsów: {'tak' if want_digest and room else 'nie'} ({len(news)} newsów z doby), limit dziś: {room}")
    if a.dry:
        for x in todo:
            print(" -", x["src"], "|", x["title"], "|", x["pub"])
        return
    if room and (todo or want_digest):
        global RYNEK
        RYNEK = market_text(market_snapshot())
        print(RYNEK)
        models, mapa = pick_models(key), app_map_text()
        print("Modele:", models)
        jobs = ([("news", None)] if want_digest else []) + [("art", x) for x in todo]
        for kind, x in jobs:
            try:
                if kind == "news":
                    analyze_digest(news, key, models, mapa)
                    state["przeglad_at"] = time.time()
                else:
                    analyze_article(x, key, models, mapa)
                    state["zrobione"].append(x["id"])
                    state["bledy"].pop(x["id"], None)
                state["dzis"].append(time.time())
            except RateLimited as e:
                state["pauza_do"] = time.time() + 3600
                print("Limit Groq, przerwa 1 h:", e, file=sys.stderr)
                break
            except Exception as e:
                if x:
                    state["proby"][x["id"]] = time.time()
                    state["bledy"][x["id"]] = f"{time.strftime('%Y-%m-%d')}: {e}"[:300]
                print("BŁĄD", kind, x and x["title"], e, file=sys.stderr)
            time.sleep(35)  # darmowy limit tokenów na minutę (ok. 8 tys.; jedno zapytanie to ok. 5 tys.)
    state["zrobione"] = state["zrobione"][-800:]
    state["proby"] = {k: v for k, v in state["proby"].items() if now - v < 7 * 86400}
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1))
    rebuild()


if __name__ == "__main__":
    main()
