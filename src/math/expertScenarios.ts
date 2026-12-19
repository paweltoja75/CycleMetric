/**
 * Scenariusze ekspertów z warunkami liczonymi na danych aplikacji.
 * Automaty filmów i artykułów zapisują przy każdym scenariuszu „jeśli → to” kierunek (byczy/niedźwiedzi)
 * i mierzalne warunki z listy src/data/scenarioMetrics.json (np. cpi_rr > 3,5). Tutaj liczymy:
 * - bliskość warunku: 1 = spełniony, 0 = daleko (odległość ≥ skala miernika),
 * - bliskość scenariusza: średnia bliskości jego warunków,
 * - kierunek rynku: udział scenariuszy byczych w sumie bliskości (byczy + niedźwiedzi).
 * To nie jest prawdopodobieństwo statystyczne, tylko miara, jak blisko dane są warunków ekspertów.
 */
import catalog from '../data/scenarioMetrics.json';

export interface MetricMeta { m: string; n: string; u: string; skala: number; wzgl?: boolean }
export const METRICS: MetricMeta[] = (catalog as { mierniki: MetricMeta[] }).mierniki;
const BY_KEY = new Map(METRICS.map((x) => [x.m, x]));

export interface Cond { m: string; op: '>' | '<'; prog: number }
export type Direction = 'byczy' | 'niedzwiedzi' | 'neutralny';
export interface ExpertScenario { jesli: string; to: string; kierunek: Direction; mierniki: Cond[] }

export type Values = Record<string, number | null | undefined>;

const dirOf = (s: unknown): Direction => {
  const x = String(s ?? '').toLowerCase().replace('ź', 'z');
  return x.startsWith('bycz') ? 'byczy' : x.startsWith('niedz') ? 'niedzwiedzi' : 'neutralny';
};

/** Sprawdza surowe scenariusze z feedu: tylko znane mierniki, operator > lub <, liczba progu. */
export function parseScenarios(raw: unknown): ExpertScenario[] {
  if (!Array.isArray(raw)) return [];
  const out: ExpertScenario[] = [];
  for (const r of raw.slice(0, 6)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const conds = (Array.isArray(o.mierniki) ? o.mierniki : [])
      .map((c) => c as Record<string, unknown>)
      .filter((c) => BY_KEY.has(String(c?.m)) && (c.op === '>' || c.op === '<') && Number.isFinite(Number(c.prog)))
      .slice(0, 4)
      .map((c) => ({ m: String(c.m), op: c.op as '>' | '<', prog: Number(c.prog) }));
    const jesli = String(o.jesli ?? '').trim(), to = String(o.to ?? '').trim();
    if (!jesli && !to) continue;
    out.push({ jesli, to, kierunek: dirOf(o.kierunek), mierniki: conds });
  }
  return out;
}

/** 1 = warunek spełniony; maleje liniowo do 0, gdy wartość jest o „skalę” miernika od progu. */
export function closeness(c: Cond, v: number | null | undefined): number | null {
  const meta = BY_KEY.get(c.m);
  if (!meta || v == null || !Number.isFinite(v)) return null;
  const gap = c.op === '>' ? c.prog - v : v - c.prog;
  if (gap <= 0) return 1;
  const dist = meta.wzgl ? gap / Math.max(Math.abs(c.prog), 1e-9) : gap;
  return Math.max(0, 1 - dist / meta.skala);
}

export interface ScenarioState {
  /** średnia bliskość znanych warunków, 0–1 */
  score: number;
  met: number;
  known: number;
  total: number;
  /** zmiana bliskości względem danych sprzed 30 dni (dodatnia = zbliża się) */
  trend: number | null;
}

export function scenarioState(s: ExpertScenario, now: Values, prev?: Values): ScenarioState | null {
  const cs = s.mierniki.map((c) => closeness(c, now[c.m]));
  const known = cs.filter((x): x is number => x != null);
  if (!known.length) return null;
  const score = known.reduce((a, b) => a + b, 0) / known.length;
  let trend: number | null = null;
  if (prev) {
    // brak wartości sprzed 30 dni = bez zmiany (bierzemy dzisiejszą)
    const ps = s.mierniki.map((c, i) => (cs[i] == null ? null : closeness(c, prev[c.m] ?? now[c.m]))).filter((x): x is number => x != null);
    if (ps.length) trend = score - ps.reduce((a, b) => a + b, 0) / ps.length;
  }
  return { score, met: known.filter((x) => x >= 1).length, known: known.length, total: s.mierniki.length, trend };
}

export function stateLabel(st: ScenarioState): string {
  if (st.met === st.total) return 'warunki spełnione';
  if (st.score >= 0.75) return 'blisko';
  if (st.score >= 0.4) return 'w połowie drogi';
  return 'daleko';
}

export interface Outlook { bull: number; bear: number; n: number; share: number | null; label: string }

/** Kierunek rynku według scenariuszy ekspertów: udział bliskości scenariuszy byczych w byczych + niedźwiedzich. */
export function outlook(items: Array<{ s: ExpertScenario; st: ScenarioState | null }>): Outlook {
  let bull = 0, bear = 0, n = 0;
  for (const { s, st } of items) {
    if (!st || s.kierunek === 'neutralny') continue;
    n++;
    if (s.kierunek === 'byczy') bull += st.score; else bear += st.score;
  }
  const share = bull + bear > 0 ? bull / (bull + bear) : null;
  const label = share == null ? 'Za mało scenariuszy z mierzalnymi warunkami'
    : share >= 0.6 ? 'Dane bliżej scenariuszy byczych'
      : share <= 0.4 ? 'Dane bliżej scenariuszy niedźwiedzich'
        : 'Dane pośrodku między scenariuszami';
  return { bull, bear, n, share, label };
}

/** Warunek czytelnie: „Inflacja CPI r/r > 3,5% (teraz 2,9%)”. */
export function condText(c: Cond, v: number | null | undefined): string {
  const meta = BY_KEY.get(c.m);
  const unit = meta?.u === '%' || meta?.u === 'pp' ? meta.u === '%' ? '%' : ' pp' : meta?.u === 'USD' ? ' USD' : '';
  const f = (x: number) => (Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('pl-PL') : x.toLocaleString('pl-PL', { maximumFractionDigits: 2 }));
  return `${meta?.n ?? c.m} ${c.op} ${f(c.prog)}${unit}${v == null || !Number.isFinite(v) ? ' (brak danych)' : ` (teraz ${f(v)}${unit})`}`;
}
