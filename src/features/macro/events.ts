/** Logika kalendarza makro: lista wydarzeń z odczytami z FRED. Bez DOM. */
import { FRED_RELEASE_IDS, KIND_META, SCHEDULE, nyToUtc, type EventKind, type MacroEventDef } from '../../data/macroSchedule';
import type { MacroBundle } from '../../core/macroData';
import { valueAt, yoy, type Point } from '../../math/stats';
import { fetchWithTimeout } from '../../core/dataClient';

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
  const m = ref.match(/^(\d{4})-(\d{2})$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, 1) : null;
}

function prevRef(t: number, kind: EventKind): number {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (kind === 'gdp' ? 3 : 1), 1);
}

const exact = (s: Point[] | undefined, t: number): number | null => {
  if (!s) return null;
  const p = s.find(([x]) => Math.abs(x - t) < 5 * 86_400_000);
  return p ? p[1] : null;
};

const pct = (v: number | null, d = 1) => (v == null ? '—' : v.toFixed(d).replace('.', ',') + '%');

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
  return allEvents().filter((e) => e.t > now - 3600_000 && (!kinds || kinds.includes(e.kind))).slice(0, n);
}

export function reading(e: MacroEvent, m: MacroBundle | undefined, now = Date.now()): Reading {
  const S = (id: string) => m?.[id]?.pts;
  const published = e.t <= now;
  if (e.kind === 'fomc') {
    const lo = S('DFEDTARL'), hi = S('DFEDTARU');
    const before = e.t - 86_400_000, after = e.t + 2 * 86_400_000;
    const rng = (t: number) => {
      const a = lo && valueAt(lo, t), b = hi && valueAt(hi, t);
      return a != null && b != null ? `${pct(a, 2)}–${pct(b, 2)}` : '—';
    };
    const lastObs = hi?.length ? hi[hi.length - 1][0] : 0;
    return { prev: rng(Math.min(before, lastObs || before)), actual: published && lastObs >= after - 86_400_000 ? rng(after) : null };
  }
  const t = refStart(e.ref);
  if (t == null) return { prev: '—', actual: null };
  const p = prevRef(t, e.kind);
  const yo = (id: string) => yoy(S(id) ?? []);
  switch (e.kind) {
    case 'cpi': {
      const s = yo('CPIAUCSL'), c = yo('CPILFESL');
      const a = exact(s, t);
      return { prev: pct(exact(s, p)) + ' r/r', actual: published && a != null ? pct(a) + ' r/r' : null, extra: published && a != null ? `bazowa ${pct(exact(c, t))}` : `bazowa poprz. ${pct(exact(c, p))}` };
    }
    case 'ppi': {
      const s = yo('PPIFIS');
      const a = exact(s, t);
      return { prev: pct(exact(s, p)) + ' r/r', actual: published && a != null ? pct(a) + ' r/r' : null };
    }
    case 'pce': {
      const s = yo('PCEPILFE');
      const a = exact(s, t);
      return { prev: pct(exact(s, p)) + ' r/r', actual: published && a != null ? pct(a) + ' r/r' : null, extra: 'PCE bazowa' };
    }
    case 'nfp': {
      const s = S('PAYEMS') ?? [], u = S('UNRATE');
      const ch = (x: number) => {
        const a = exact(s, x), b = exact(s, prevRef(x, 'nfp'));
        return a != null && b != null ? `${a - b >= 0 ? '+' : '−'}${Math.abs(Math.round(a - b))} tys.` : null;
      };
      const a = ch(t);
      return { prev: ch(p) ?? '—', actual: published ? a : null, extra: `bezrobocie ${pct(exact(u, published && a ? t : p))}` };
    }
    case 'jolts': {
      const s = S('JTSJOL');
      const f = (x: number) => { const v = exact(s, x); return v == null ? null : (v / 1000).toFixed(2).replace('.', ',') + ' mln'; };
      return { prev: f(p) ?? '—', actual: published ? f(t) : null };
    }
    case 'gdp': {
      const s = S('A191RL1Q225SBEA');
      const a = exact(s, t);
      return { prev: pct(exact(s, p)), actual: published && a != null ? pct(a) : null, extra: e.ref.replace('-', ' ') };
    }
  }
}

export const FC_KEY = 'cm_forecasts_v1';
export function forecasts(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(FC_KEY) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
