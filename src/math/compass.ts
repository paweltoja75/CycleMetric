import { weightedSummary } from './riskTools';
import { valueAt, type Point } from './stats';

/**
 * Kompas: spina ryzyko ceny, on-chain, nastroje i płynność w jeden obraz
 * (wzorowane na tym, jak pracuje Benjamin Cowen od 2022 r.: „przypływ” makro + „łódka” BTC).
 * Wszystkie wagi i progi są jawne i liczone z darmowych danych. Formuł Cowena nie znamy,
 * więc to własne, przejrzyste odpowiedniki, a nie kopie.
 */

const DAY = 86_400_000;

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Jaka część obserwacji z ostatnich `years` lat była ≤ wartości (0–1). */
export function percentileRank(series: Point[], value: number, years = 10, now = Date.now()): number | null {
  const from = now - years * 365.25 * DAY;
  let n = 0;
  let le = 0;
  for (const [t, v] of series) {
    if (t < from || t > now || !Number.isFinite(v)) continue;
    n++;
    if (v <= value) le++;
  }
  return n >= 20 ? le / n : null;
}

/** Zmiana r/r (wartość − wartość sprzed roku) w każdym punkcie. */
export function yoyDiff(series: Point[]): Point[] {
  const out: Point[] = [];
  for (const [t, v] of series) {
    const prev = valueAt(series, t - 365 * DAY);
    if (prev == null || series[0][0] > t - 360 * DAY) continue;
    out.push([t, v - prev]);
  }
  return out;
}

export interface RiskPart {
  id: string;
  name: string;
  /** 0 = sprzyja ryzyku (luźno / tanio), 1 = przeszkadza (ciasno / drogo). */
  risk: number | null;
  value: string;
  note: string;
}

export interface LiquidityInput {
  dxy: Point[];
  net: Point[]; // płynność netto (mld USD)
  hy: Point[]; // spread HY (pp)
  y10: Point[]; // rentowność 10Y (%)
  spx?: Point[]; // S&P 500 dziennie (pkt)
  real10?: Point[]; // realna rentowność 10Y, TIPS (%)
  global?: Point[]; // płynność globalna Fed + EBC + BoJ (mld USD)
}

/** Odległość od średniej z `days` dni kalendarzowych (w ułamku: −0,1 = 10% pod średnią), liczona dla każdego punktu. */
export function smaDistance(s: Point[], days: number): Point[] {
  const out: Point[] = [];
  let j = 0;
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    sum += s[i][1];
    while (s[j][0] < s[i][0] - days * DAY) { sum -= s[j][1]; j++; }
    if (s[0][0] > s[i][0] - days * DAY * 0.97) continue;
    const m = sum / (i - j + 1);
    out.push([s[i][0], s[i][1] / m - 1]);
  }
  return out;
}

const lastPt = (p: Point[]): Point | null => (p.length ? p[p.length - 1] : null);
const f = (v: number, d = 2) => v.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });

/**
 * Ryzyko płynności 0–1: wyżej = ciaśniejsze warunki finansowe.
 * Składniki (każdy jako percentyl z 10 lat): dolar, zmiana r/r płynności netto (odwrócona),
 * spread obligacji HY, rentowność 10Y. Wynik = średnia dostępnych składników.
 */
export function liquidityRisk(inp: LiquidityInput, now = Date.now()): { total: number | null; parts: RiskPart[] } {
  const parts: RiskPart[] = [];
  const d = lastPt(inp.dxy);
  parts.push({
    id: 'dxy', name: 'Dolar (szeroki indeks)', risk: d ? percentileRank(inp.dxy, d[1], 10, now) : null,
    value: d ? f(d[1], 1) : '—', note: 'Silny dolar zaciska płynność na świecie.',
  });
  // pomysł 18.12.2026 (Michael Howell): gdy są bilanse EBC i BoJ, liczymy płynność globalną zamiast samej Fed
  const useGlobal = (inp.global?.length ?? 0) > 104;
  const ny = yoyDiff(useGlobal ? inp.global! : inp.net);
  const n = lastPt(ny);
  const nr = n ? percentileRank(ny, n[1], 10, now) : null;
  parts.push({
    id: 'net', name: useGlobal ? 'Płynność globalna (Fed + EBC + BoJ), zmiana r/r' : 'Płynność netto Fed, zmiana r/r', risk: nr == null ? null : 1 - nr,
    value: n ? (n[1] >= 0 ? '+' : '') + f(n[1], 0) + ' mld' : '—',
    note: useGlobal ? 'Płynność netto Fed plus bilanse EBC i Banku Japonii w dolarach. Spadek = mniej pieniądza na świecie.' : 'Bilans Fed − TGA − reverse repo. Spadek = mniej pieniądza w systemie.',
  });
  const h = lastPt(inp.hy);
  parts.push({
    id: 'hy', name: 'Spread obligacji HY', risk: h ? percentileRank(inp.hy, h[1], 10, now) : null,
    value: h ? f(h[1]) + ' pp' : '—', note: 'Wyższy spread = stres kredytowy.',
  });
  // pomysł 18.12.2026: nominalna i realna 10Y to podobne dane, więc jeden składnik (średnia percentyli), nie dwa
  const y = lastPt(inp.y10);
  const rl = inp.real10?.length ? lastPt(inp.real10) : null;
  const yr = y ? percentileRank(inp.y10, y[1], 10, now) : null;
  const rr = rl ? percentileRank(inp.real10!, rl[1], 10, now) : null;
  const yAll = [yr, rr].filter((v): v is number => v != null);
  parts.push({
    id: 'y10', name: rl ? 'Rentowność 10Y (nominalna i realna)' : 'Rentowność 10Y', risk: yAll.length ? yAll.reduce((a, b) => a + b, 0) / yAll.length : null,
    value: y ? f(y[1]) + '%' + (rl ? ` / ${f(rl[1])}%` : '') : '—',
    note: '„Obligacje to grawitacja”: wyższa rentowność ciąży aktywom długiego trwania, jak BTC. Realna (TIPS) to koszt pieniądza po inflacji.',
  });
  if (inp.spx) {
    // sugestia #49: S&P 500 względem 200W SMA = reżim risk-on / risk-off na giełdzie
    const dd = smaDistance(inp.spx, 1400);
    const x = lastPt(dd);
    const r = x ? percentileRank(dd, x[1], 10, now) : null;
    parts.push({
      id: 'spx', name: 'S&P 500 względem 200W SMA', risk: r == null ? null : 1 - r,
      value: x ? (x[1] >= 0 ? '+' : '') + f(x[1] * 100, 0) + '%' : '—', note: 'Akcje nisko względem 200-tygodniowej średniej = reżim risk-off, który zwykle ciąży też BTC.',
    });
  }
  const ok = parts.map((p) => p.risk).filter((v): v is number => v != null);
  return { total: ok.length >= 2 ? ok.reduce((a, b) => a + b, 0) / ok.length : null, parts };
}

/** MVRV Z → 0–1 (−0,5 i niżej = 0, 7 i wyżej = 1). */
export const mvrvRisk = (z: number): number => clamp01((z + 0.5) / 7.5);

/**
 * Nastroje jako jedna liczba 0–1 (składnik 20% ryzyka łącznego, od 18.12.2026).
 * Łączy podobne dane, które wcześniej stały osobno: Fear &amp; Greed (0–100), ryzyko społeczne
 * (uwaga tłumu z Wikipedii i obrotu, 0–1) i napięcie dźwigni (0–100). Średnia dostępnych.
 */
export interface MoodInput { fng?: number | null; social?: number | null; lev?: number | null }

export function moodRisk(m: MoodInput): { risk: number | null; value: string; n: number } {
  const parts: Array<[string, number]> = [];
  if (m.fng != null) parts.push(['F&G ' + Math.round(m.fng), clamp01(m.fng / 100)]);
  if (m.social != null) parts.push(['tłum ' + f(m.social), clamp01(m.social)]);
  if (m.lev != null) parts.push(['dźwignia ' + Math.round(m.lev), clamp01(m.lev / 100)]);
  if (!parts.length) return { risk: null, value: '—', n: 0 };
  return { risk: parts.reduce((a, p) => a + p[1], 0) / parts.length, value: parts.map((p) => p[0]).join(' · '), n: parts.length };
}

/**
 * Ryzyko łączne (od 17.12.2026 wagi 50/30/20, jak „Historical Summary Risk” z sugestii odcinka Cowena):
 * 50% ryzyko ceny (model w aplikacji), 30% ryzyko on-chain (pięć wskaźników; bez nich MVRV Z),
 * 20% nastroje (F&amp;G, uwaga tłumu, dźwignia, zob. moodRisk). Brakujący składnik pomijamy
 * i przeskalowujemy wagi, potrzeba co najmniej dwóch. `mood` jako liczba = sam Fear &amp; Greed.
 */
export function summaryRisk(price?: number | null, mvrvZ?: number | null, mood?: number | MoodInput | null, chainRisk?: number | null): { total: number | null; parts: RiskPart[] } {
  const chain = chainRisk != null ? clamp01(chainRisk) : mvrvZ == null ? null : mvrvRisk(mvrvZ);
  const md = moodRisk(typeof mood === 'number' ? { fng: mood } : mood ?? {});
  const parts: RiskPart[] = [
    { id: 'price', name: 'Ryzyko ceny · 50%', risk: price == null ? null : clamp01(price), value: price == null ? '—' : f(price), note: 'Położenie ceny w modelu ryzyka: czas, średnia i zmienność.' },
    { id: 'chain', name: chainRisk != null ? 'Ryzyko on-chain · 30%' : 'Ryzyko on-chain (MVRV Z) · 30%', risk: chain, value: chainRisk != null ? f(chainRisk) : mvrvZ == null ? '—' : f(mvrvZ), note: chainRisk != null ? 'MVRV Z, MVRV, NUPL, Puell i koszt STH przeliczone na 0–1.' : 'Jak daleko wycena odjechała od średniego kosztu monet.' },
    { id: 'social', name: 'Nastroje · 20%', risk: md.risk, value: md.value, note: 'Średnia: Fear & Greed, uwaga tłumu (Wikipedia, obrót) i napięcie dźwigni. Strach, apatia i mało lewara = niskie ryzyko.' },
  ];
  return { total: weightedSummary(parts[0].risk, parts[1].risk, parts[2].risk), parts };
}

/** Ile ostatnich zamkniętych tygodni z rzędu zamknęło się nad SMA z `n` tygodni (ujemne = pod). */
export function weeklyStreak(weeklyCloses: number[], n = 50): number | null {
  if (weeklyCloses.length < n + 1) return null;
  let streak = 0;
  let sign = 0;
  for (let i = weeklyCloses.length - 1; i >= n - 1; i--) {
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += weeklyCloses[j];
    const above = weeklyCloses[i] > s / n ? 1 : -1;
    if (sign === 0) sign = above;
    if (above !== sign) break;
    streak++;
  }
  return streak * sign;
}

/** Krzywa obsunięcia od szczytu: [dzień od szczytu, % od szczytu]. */
export function drawdownPath(closes: Point[], topT: number, topP: number, maxDays = 800): Point[] {
  const out: Point[] = [];
  for (const [t, p] of closes) {
    const d = Math.round((t - topT) / DAY);
    if (d < 0 || d > maxDays) continue;
    out.push([d, (p / topP - 1) * 100]);
  }
  return out;
}

/** Rok wyborów połówkowych w USA (2014, 2018, 2022, 2026, …). */
export const isMidterm = (year: number): boolean => year % 4 === 2;

/** Zwroty miesięczne BTC (%) w latach midterm: { rok: [12 wartości | null] }. */
export function midtermMonths(closes: Point[]): Record<number, Array<number | null>> {
  const lastOf = new Map<string, number>();
  for (const [t, p] of closes) {
    const d = new Date(t);
    lastOf.set(`${d.getUTCFullYear()}-${d.getUTCMonth()}`, p);
  }
  const out: Record<number, Array<number | null>> = {};
  const years = new Set<number>();
  for (const k of lastOf.keys()) years.add(Number(k.split('-')[0]));
  for (const y of years) {
    if (!isMidterm(y)) continue;
    out[y] = Array.from({ length: 12 }, (_, m) => {
      const cur = lastOf.get(`${y}-${m}`);
      const prev = lastOf.get(m === 0 ? `${y - 1}-11` : `${y}-${m - 1}`);
      return cur != null && prev != null ? (cur / prev - 1) * 100 : null;
    });
  }
  return out;
}

export interface CheckItem {
  label: string;
  /** true = spełniony, false = nie, null = brak danych. */
  ok: boolean | null;
  detail: string;
}

export interface WatchInput {
  now: number;
  price?: number | null;
  priceRisk?: number | null;
  mvrvZ?: number | null;
  nupl?: number | null;
  realized?: number | null;
  fng?: number | null;
  summary?: number | null;
  liquidity?: number | null;
  liquidity3mAgo?: number | null;
  /** dni od szczytu cyklu oraz okno dna z poprzednich cykli */
  daysFromTop?: number | null;
  bottomWindow?: [number, number] | null;
  /** dni od dna cyklu oraz historyczny czas dno → szczyt */
  daysFromLow?: number | null;
  lowToTop?: [number, number] | null;
  streak50w?: number | null;
  streakBmsb?: number | null;
  /** dni od ostatniej świecy kapitulacyjnej (wolumen ≥ 2σ) */
  capitAgo?: number | null;
  /** ryzyko społeczne 0–1 (Wikipedia + obrót) */
  social?: number | null;
  /** epizody ceny pod ceną realizowaną: bieżący (dni) i poprzednie [rok startu, dni] */
  belowRP?: { now: number | null; past: Array<[number, number]> } | null;
  /** Mean Reversion Index i jego decyle Q10/Q90 (sugestia #107) */
  mri?: { last: number; q10: number; q90: number } | null;
  /** True Market Mean: koszt aktywnych inwestorów (sugestie #74, #107) */
  tmm?: number | null;
  /** CVDD (USD, dane Willy’ego Woo): historyczna podłoga cen w dnach cykli */
  cvdd?: number | null;
  /** true, gdy CVDD to przybliżenie (realized cap / 22 mln), bo dane Woo są niedostępne */
  cvddApprox?: boolean;
  /** CBBI 0–100 (indeks 9 wskaźników szczytu) i jego najgorętsze składniki */
  cbbi?: number | null;
  cbbiHot?: string | null;
  /** krzyż śmierci SMA50/200: czy trwa, od ilu dni, i ile dni po krzyżu przychodziło dno w bessach (#182, #191) */
  cross?: { death: boolean; since: number | null; bearLags: number[] } | null;
  /** premia ceny nad 200W SMA w % (sugestie #215, #222, #232: strefa okazji poniżej 5%, euforii od 3×) */
  prem200?: number | null;
  /** S&P 500 względem średniej z 200 tygodni, w % (sugestia #256.7) */
  spx200w?: number | null;
  /** opis okna 14–21 dni po wyrzucie wolumenu (sugestia #256.2) */
  flushTxt?: string | null;
}

/**
 * Okresy, w których dzienne zamknięcie było pod ceną realizowaną (sugestia #52).
 * Przerwy do `gap` dni łączymy w jeden epizod; krótsze niż `min` dni pomijamy (szum).
 */
export function belowRealized(closes: Point[], realized: Point[], gap = 14, min = 7): { now: number | null; past: Array<[number, number]> } {
  const eps: Array<[number, number]> = [];
  let j = 0;
  let cur: [number, number] | null = null;
  for (const [t, p] of closes) {
    while (j + 1 < realized.length && realized[j + 1][0] <= t) j++;
    if (!realized.length || realized[j][0] > t || t - realized[j][0] > 5 * DAY) continue;
    if (p < realized[j][1]) {
      if (cur && t - cur[1] <= gap * DAY) cur[1] = t;
      else { if (cur) eps.push(cur); cur = [t, t]; }
    }
  }
  if (cur) eps.push(cur);
  const lastT = closes.length ? closes[closes.length - 1][0] : 0;
  const long = eps.filter(([a, b]) => (b - a) / DAY + 1 >= min);
  const open = long.length && lastT - long[long.length - 1][1] <= 2 * DAY ? long[long.length - 1] : null;
  const days = ([a, b]: [number, number]) => Math.round((b - a) / DAY) + 1;
  return {
    now: open ? days(open) : null,
    past: long.filter((e) => e !== open).map((e) => [new Date(e[0]).getUTCFullYear(), days(e)] as [number, number]),
  };
}

/** „pod realizowaną od N dni · wcześniej: 2015 120 d, 2018 130 d” (najdłuższe 3 epizody). */
function rpTxt(b?: WatchInput['belowRP']): string {
  if (!b) return '';
  const past = [...b.past].sort((x, y) => y[1] - x[1]).slice(0, 3).sort((x, y) => x[0] - y[0]);
  const p = past.length ? ` · wcześniej: ${past.map(([y, d]) => `${y} ${d} d`).join(', ')}` : '';
  return (b.now != null ? ` · pod realizowaną od ${b.now} d` : '') + p;
}

const yes = (c: boolean | null | undefined): boolean | null => (c == null ? null : c);
const n2 = (v: number | null | undefined, d = 2) => (v == null ? '—' : f(v, d));

export function isInCalendarBottomWindow(now: number): boolean {
  const d = new Date(now);
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  return (m === 10 && day >= 21) || m === 11 || (m === 0 && day <= 14);
}

/** Lista obserwacji dna (warunki z procedury Cowena, liczone z danych). */
export function bottomWatch(i: WatchInput): { items: CheckItem[]; confirm: CheckItem; met: number; known: number } {
  const d = new Date(i.now);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const season = (isMidterm(y) && m >= 8) || (isMidterm(y - 1) && m <= 2);
  const items: CheckItem[] = [
    { label: 'Ryzyko łączne poniżej 0,2', ok: i.summary == null ? null : i.summary < 0.2, detail: `teraz ${n2(i.summary)} · co ok. 4 lata reset poniżej 0,2` },
    { label: 'Ryzyko ceny poniżej 0,3', ok: i.priceRisk == null ? null : i.priceRisk < 0.3, detail: `teraz ${n2(i.priceRisk)}` },
    { label: 'MVRV Z poniżej 0 (cena pod realizowaną)', ok: i.mvrvZ == null ? null : i.mvrvZ < 0, detail: `MVRV Z ${n2(i.mvrvZ)}${i.realized && i.price ? ` · cena realizowana ${Math.round(i.realized).toLocaleString('pl-PL')} USD` : ''}${i.tmm && i.price ? ` · True Market Mean ${Math.round(i.tmm).toLocaleString('pl-PL')} USD (cena ${i.price < i.tmm ? 'pod nią: kapitulacja aktywnych' : 'nad nią'})` : ''}${rpTxt(i.belowRP)}` },
    {
      label: 'Cena blisko CVDD (najwyżej 20% nad nią)',
      ok: i.cvdd == null || i.price == null ? null : i.price <= i.cvdd * 1.2,
      detail: i.cvdd == null || i.price == null ? 'brak danych (woocharts.com)' : `CVDD ${Math.round(i.cvdd).toLocaleString('pl-PL')} USD${i.cvddApprox ? ' (przybliżenie z CoinMetrics)' : ''} · cena ${f((i.price / i.cvdd - 1) * 100, 0)}% nad nią · dna 2015, 2018, 2022 wypadły przy tej linii`,
    },
    { label: 'Mean Reversion Index w dolnym decylu (Q10)', ok: i.mri == null ? null : i.mri.last <= i.mri.q10, detail: i.mri == null ? 'brak danych' : `teraz ${n2(i.mri.last)} · próg Q10 ${n2(i.mri.q10)} · 9 kotwic ceny (Check): wyprzedanie trwało zwykle krótko` },
    { label: 'NUPL poniżej 0 (więcej monet na stracie)', ok: i.nupl == null ? null : i.nupl < 0, detail: `NUPL ${n2(i.nupl, 3)} · przybliżenie „podaż w stracie > w zysku”` },
    { label: 'CBBI poniżej 20 (indeks 9 wskaźników)', ok: i.cbbi == null ? null : i.cbbi < 20, detail: i.cbbi == null ? 'brak danych (colintalkscrypto.com)' : `CBBI ${Math.round(i.cbbi)}/100 · dna cykli: poniżej 15` },
    { label: 'Cena najwyżej 5% nad 200W SMA (strefa okazji)', ok: i.prem200 == null ? null : i.prem200 < 5, detail: i.prem200 == null ? 'brak danych' : `premia ${f(i.prem200, 0)}% · Saylor: tak blisko średniej cena bywała rzadko, w dnach 2015, 2018–19, 2020 i 2022` },
    { label: 'Skrajny strach (F&G poniżej 25)', ok: i.fng == null ? null : i.fng < 25, detail: `F&G ${i.fng == null ? '—' : Math.round(i.fng)}` },
    { label: 'Apatia tłumu (ryzyko społeczne poniżej 0,10)', ok: i.social == null ? null : i.social < 0.1, detail: `teraz ${n2(i.social)} · Wikipedia i obrót, dna cykli wypadały przy niskiej uwadze` },
    { label: 'Była kapitulacja z dużym wolumenem (ostatnie 8 tyg.)', ok: i.capitAgo == null ? null : i.capitAgo <= 56, detail: i.capitAgo == null ? 'brak danych' : `ostatnia ${i.capitAgo} dni temu · potem zwykle 2–4 tyg. słabości, zanim przyjdzie dno${i.flushTxt ? ` · ${i.flushTxt}` : ''}` },
    { label: 'S&P 500 przy 200W SMA (najwyżej 5% nad nią)', ok: i.spx200w == null ? null : i.spx200w <= 5, detail: i.spx200w == null ? 'brak danych' : `teraz ${f(i.spx200w, 0)}% nad średnią z 200 tygodni · przy tej średniej skończyła się bessa akcji w X 2022` },
    {
      label: 'W historycznym oknie dna od szczytu',
      ok: i.daysFromTop == null || !i.bottomWindow ? null : i.daysFromTop >= i.bottomWindow[0] - 30 && i.daysFromTop <= i.bottomWindow[1] + 30,
      detail: i.daysFromTop == null || !i.bottomWindow ? 'brak danych' : `dzień ${i.daysFromTop} od szczytu · poprzednie dna: ${i.bottomWindow[0]}–${i.bottomWindow[1]} dni (±30)`,
    },
    { label: 'Pora roku: IV kw. roku midterm albo I kw. po nim', ok: season, detail: 'dna BTC wypadały zwykle w IV kw. lat 2014, 2018, 2022' },
    {
      label: 'Kalendarzowe okno dołka cyklu (21 listopada – 14 stycznia)',
      ok: isInCalendarBottomWindow(i.now),
      detail: isInCalendarBottomWindow(i.now)
        ? 'teraz w oknie (21 listopada – 14 stycznia) · historyczny przedział formowania dołka cyklu'
        : 'teraz poza oknem · dołek cyklu formował się zwykle między 21 listopada a 14 stycznia',
    },
    crossItem(i.cross),
    {
      label: 'Płynność się poluzowuje (ryzyko płynności niższe niż 3 mies. temu)',
      ok: i.liquidity == null || i.liquidity3mAgo == null ? null : i.liquidity < i.liquidity3mAgo - 0.02,
      detail: `teraz ${n2(i.liquidity)} · 3 mies. temu ${n2(i.liquidity3mAgo)}`,
    },
  ];
  const confirm: CheckItem = {
    label: 'Potwierdzenie: 2 tygodniowe zamknięcia z rzędu nad 50W SMA',
    ok: yes(i.streak50w == null ? null : i.streak50w >= 2),
    detail: i.streak50w == null ? 'brak danych' : i.streak50w > 0 ? `${i.streak50w} tyg. z rzędu nad 50W SMA` : `${-i.streak50w} tyg. z rzędu pod 50W SMA`,
  };
  const known = items.filter((x) => x.ok != null).length;
  return { items, confirm, met: items.filter((x) => x.ok).length, known };
}

/**
 * Krzyż śmierci a dno (odcinek „Bitcoin & Stocks Are Repeating a Dangerous Pattern”): w bessach dno przychodziło
 * wiele miesięcy PO krzyżu SMA50/200, w korektach hossy blisko niego. Warunek spełniony, gdy krzyż trwa
 * i jesteśmy w oknie dni, w którym w poprzednich bessach wypadało dno (±30 dni).
 */
function crossItem(c: WatchInput['cross']): CheckItem {
  const label = 'Krzyż śmierci SMA50/200: w oknie dna z bess';
  if (!c) return { label, ok: null, detail: 'brak danych' };
  const lags = c.bearLags.filter((x) => x > 0);
  const win = lags.length ? `w bessach dno ${Math.min(...lags)}–${Math.max(...lags)} dni po krzyżu` : 'brak historii bess';
  if (!c.death || c.since == null) return { label, ok: false, detail: `SMA50 nad SMA200 (brak krzyża śmierci) · ${win}` };
  const ok = lags.length ? c.since >= Math.min(...lags) - 30 && c.since <= Math.max(...lags) + 30 : null;
  return { label, ok, detail: `krzyż śmierci trwa ${c.since} dni · ${win}. Wcześniej dno zwykle jeszcze nie przyszło.` };
}

/** Lista obserwacji szczytu. */
export function topWatch(i: WatchInput): { items: CheckItem[]; confirm: CheckItem; met: number; known: number } {
  const d = new Date(i.now);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const postElection = y % 4 === 1; // 2017, 2021, 2025, 2029
  const items: CheckItem[] = [
    { label: 'Ryzyko łączne powyżej 0,8', ok: i.summary == null ? null : i.summary > 0.8, detail: `teraz ${n2(i.summary)}` },
    { label: 'Ryzyko ceny powyżej 0,8', ok: i.priceRisk == null ? null : i.priceRisk > 0.8, detail: `teraz ${n2(i.priceRisk)}` },
    { label: 'MVRV Z powyżej 5', ok: i.mvrvZ == null ? null : i.mvrvZ > 5, detail: `MVRV Z ${n2(i.mvrvZ)} · szczyty kolejnych cykli były coraz niższe` },
    { label: 'Mean Reversion Index w górnym decylu (Q90)', ok: i.mri == null ? null : i.mri.last >= i.mri.q90, detail: i.mri == null ? 'brak danych' : `teraz ${n2(i.mri.last)} · próg Q90 ${n2(i.mri.q90)}` },
    { label: 'NUPL powyżej 0,6 (wiara/euforia)', ok: i.nupl == null ? null : i.nupl > 0.6, detail: `NUPL ${n2(i.nupl, 3)}` },
    { label: 'CBBI powyżej 85 (indeks 9 wskaźników)', ok: i.cbbi == null ? null : i.cbbi > 85, detail: i.cbbi == null ? 'brak danych (colintalkscrypto.com)' : `CBBI ${Math.round(i.cbbi)}/100${i.cbbiHot ? ` · najwyżej: ${i.cbbiHot}` : ''} · szczyty cykli: 90–100` },
    { label: 'Cena co najmniej 3× 200W SMA (strefa euforii)', ok: i.prem200 == null ? null : i.prem200 >= 200, detail: i.prem200 == null ? 'brak danych' : `teraz ${f(1 + i.prem200 / 100, 2)}× · szczyty mnożnika maleją z cyklu na cykl, 3× to opór wg Saylora` },
    { label: 'Skrajna chciwość (F&G powyżej 80)', ok: i.fng == null ? null : i.fng > 80, detail: `F&G ${i.fng == null ? '—' : Math.round(i.fng)}` },
    { label: 'Euforia uwagi tłumu (ryzyko społeczne powyżej 0,8)', ok: i.social == null ? null : i.social > 0.8, detail: `teraz ${n2(i.social)}` },
    {
      label: 'Czas od dna jak w poprzednich cyklach',
      ok: i.daysFromLow == null || !i.lowToTop ? null : i.daysFromLow >= i.lowToTop[0] - 60,
      detail: i.daysFromLow == null || !i.lowToTop ? 'brak danych' : `dzień ${i.daysFromLow} od dna · poprzednio dno → szczyt: ${i.lowToTop[0]}–${i.lowToTop[1]} dni`,
    },
    { label: 'Pora roku: IV kw. roku po wyborach prezydenckich', ok: postElection && m >= 8, detail: 'szczyty: XII 2017, XI 2021, X 2025' },
    {
      label: 'Płynność się zacieśnia (ryzyko płynności wyższe niż 3 mies. temu)',
      ok: i.liquidity == null || i.liquidity3mAgo == null ? null : i.liquidity > i.liquidity3mAgo + 0.02,
      detail: `teraz ${n2(i.liquidity)} · 3 mies. temu ${n2(i.liquidity3mAgo)}`,
    },
  ];
  const confirm: CheckItem = {
    label: 'Potwierdzenie: 2 tygodniowe zamknięcia z rzędu pod wstęgą BMSB',
    ok: i.streakBmsb == null ? null : i.streakBmsb <= -2,
    detail: i.streakBmsb == null ? 'brak danych' : i.streakBmsb > 0 ? `${i.streakBmsb} tyg. z rzędu nad 20W SMA` : `${-i.streakBmsb} tyg. z rzędu pod 20W SMA`,
  };
  const known = items.filter((x) => x.ok != null).length;
  return { items, confirm, met: items.filter((x) => x.ok).length, known };
}

/** Werdykt „przypływ i łódka” w czterech ćwiartkach. */
export function tideBoat(liq: number | null, sum: number | null): { title: string; text: string; cls: string } | null {
  if (liq == null || sum == null) return null;
  const tideOk = liq < 0.5;
  const cheap = sum < 0.5;
  if (tideOk && cheap) return { title: 'Przypływ sprzyja, BTC tani', text: 'Najlepsza ćwiartka dla regularnego kupowania. Historycznie tu zaczynały się hossy.', cls: 'ok' };
  if (!tideOk && cheap) return { title: 'Przypływ przeciw, BTC tani', text: 'Akumulacja cierpliwa: kupuj w strefie i małymi krokami, bo ciasne warunki mogą przeciągać dno w czasie.', cls: 'ok' };
  if (tideOk && !cheap) return { title: 'Przypływ sprzyja, BTC drogi', text: 'Hossa może trwać, ale nagroda za ryzyko maleje. Trzymaj plan sprzedaży w krokach.', cls: 'wa' };
  return { title: 'Przypływ przeciw, BTC drogi', text: 'Najgorsza ćwiartka: drogo i ciasno. Historycznie czas na realizację zysków i gotówkę.', cls: 'er' };
}
