#!/usr/bin/env python3
"""Zmienia docs/artykuly/zrodla.json na podstawie tytułu zgłoszenia z aplikacji (Wiadomości → Artykuły):
  "[źródło+] analiza https://strona-lub-rss Nazwa"  -> dopisuje (typ: analiza albo news)
  "[źródło-] Nazwa"                                  -> usuwa
Dla linku do zwykłej strony szuka kanału RSS (<link rel="alternate">, potem /feed, /rss, /feed.xml).
"""
import json, re, sys, urllib.request
from pathlib import Path
from urllib.parse import urljoin
import xml.etree.ElementTree as ET

MAX = 20
P = Path(__file__).resolve().parents[2] / "docs" / "artykuly" / "zrodla.json"
UA = {"User-Agent": "Mozilla/5.0 (CycleMetric articles-watcher)"}
TITLE = re.compile(r"\s*\[(?:źródło|zrodlo|źrodło|zródło)([+-])\]\s*(.*)$", re.I)


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.geturl(), r.read()


def feed_title(raw):
    """Tytuł kanału, gdy to poprawny RSS/Atom; inaczej None."""
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return None
    tag = root.tag.split("}")[-1]
    if tag == "rss":
        return (root.findtext("channel/title") or "").strip() or "?"
    if tag == "feed":
        return (root.findtext("{http://www.w3.org/2005/Atom}title") or "").strip() or "?"
    return None


def find_feed(url, fetch=get):
    final, raw = fetch(url)
    t = feed_title(raw)
    if t:
        return final, t
    page = raw.decode("utf-8", "ignore")
    cands = []
    for tag in re.findall(r"(?is)<link\b[^>]*>", page):
        if re.search(r"(?i)application/(rss|atom)\+xml", tag):
            m = re.search(r'(?i)href\s*=\s*["\']([^"\']+)', tag)
            if m:
                cands.append(urljoin(final, m.group(1)))
    base = final.rstrip("/")
    cands += [base + "/feed", base + "/rss", base + "/feed.xml", base + "/rss.xml"]
    for c in cands:
        try:
            f, r = fetch(c)
            t = feed_title(r)
            if t:
                return f, t
        except Exception:
            pass
    raise ValueError("Nie znalazłem kanału RSS pod tym adresem. Wklej link do RSS albo strony bloga.")


def apply(title, cfg, fetch=get):
    m = TITLE.match(title)
    if not m:
        raise ValueError("Nie rozumiem tytułu: " + title)
    op, rest = m.group(1), m.group(2).strip()
    lst = cfg.setdefault("zrodla", [])
    if op == "-":
        name = rest.lower()
        gone = [s for s in lst if s.get("name", "").lower() == name or s.get("rss") == rest]
        if not gone:
            raise ValueError("Nie ma takiego źródła: " + rest)
        cfg["zrodla"] = [s for s in lst if s not in gone]
        return cfg, f"Usunięto źródło „{gone[0].get('name')}”."
    m2 = re.match(r"(?i)(analiza|news)?\s*(https?://\S+)\s*(.*)$", rest)
    if not m2:
        raise ValueError("Brak linku w tytule.")
    typ, url, name = (m2.group(1) or "analiza").lower(), m2.group(2), m2.group(3).strip()
    rss, ftitle = find_feed(url, fetch)
    if any(s.get("rss") == rss for s in lst):
        raise ValueError("To źródło już jest na liście.")
    if len(lst) >= MAX:
        raise ValueError(f"Limit {MAX} źródeł. Usuń któreś, aby dodać nowe.")
    name = (name or ftitle or url)[:60]
    lst.append({"name": name, "typ": typ, "rss": rss, "opis": "dodane z aplikacji"})
    return cfg, f"Dodano źródło „{name}” ({typ}), RSS: {rss}. Automat przeczyta je przy najbliższym przebiegu (co 3 godziny)."


if __name__ == "__main__":
    cfg = json.loads(P.read_text())
    try:
        cfg, msg = apply(sys.argv[1], cfg)
    except Exception as e:
        print(f"Nie udało się: {e}")
        sys.exit(1)
    P.write_text(json.dumps(cfg, ensure_ascii=False, indent=1) + "\n")
    print(msg)
