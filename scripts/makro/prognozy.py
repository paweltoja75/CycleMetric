"""
Konsensus rynku dla danych makro USA → docs/makro/prognozy.json (czyta go aplikacja: src/core/macroForecast.ts).

Źródło: darmowy tygodniowy eksport kalendarza Forex Factory (bez klucza). Eksport obejmuje tylko bieżący
tydzień, dlatego plik się dopisuje i trzyma ostatnie miesiące. Odczytów tu nie ma: te aplikacja bierze z FRED.
Użycie: python scripts/makro/prognozy.py [plik.json zamiast pobierania]
"""
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
OUT = Path(__file__).resolve().parents[2] / "docs" / "makro" / "prognozy.json"
KEEP = 250

# tytuł w kalendarzu → (rodzaj w aplikacji, jednostka); tylko miary, które aplikacja pokazuje
TITLES = {
    "CPI y/y": ("cpi", "yy"),
    "Core CPI m/m": ("ccpi", "mm"),
    "Unemployment Rate": ("unrate", "pct"),
    "Average Hourly Earnings m/m": ("wages", "mm"),
    "Retail Sales m/m": ("retail", "pct"),
    "Employment Cost Index q/q": ("eci", "pct"),
    "Unemployment Claims": ("claims", "tys"),
    "PPI m/m": ("ppi", "mm"),
    "Core PCE Price Index m/m": ("pce", "mm"),
    "Non-Farm Employment Change": ("nfp", "tys"),
    "JOLTS Job Openings": ("jolts", "mln"),
    "Advance GDP q/q": ("gdp", "pct"),
    "Prelim GDP q/q": ("gdp", "pct"),
    "Final GDP q/q": ("gdp", "pct"),
    "Federal Funds Rate": ("fomc", "pct"),
}
SCALE = {"tys": {"K": 1, "M": 1000, "": 0.001}, "mln": {"K": 0.001, "M": 1, "": 0.000001}}


def number(txt, unit):
    m = re.fullmatch(r"\s*<?(-?\d+(?:\.\d+)?)\s*([%KMB]?)\s*", str(txt or ""))
    if not m:
        return None
    v, suf = float(m[1]), m[2]
    if unit in SCALE:
        return round(v * SCALE[unit][suf], 4) if suf in SCALE[unit] else None
    return v if suf == "%" else None


def parse(rows):
    out = {}
    for r in rows:
        hit = TITLES.get(str(r.get("title", "")).strip())
        day = str(r.get("date", ""))[:10]  # data w czasie Nowego Jorku, jak w kalendarzu aplikacji
        if r.get("country") != "USD" or not hit or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            continue
        kind, unit = hit
        f, p = number(r.get("forecast"), unit), number(r.get("previous"), unit)
        if f is not None or p is not None:
            out[f"{kind}-{day}"] = {"f": f, "p": p, "u": unit}
    return out


def fetch():
    for i in range(3):
        try:
            req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print(f"próba {i + 1}: {e}")
            time.sleep(20 * (i + 1))
    return None


def main():
    rows = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) > 1 else fetch()
    if rows is None:
        sys.exit("Nie udało się pobrać kalendarza; plik zostaje bez zmian.")
    old = json.loads(OUT.read_text())["items"] if OUT.exists() else {}
    items = dict(old)
    for k, v in parse(rows).items():
        # po publikacji źródło czasem kasuje prognozę: nie nadpisujemy znanej liczby pustą
        was = old.get(k, {})
        items[k] = {**v, "f": v["f"] if v["f"] is not None else was.get("f"), "p": v["p"] if v["p"] is not None else was.get("p")}
    if items == old and OUT.exists():
        print("bez zmian")
        return
    keep = sorted(items, key=lambda k: k.split("-", 1)[1])[-KEEP:]
    data = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "source": "Forex Factory (eksport tygodniowy)", "items": {k: items[k] for k in keep}}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    print(f"zapisano {len(keep)} pozycji")


if __name__ == "__main__":
    main()
