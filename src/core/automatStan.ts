/**
 * Stan automatu, który pisze propozycje kodu do sugestii (GitHub Actions + darmowe modele AI, bez prawa do wydawania wersji): czy ma darmowy limit, ile sugestii czeka
 * i czy darmowy dostęp nie zniknął. Plik zapisuje scripts/automat/stan_ai.py na gałęzi automat-stan. Opis: docs/automat.md.
 */
import { fetchWithTimeout } from './dataClient';

const URL_STAN = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/automat-stan/stan.json';
export const AUTOMAT_URL = 'https://github.com/paweltoja75/CycleMetric/actions/workflows/automat-sugestie.yml';
const KEY = 'cm_automat_v1';
const TTL = 30 * 60_000;
const DAY = 86_400_000;

export type Petla = 'dziala' | 'czeka' | 'platne' | 'klucz';
export interface Dostawca { stan: string; od?: string; zmniejszono?: { model: string; z: number; na: number; kiedy: string } }
export interface AutomatStan { at: string; petla: Petla; od: string; kolejka: number; propozycje?: number; dostawcy: Record<string, Dostawca>; proby?: boolean[] }
export interface AutomatInfo { cls: 'ok' | 'wa' | 'er'; label: string; text: string; alert: string | null }

const NAZWY: Record<string, string> = { gemini: 'Gemini', openrouter: 'OpenRouter', nvidia: 'NVIDIA', groq: 'Groq' };
const STANY: Record<string, string> = { ok: 'działa', limit: 'limit na dziś zużyty', przeciazony: 'przeciążony', platne: 'tylko płatny', klucz: 'klucz nie działa', brak: 'bez klucza' };

export function parseStan(j: unknown): AutomatStan | null {
  const s = j as AutomatStan | null;
  if (!s || !['dziala', 'czeka', 'platne', 'klucz'].includes(s.petla) || !Number.isFinite(Date.parse(s.at)) || !Number.isFinite(Date.parse(s.od))) return null;
  return { at: s.at, petla: s.petla, od: s.od, kolejka: Number(s.kolejka) || 0, propozycje: Number(s.propozycje) || 0, dostawcy: s.dostawcy && typeof s.dostawcy === 'object' ? s.dostawcy : {}, proby: Array.isArray(s.proby) ? s.proby : [] };
}

/** Co powiedzieć o automacie. `alert` trafia na Start: dopiero po dobie, bo pojedyncza odmowa bywa pomyłką dostawcy. */
export function automatInfo(s: AutomatStan, now = Date.now()): AutomatInfo {
  const days = Math.floor((now - Date.parse(s.od)) / DAY);
  if (now - Date.parse(s.at) > 3 * DAY) return { cls: 'wa', label: 'cisza', text: 'Automat nie odezwał się od ponad 3 dni. Sprawdź na GitHubie, czy jest włączony.', alert: 'Automat sugestii milczy od ponad 3 dni' };
  if (s.petla === 'platne') return { cls: 'er', label: 'tylko płatne', text: 'Darmowy dostęp do AI został wyłączony. Żeby pętla dalej działała, potrzebna jest płatna wersja albo klucz do innego darmowego modelu. Automat sam nic nie kupi: decyzja należy do Ciebie. Co godzinę sprawdza, czy darmowy limit wrócił, i wtedy rusza.', alert: days >= 1 ? 'Automat sugestii stoi: darmowe AI wyłączone, potrzebna płatna wersja' : null };
  if (s.petla === 'klucz') return { cls: 'er', label: 'zły klucz', text: 'Klucz do AI przestał działać. Załóż nowy i podmień go w sekretach repozytorium.', alert: days >= 1 ? 'Automat sugestii stoi: klucz do AI nie działa' : null };
  if (s.petla === 'czeka') return { cls: 'wa', label: 'czeka na limit', text: 'Darmowy limit jest zużyty albo modele są przeciążone. Automat sam ruszy, gdy limit się odnowi.', alert: days >= 3 ? 'Automat sugestii od 3 dni czeka na darmowy limit AI' : null };
  return { cls: 'ok', label: 'działa', text: 'Darmowe AI piszą kod do zaakceptowanych sugestii jako propozycje. Same niczego nie zmieniają w aplikacji: każdą propozycję najpierw sprawdza Claude.', alert: null };
}

/** Problemy darmowych AI, po jednym zdaniu. Pusta lista = wszystko w porządku i notki w Pomocy nie ma. */
export function automatProblemy(s: AutomatStan, now = Date.now()): string[] {
  const i = automatInfo(s, now), out = i.cls === 'ok' ? [] : [i.text];
  for (const [k, d] of Object.entries(s.dostawcy)) {
    const n = NAZWY[k], h = (now - Date.parse(d.od ?? '')) / 3600_000, z = d.zmniejszono;
    if (!n) continue;
    if (d.stan === 'platne' && s.petla !== 'platne') out.push(`${n}: darmowy dostęp wyłączony, pracują pozostałe AI.`);
    if (d.stan === 'klucz' && s.petla !== 'klucz') out.push(`${n}: klucz nie działa, pracują pozostałe AI.`);
    if (d.stan === 'przeciazony' && h >= 6) out.push(`${n}: przeciążony od ponad 6 godzin.`);
    if (z && now - Date.parse(z.kiedy) < 7 * DAY) out.push(`${n}: zmniejszony dzienny limit, z ${z.z} na ${z.na}.`);
  }
  const p = s.proby ?? [], zle = p.filter((x) => !x).length;
  if (p.length >= 4 && zle * 2 >= p.length) out.push(`AI nie radzi sobie z kodem: nieudane próby ${zle} z ostatnich ${p.length}.`);
  return out;
}

export const dostawcyText = (s: AutomatStan): Array<[string, string]> =>
  Object.entries(s.dostawcy).filter(([k]) => NAZWY[k]).map(([k, d]) => [NAZWY[k], STANY[d.stan] ?? 'brak danych']);

export function cachedStan(): AutomatStan | null {
  try { return parseStan((JSON.parse(localStorage.getItem(KEY) || 'null') as { s?: unknown } | null)?.s); } catch { return null; }
}

export async function loadStan(): Promise<AutomatStan | null> {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; s: unknown } | null;
    if (c && Date.now() - c.at < TTL) return parseStan(c.s);
  } catch { /* uszkodzona pamięć: pobieramy od nowa */ }
  const s = parseStan(await fetchWithTimeout(`${URL_STAN}?t=${Math.floor(Date.now() / TTL)}`, 10000).then((x) => x.json()));
  if (s) try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), s })); } catch { /* pełna pamięć */ }
  return s;
}

/* ---------- Sugestie, które automat przyjął sam (scripts/automat/wybor.py) ---------- */
const URL_WYBOR = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/automat-stan/wybor.json';
const KEY_WYBOR = 'cm_automat_wybor_v1';
export const issueLink = (nr: number): string => `https://github.com/paweltoja75/CycleMetric/issues/${nr}`;

/** Klucz sugestii (suggKey) → numer zgłoszenia. Ocenione i nieprzyjęte pomijamy: o nich decyduje autor. */
export function parseWybor(j: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (j && typeof j === 'object') for (const [k, v] of Object.entries(j as Record<string, { nr?: unknown } | null>)) if (Number.isInteger(v?.nr)) out[k] = v!.nr as number;
  return out;
}
export function cachedWybor(): Record<string, number> {
  try { return (JSON.parse(localStorage.getItem(KEY_WYBOR) || '{}') as { w?: Record<string, number> }).w ?? {}; } catch { return {}; }
}
export async function loadWybor(): Promise<Record<string, number>> {
  try {
    const c = JSON.parse(localStorage.getItem(KEY_WYBOR) || 'null') as { at: number; w: Record<string, number> } | null;
    if (c && Date.now() - c.at < TTL) return c.w;
  } catch { /* uszkodzona pamięć: pobieramy od nowa */ }
  const w = parseWybor(await fetchWithTimeout(`${URL_WYBOR}?t=${Math.floor(Date.now() / TTL)}`, 10000).then((r) => r.json()));
  try { localStorage.setItem(KEY_WYBOR, JSON.stringify({ at: Date.now(), w })); } catch { /* pełna pamięć */ }
  return w;
}
