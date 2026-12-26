"""Darmowe bazy prac naukowych, bez kluczy. Skrypt szuka i czyta streszczenia; model dostaje tylko to, co tu znaleziono.

- OpenAlex: główna baza (ekonomia, psychologia, finanse). Bez klucza ma mały dzienny budżet, wspólny dla adresu IP.
- Crossref: zapas, gdy OpenAlex odmówi. Rzadziej ma streszczenia.
- arXiv: najnowsze prace o krypto i finansach. Najwyżej jedno zapytanie na 3 sekundy (ich regulamin).
"""
import html, json, re, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

UA = {"User-Agent": "CycleMetric-badania/1.0"}
ATOM = "{http://www.w3.org/2005/Atom}"
STRESZCZENIE_MIN = 200   # krótsze to zwykle strzępek, z którego nic nie wynika


def http(url, timeout=40):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def czysty(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(t or "")))).strip()


def z_indeksu(idx):
    """OpenAlex oddaje streszczenie jako {słowo: [pozycje]}."""
    poz = {p: w for w, ps in (idx or {}).items() for p in ps}
    return " ".join(poz[p] for p in sorted(poz))


def _praca(tytul, rok, cyt, url, gdzie, tekst, preprint=False, data=""):
    return {"tytul": czysty(tytul), "rok": rok, "cytowania": cyt, "url": url, "gdzie": czysty(gdzie), "tekst": czysty(tekst), "preprint": preprint, "data": data}


def _openalex(params):
    d = json.loads(http("https://api.openalex.org/works?" + urllib.parse.urlencode({
        **params, "select": "id,doi,title,publication_year,publication_date,cited_by_count,type,primary_location,abstract_inverted_index"})))
    out = []
    for w in d.get("results", []):
        zrodlo = ((w.get("primary_location") or {}).get("source") or {})
        out.append(_praca(w.get("title"), w.get("publication_year"), w.get("cited_by_count"), w.get("doi") or w["id"], zrodlo.get("display_name") or "",
                          z_indeksu(w.get("abstract_inverted_index")), w.get("type") == "preprint" or zrodlo.get("type") == "repository", w.get("publication_date") or ""))
    return out


FILTR = "has_abstract:true,is_retracted:false,language:en,type:article|preprint"


def openalex(q, ile=6):
    return _openalex({"search": q, "per-page": ile, "filter": FILTR})


def crossref(q, ile=6):
    d = json.loads(http("https://api.crossref.org/works?" + urllib.parse.urlencode({
        "query": q, "rows": ile, "filter": "has-abstract:true", "select": "DOI,title,issued,is-referenced-by-count,abstract,container-title,type"})))
    out = []
    for w in d["message"]["items"]:
        rok = ((w.get("issued") or {}).get("date-parts") or [[None]])[0][0]
        out.append(_praca((w.get("title") or [""])[0], rok, w.get("is-referenced-by-count"), "https://doi.org/" + w["DOI"],
                          (w.get("container-title") or [""])[0], w.get("abstract"), w.get("type") == "posted-content"))
    return out


def arxiv(zapytanie, ile=10, najnowsze=False):
    p = {"search_query": zapytanie, "max_results": ile}
    if najnowsze:
        p |= {"sortBy": "submittedDate", "sortOrder": "descending"}
    out = []
    for e in ET.fromstring(http("https://export.arxiv.org/api/query?" + urllib.parse.urlencode(p))).iter(ATOM + "entry"):
        data = (e.findtext(ATOM + "published") or "")[:10]
        url = (e.findtext(ATOM + "id") or "").replace("http://", "https://")
        out.append(_praca(e.findtext(ATOM + "title"), int(data[:4]) if data else None, None, url, "arXiv", e.findtext(ATOM + "summary"), True, data))
    time.sleep(3)
    return out


def unikalne(prace):
    out, widziane = [], set()
    for p in prace:
        k = re.sub(r"[^a-z0-9]+", "", p["tytul"].lower())[:80]
        if k and k not in widziane and len(p["tekst"]) >= STRESZCZENIE_MIN and p["url"].startswith("https://"):
            widziane.add(k)
            out.append(p)
    return out


def szukaj(pytania, na_pytanie=4, razem=28):
    """Prace do listy pytań, po równo z każdego. Gdy leżą obie bazy, zgłasza błąd: brak sieci to nie „brak badań”."""
    listy, dziala = [], False
    for q in pytania:
        lista = []
        for baza in (openalex, crossref):
            try:
                lista = unikalne(baza(q))
                dziala = True
            except Exception as e:
                print(f"  {baza.__name__}: {e}", file=sys.stderr)
            if lista:
                break
        listy.append(lista[:na_pytanie])
        time.sleep(0.3)
    if not dziala:
        raise OSError("bazy badań nie odpowiadają")
    return unikalne([l[i] for i in range(na_pytanie) for l in listy if i < len(l)])[:razem]


def najnowsze(od):
    """Świeże prace o Bitcoinie i cyklach (od daty RRRR-MM-DD)."""
    out, dziala = [], False
    for f in (lambda: arxiv('(ti:bitcoin OR abs:"bitcoin price" OR abs:"cryptocurrency market") AND (cat:q-fin* OR cat:econ*)', 25, True),
              lambda: _openalex({"filter": f"{FILTR},title.search:bitcoin,from_publication_date:{od}", "sort": "cited_by_count:desc", "per-page": 15})):
        try:
            out += f()
            dziala = True
        except Exception as e:
            print("  najnowsze:", e, file=sys.stderr)
    if not dziala:
        raise OSError("bazy badań nie odpowiadają")
    dzis = time.strftime("%Y-%m-%d", time.gmtime())   # czasopisma wpisują też daty z przyszłości
    return [p for p in unikalne(out) if od <= p["data"] <= dzis]
