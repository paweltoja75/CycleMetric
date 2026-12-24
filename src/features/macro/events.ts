/** Logika kalendarza makro: lista wydarzeń z odczytami z FRED. Bez DOM. */
import { FRED_RELEASE_IDS, KIND_META, MINOR_KINDS, SCHEDULE, nyToUtc, type EventKind, type MacroEventDef } from '../../data/macroSchedule';
import type { MacroBundle } from '../../core/macroData';
import { typicalPub } from '../../math/policyStance';
import { valueAt, yoy, type Point } from '../../math/stats';
import { fetchWithTimeout } from '../../core/dataClient';
import { feedForecast } from '../../core/macroForecast';

export interface MacroEvent extends MacroEventDef {
  id: string;
  t: number;
  title: string;
  short: string;
}

export interface Reading {
  prev: string;
  actual: string | null;
  extra?: string;
}

const REL_KEY = 'cm_rel_dates_v1';

function refStart(ref: string): number | null {
  if (!ref) return null;
  const q = ref.match(/^(\d{4})-Q(\d)$/);
  if (q) return Date.UTC(+q[1], (+q[2] - 1) * 3, 1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ref)) return Date.parse(ref + 'T00:00:00Z');
  const m = ref.match(/^(\d{4})-(\d{2})$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, 1) : null;
}

function prevRef(t: number, kind: EventKind): number {
  if (kind === 'claims') return t - 7 * 86_400_000;
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (kind === 'gdp' || kind === 'eci' ? 3 : 1), 1);
}

const exact = (s: Point[] | undefined, t: number): number | null => {
  if (!s) return null;
  const p = s.find(([x]) => Math.abs(x - t) < 5 * 86_400_000);
  return p ? p[1] : null;
};

const pct = (v: number | null, d = 1) => (v == null ? '—' : v.toFixed(d).replace(/^-(0[.,]?0*)$/, '$1').replace('.', ',').replace('-', '−') + '%');

export function extraDates(): MacroEventDef[] {
  try {
    return JSON.parse(localStorage.getItem(REL_KEY) || '[]') as MacroEventDef[];
  } catch {
    return [];
  }
}

/** Z kluczem FRED: dociąga przyszłe terminy publikacji, których nie ma w stałym harmonogramie. */
export async function loadReleaseDates(key: string): Promise<void> {
  if (!key) return;
  const today = new Date().toISOString().slice(0, 10);
  const out: MacroEventDef[] = [];
  await Promise.all(
    (Object.entries(FRED_RELEASE_IDS) as Array<[EventKind, number]>).map(async ([kind, id]) => {
      try {
        const url = `https://api.stlouisfed.org/fred/release/dates?release_id=${id}&api_key=${encodeURIComponent(key)}&file_type=json&realtime_start=${today}&include_release_dates_with_no_data=true&sort_order=asc&limit=40`;
        const j = (await fetchWithTimeout(url, 10000).then((r) => r.json())) as { release_dates?: Array<{ date: string }> };
        const last = SCHEDULE.filter((e) => e.kind === kind).map((e) => e.date).sort().pop() ?? '';
        for (const r of j.release_dates ?? []) if (r.date > last) out.push({ kind, date: r.date, time: kind === 'jolts' ? '10:00' : '08:30', ref: '' });
      } catch {
        /* zostaje stały harmonogram */
      }
    }),
  );
  if (out.length) localStorage.setItem(REL_KEY, JSON.stringify(out));
}

export function allEvents(): MacroEvent[] {
  return [...SCHEDULE, ...extraDates()]
    .map((e) => ({
      ...e,
      id: `${e.kind}-${e.date}`,
      t: nyToUtc(e.date, e.time),
      title: KIND_META[e.kind].title,
      short: KIND_META[e.kind].short,
    }))
    .sort((a, b) => a.t - b.t);
}

export function upcoming(n: number, now = Date.now(), kinds?: EventKind[]): MacroEvent[] {
  return allEvents().filter((e) => e.t > now - 3600_000 && (kinds ? kinds.includes(e.kind) : !MINOR_KINDS.includes(e.kind))).slice(0, n);
}

/** Liczby odczytu w naturalnej jednostce: % r/r (CPI, PPI, PCE bazowa), % m/m (sprzedaż), % kw/kw (ECI), tys. (NFP, zasiłki), mln etatów (JOLTS), % (PKB, górna granica stóp). */
export interface ReadingNum { prev: number | null; actual: number | null }

const PREV_KEY = 'cm_gdp_prev_v1';
const gdpPrev = (): Record<string, number> => {
  try { return JSON.parse(localStorage.getItem(PREV_KEY) || '{}') as Record<string, number>; } catch { return {}; }
};

/**
 * PKB za ten sam kwartał wychodzi trzy razy, a FRED trzyma tylko najnowszą wersję. Dlatego przed publikacją
 * zapamiętujemy szacunek, który za chwilę zostanie zastąpiony („poprzednio” po publikacji).
 */
export function rememberGdp(m: MacroBundle | undefined, now = Date.now()): void {
  const s = m?.A191RL1Q225SBEA;
  const e = allEvents().find((x) => x.kind === 'gdp' && x.t > now);
  const t = e && refStart(e.ref);
  if (!s || !e || t == null || s.fetchedAt >= e.t) return;
  const v = exact(s.pts, t) ?? exact(s.pts, prevRef(t, 'gdp'));
  if (v == null || gdpPrev()[e.id] === v) return;
  try { localStorage.setItem(PREV_KEY, JSON.stringify({ [e.id]: v, ...Object.fromEntries(Object.entries(gdpPrev()).filter(([k]) => k !== e.id).slice(0, 5)) })); } catch { /* brak miejsca */ }
}

/** Pierwszy (wstępny) odczyt PKB za kwartał; dwa kolejne, miesiąc i dwa później, to rewizje. */
const firstGdp = (t: number, ref: number): boolean => t < typicalPub('gdp', ref) + 20 * 86_400_000;

function gdpNum(e: MacroEvent, t: number, m: MacroBundle | undefined, now: number): ReadingNum {
  const s = m?.A191RL1Q225SBEA;
  const cur = exact(s?.pts, t);
  const first = firstGdp(e.t, t);
  const quarterAgo = exact(s?.pts, prevRef(t, 'gdp'));
  if (e.t > now) return { prev: first ? quarterAgo : cur ?? quarterAgo, actual: null };
  const old = gdpPrev()[e.id] ?? feedForecast(e.id)?.p ?? null;
  const prev = old ?? (first ? quarterAgo : null);
  // rewizja: póki FRED pokazuje starą liczbę, czekamy; bez zmian po 6 godzinach = odczyt potwierdził szacunek
  const age = (s?.fetchedAt ?? 0) - e.t;
  const fresh = first || age > 6 * 3600_000 || (age > 0 && old != null && cur !== old);
  return { prev, actual: fresh ? cur : null };
}

export function readingNum(e: MacroEvent, m: MacroBundle | undefined, now = Date.now()): ReadingNum {
  const S = (id: string) => m?.[id]?.pts;
  const published = e.t <= now;
  if (e.kind === 'fomc') {
    const hi = S('DFEDTARU');
    const lastObs = hi?.length ? hi[hi.length - 1][0] : 0;
    const after = e.t + 2 * 86_400_000;
    return {
      prev: hi ? valueAt(hi, Math.min(e.t - 86_400_000, lastObs || e.t)) : null,
      actual: published && hi && lastObs >= after - 86_400_000 ? valueAt(hi, after) : null,
    };
  }
  const t = refStart(e.ref);
  if (t == null) return { prev: null, actual: null };
  if (e.kind === 'gdp') return gdpNum(e, t, m, now);
  const p = prevRef(t, e.kind);
  /** Zmiana w % względem poprzedniego okresu. */
  const step = (id: string, x: number): number | null => { const a = exact(S(id), x), b = exact(S(id), prevRef(x, e.kind)); return a != null && b ? (a / b - 1) * 100 : null; };
  const val = (x: number): number | null => {
    switch (e.kind) {
      case 'ccpi': return exact(yoy(S('CPILFESL') ?? []), x);
      case 'unrate': return exact(S('UNRATE'), x);
      case 'wages': return exact(yoy(S('CES0500000003') ?? []), x);
      case 'retail': return step('RSAFS', x);
      case 'eci': return step('ECIALLCIV', x);
      case 'claims': { const v = exact(S('ICSA'), x); return v == null ? null : v / 1000; }
      case 'cpi': return exact(yoy(S('CPIAUCSL') ?? []), x);
      case 'ppi': return exact(yoy(S('PPIFIS') ?? []), x);
      case 'pce': return exact(yoy(S('PCEPILFE') ?? []), x);
      case 'nfp': { const a = exact(S('PAYEMS'), x), b = exact(S('PAYEMS'), prevRef(x, 'nfp')); return a != null && b != null ? Math.round(a - b) : null; }
      default: { const v = exact(S('JTSJOL'), x); return v == null ? null : v / 1000; }
    }
  };
  // termin dalej niż jeden okres naprzód: „poprzednio” to ostatni znany odczyt
  let last = val(p);
  for (let x = p, i = 0; last == null && !published && i < 4; i++) last = val((x = prevRef(x, e.kind)));
  // gdy brakuje bazy sprzed roku (CPI za październik 2025 nie wyszło przez zamknięcie rządu), bierzemy „poprzednio” z kalendarza
  const fp = feedForecast(e.id);
  return { prev: last ?? (fp && fp.u !== 'mm' ? fp.p : null), actual: published ? val(t) : null };
}

/** Liczba w zapisie z ekranu, np. „2,9% r/r”, „+64 tys.”, „7,66 mln”. */
export function fmtReading(kind: EventKind, v: number | null): string {
  if (v == null) return '—';
  switch (kind) {
    case 'nfp': return `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))} tys.`;
    case 'jolts': return v.toFixed(2).replace('.', ',') + ' mln';
    case 'claims': return `${Math.round(v)} tys.`;
    case 'retail': return pct(v) + ' m/m';
    case 'eci': return pct(v) + ' kw/kw';
    case 'gdp': case 'unrate': return pct(v);
    case 'fomc': return pct(v, 2);
    default: return pct(v) + ' r/r';
  }
}

export function reading(e: MacroEvent, m: MacroBundle | undefined, now = Date.now()): Reading {
  const n = readingNum(e, m, now);
  const out: Reading = { prev: fmtReading(e.kind, n.prev), actual: n.actual == null ? null : fmtReading(e.kind, n.actual) };
  if (e.kind === 'fomc') {
    // przedział stóp: dolna granica jest zawsze 0,25 pp niżej
    const rng = (v: number | null) => (v == null ? '—' : `${pct(v - 0.25, 2)}–${pct(v, 2)}`);
    return { prev: rng(n.prev), actual: n.actual == null ? null : rng(n.actual) };
  }
  const t = refStart(e.ref);
  if (t == null) return out;
  if (e.kind === 'pce') out.extra = 'PCE bazowa';
  else if (e.kind === 'gdp') out.extra = e.ref.replace('-', ' ');
  return out;
}

export interface Forecast { value: number; src: 'Twoja' | 'rynek' | 'GDPNow' }

/** Liczba wpisana ręcznie, np. „2,9%”, „+64 tys.”. */
export function parseForecast(txt: string | undefined): number | null {
  const x = txt?.replace(/−/g, '-').replace(',', '.').match(/-?\d+(\.\d+)?/);
  return x ? Number(x[0]) : null;
}

/** Dane, dla których konsensus jest m/m, a aplikacja pokazuje r/r: indeks do przeliczenia. */
const MM_INDEX: Partial<Record<EventKind, string>> = { pce: 'PCEPILFE', ppi: 'PPIFIS', ccpi: 'CPILFESL', wages: 'CES0500000003' };

/** Prognoza: Twoja notatka, potem konsensus rynku z kalendarza, a dla pierwszego odczytu PKB model GDPNow (Atlanta Fed). */
export function forecastOf(e: MacroEvent, m: MacroBundle | undefined): Forecast | null {
  const own = parseForecast(forecasts()[e.id]);
  if (own != null) return { value: own, src: 'Twoja' };
  const f = feedForecast(e.id);
  const t = refStart(e.ref);
  if (f?.f != null) {
    if (f.u !== 'mm') return { value: f.f, src: 'rynek' };
    // konsensus m/m przeliczamy na r/r z indeksu, bo aplikacja pokazuje r/r
    const s = m?.[MM_INDEX[e.kind] ?? '']?.pts;
    if (t != null && s) {
      const d = new Date(t);
      const a = exact(s, prevRef(t, e.kind)), y = exact(s, Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), 1));
      if (a && y) return { value: ((a * (1 + f.f / 100)) / y - 1) * 100, src: 'rynek' };
    }
  }
  if (e.kind === 'gdp' && t != null && firstGdp(e.t, t)) {
    const v = exact(m?.GDPNOW?.pts, t);
    if (v != null) return { value: v, src: 'GDPNow' };
  }
  return null;
}

/** Kiedy wyszły dane za dany okres (pierwsza publikacja z kalendarza). */
export function pubDates(): (kind: EventKind, ref: number) => number | null {
  const by = new Map<string, number>();
  for (const e of allEvents()) {
    const t = refStart(e.ref);
    if (t == null || (e.kind === 'gdp' && !firstGdp(e.t, t))) continue;
    if (!by.has(e.kind + t)) by.set(e.kind + t, e.t);
  }
  return (kind, ref) => by.get(kind + ref) ?? null;
}

export const FC_KEY = 'cm_forecasts_v1';
export function forecasts(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(FC_KEY) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
