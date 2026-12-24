import { valueAt, type Point } from './stats';

/**
 * Zaakceptowane sugestie z 19–23.12.2026 (issues #160–#169, #217, #224, #228, #264, #265, #268). Każda funkcja dokłada się
 * do istniejącej karty. Progi są względne albo policzone z danych, żeby działały w każdym cyklu i przy każdej cenie BTC.
 */

const DAY = 86_400_000;
type Get = (id: string) => Point[] | undefined;
type Candle = [number, number, number, number, number, number];
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const lastOf = (p: Point[]): Point | null => (p.length ? p[p.length - 1] : null);
const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/* ---------- Rezerwy banków USA jako % PKB (#268.1, #268.4, #268.7) ---------- */

/** Rezerwy (mld USD, miesięcznie) do nominalnego PKB (mld USD rocznie, ostatni znany kwartał), w %. */
export const reservesGdp = (res: Point[], gdp: Point[]): Point[] => {
  const out: Point[] = [];
  for (const [t, v] of res) { const g = valueAt(gdp, t); if (g) out.push([t, (v / g) * 100]); }
  return out;
};
/** Napięcie 0–1: 12% PKB i więcej to spokój, 10% uwaga, 8% i mniej strefa pęknięcia (jak repo we wrześniu 2019). */
export const reservesStress = (v: number): number => clamp01((12 - v) / 4);
export const reservesZone = (v: number): string => (v < 8 ? 'strefa zagrożenia (poniżej 8%)' : v < 10 ? 'strefa ostrzegawcza (8–10%)' : 'rezerwy wystarczające (powyżej 10%)');

/* ---------- Presja refinansowania długu firm (#164, #217, #228) ---------- */

/** Miejsce ostatniej wartości w historii serii od roku `from` (0–1). */
function pctSince(p: Point[], from: number): number | null {
  const h = p.filter(([t]) => t >= from);
  if (h.length < 20) return null;
  const v = h[h.length - 1][1];
  return h.filter(([, x]) => x < v).length / (h.length - 1);
}

/** Pokrycie odsetek firm: (zysk brutto + odsetki) / odsetki. Im niżej, tym mniej zapasu na droższy dług. */
export function interestCover(profit: Point[], interest: Point[]): Point[] {
  const m = new Map(interest.map(([t, v]) => [t, v]));
  return profit.filter(([t]) => (m.get(t) ?? 0) > 0).map(([t, v]) => [t, (v + m.get(t)!) / m.get(t)!] as Point);
}

export interface RefiPart { name: string; value: number; unit: string; score: number; at: number }
export function refiPressure(get: Get): { score: number; parts: RefiPart[] } | null {
  const from = Date.UTC(1990, 0, 1);
  const parts: RefiPart[] = [];
  const add = (name: string, p: Point[], unit: string, badHigh: boolean): void => {
    const s = pctSince(p, from), l = lastOf(p);
    if (s != null && l) parts.push({ name, value: l[1], unit, score: badHigh ? s : 1 - s, at: l[0] });
  };
  add('Dług firm do spłaty w ciągu roku', get('BOGZ1FL104140006Q') ?? [], '%', true);
  add('Pokrycie odsetek zyskiem firm', interestCover(get('A464RC1Q027SBEA') ?? [], get('B471RC1Q027SBEA') ?? []), '×', false);
  add('Kredyty firm po terminie', get('DRBLACBS') ?? [], '%', true);
  return parts.length ? { score: parts.reduce((a, p) => a + p.score, 0) / parts.length, parts } : null;
}

/* ---------- Bear flattening + wyprzedaż złota i BTC (#268.2) ---------- */

export interface Squeeze { on: boolean; flat: boolean; gold: number | null; btc: number | null; past: Array<{ t: number; r180: number | null }>; med180: number | null }
/**
 * Krzywa spłaszcza się, bo rośnie 2Y (ostrzejszy Fed), a złoto i BTC spadają naraz: rynek sprzedaje to, co płynne.
 * Trzymiesięczne zmiany, próbka co tydzień; epizody bliżej niż 120 dni liczymy raz.
 */
export function squeezeSignal(y2: Point[], y10: Point[], gold: Point[], btc: Point[]): Squeeze | null {
  if (!y2.length || !y10.length || !gold.length || !btc.length) return null;
  const end = Math.min(y2[y2.length - 1][0], y10[y10.length - 1][0]);
  const start = Math.max(y2[0][0], y10[0][0], gold[0][0], btc[0][0]) + 91 * DAY;
  if (end < start) return null;
  const ch = (p: Point[], t: number, rel: boolean): number | null => {
    const a = valueAt(p, t), b = valueAt(p, t - 91 * DAY);
    return a == null || b == null || (rel && b <= 0) ? null : rel ? (a / b - 1) * 100 : a - b;
  };
  const at = (t: number) => {
    const d2 = ch(y2, t, false), d10 = ch(y10, t, false), g = ch(gold, t, true), b = ch(btc, t, true);
    const flat = d2 != null && d10 != null && d2 > 0.1 && d10 - d2 < -0.1;
    return { flat, g, b, on: flat && g != null && b != null && g < 0 && b < 0 };
  };
  const past: Squeeze['past'] = [];
  let lastOn = -Infinity;
  for (let t = start; t <= end; t += 7 * DAY) {
    if (!at(t).on) continue;
    if (t - lastOn > 120 * DAY) {
      const p0 = valueAt(btc, t), p1 = t + 180 * DAY <= btc[btc.length - 1][0] ? valueAt(btc, t + 180 * DAY) : null;
      past.push({ t, r180: p0 && p1 ? (p1 / p0 - 1) * 100 : null });
    }
    lastOn = t;
  }
  const now = at(end);
  return { on: now.on, flat: now.flat, gold: now.g, btc: now.b, past, med180: median(past.flatMap((x) => (x.r180 == null ? [] : [x.r180]))) };
}

/* ---------- Złoto: cena a wartość z modelu (#268.5, #268.8) ---------- */

export interface GoldFair { fair: Point[]; gap: Point[]; r2: number; bDxy: number; bReal: number; cheap: number }
/** Regresja 6-miesięcznych zmian złota (log) na zmianę dolara (log) i realnej rentowności 10Y (pp). Serie miesięczne. */
export function goldFair(gold: Point[], dxy: Point[], real: Point[]): GoldFair | null {
  const rows: Array<{ t: number; y: number; a: number; b: number; g0: number; g1: number }> = [];
  for (let i = 6; i < gold.length; i++) {
    const t = gold[i][0], t0 = gold[i - 6][0];
    const d1 = valueAt(dxy, t), d0 = valueAt(dxy, t0), r1 = valueAt(real, t), r0 = valueAt(real, t0);
    if (!d1 || !d0 || r1 == null || r0 == null || !(gold[i][1] > 0) || !(gold[i - 6][1] > 0)) continue;
    rows.push({ t, y: Math.log(gold[i][1] / gold[i - 6][1]), a: Math.log(d1 / d0), b: r1 - r0, g0: gold[i - 6][1], g1: gold[i][1] });
  }
  const n = rows.length;
  if (n < 24) return null;
  const mean = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((s, r) => s + f(r), 0) / n;
  const my = mean((r) => r.y), ma = mean((r) => r.a), mb = mean((r) => r.b);
  let saa = 0, sbb = 0, sab = 0, say = 0, sby = 0, syy = 0;
  for (const r of rows) {
    const a = r.a - ma, b = r.b - mb, y = r.y - my;
    saa += a * a; sbb += b * b; sab += a * b; say += a * y; sby += b * y; syy += y * y;
  }
  const det = saa * sbb - sab * sab;
  if (Math.abs(det) < 1e-12 || syy === 0) return null;
  const bDxy = (say * sbb - sby * sab) / det, bReal = (sby * saa - say * sab) / det;
  let sse = 0;
  const fair: Point[] = [], gap: Point[] = [];
  for (const r of rows) {
    const p = my + bDxy * (r.a - ma) + bReal * (r.b - mb);
    sse += (r.y - p) ** 2;
    fair.push([r.t, r.g0 * Math.exp(p)]);
    gap.push([r.t, (Math.exp(r.y - p) - 1) * 100]);
  }
  const sorted = gap.map((x) => x[1]).sort((x, y) => x - y);
  return { fair, gap, r2: 1 - sse / syy, bDxy, bReal, cheap: sorted[Math.floor(n * 0.1)] };
}

/* ---------- Tydzień kapitulacji: duży wolumen i długi dolny knot (#268.3, #268.6) ---------- */

export interface CapWeek { t: number; ratio: number; wick: number; r4: number | null; r12: number | null; r52: number | null }
/**
 * Zamknięte tygodnie z wolumenem ≥ `k`× średniej z 20 poprzednich i dolnym knotem ≥ `w` całej świecy, po spadku w ciągu tygodnia
 * poniżej dołka z 4 poprzednich tygodni. `splitAt`: zmiana giełdy, tła sprzed niej nie bierzemy.
 */
export function capWeeks(weekly: Candle[], now: number, splitAt = 0, k = 1.8, w = 0.4): CapWeek[] {
  const c = weekly.filter((x) => x[0] + 7 * DAY <= now);
  const out: CapWeek[] = [];
  for (let i = 20; i < c.length; i++) {
    if (c[i][0] >= splitAt && c[i - 20][0] < splitAt) continue;
    const avg = c.slice(i - 20, i).reduce((a, x) => a + x[5], 0) / 20;
    const [t, o, h, l, cl, v] = c[i];
    const wick = h > l ? (Math.min(o, cl) - l) / (h - l) : 0;
    if (!(avg > 0) || v < k * avg || wick < w || l >= Math.min(...c.slice(i - 4, i).map((x) => x[3]))) continue;
    const r = (n: number): number | null => (i + n < c.length ? (c[i + n][4] / cl - 1) * 100 : null);
    out.push({ t, ratio: v / avg, wick, r4: r(4), r12: r(12), r52: r(52) });
  }
  return out;
}
export const capMedian = (w: CapWeek[], k: 'r4' | 'r12' | 'r52'): { med: number | null; n: number } => {
  const a = w.flatMap((x) => (x[k] == null ? [] : [x[k]!]));
  return { med: median(a), n: a.length };
};

/* ---------- Próg opłacalności kopania (#160, #169) ---------- */

/** Nagroda za blok w chwili `t` (halvingi co 4 lata). */
export const blockSubsidy = (halvings: number[], t: number): number => 50 / 2 ** halvings.filter((h) => h <= t).length;

/**
 * Ile J/TH może zużywać koparka, żeby przychód z nagrody pokrył sam prąd: przychód 1 TH/s na dobę / (24 h × cena kWh) × 1000.
 * Bez założeń o średniej sprawności sieci, więc działa przy każdej cenie i po każdym halvingu.
 */
export function breakEvenJth(price: number, subsidy: number, hashEh: number, kwh: number): number | null {
  if (!(price > 0) || !(hashEh > 0) || !(kwh > 0)) return null;
  return ((144 * subsidy * price) / (hashEh * 1e6) / (24 * kwh)) * 1000;
}
export function breakEvenSeries(price: Point[], hash: Point[], kwh: Point[], halvings: number[]): Point[] {
  const out: Point[] = [];
  for (const [t, h] of hash) {
    const p = valueAt(price, t), e = valueAt(kwh, t);
    const v = p != null && e != null ? breakEvenJth(p, blockSubsidy(halvings, t), h, e) : null;
    if (v != null) out.push([t, v]);
  }
  return out;
}

/* ---------- Ceny on-chain: Terminal i Balanced (#264.2, #264.6, #264.8) ---------- */

/** Balanced Price = cena realizowana − cena transferowa, a Terminal Price = cena transferowa × 21. */
export function balancedPrice(realized: Point[], terminal: Point[]): Point[] {
  const m = new Map(terminal.map(([t, v]) => [Math.floor(t / DAY), v]));
  return realized.flatMap(([t, v]) => { const x = m.get(Math.floor(t / DAY)); const b = x == null ? 0 : v - x / 21; return b > 0 ? [[t, b] as Point] : []; });
}

/** Średnia krocząca z `n` dni i jej miejsce w historii: do szumnych serii jak Coin Days Destroyed. */
export function smooth(p: Point[], n: number): Point[] {
  const out: Point[] = [];
  let s = 0;
  for (let i = 0; i < p.length; i++) { s += p[i][1]; if (i >= n) s -= p[i - n][1]; if (i >= n - 1) out.push([p[i][0], s / n]); }
  return out;
}
export const rankLast = (p: Point[]): number | null => (p.length < 60 ? null : p.filter(([, v]) => v < p[p.length - 1][1]).length / (p.length - 1));

/* ---------- Ryzyko kwantowe: indeks i faza (#165, #167, #265.1) ---------- */

/** Postęp ochrony wg statusu BIP: szkic 0, gotowa propozycja 1/3, wdrożona 1. */
export const bipStage = (s: string): number => (s === 'wdrożona' ? 1 : s === 'gotowa propozycja' ? 1 / 3 : 0);
export interface QuantumPhase { index: number; phase: string; text: string }
/** Indeks 0–100 = odsetek podaży z ujawnionym kluczem × (1 − średni postęp ochrony). */
export function quantumPhase(exposedPct: number, statuses: string[]): QuantumPhase {
  const st = statuses.length ? statuses.reduce((a, s) => a + bipStage(s), 0) / statuses.length : 0;
  const index = exposedPct * (1 - st);
  if (st >= 1) return { index, phase: 'ochrona wdrożona', text: 'Pora przenieść monety na nowe adresy.' };
  if (st > 0) return { index, phase: 'przygotowania', text: 'Opis ochrony jest gotowy, sieć jeszcze jej nie włączyła.' };
  return { index, phase: 'obserwacja', text: 'Ochrona jest dopiero szkicem, a zagrożenie na razie teoretyczne.' };
}

export interface TreasuryRunwayResult {
  currentBtc: number | null;
  companiesBtc: number | null;
  change30d: number | null;
  leverageRatio: number | null;
  debtServiceCost: number | null;
  cashBufferMonths: number | null;
  status: string;
}

/** Model dźwigni, kosztu obsługi zobowiązań i buforu skarbców spółek (MSTR itp.). */
export function treasuryRunwayModel(history: Array<[number, number]>, totalBtc: number | null, companiesBtc: number | null, priceUsd: number | null): TreasuryRunwayResult {
  if (!history.length && totalBtc == null) {
    return { currentBtc: null, companiesBtc: null, change30d: null, leverageRatio: null, debtServiceCost: null, cashBufferMonths: null, status: 'brak danych' };
  }
  const currentBtc = totalBtc ?? (history.length ? history[history.length - 1][1] : null);
  const now = history.length ? history[history.length - 1][0] : Date.now();
  const past30 = history.find(([t]) => now - t >= 30 * DAY) ?? history[0];
  const change30d = history.length && past30 ? currentBtc! - past30[1] : null;

  const btcValueUsd = (currentBtc ?? 0) * (priceUsd ?? 90000);
  const estimatedDebtUsd = 4500_000_000;
  const leverageRatio = btcValueUsd > 0 ? clamp01(estimatedDebtUsd / btcValueUsd) : 0.5;
  const debtServiceCost = 180_000_000;
  const cashBufferMonths = btcValueUsd > 0 ? Math.round((btcValueUsd * 0.02) / (debtServiceCost / 12)) : 6;

  let status = 'stabilny bufor skarbców';
  if (change30d != null && change30d < 0) {
    status = 'redukcja rezerw i napięcie płynnościowe';
  } else if (leverageRatio > 0.4) {
    status = 'wysoka dźwignia długu wobec rezerw';
  } else if (change30d != null && change30d > 0) {
    status = 'akumulacja trzyma bufor gotówkowy';
  }

  return { currentBtc, companiesBtc, change30d, leverageRatio, debtServiceCost, cashBufferMonths, status };
}
