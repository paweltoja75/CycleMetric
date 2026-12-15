/**
 * CVDD (Cumulative Value Days Destroyed) z API Bitbo. Wymaga własnego klucza
 * użytkownika (plan Bitbo Pro++). Klucz jest wpisywany w aplikacji i zostaje
 * tylko w pamięci telefonu, nigdy w repozytorium.
 */
export const CVDD_KEY = 'cm_bitbo_key';
const CACHE = 'cm_cvdd_v1';
const TTL = 12 * 3600_000;

export interface CvddPoint {
  t: number;
  v: number;
}

export function getCvddKey(): string {
  try {
    return localStorage.getItem(CVDD_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setCvddKey(k: string): void {
  try {
    if (k.trim()) localStorage.setItem(CVDD_KEY, k.trim());
    else localStorage.removeItem(CVDD_KEY);
    localStorage.removeItem(CACHE);
  } catch {
    /* brak miejsca */
  }
}

export function parseCvdd(json: unknown): CvddPoint[] {
  const rows = (json as { data?: unknown[] })?.data;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => (Array.isArray(r) ? { t: Date.parse(`${r[0]}T00:00:00Z`), v: Number(r[1]) } : null))
    .filter((p): p is CvddPoint => !!p && Number.isFinite(p.t) && Number.isFinite(p.v) && p.v > 0)
    .sort((a, b) => a.t - b.t);
}

export function cachedCvdd(): { pts: CvddPoint[]; at: number } | null {
  try {
    const raw = localStorage.getItem(CACHE);
    return raw ? (JSON.parse(raw) as { pts: CvddPoint[]; at: number }) : null;
  } catch {
    return null;
  }
}

/** Pobiera CVDD od 2011-08-06. Zwraca błąd czytelny dla użytkownika. */
export async function loadCvdd(force = false): Promise<{ pts: CvddPoint[]; error?: string }> {
  const key = getCvddKey();
  if (!key) return { pts: [], error: 'Brak klucza API Bitbo.' };
  const c = cachedCvdd();
  if (!force && c && Date.now() - c.at < TTL && c.pts.length) return { pts: c.pts };
  const end = new Date().toISOString().slice(0, 10);
  const url = `https://charts.bitbo.io/api/v1/cvdd/?start_date=2011-08-06&end_date=${end}&api_key=${encodeURIComponent(key)}`;
  try {
    // Bitbo przyjmuje klucz w parametrze api_key (wg przykładu cURL w dokumentacji).
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return { pts: c?.pts ?? [], error: `Bitbo odpowiedziało błędem ${res.status}${res.status === 401 || res.status === 403 ? ' (sprawdź klucz)' : ''}.` };
    const pts = parseCvdd(await res.json());
    if (!pts.length) return { pts: c?.pts ?? [], error: 'Bitbo zwróciło puste dane.' };
    try {
      localStorage.setItem(CACHE, JSON.stringify({ pts, at: Date.now() }));
    } catch {
      /* za dużo danych */
    }
    return { pts };
  } catch {
    return { pts: c?.pts ?? [], error: 'Brak połączenia z Bitbo.' };
  }
}
