#!/usr/bin/env python3
"""Jedna dodatkowa warstwa z odcinków Benjamina Cowena: prognozy, ich szansa i to, po co nagrał odcinek.

Dwa kroki, bo darmowy Gemini ma dla dobrych modeli tylko 20 zapytań na dobę, a dla „lite” dużo więcej:
1. spisz(): model „lite” jeszcze raz słucha starszego odcinka i zapisuje go słowo w słowo. To umie dobrze.
   Nowe odcinki mają już transkrypcję z notatek (docs/cowen/odcinki), więc ten krok pomijają.
2. wyciagnij(): dobry model czyta kilka transkrypcji w jednym zapytaniu i wybiera prognozy. „Lite” tu nie wystarcza:
   w próbie 1.01.2027 wymyślał progi cenowe.
Cytat i próg sprawdza potem skrypt, a trafienia ceny (szanse.py). Model niczego nie ocenia.

  python scripts/cowen/prognozy.py                      # kilka zaległych i przeliczenie wyniku
  python scripts/cowen/prognozy.py --ile 12 --spisz 250 # więcej naraz
"""
import argparse, base64, json, os, re, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import analyze, szanse  # noqa: E402

BAZA = szanse.OUT / "prognozy"
TEKSTY = BAZA / "transkrypcje"
LISTA, STAN = BAZA / "lista.json", BAZA / "stan.json"
DZIENNIE = int(os.environ.get("PROGNOZY_DZIENNIE", "40"))
COWEN = "Benjamin Cowen"
PACZKA = 4  # odcinków w jednym zapytaniu

PROMPT = """Czytasz transkrypcje odcinków Benjamina Cowena. Interesuje nas TYLKO jedno: co przewiduje i jak bardzo jest tego pewny.
Każdy odcinek oceniaj osobno i tak, jakby był dzień jego publikacji. NIE używaj wiedzy o tym, co stało się później, także z innych odcinków niżej.
Obrazy to miniatury odcinków, w tej samej kolejności.

Zwróć WYŁĄCZNIE JSON {"odcinki": [ ... ]}, po jednym obiekcie na odcinek (opisy po polsku, prostymi słowami, cytaty dosłownie po angielsku):
{
 "id": "id odcinka",
 "mowi_cowen": true,
 "typ": "glowna_teza | aktualizacja | spekulacja | druga_strona | rozliczenie | edukacja",
 "typ_dlaczego": "1 krótkie zdanie: co w tytule, miniaturze lub słowach na to wskazuje",
 "pewnosc": 0,
 "nastroj": {"tygodnie": 0, "cykl": 0},
 "prognozy": [{
   "co": "krótko i konkretnie, np. BTC spadnie poniżej 40 tys. USD",
   "scenariusz": "klucz z listy SCENARIUSZE albo inne",
   "strona": "tak | nie",
   "stosunek": "wierzy | rozwaza | druga_strona | cytuje",
   "slowo": "pewne | bardzo_prawdopodobne | prawdopodobne | raczej_tak | mozliwe | malo_prawdopodobne | prawie_wykluczone",
   "p_podane": null,
   "cytat": "dosłowne 8-30 słów, z których to wynika", "czas": "mm:ss",
   "od": "RRRR-MM-DD", "do": "RRRR-MM-DD", "okno_z": "podal | wynika | domysl",
   "warunek": "",
   "sprawdz": {"a": "aktywo", "typ": "rodzaj", "prog": 0}
 }],
 "wzorce": [{"klucz": "klucz z listy WZORCE", "lata_tak": [2018], "lata_nie": [], "cytat": "..."}],
 "analogie": [{"rok": 2018, "waga": 0}],
 "zmieni_zdanie": ["co musiałoby się stać, żeby zmienił zdanie, tylko jeśli to mówi"],
 "rozliczenia": [{"co": "jego dawna prognoza, którą sam ocenia", "wynik": "trafione | czesciowo | chybione | czeka", "lekcja": "czego się nauczył, jeśli mówi", "cytat": "..."}]
}

ZASADY
- "mowi_cowen": false, gdy mówi głównie gość. Wtedy zostaw listy puste.
- "typ": spekulacja = sam zaznacza, że to luźne rozważanie; druga_strona = celowo pokazuje argumenty przeciw własnemu zdaniu, żeby nie zamknąć się w bańce; rozliczenie = ocenia dawne prognozy.
  Uwaga: „Dubious Speculation” to nazwa jego stałej serii. Sam tytuł nie znaczy, że treść jest mało prawdopodobna. Decydują słowa w filmie.
- "pewnosc" 0-100: jak pewnie mówi w całym odcinku. "nastroj" od -100 (bessa) do 100 (hossa) dla BTC, a gdy film nie mówi o BTC, daj null.
- "prognozy": 0-8 najważniejszych zdań o PRZYSZŁOŚCI. Nie wpisuj opisu przeszłości, rad ani rzeczy już spełnionych w dniu filmu. Lepiej mniej, a pewnie.
- "scenariusz": tylko gdy prognoza naprawdę odpowiada na to pytanie, razem z jego czasem („300 tys. dopiero po 2030” nie mówi nic o rekordzie w ciągu roku). W innym razie inne.
- "strona": czy prognoza odpowiada na pytanie scenariusza „tak”, czy „nie”. Przykład: „dołek już był” to btc_nizszy_dolek i „nie”.
- "stosunek": wierzy = to jego zdanie; rozwaza = możliwość bez przekonania; druga_strona = argument przeciw jego zdaniu; cytuje = zdanie innych.
- "slowo" to szansa, że zdanie z pola "co" się spełni, według jego słów. likely/probably/I think = prawdopodobne; very likely/almost always = bardzo_prawdopodobne;
  could/might/possible = mozliwe; more likely than not/leaning = raczej_tak; unlikely/I doubt = malo_prawdopodobne.
- "p_podane": liczba 0-100 tylko wtedy, gdy sam podał procent albo proporcję („two out of three” = 67). W innym razie null.
- "od"/"do": okno, w którym ma się to stać. podal = nazwał czas; wynika = wynika z tego, co mówi (np. cykl midterm); domysl = nie wiadomo, wpisz 90 dni.
- "warunek": wypełnij tylko, gdy prognoza zależy od czegoś („if…”), i wtedy napisz od czego.
- "sprawdz": jak sprawdzić prognozę liczbą. Rodzaje: dotknie_nizej, dotknie_wyzej (choć raz w oknie), nie_zejdzie_nizej, nie_wyjdzie_wyzej (ani razu w oknie),
  koniec_nizej, koniec_wyzej (ostatniego dnia okna). Próg bierz z jego słów, a „nowy dołek/szczyt” ze stanu rynku.
  Gdy podaje sam kierunek („pójdzie wyżej”, „będzie słabszy od złota”), użyj koniec_wyzej albo koniec_nizej z poziomem z dnia filmu. NIGDY nie wymyślaj progu, którego nie powiedział. Gdy się nie da, wpisz null.
  "sprawdz" musi znaczyć dokładnie to samo co "co". Nie wpisuj progu, który w dniu filmu jest już spełniony.
- "wzorce": tylko gdy wymienia konkretne lata, w których coś się powtórzyło lub nie.
- "analogie": do których lat porównuje obecny rok, waga 0-100.

SCENARIUSZE
{scenariusze}

WZORCE
{wzorce}

AKTYWA do "sprawdz"
{aktywa}

{odcinki}
"""


def prompt(paczka, R):
    spis = lambda m: "\n".join(f"- {k}: {n}" for k, n in m.items())
    odc = "\n\n".join(f"=== ODCINEK {v['id']} ===\nTytuł: {v['title']}\nData publikacji: {v['published']}\nSTAN RYNKU W TYM DNIU (zamieniaj nim słowa typu „nowy dołek” na liczby):\n"
                       f"{szanse.poziomy(R, szanse.data(v['published']))}\nTRANSKRYPCJA:\n{tekst[:60000]}" for v, tekst in paczka)
    return (PROMPT.replace("{scenariusze}", spis(szanse.SCENARIUSZE)).replace("{wzorce}", spis(szanse.WZORCE))
            .replace("{aktywa}", "\n".join(f"- {k}: {x[0]} ({x[1] or 'iloraz'})" for k, x in szanse.AKTYWA.items())).replace("{odcinki}", odc))


def slowa(t):
    return re.findall(r"[a-z0-9']+", re.sub(r"\[\d+:\d+(:\d+)?\]", " ", t.lower().replace("’", "'")))


def w_transkrypcji(cytat, tekst):
    """Czy cytat naprawdę padł: co najmniej połowa trójek słów z cytatu jest w transkrypcji. None = brak transkrypcji."""
    if len(tekst) < 1000:
        return None
    q, t = slowa(cytat), slowa(tekst)
    trojki = lambda x: {tuple(x[i:i + 3]) for i in range(len(x) - 2)}
    a = trojki(q)
    return bool(a) and len(a & trojki(t)) / len(a) >= 0.5


def liczby(tekst):
    """Wszystkie liczby z tekstu: „40k”, „40,000”, „40 thousand”, „106.5”. Zakres „30 to 40k” daje też 30 000."""
    out = set()
    for a, b in re.findall(r"(\d[\d,]*(?:\.\d+)?)\s*(k\b|thousand|grand|m\b|million|trillion)?", tekst.lower()):
        x = float(a.replace(",", ""))
        out |= {x, x * 1000} if not b else {x * (1e6 if b[0] == "m" else 1000)}
    return out


def prog_z_odcinka(prog, teraz, koniec, tekst, stan):
    """Próg musi paść w odcinku, być znanym poziomem ze stanu rynku albo (sam kierunek) ceną z dnia filmu. Inaczej model go wymyślił."""
    blisko = lambda x, tol: abs(x - prog) <= tol * max(abs(prog), 1e-9)
    return (koniec and blisko(teraz, 0.02)) or any(blisko(x, 0.011) for x in liczby(tekst) | liczby(stan))


def liczba(x, lo, hi):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if lo <= v <= hi else None


def lata(x, teraz):
    return sorted({int(r) for r in x or [] if liczba(r, 1900, teraz) is not None})


def oczysc(d, v, tekst="", R=None):
    """Przepuszcza tylko to, co da się zrozumieć i policzyć. Reszta wypada, zamiast psuć statystykę."""
    pub, t = szanse.data(v["published"]), lambda x, n=300: str(x or "").strip()[:n]
    n = d.get("nastroj") if isinstance(d.get("nastroj"), dict) else {}
    out = {"_video": {k: v[k] for k in ("id", "title", "published")}, "_model": d.get("_model"), "mowi_cowen": d.get("mowi_cowen") is not False,
           "typ": d.get("typ") if d.get("typ") in szanse.TYPY else "aktualizacja", "typ_dlaczego": t(d.get("typ_dlaczego")), "pewnosc": liczba(d.get("pewnosc"), 0, 100),
           "nastroj": {k: liczba(n.get(k), -100, 100) for k in ("tygodnie", "cykl")}, "prognozy": [], "wzorce": [], "analogie": [], "zmieni_zdanie": [], "rozliczenia": []}
    if not out["mowi_cowen"]:
        return out
    lst = lambda k: [x for x in d.get(k) or [] if isinstance(x, dict)]
    for p in lst("prognozy")[:8]:
        od, do = szanse.data(p.get("od")), szanse.data(p.get("do"))
        if p.get("slowo") not in szanse.SLOWA or p.get("stosunek") not in szanse.STOSUNEK or not t(p.get("co")) or not t(p.get("cytat")):
            continue
        okno = p.get("okno_z") if p.get("okno_z") in ("podal", "wynika") and do else "domysl"
        od = max(od or pub, pub)
        do = do or pub + szanse.D(days=90)
        if do <= od or do > pub + szanse.D(days=1100):
            continue
        c = p.get("sprawdz") if isinstance(p.get("sprawdz"), dict) else {}
        prog, s = liczba(c.get("prog"), 0, 1e7), (R or {}).get(c.get("a"))
        teraz = s.na(pub - szanse.D(days=1)) if s else None
        if c.get("a") not in szanse.AKTYWA or c.get("typ") not in szanse.SPRAWDZ or prog is None or not teraz:
            c = None
        else:
            gora, koniec, neg = szanse.strona(c["typ"])
            juz = prog <= teraz if gora else prog >= teraz  # próg już przekroczony: nie ma czego przewidywać
            stan = szanse.poziomy(R, pub) if tekst else ""
            if tekst and not prog_z_odcinka(prog, teraz, koniec, tekst, stan):
                c = None
            elif (not koniec and juz) or (szanse.AKTYWA[c["a"]][2] and not 0.15 < prog / teraz < 8):
                c = None
        out["prognozy"].append({
            "co": t(p["co"], 200), "scenariusz": p.get("scenariusz") if p.get("scenariusz") in szanse.SCENARIUSZE else "inne", "strona": "nie" if p.get("strona") == "nie" else "tak",
            "stosunek": p["stosunek"], "slowo": p["slowo"], "p_podane": liczba(p.get("p_podane"), 1, 99), "cytat": t(p["cytat"]), "cytat_ok": w_transkrypcji(p["cytat"], tekst), "czas": t(p.get("czas"), 8),
            "od": od.isoformat(), "do": do.isoformat(), "okno_z": okno, "warunek": t(p.get("warunek")), "sprawdz": c and {"a": c["a"], "typ": c["typ"], "prog": prog}})
    for w in lst("wzorce"):
        a, b = lata(w.get("lata_tak"), pub.year - 1), lata(w.get("lata_nie"), pub.year - 1)  # bieżący rok jeszcze trwa
        if w.get("klucz") in szanse.WZORCE and a + b:
            out["wzorce"].append({"klucz": w["klucz"], "lata_tak": a, "lata_nie": [r for r in b if r not in a], "cytat": t(w.get("cytat"))})
    for x in lst("analogie")[:6]:
        r, w = liczba(x.get("rok"), 1900, pub.year - 1), liczba(x.get("waga"), 1, 100)
        if r and w:
            out["analogie"].append({"rok": int(r), "waga": w})
    out["zmieni_zdanie"] = [t(x, 200) for x in d.get("zmieni_zdanie") or [] if isinstance(x, str) and x.strip()][:3]
    for x in lst("rozliczenia")[:8]:
        if x.get("wynik") in ("trafione", "czesciowo", "chybione", "czeka") and t(x.get("co")):
            out["rozliczenia"].append({"co": t(x["co"], 200), "wynik": x["wynik"], "lekcja": t(x.get("lekcja"), 250), "cytat": t(x.get("cytat"))})
    return out


def wczytaj(f, brak):
    try:
        return json.loads(f.read_text())
    except (OSError, ValueError):
        return brak


def kolejka():
    """(gotowe do czytania [(film, transkrypcja, nowy)], do spisania [film]). Najpierw odcinki z notatką, potem starsze od najnowszego."""
    mam = {f.stem for f in szanse.WARSTWA.glob("*.json")}
    gotowe, widziane = [], set(mam)
    for f in sorted(analyze.EP_DIR.glob("*.json"), reverse=True):
        d = wczytaj(f, {})
        v = d.get("_video") or {}
        if v.get("ch", COWEN) == COWEN and v.get("id") and v["id"] not in widziane and not gosc(v["title"]) and len(d.get("transkrypcja") or "") > 1000:
            gotowe.append((v, d["transkrypcja"], True)); widziane.add(v["id"])
    spisac = []
    for v in sorted(wczytaj(LISTA, []), key=lambda v: v["published"], reverse=True):
        if v["id"] in widziane:
            continue
        f = TEKSTY / f"{v['id']}.txt"
        if f.exists():
            gotowe.append((v, f.read_text(), False))
        else:
            spisac.append(v)
    return gotowe, spisac


def gosc(tytul):
    """Wystąpienia gości z jego konferencji: to nie są prognozy Cowena."""
    return "ITC Conference" in tytul and not tytul.startswith("Benjamin Cowen:")


def miniatura(vid):
    try:
        return {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(analyze.http(f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg", timeout=20)).decode()}}
    except Exception as e:
        print("  miniatura:", e, file=sys.stderr)
        return None


def spisz(v, key, models):
    """Starszy odcinek słowo w słowo. Odrzuca transkrypcję, w której model się zapętlił."""
    t = analyze.gemini(f"https://www.youtube.com/watch?v={v['id']}", key, models, analyze.TRANSCRIPT_PROMPT, as_json=False, niska=True)["text"]
    w = slowa(t)
    piatki = [tuple(w[i:i + 5]) for i in range(len(w) - 4)]
    if len(set(piatki)) < 0.6 * len(piatki):
        raise RuntimeError("zapętlona transkrypcja")
    TEKSTY.mkdir(parents=True, exist_ok=True)
    (TEKSTY / f"{v['id']}.txt").write_text(t + "\n")


def wyciagnij(paczka, R, key, models):
    """Prognozy z kilku odcinków jednym zapytaniem. Zwraca id odcinków, których model nie oddał."""
    d = analyze.gemini(None, key, models, prompt(paczka, R), dodatki=[m for v, _ in paczka if (m := miniatura(v["id"]))])
    odp = {x.get("id"): x for x in d.get("odcinki") or [] if isinstance(x, dict)}
    szanse.WARSTWA.mkdir(parents=True, exist_ok=True)
    brak = []
    for v, tekst in paczka:
        if v["id"] not in odp:
            brak.append(v["id"])
            continue
        out = oczysc({**odp[v["id"]], "_model": d["_model"]}, v, tekst, R)
        (szanse.WARSTWA / f"{v['id']}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
        print("OK", v["published"], v["id"], v["title"], f"· {out['typ']} · prognoz {len(out['prognozy'])}, mierzalnych {sum(bool(p['sprawdz']) for p in out['prognozy'])} · {d['_model']}", flush=True)
    return brak


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ile", type=int, default=8, help="z ilu odcinków wyciągnąć prognozy")
    ap.add_argument("--spisz", type=int, default=15, help="ile starszych odcinków spisać")
    a = ap.parse_args()
    st = {"bledy": {}, "dzis": [], **wczytaj(STAN, {})}
    st["dzis"] = [t for t in st["dzis"] if time.time() - t < 86400]
    zle = lambda vid: st["bledy"].get(vid, 0) >= 3
    BAZA.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("GEMINI_API_KEY")
    gotowe, spisac = kolejka()
    spisac = [v for v in spisac if not zle(v["id"])][:a.spisz]
    dzis = szanse.dt.datetime.now(szanse.dt.timezone.utc).date()
    stary = wczytaj(szanse.OUT / "prognozy.json", {}).get("dzien") == dzis.isoformat()
    if stary and not gotowe and not spisac:
        return  # nic nowego, a wynik z dziś już jest
    models = analyze.pick_models(key) if key else []
    dobre, lite = [m for m in models if "lite" not in m and "pro" not in m], [m for m in models if "lite" in m]
    R = szanse.rynek(dzis)
    if "btc" not in R or "sp500" not in R:
        sys.exit("Brak cen BTC albo S&P 500: zostaje poprzedni wynik")

    # Najpierw czytanie: limit dobrych modeli jest mały i nowe odcinki mają pierwszeństwo.
    gotowe = [x for x in gotowe if not zle(x[0]["id"])][:max(0, min(a.ile, DZIENNIE - len(st["dzis"])))]
    zrobione = 0
    for nowy in (True, False):
        xs = [(v, t) for v, t, n in gotowe if n == nowy]
        for i in range(0, len(xs), PACZKA):
            p = xs[i:i + PACZKA]
            try:  # starsze zaczynają od drugiego modelu, żeby limit najlepszego został dla nowych odcinków
                brak = wyciagnij(p, R, key, dobre if nowy else dobre[1:] + dobre[:1])
                zrobione += len(p) - len(brak)
                st["dzis"] += [time.time()] * len(p)
            except Exception as e:
                print("BŁĄD czytania", str(e)[:300], file=sys.stderr)
                if "HTTP" in str(e) or "brak odpowiedzi" in str(e):
                    break  # limit albo przeciążenie: następny przebieg
                brak = [v["id"] for v, _ in p]
            for vid in brak:
                st["bledy"][vid] = st["bledy"].get(vid, 0) + 1
    for v in spisac if lite else []:
        try:
            spisz(v, key, lite)
            print("SPISANE", v["published"], v["id"], v["title"], flush=True)
        except Exception as e:
            print("BŁĄD spisywania", v["id"], str(e)[:300], file=sys.stderr)
            if "HTTP 429" in str(e) or "HTTP 503" in str(e):
                break
            st["bledy"][v["id"]] = st["bledy"].get(v["id"], 0) + 1
    STAN.write_text(json.dumps(st, ensure_ascii=False, indent=1))
    if zrobione or not stary:
        szanse.zbuduj(dzis, R)


if __name__ == "__main__":
    main()
