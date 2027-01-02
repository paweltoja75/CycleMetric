/**
 * Dane makro z FRED (Bank Rezerwy Federalnej St. Louis).
 * Domyślnie bez klucza: publiczny eksport CSV (fredgraph.csv). Jeśli użytkownik wpisał
 * własny klucz FRED w Centrum danych, używamy też oficjalnego API (np. terminy publikacji).
 * Każda seria ma lokalny cache, żeby aplikacja startowała od razu i działała offline.
 */
import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';
import { packPts, unpackPts } from './packPts';
import { nyToUtc, SCHEDULE, type EventKind } from '../data/macroSchedule';

export interface SeriesMeta {
  id: string;
  name: string;
  unit: string;
  freq: 'D' | 'W' | 'M' | 'Q' | 'A';
  since: string; // od kiedy pobieramy (RRRR-MM-DD)
}

export const MACRO_SERIES: SeriesMeta[] = [
  { id: 'WALCL', name: 'Bilans Fed', unit: 'mln USD', freq: 'W', since: '2015-01-01' },
  { id: 'WTREGEN', name: 'Konto Skarbu USA (TGA)', unit: 'mld USD', freq: 'W', since: '2015-01-01' },
  { id: 'RRPONTSYD', name: 'Reverse repo (ON RRP)', unit: 'mld USD', freq: 'D', since: '2015-01-01' },
  { id: 'M2SL', name: 'Podaż pieniądza M2', unit: 'mld USD', freq: 'M', since: '2010-01-01' },
  { id: 'DTWEXBGS', name: 'Dolar (szeroki indeks)', unit: 'pkt', freq: 'D', since: '2006-01-01' },
  { id: 'DGS10', name: 'Rentowność 10Y', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DGS3MO', name: 'Rentowność bonu 3M', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DGS6MO', name: 'Rentowność bonu 6M', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DGS1', name: 'Rentowność 1Y', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DFF', name: 'Efektywna stopa Fed (EFFR)', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DGS2', name: 'Rentowność 2Y', unit: '%', freq: 'D', since: '2015-01-01' },
  // pełna krzywa rentowności i realne stopy (pomysły 18.12.2026)
  { id: 'DGS1MO', name: 'Rentowność bonu 1M', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DGS5', name: 'Rentowność 5Y', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DGS30', name: 'Rentowność 30Y', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DFII10', name: 'Realna rentowność 10Y (TIPS)', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'THREEFYTP10', name: 'Premia terminowa 10Y (Kim–Wright)', unit: 'pp', freq: 'D', since: '2015-01-01' },
  { id: 'T10Y2Y', name: 'Krzywa 10Y–2Y', unit: 'pp', freq: 'D', since: '2015-01-01' },
  { id: 'BAMLH0A0HYM2', name: 'Spread obligacji HY', unit: 'pp', freq: 'D', since: '2015-01-01' },
  { id: 'BAMLH0A3HYC', name: 'Spread obligacji CCC i niżej', unit: 'pp', freq: 'D', since: '2015-01-01' },
  { id: 'DFEDTARU', name: 'Stopa Fed (górna granica)', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'DFEDTARL', name: 'Stopa Fed (dolna granica)', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'SP500', name: 'S&P 500', unit: 'pkt', freq: 'D', since: '2016-01-01' },
  { id: 'DJIA', name: 'Dow Jones Industrial', unit: 'pkt', freq: 'D', since: '2016-01-01' },
  { id: 'DJTA', name: 'Dow Jones Transportation', unit: 'pkt', freq: 'D', since: '2016-01-01' },
  { id: 'NASDAQCOM', name: 'Nasdaq Composite', unit: 'pkt', freq: 'D', since: '1985-01-01' },
  // sugestie 21.12.2026 (#239, #240, #244): Nasdaq-100 i jego 150-dniowa średnia (reżim rynku technologii)
  { id: 'NASDAQ100', name: 'Nasdaq-100', unit: 'pkt', freq: 'D', since: '2015-01-01' },
  { id: 'CPIAUCSL', name: 'CPI', unit: 'indeks', freq: 'M', since: '1985-01-01' },
  { id: 'HOUST', name: 'Rozpoczęte budowy domów', unit: 'tys. rocznie', freq: 'M', since: '1990-01-01' },
  { id: 'HSN1F', name: 'Sprzedaż nowych domów jednorodzinnych', unit: 'tys. rocznie', freq: 'M', since: '1990-01-01' },
  // FRED udostępnia tylko ostatnie 13 miesięcy (licencja NAR)
  { id: 'EXHOSLUSM495S', name: 'Sprzedaż domów na wtórnym rynku', unit: 'szt. rocznie', freq: 'M', since: '1990-01-01' },
  { id: 'CPILFESL', name: 'CPI bazowa', unit: 'indeks', freq: 'M', since: '2018-01-01' },
  // sugestie 19.12.2026 (#187, #198): inflacja energii z BLS przez FRED (EIA wymaga klucza)
  { id: 'CPIENGSL', name: 'CPI energia', unit: 'indeks', freq: 'M', since: '2000-01-01' },
  { id: 'PCEPILFE', name: 'PCE bazowa', unit: 'indeks', freq: 'M', since: '2018-01-01' },
  { id: 'PPIFIS', name: 'PPI (popyt finalny)', unit: 'indeks', freq: 'M', since: '2018-01-01' },
  { id: 'UNRATE', name: 'Stopa bezrobocia', unit: '%', freq: 'M', since: '2018-01-01' },
  { id: 'PAYEMS', name: 'Zatrudnienie poza rolnictwem', unit: 'tys.', freq: 'M', since: '2018-01-01' },
  { id: 'JTSJOL', name: 'Wolne etaty (JOLTS)', unit: 'tys.', freq: 'M', since: '2018-01-01' },
  { id: 'A191RL1Q225SBEA', name: 'PKB USA (kw/kw, zannualizowany)', unit: '%', freq: 'Q', since: '2018-01-01' },
  // licznik jastrząb–gołąb (Saz, 23.12.2026: wszystkie dane ważne dla Fed)
  { id: 'RSAFS', name: 'Sprzedaż detaliczna', unit: 'mln USD', freq: 'M', since: '2018-01-01' },
  { id: 'CES0500000003', name: 'Płace godzinowe', unit: 'USD', freq: 'M', since: '2018-01-01' },
  { id: 'ECIALLCIV', name: 'Koszty pracy (ECI)', unit: 'indeks', freq: 'Q', since: '2018-01-01' },
  { id: 'GDPNOW', name: 'Prognoza PKB GDPNow (Atlanta Fed)', unit: '%', freq: 'Q', since: '2024-01-01' },
  { id: 'ICSA', name: 'Wnioski o zasiłek', unit: 'osób', freq: 'W', since: '2000-01-01' },
  { id: 'INDPRO', name: 'Produkcja przemysłowa', unit: 'indeks', freq: 'M', since: '2016-01-01' },
  // globalna płynność (metoda Michaela Howella): bilanse EBC i BoJ, kursy do dolara
  { id: 'ECBASSETSW', name: 'Bilans EBC', unit: 'mln EUR', freq: 'W', since: '2015-01-01' },
  { id: 'JPNASSETS', name: 'Bilans Banku Japonii', unit: '100 mln JPY', freq: 'M', since: '2015-01-01' },
  { id: 'DEXUSEU', name: 'Kurs USD za 1 EUR', unit: 'USD', freq: 'D', since: '2015-01-01' },
  { id: 'DEXJPUS', name: 'Kurs JPY za 1 USD', unit: 'JPY', freq: 'D', since: '2015-01-01' },
  // stres finansowy i ryzyko recesji (panel w stylu ITC)
  { id: 'NFCI', name: 'Warunki finansowe NFCI', unit: 'pkt', freq: 'W', since: '1990-01-01' },
  { id: 'A091RC1Q027SBEA', name: 'Odsetki od długu federalnego', unit: 'mld USD rocznie', freq: 'Q', since: '1970-01-01' },
  { id: 'W006RC1Q027SBEA', name: 'Wpływy podatkowe rządu federalnego', unit: 'mld USD rocznie', freq: 'Q', since: '1970-01-01' },
  { id: 'GFDEBTN', name: 'Dług federalny USA', unit: 'mln USD', freq: 'Q', since: '1970-01-01' },
  { id: 'STLFSI4', name: 'Stres finansowy St. Louis Fed', unit: 'pkt', freq: 'W', since: '1994-01-01' },
  { id: 'SAHMREALTIME', name: 'Reguła Sahm', unit: 'pp', freq: 'M', since: '1970-01-01' },
  { id: 'T10Y3M', name: 'Krzywa 10Y–3M', unit: 'pp', freq: 'D', since: '2000-01-01' },
  { id: 'DRTSCILM', name: 'Banki zaostrzające kredyt (SLOOS)', unit: '%', freq: 'Q', since: '1990-01-01' },
  { id: 'UMCSENT', name: 'Nastroje konsumentów Michigan', unit: 'pkt', freq: 'M', since: '1978-01-01' },
  { id: 'USEPUINDXD', name: 'Niepewność polityki gospodarczej', unit: 'pkt', freq: 'D', since: '2005-01-01' },
  { id: 'T10YIE', name: 'Oczekiwana inflacja 10 lat', unit: '%', freq: 'D', since: '2005-01-01' },
  // surowce i energia
  { id: 'DCOILWTICO', name: 'Ropa WTI', unit: 'USD/bbl', freq: 'D', since: '2005-01-01' },
  { id: 'DCOILBRENTEU', name: 'Ropa Brent', unit: 'USD/bbl', freq: 'D', since: '2005-01-01' },
  { id: 'DHHNGSP', name: 'Gaz ziemny Henry Hub', unit: 'USD/MMBtu', freq: 'D', since: '2005-01-01' },
  { id: 'PURANUSDM', name: 'Uran', unit: 'USD/lb', freq: 'M', since: '1990-01-01' },
  { id: 'PCOPPUSDM', name: 'Miedź', unit: 'USD/t', freq: 'M', since: '1990-01-01' },
  { id: 'PTINUSDM', name: 'Cyna', unit: 'USD/t', freq: 'M', since: '1990-01-01' },
  { id: 'PNICKUSDM', name: 'Nikiel', unit: 'USD/t', freq: 'M', since: '1990-01-01' },
  { id: 'PALUMUSDM', name: 'Aluminium', unit: 'USD/t', freq: 'M', since: '1990-01-01' },
  { id: 'DHOILNYH', name: 'Olej opałowy / diesel (NY Harbor)', unit: 'USD/gal', freq: 'D', since: '2005-01-01' },
  // sugestie z odcinków 18.12.2026 (#84, #118, #126, #127, #142, #143, #144, #72, #83)
  { id: 'NCBEILQ027S', name: 'Wartość akcji spółek USA (Z.1)', unit: 'mln USD', freq: 'Q', since: '1970-01-01' },
  { id: 'GDP', name: 'PKB USA nominalny', unit: 'mld USD rocznie', freq: 'Q', since: '1970-01-01' },
  { id: 'FDEFX', name: 'Wydatki obronne USA', unit: 'mld USD rocznie', freq: 'Q', since: '1970-01-01' },
  { id: 'EPUTRADE', name: 'Niepewność polityki handlowej (cła)', unit: 'pkt', freq: 'M', since: '1985-01-01' },
  { id: 'FEDTARMDLR', name: 'Stopa neutralna wg FOMC (długi okres)', unit: '%', freq: 'Q', since: '2012-01-01' },
  { id: 'ECBDFR', name: 'Stopa depozytowa EBC', unit: '%', freq: 'D', since: '2015-01-01' },
  { id: 'TREAST', name: 'Obligacje USA w portfelu Fed (SOMA)', unit: 'mln USD', freq: 'W', since: '2003-01-01' },
  { id: 'DEXCHUS', name: 'Kurs CNY za 1 USD', unit: 'CNY', freq: 'D', since: '2015-01-01' },
  { id: 'IRLTLT01DEM156N', name: 'Rentowność 10Y Niemcy', unit: '%', freq: 'M', since: '2000-01-01' },
  { id: 'IR3TIB01DEM156N', name: 'Stopa 3M strefa euro', unit: '%', freq: 'M', since: '2000-01-01' },
  { id: 'IRLTLT01GBM156N', name: 'Rentowność 10Y Wielka Brytania', unit: '%', freq: 'M', since: '2000-01-01' },
  { id: 'IR3TIB01GBM156N', name: 'Stopa 3M Wielka Brytania', unit: '%', freq: 'M', since: '2000-01-01' },
  // sugestia #218: Korea Płd. jako czwarta krzywa świata (OECD przez FRED)
  { id: 'IRLTLT01KRM156N', name: 'Rentowność 10Y Korea Płd.', unit: '%', freq: 'M', since: '2000-01-01' },
  { id: 'IR3TIB01KRM156N', name: 'Stopa 3M Korea Płd.', unit: '%', freq: 'M', since: '2000-01-01' },
  // sugestie #227, #239, #240: inwestycje firm w sprzęt IT (serwery, centra danych AI), BEA przez FRED
  { id: 'Y033RC1Q027SBEA', name: 'Inwestycje w sprzęt IT (BEA)', unit: 'mld USD rocznie', freq: 'Q', since: '1990-01-01' },
  // sugestie #262: nowe obligacje firm netto (stopa roczna, Fed Z.1), składnik indeksu presji długu AI
  { id: 'NCBCBLQ027S', name: 'Nowe obligacje firm netto', unit: 'mln USD rocznie', freq: 'Q', since: '1980-01-01' },
  // sugestie 22.12.2026 (#258): lepkość rynku pieniężnego (repo, stopa od rezerw, krótki dług banków)
  { id: 'SOFR', name: 'SOFR (repo)', unit: '%', freq: 'D', since: '2023-07-01' },
  { id: 'SOFR99', name: 'SOFR, 99. percentyl', unit: '%', freq: 'D', since: '2023-07-01' },
  { id: 'IORB', name: 'Stopa od rezerw (IORB)', unit: '%', freq: 'D', since: '2023-07-01' },
  { id: 'DCPF3M', name: 'Krótki dług banków 3M (AA)', unit: '%', freq: 'D', since: '2023-07-01' },
  // sugestie 19–23.12.2026 (#160, #164, #217, #228, #268): rezerwy banków, presja refinansowania firm, cena prądu
  { id: 'TOTRESNS', name: 'Rezerwy banków USA', unit: 'mld USD', freq: 'M', since: '2008-01-01' },
  { id: 'BOGZ1FL104140006Q', name: 'Dług krótkoterminowy firm', unit: '% długu', freq: 'Q', since: '1990-01-01' },
  { id: 'A464RC1Q027SBEA', name: 'Zysk brutto firm', unit: 'mld USD rocznie', freq: 'Q', since: '1990-01-01' },
  { id: 'B471RC1Q027SBEA', name: 'Odsetki płacone przez firmy', unit: 'mld USD rocznie', freq: 'Q', since: '1990-01-01' },
  { id: 'DRBLACBS', name: 'Kredyty firm po terminie', unit: '%', freq: 'Q', since: '1990-01-01' },
  { id: 'APU000072610', name: 'Cena prądu w USA', unit: 'USD/kWh', freq: 'M', since: '2015-01-01' },
  { id: 'TRESEGCNM052N', name: 'Rezerwy walutowe Chin', unit: 'mln USD', freq: 'M', since: '2015-01-01' },
  { id: 'CSUSHPINSA', name: 'Ceny domów Case-Shiller', unit: 'indeks', freq: 'M', since: '1987-01-01' },
  { id: 'CPIAUCNS', name: 'CPI od 1913 (bez korekty sezonowej)', unit: 'indeks', freq: 'M', since: '1913-01-01' },
  // sugestie #306 (24.12.2026): nieruchomości i kredyt Chin na tle Japonii (BIS), inwestycje i PKB rynków wschodzących (Penn World Table)
  { id: 'QCNR628BIS', name: 'Realne ceny mieszkań Chiny', unit: 'indeks', freq: 'Q', since: '2005-01-01' },
  { id: 'QJPR628BIS', name: 'Realne ceny mieszkań Japonia', unit: 'indeks', freq: 'Q', since: '1970-01-01' },
  { id: 'QCNPAM770A', name: 'Kredyt sektora prywatnego Chiny', unit: '% PKB', freq: 'Q', since: '1985-01-01' },
  { id: 'QJPPAM770A', name: 'Kredyt sektora prywatnego Japonia', unit: '% PKB', freq: 'Q', since: '1970-01-01' },
  { id: 'CSHICPCNA156NRUG', name: 'Udział inwestycji w PKB Chiny', unit: 'ułamek PKB', freq: 'A', since: '2000-01-01' },
  { id: 'CSHICPINA156NRUG', name: 'Udział inwestycji w PKB Indie', unit: 'ułamek PKB', freq: 'A', since: '2000-01-01' },
  { id: 'CSHICPBRA156NRUG', name: 'Udział inwestycji w PKB Brazylia', unit: 'ułamek PKB', freq: 'A', since: '2000-01-01' },
  { id: 'RGDPNACNA666NRUG', name: 'Realny PKB Chiny', unit: 'mln USD', freq: 'A', since: '2000-01-01' },
  { id: 'RGDPNAINA666NRUG', name: 'Realny PKB Indie', unit: 'mln USD', freq: 'A', since: '2000-01-01' },
  { id: 'RGDPNABRA666NRUG', name: 'Realny PKB Brazylia', unit: 'mln USD', freq: 'A', since: '2000-01-01' },
  // sieć powiązań (Saz, 27.12.2026): strach giełdy, spread kredytowy z długą historią (HY z FRED ma tylko 3 lata), zamiennik ISM PMI
  { id: 'VIXCLS', name: 'Strach giełdy (VIX)', unit: 'pkt', freq: 'D', since: '2011-01-01' },
  { id: 'BAA10Y', name: 'Spread obligacji Baa do 10Y', unit: 'pp', freq: 'D', since: '2011-01-01' },
  { id: 'GACDFSA066MSFRBPHI', name: 'Przemysł: ankieta Philadelphia Fed', unit: 'pkt', freq: 'M', since: '2010-01-01' },
  { id: 'GACDISA066MSFRBNY', name: 'Przemysł: ankieta New York Fed (Empire)', unit: 'pkt', freq: 'M', since: '2010-01-01' },
  { id: 'WMTSECL1', name: 'Obligacje USA w depozycie Fed (zagranica)', unit: 'mln USD', freq: 'W', since: '2015-01-01' },
  // sugestie #319–#340 (2.01.2027): niepewność polityki, kredyt w kilku sektorach, gospodarstwa domowe, bilans dealerów
  { id: 'EPUMONETARY', name: 'Niepewność polityki monetarnej', unit: 'pkt', freq: 'M', since: '1985-01-01' },
  { id: 'EPUNATSEC', name: 'Niepewność bezpieczeństwa narodowego USA', unit: 'pkt', freq: 'M', since: '1985-01-01' },
  { id: 'DRTSCIS', name: 'Banki zaostrzające kredyt: małe firmy', unit: '%', freq: 'Q', since: '1990-01-01' },
  { id: 'DRTSCLCC', name: 'Banki zaostrzające kredyt: karty', unit: '%', freq: 'Q', since: '1996-01-01' },
  { id: 'STDSAUTO', name: 'Banki zaostrzające kredyt: auta', unit: '%', freq: 'Q', since: '2011-01-01' },
  { id: 'TDSP', name: 'Raty gospodarstw domowych', unit: '% dochodu', freq: 'Q', since: '1980-01-01' },
  { id: 'DSPIC96', name: 'Realny dochód do dyspozycji', unit: 'mld USD', freq: 'M', since: '1990-01-01' },
  { id: 'PCECC96', name: 'Realne wydatki konsumentów', unit: 'mld USD rocznie', freq: 'Q', since: '1959-01-01' },
  { id: 'BOGZ1FL664090005Q', name: 'Aktywa brokerów i dealerów', unit: 'mln USD', freq: 'Q', since: '1990-01-01' },
];

export interface SeriesData {
  pts: Point[];
  fetchedAt: number;
  ok: boolean; // false = z cache po nieudanym pobraniu
}

export type MacroBundle = Record<string, SeriesData>;

const CACHE_PREFIX = 'cm_fred_';
const MAX_AGE_MS = 3 * 3600_000;
/** Dane kwartalne i roczne zmieniają się rzadko, więc pytamy o nie raz na dobę: FRED odcina zbyt wiele zapytań naraz. */
const maxAge = (m: SeriesMeta): number => (m.freq === 'Q' || m.freq === 'A' ? 24 * 3600_000 : MAX_AGE_MS);

export function parseFredCsv(text: string): Point[] {
  const out: Point[] = [];
  const lines = text.trim().split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const [d, v] = lines[i].split(',');
    if (!d || v == null || v === '.' || v === '') continue;
    const t = Date.parse(d + 'T00:00:00Z');
    const n = Number(v);
    if (Number.isFinite(t) && Number.isFinite(n)) out.push([t, n]);
  }
  return out;
}

function readCache(id: string): SeriesData | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + id);
    if (!raw) return null;
    const d = JSON.parse(raw) as SeriesData;
    return { ...d, pts: unpackPts(d.pts) };
  } catch {
    return null;
  }
}

function writeCache(id: string, d: SeriesData): void {
  try {
    localStorage.setItem(CACHE_PREFIX + id, JSON.stringify({ ...d, pts: packPts(d.pts) }));
  } catch {
    /* brak miejsca */
  }
}

async function fetchSeries(m: SeriesMeta, key: string): Promise<Point[]> {
  try {
    const res = await fetchWithTimeout(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${m.id}&cosd=${m.since}`, 12000);
    const pts = parseFredCsv(await res.text());
    if (pts.length) return pts;
    throw new Error('pusta seria');
  } catch (e) {
    if (!key) throw e;
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${m.id}&api_key=${encodeURIComponent(key)}&file_type=json&observation_start=${m.since}`;
    const j = (await fetchWithTimeout(url, 12000).then((r) => r.json())) as { observations: Array<{ date: string; value: string }> };
    return j.observations
      .filter((o) => o.value !== '.')
      .map((o) => [Date.parse(o.date + 'T00:00:00Z'), Number(o.value)] as Point);
  }
}

/** Dane z cache (natychmiast), bez sieci. */
export function cachedMacro(): MacroBundle {
  const out: MacroBundle = {};
  for (const m of MACRO_SERIES) {
    const c = readCache(m.id);
    if (c) out[m.id] = { ...c, ok: false };
  }
  return out;
}

/**
 * Uruchamia zadania najwyżej po `limit` naraz. Przeglądarka i tak wysyła do jednego hosta ok. 6 zapytań
 * jednocześnie, a reszta czeka w kolejce. Bez limitu czas oczekiwania wliczał się do 12-sekundowego
 * limitu każdego zapytania, więc przy ~80 seriach FRED część (albo wszystkie) kończyła się błędem.
 */
export async function pool<T>(items: T[], limit: number, fn: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  const worker = async (): Promise<void> => { while (i < items.length) { const x = items[i++]; await fn(x); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

const RELEASE_SERIES: Partial<Record<string, EventKind>> = {
  CPIAUCSL: 'cpi', CPILFESL: 'cpi', PPIFIS: 'ppi', PCEPILFE: 'pce', UNRATE: 'nfp', PAYEMS: 'nfp', JTSJOL: 'jolts',
  RSAFS: 'retail', CES0500000003: 'nfp', ECIALLCIV: 'eci', ICSA: 'claims',
  A191RL1Q225SBEA: 'gdp', DFEDTARU: 'fomc', DFEDTARL: 'fomc',
};
/**
 * Czy zapisana seria pochodzi sprzed świeżej publikacji. FRED wgrywa dane do kilku godzin po publikacji
 * (stopy Fed następnego dnia), więc w tym oknie nie czekamy pełnych 3 godzin.
 */
export function releasePending(id: string, fetchedAt: number, now = Date.now()): boolean {
  const kind = RELEASE_SERIES[id];
  if (!kind || now - fetchedAt < 10 * 60_000) return false;
  const win = (kind === 'fomc' ? 30 : 6) * 3600_000;
  return SCHEDULE.some((e) => { if (e.kind !== kind) return false; const t = nyToUtc(e.date, e.time); return now > t + 5 * 60_000 && fetchedAt < t + win; });
}

/** Pobiera serie starsze niż 3 godziny. Błąd jednej serii nie psuje reszty. */
export async function loadMacro(key: string, force = false): Promise<MacroBundle> {
  const out: MacroBundle = {};
  await pool(
    MACRO_SERIES,
    6,
    async (m) => {
      const c = readCache(m.id);
      if (c && !force && Date.now() - c.fetchedAt < maxAge(m) && !releasePending(m.id, c.fetchedAt)) {
        out[m.id] = { ...c, ok: true };
        return;
      }
      try {
        const pts = await fetchSeries(m, key);
        const d = { pts, fetchedAt: Date.now(), ok: true };
        writeCache(m.id, d);
        out[m.id] = d;
      } catch {
        if (c) out[m.id] = { ...c, ok: false };
      }
    },
  );
  return out;
}

/** Serie, których ostatnie pobranie się nie udało (FRED potrafi odciąć końcówkę długiej listy). */
export const failedSeries = (b: MacroBundle): string[] => MACRO_SERIES.filter((m) => !b[m.id]?.ok).map((m) => m.id);

export const metaOf = (id: string): SeriesMeta | undefined => MACRO_SERIES.find((m) => m.id === id);
