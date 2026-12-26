"""Liczby z życia dla czterech osób: pan i pani Smith (USA), pan i pani Kowalscy (Polska). Wszystko z FRED, bez klucza.

Skrypt liczy i ocenia, czy komuś jest lżej, czy ciężej niż rok temu. Model potem tylko to opisuje (opis.py).
Porównujemy zawsze z tym samym okresem rok wcześniej, a ceny z wypłatami, więc działa to w każdym cyklu.
Seria, która przestała się odświeżać, wypada razem ze swoim zdaniem.
"""
import datetime as dt, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RYNEK = ROOT / "docs" / "artykuly" / "stan-rynku.json"
MIES = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"]

# seria: po ilu dniach od daty odczytu uznajemy ją za martwą (dane miesięczne mają datę pierwszego dnia miesiąca)
SERIE = {
    **dict.fromkeys(["CPIAUCSL", "CUSR0000SAF11", "CUSR0000SEFV", "APU0000709112", "APU0000708111", "APU0000717311", "APU0000703112", "CUSR0000SEHA", "APU000072610",
                     "CES0500000003", "UNRATE", "RSAFS", "PPIFIS", "JTSJOL", "JTSQUR", "CPIMEDSL", "CUSR0000SAM2", "BABATOTALSAUS", "PSAVERT", "UMCSENT",
                     "CP0000PLM086NEST", "CP0110PLM086NEST", "CP0114PLM086NEST", "CP0111PLM086NEST", "CP0112PLM086NEST", "CP0117PLM086NEST", "CP0410PLM086NEST", "CP0600PLM086NEST", "CP0610PLM086NEST",
                     "CP0451PLM086NEST", "CP0722PLM086NEST", "CP1111PLM086NEST", "IR3TIB01PLM156N", "CCUSMA02PLM618N", "BSCICP02PLM460S", "BSOBLV02PLM460S"], 130),
    **dict.fromkeys(["LRHUTTTTPLM156S", "XTEXVA01PLM664S"], 190),
    **dict.fromkeys(["LCEAMN01PLM659S", "TERMCBCCALLNS", "TERMCBAUTO48NS", "DRTSCIS", "CLVMNACSCAB1GQPL", "LES1252881500Q", "TDSP", "DRCCLACBS", "DRBLACBS"], 260),
    **dict.fromkeys(["GASREGW", "MORTGAGE30US", "DPRIME", "DGS3MO", "ICSA"], 40),
}


def pobierz(sid, od):
    # curl: FRED urywa połączenia bibliotece urllib
    r = subprocess.run(["curl", "-sf", "--http1.1", "-m", "40", "--retry", "2", f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={od}"], capture_output=True, text=True)
    out = []
    for w in r.stdout.splitlines()[1:]:
        d, _, v = w.partition(",")
        try:
            out.append((dt.date.fromisoformat(d), float(v)))
        except ValueError:
            pass
    return out


def wszystkie(dzis):
    od = dzis - dt.timedelta(days=900)
    with ThreadPoolExecutor(5) as p:
        return dict(zip(SERIE, p.map(lambda s: pobierz(s, od), SERIE)))


def l(x, m=1):
    """Liczba po polsku: 1 234,5. Końcowe „,0” znika."""
    s = f"{abs(x):,.{m}f}".replace(",", " ").replace(".", ",")
    return s[:-2] if s.endswith(",0") else s


def mies(d):
    return f"{MIES[d.month - 1]} {d.year}"


class Dane:
    """Odczyty: teraz i rok temu. Brak danych = None, a zdanie z None nie powstaje."""

    def __init__(self, serie, dzis):
        self.s, self.dzis = serie, dzis

    def para(self, sid):
        s = self.s.get(sid) or []
        if not s or (self.dzis - s[-1][0]).days > SERIE[sid]:
            return None
        d, v = s[-1]
        cel = d - dt.timedelta(days=365)
        rok = min(s, key=lambda x: abs((x[0] - cel).days))
        return (d, v, rok[1]) if abs((rok[0] - cel).days) <= 20 else None

    def rr(self, sid):
        p = self.para(sid)
        return None if not p else (p[1] / p[2] - 1) * 100


def srednia4(D, sid):
    """Średnia z 4 ostatnich odczytów i z 4 odczytów sprzed roku (dane tygodniowe skaczą)."""
    s = D.s.get(sid) or []
    if not D.para(sid) or len(s) < 57:
        return None
    return s[-1][0], sum(v for _, v in s[-4:]) / 4, sum(v for _, v in s[-56:-52]) / 4


def rata(kwota, proc, lat):
    r, n = proc / 1200, lat * 12
    return kwota * r / (1 - (1 + r) ** -n) if r else kwota / n


def zmiana(x, prog=0.5):
    """„drożej o 4,5% niż rok wcześniej” / „taniej o…” / „prawie tyle samo co rok wcześniej”."""
    return f"drożej o {l(x)}% niż rok wcześniej" if x >= prog else f"taniej o {l(x)}% niż rok wcześniej" if x <= -prog else "prawie tyle samo co rok wcześniej"


def wiecej(x, prog=0.5):
    return f"więcej o {l(x)}% niż rok wcześniej" if x >= prog else f"mniej o {l(x)}% niż rok wcześniej" if x <= -prog else "prawie tyle samo co rok wcześniej"


def jak(x, prog):
    """x > 0 = gorzej dla tej osoby."""
    return "ciezej" if x >= prog else "lzej" if x <= -prog else "podobnie"


class Osoba:
    def __init__(self, id, kraj, imie, kto):
        self.d = {"id": id, "kraj": kraj, "imie": imie, "kto": kto, "tematy": []}

    def temat(self, id, tytul, ocena, *fakty):
        """`ocena` to wynik jak() albo None, gdy brakuje do niej danych: wtedy nie ma tematu."""
        fakty = [f for f in fakty if f]
        if ocena and fakty:
            self.d["tematy"].append({"id": id, "t": tytul, "jak": ocena, "fakty": fakty})


def f(p, wzor):
    """Zdanie z odczytu (data, teraz, rok temu); None, gdy odczytu nie ma."""
    return wzor(*p) if p else None


def cena(D, sid, co, jedn, m=2):
    return f(D.para(sid), lambda d, v, r: f"{co}: {l(v, m)} {jedn}, rok wcześniej {l(r, m)} ({mies(d)})")


def koszyk(D, sid, co):
    return f(D.para(sid), lambda d, v, r: f"{co}: {zmiana((v / r - 1) * 100)} ({mies(d)})")


def procent(D, sid, co, m=1):
    return f(D.para(sid), lambda d, v, r: f"{co}: {l(v, m)}%, rok wcześniej {l(r, m)}% ({mies(d)})")


def roznica(a, b):
    return None if a is None or b is None else a - b


def smith(D):
    o = Osoba("smith", "USA", "Pan Smith", "przeciętny Amerykanin: pracuje na etacie, robi zakupy, spłaca kredyt")
    plca, inf, jedz = D.rr("CES0500000003"), D.rr("CPIAUCSL"), D.rr("CUSR0000SAF11")
    x = roznica(jedz, plca)
    o.temat("zakupy", "Zakupy w sklepie", x is not None and jak(x, .5), koszyk(D, "CUSR0000SAF11", "Jedzenie do domu"), cena(D, "APU0000709112", "Mleko", "dolara za galon (3,8 litra)"),
            cena(D, "APU0000708111", "Jajka", "dolara za tuzin"), cena(D, "APU0000717311", "Kawa", "dolara za funt (pół kilo)"), cena(D, "APU0000703112", "Mielona wołowina", "dolara za funt (pół kilo)"), koszyk(D, "CUSR0000SEFV", "Jedzenie na mieście"))
    x, b = roznica(inf, plca), D.para("UNRATE")
    o.temat("praca", "Praca i wypłata", x is not None and b and ("ciezej" if b[1] - b[2] >= .5 else jak(x, .3)),
            f(D.para("CES0500000003"), lambda d, v, r: f"Średnia płaca: {l(v, 2)} dolara za godzinę, {wiecej((v / r - 1) * 100)} ({mies(d)})"),
            koszyk(D, "CPIAUCSL", "Wszystkie ceny razem"), procent(D, "UNRATE", "Bezrobocie"),
            f(D.para("LES1252881500Q"), lambda d, v, r: f"Środkowy pracownik na pełnym etacie (połowa zarabia mniej, połowa więcej): {l(v, 0)} dolarów tygodniowo przed podatkiem, {wiecej((v / r - 1) * 100)} ({(d.month + 2) // 3}. kwartał {d.year})"))
    z = srednia4(D, "ICSA")
    o.temat("pewnosc", "Pewność pracy", z and jak((z[1] / z[2] - 1) * 100, 10), z and f"Osoby, które co tydzień pierwszy raz proszą o zasiłek po zwolnieniu: {l(z[1] / 1000, 0)} tys., rok wcześniej {l(z[2] / 1000, 0)} tys.; ta liczba zwykle rośnie wcześniej niż bezrobocie",
            f(D.para("JTSQUR"), lambda d, v, r: f"Ze 100 pracowników w miesiącu sami odchodzą z pracy średnio {l(v)}, rok wcześniej {l(r)}; im więcej, tym pewniej czują się ludzie ({mies(d)})"))
    m = D.para("MORTGAGE30US")
    x = m and (rata(300_000, m[1], 30) / rata(300_000, m[2], 30) - 1) * 100
    o.temat("dom", "Dom i czynsz", m and jak(x, 2), procent(D, "MORTGAGE30US", "Oprocentowanie nowego kredytu na dom na 30 lat"),
            m and f"Rata nowego kredytu na 300 000 dolarów: {l(round(rata(300_000, m[1], 30), -1), 0)} dolarów miesięcznie, rok wcześniej {l(round(rata(300_000, m[2], 30), -1), 0)}", koszyk(D, "CUSR0000SEHA", "Czynsz najmu"))
    k = D.para("TERMCBCCALLNS")
    o.temat("kredyt", "Karta i kredyt na auto", k and jak(k[1] - k[2], .5), procent(D, "TERMCBCCALLNS", "Oprocentowanie karty kredytowej"), procent(D, "TERMCBAUTO48NS", "Kredyt na nowe auto"))
    t, c = D.para("TDSP"), D.para("DRCCLACBS")
    o.temat("dlugi", "Raty i długi", t and c and jak((t[1] - t[2]) + (c[1] - c[2]), .3), t and f"Ze 100 dolarów dochodu po podatku na raty idzie średnio {l(t[1])}, rok wcześniej {l(t[2])}",
            c and f"Długi na kartach spłacane z opóźnieniem: {l(c[1])}%, rok wcześniej {l(c[2])}%")
    x = roznica(D.rr("CPIMEDSL"), plca)
    o.temat("zdrowie", "Lekarz i leki", x is not None and jak(x, .5), koszyk(D, "CPIMEDSL", "Leczenie razem"), koszyk(D, "CUSR0000SAM2", "Wizyty i szpital"))
    b = D.para("DGS3MO")
    o.temat("oszczednosci", "Oszczędności", b and inf is not None and jak(inf - b[1], .3), procent(D, "DGS3MO", "Bezpieczne oszczędzanie (3-miesięczne bony skarbowe) daje rocznie"), koszyk(D, "CPIAUCSL", "Wszystkie ceny razem"),
            f(D.para("PSAVERT"), lambda d, v, r: f"Z każdych 100 dolarów dochodu odkłada się średnio {l(v)}, rok wcześniej {l(r)} ({mies(d)})"))
    g = D.rr("GASREGW")
    o.temat("rachunki", "Paliwo i prąd", g is not None and jak(g, 5), cena(D, "GASREGW", "Benzyna", "dolara za galon (3,8 litra)"), cena(D, "APU000072610", "Prąd", "dolara za kilowatogodzinę", 3))
    return o.d


def pani_smith(D):
    o = Osoba("smithowa", "USA", "Pani Smith", "prowadzi małą firmę: płaci ludziom, bierze kredyt firmowy, szuka klientów")
    s, inf = D.rr("RSAFS"), D.rr("CPIAUCSL")
    x = roznica(inf, s)
    o.temat("klienci", "Klienci", x is not None and jak(x, .5), f(D.para("RSAFS"), lambda d, v, r: f"Zakupy w sklepach w całym kraju: {wiecej((v / r - 1) * 100)} ({mies(d)})"),
            koszyk(D, "CPIAUCSL", "Ceny w tym czasie"), f(D.para("UMCSENT"), lambda d, v, r: f"Nastroje klientów: {l(v)} punktu, rok wcześniej {l(r)}; im wyżej, tym chętniej kupują ({mies(d)})"))
    k = D.para("DPRIME")
    o.temat("kredyt", "Kredyt dla firmy", k and jak(k[1] - k[2], .25), procent(D, "DPRIME", "Podstawowe oprocentowanie kredytów w bankach (prime)", 2),
            k and f"Odsetki od przykładowego kredytu obrotowego na 100 000 dolarów: {l(k[1] * 1000, 0)} dolarów rocznie, rok wcześniej {l(k[2] * 1000, 0)}",
            f(D.para("DRTSCIS"), lambda d, v, r: f"Banki {'częściej zaostrzają, niż łagodzą' if v > 0 else 'częściej łagodzą, niż zaostrzają'} warunki dla małych firm: przewaga {l(v)} pkt proc., rok wcześniej {l(r)}"),
            f(D.para("DRBLACBS"), lambda d, v, r: f"Kredyty firm spłacane z opóźnieniem: {l(v)}%, rok wcześniej {l(r)}%"))
    w, e = D.rr("CES0500000003"), D.para("JTSJOL")
    o.temat("ludzie", "Pracownicy", w is not None and s is not None and jak(w - s, .5), f(D.para("CES0500000003"), lambda d, v, r: f"Płace, które musi płacić: {wiecej((v / r - 1) * 100)} ({mies(d)})"),
            f(e, lambda d, v, r: f"Wolne miejsca pracy w kraju: {l(v / 1000)} mln, rok wcześniej {l(r / 1000)} mln; im więcej, tym trudniej znaleźć ludzi ({mies(d)})"))
    p, pr = D.rr("PPIFIS"), D.para("APU000072610")
    o.temat("koszty", "Koszty towaru i energii", p is not None and inf is not None and jak(p - inf, .5), koszyk(D, "PPIFIS", "Ceny, po których sprzedają producenci"), cena(D, "APU000072610", "Prąd", "dolara za kilowatogodzinę", 3), cena(D, "GASREGW", "Benzyna", "dolara za galon (3,8 litra)"))
    b = D.rr("BABATOTALSAUS")
    o.temat("konkurencja", "Nowe firmy", b is not None and "podobnie", f(D.para("BABATOTALSAUS"), lambda d, v, r: f"Nowe firmy zgłaszane w miesiącu: {l(v / 1000, 0)} tys., {wiecej((v / r - 1) * 100)} ({mies(d)})"))
    return o.d


def kowalski(D):
    o = Osoba("kowalski", "Polska", "Pan Kowalski", "przeciętny Polak: pracuje na etacie, robi zakupy, spłaca mieszkanie")
    pl, inf, jedz = D.para("LCEAMN01PLM659S"), D.rr("CP0000PLM086NEST"), D.rr("CP0110PLM086NEST")
    x = roznica(jedz, pl and pl[1])
    o.temat("zakupy", "Zakupy w sklepie", x is not None and jak(x, .5), f(D.para("CP0110PLM086NEST"), lambda d, v, r: f"Koszyk jedzenia, który rok wcześniej kosztował 100 zł, kosztuje {l(v / r * 100, 2)} zł ({mies(d)})"),
            koszyk(D, "CP0114PLM086NEST", "Mleko, sery i jajka"), koszyk(D, "CP0111PLM086NEST", "Pieczywo, mąka i makaron"), koszyk(D, "CP0112PLM086NEST", "Mięso"), koszyk(D, "CP0117PLM086NEST", "Warzywa"), koszyk(D, "CP1111PLM086NEST", "Jedzenie na mieście"))
    x, b = roznica(inf, pl and pl[1]), D.para("LRHUTTTTPLM156S")
    o.temat("praca", "Praca i wypłata", x is not None and b and ("ciezej" if b[1] - b[2] >= .5 else jak(x, .3)), pl and f"Płace w przemyśle: {wiecej(pl[1])} ({mies(pl[0])})",
            koszyk(D, "CP0000PLM086NEST", "Wszystkie ceny razem"), procent(D, "LRHUTTTTPLM156S", "Bezrobocie (liczone jak w całej Unii)"))
    k = D.para("IR3TIB01PLM156N")
    r1, r0 = (rata(400_000, k[1] + 2, 25), rata(400_000, k[2] + 2, 25)) if k else (0, 0)
    o.temat("kredyt", "Kredyt na mieszkanie", k and jak((r1 / r0 - 1) * 100, 2), procent(D, "IR3TIB01PLM156N", "Stopa, od której zależą raty (3 miesiące, między bankami)"),
            k and f"Rata przykładowego kredytu na 400 000 zł na 25 lat, z marżą 2%: {l(round(r1, -1), 0)} zł miesięcznie, rok wcześniej {l(round(r0, -1), 0)} zł", koszyk(D, "CP0410PLM086NEST", "Czynsz najmu"))
    e, pal = D.rr("CP0451PLM086NEST"), D.rr("CP0722PLM086NEST")
    o.temat("rachunki", "Prąd i paliwo", e is not None and pal is not None and jak((e + pal) / 2, 4), koszyk(D, "CP0451PLM086NEST", "Prąd w domu"), koszyk(D, "CP0722PLM086NEST", "Paliwo do auta"))
    o.temat("oszczednosci", "Oszczędności", k and inf is not None and jak(inf - k[1], .3), procent(D, "IR3TIB01PLM156N", "Stopa, od której zależą lokaty (3 miesiące, między bankami)"), koszyk(D, "CP0000PLM086NEST", "Wszystkie ceny razem"))
    x = roznica(D.rr("CP0600PLM086NEST"), pl and pl[1])
    o.temat("zdrowie", "Lekarz i leki", x is not None and jak(x, .5), koszyk(D, "CP0600PLM086NEST", "To, co płaci się za zdrowie z własnej kieszeni"), koszyk(D, "CP0610PLM086NEST", "Leki i wyroby medyczne"))
    u = D.rr("CCUSMA02PLM618N")
    o.temat("waluta", "Dolar i zakupy z zagranicy", u is not None and jak(u, 3), cena(D, "CCUSMA02PLM618N", "Dolar", "zł"))
    return o.d


def kowalska(D):
    o = Osoba("kowalska", "Polska", "Pani Kowalska", "prowadzi małą firmę: płaci ludziom, bierze kredyt firmowy, szuka klientów")
    z = D.para("BSOBLV02PLM460S")
    n = D.para("BSCICP02PLM460S")
    o.temat("klienci", "Zamówienia i klienci", n and jak(n[2] - n[1], 2), f(n, lambda d, v, r: f"Nastroje firm produkcyjnych: {'minus ' if v < 0 else ''}{l(v)} punktu, rok wcześniej {'minus ' if r < 0 else ''}{l(r)}; poniżej zera narzeka więcej firm, niż chwali ({mies(d)})"),
            f(z, lambda d, v, r: f"Ocena zamówień: {'minus ' if v < 0 else ''}{l(v)} punktu, rok wcześniej {'minus ' if r < 0 else ''}{l(r)} ({mies(d)})"),
            f(D.para("CLVMNACSCAB1GQPL"), lambda d, v, r: f"Cała polska gospodarka: {wiecej((v / r - 1) * 100)} ({(d.month + 2) // 3}. kwartał {d.year})"))
    k = D.para("IR3TIB01PLM156N")
    o.temat("kredyt", "Kredyt dla firmy", k and jak(k[1] - k[2], .25), procent(D, "IR3TIB01PLM156N", "Stopa, od której zależą kredyty firm (3 miesiące, między bankami)"),
            k and f"Odsetki od przykładowego kredytu obrotowego na 100 000 zł, z marżą 2%: {l((k[1] + 2) * 1000, 0)} zł rocznie, rok wcześniej {l((k[2] + 2) * 1000, 0)} zł")
    pl, inf = D.para("LCEAMN01PLM659S"), D.rr("CP0000PLM086NEST")
    x = roznica(pl and pl[1], inf)
    o.temat("ludzie", "Pracownicy", x is not None and jak(x, 1), pl and f"Płace, które musi płacić: {wiecej(pl[1])} ({mies(pl[0])}, przemysł)", koszyk(D, "CP0000PLM086NEST", "Wszystkie ceny razem"), procent(D, "LRHUTTTTPLM156S", "Bezrobocie; im niższe, tym trudniej o ludzi"))
    p = D.rr("CP0722PLM086NEST")
    o.temat("koszty", "Paliwo i dojazdy", p is not None and jak(p, 4), koszyk(D, "CP0722PLM086NEST", "Paliwo"))
    e, u = D.rr("XTEXVA01PLM664S"), D.para("CCUSMA02PLM618N")
    o.temat("eksport", "Sprzedaż za granicę", e is not None and jak(-e, 2), f(D.para("XTEXVA01PLM664S"), lambda d, v, r: f"Polski eksport: {wiecej((v / r - 1) * 100)} ({mies(d)})"), cena(D, "CCUSMA02PLM618N", "Dolar", "zł"))
    return o.d


def bitcoin(plik=RYNEK, dzis=None):
    """Stan rynku zapisany przez automat artykułów, prostym językiem."""
    try:
        s = json.loads(Path(plik).read_text())
        if (dzis - dt.date.fromisoformat(s["czas"][:10])).days > 3:
            return []
    except (OSError, ValueError, KeyError):
        return []
    g = s.get
    out = [g("btc_usd") and f"Bitcoin kosztuje {l(g('btc_usd'), 0)} dolarów" + (f", to {l(g('spadek_od_szczytu_proc'), 0)}% poniżej szczytu" if (g("spadek_od_szczytu_proc") or 0) < -1 else ""),
           g("zmiana_4tyg_proc") is not None and f"Przez 4 tygodnie cena {'spadła' if g('zmiana_4tyg_proc') < 0 else 'wzrosła'} o {l(g('zmiana_4tyg_proc'))}%",
           g("cena_do_cena_realizowana_proc") is not None and f"Cena jest {l(g('cena_do_cena_realizowana_proc'))}% {'poniżej' if g('cena_do_cena_realizowana_proc') < 0 else 'powyżej'} średniej ceny, po której kupili wszyscy posiadacze",
           g("fear_greed") and f"Wskaźnik strachu i chciwości: {str(g('fear_greed')).split()[0]} na 100; blisko zera ludzie się boją, blisko stu są zachłanni",
           g("etf_przeplyw_20_sesji_btc") is not None and f"Fundusze giełdowe (ETF) w ostatnich 20 dniach giełdowych {'kupiły' if g('etf_przeplyw_20_sesji_btc') > 0 else 'oddały'} {l(round(g('etf_przeplyw_20_sesji_btc'), -2), 0)} bitcoinów",
           g("ryzyko_plynnosci_0_1") is not None and f"Pieniądz na świecie: {'ciasno, trudniej o niego' if g('ryzyko_plynnosci_0_1') >= .6 else 'luźno, łatwo o niego' if g('ryzyko_plynnosci_0_1') <= .4 else 'ani ciasno, ani luźno'} (wskaźnik {l(g('ryzyko_plynnosci_0_1'), 2)} w skali od 0 do 1)"]
    return [x for x in out if x]


def zbierz(serie, dzis, rynek=RYNEK):
    D = Dane(serie, dzis)
    return {"osoby": [o for o in (smith(D), pani_smith(D), kowalski(D), kowalska(D)) if o["tematy"]], "bitcoin": {"fakty": bitcoin(rynek, dzis)}}


if __name__ == "__main__":
    d = dt.date.today()
    json.dump(zbierz(wszystkie(d), d), sys.stdout, ensure_ascii=False, indent=1)
