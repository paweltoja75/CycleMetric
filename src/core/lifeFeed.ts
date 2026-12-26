/**
 * „Więcej” w „Rano w 30 s” (Saz, 26.12.2026): życie pana i pani Smith (USA) oraz pana i pani Kowalskich (Polska).
 * Liczby liczy skrypt z FRED, a zdania pisze darmowe AI (scripts/zycie, docs/zycie/feed.json). Tu tylko odczyt.
 */
import { fetchWithTimeout } from './dataClient';

export const LIFE_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/zycie/feed.json';
const KEY = 'cm_life_v1';
const TTL = 60 * 60_000;

export type LifeMood = 'lzej' | 'ciezej' | 'podobnie';
export interface LifeTopic { id: string; t: string; jak: LifeMood; fakty: string[]; tekst?: string }
export interface LifePerson { id: string; kraj: string; imie: string; kto: string; wstep?: string; tematy: LifeTopic[] }
export interface Life { updated: string; ai: boolean; osoby: LifePerson[]; bitcoin: { tekst?: string; fakty: string[] } }

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});
const str = (x: unknown): string => (typeof x === 'string' ? x : '');
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const strs = (x: unknown): string[] => arr(x).filter((s): s is string => typeof s === 'string' && !!s);

export function parseLife(j: unknown): Life | null {
  const d = obj(j);
  const osoby = arr(d.osoby).map(obj).map((o): LifePerson => ({
    id: str(o.id), kraj: str(o.kraj), imie: str(o.imie), kto: str(o.kto), wstep: str(o.wstep) || undefined,
    tematy: arr(o.tematy).map(obj).map((t): LifeTopic => ({ id: str(t.id), t: str(t.t), jak: t.jak === 'lzej' || t.jak === 'ciezej' ? t.jak : 'podobnie', fakty: strs(t.fakty), tekst: str(t.tekst) || undefined }))
      .filter((t) => t.t && (t.tekst || t.fakty.length)),
  })).filter((o) => o.imie && o.tematy.length);
  if (!osoby.length || !Number.isFinite(Date.parse(str(d.updated)))) return null;
  const b = obj(d.bitcoin);
  return { updated: str(d.updated), ai: arr(d.modele).length > 0, osoby, bitcoin: { tekst: str(b.tekst) || undefined, fakty: strs(b.fakty) } };
}

export function cachedLife(): { at: number; life: Life } | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; life: Life } | null; } catch { return null; }
}

export async function loadLife(): Promise<Life> {
  const c = cachedLife();
  if (c && Date.now() - c.at < TTL) return c.life;
  try {
    const life = parseLife(await fetchWithTimeout(LIFE_URL + '?t=' + Math.floor(Date.now() / TTL), 12000).then((r) => r.json()));
    if (!life) throw new Error('pusty opis');
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), life })); } catch { /* pełna pamięć */ }
    return life;
  } catch (e) {
    if (c) return c.life;
    throw e;
  }
}

/** Stałe różnice między krajami, których nie widać w liczbach co miesiąc. Bez kwot, żeby się nie zestarzały. */
export const LIFE_DIFF = [
  'Zdrowie: w Polsce jest publiczna opieka ze składki, ale z kolejkami. W Stanach ubezpieczenie jest zwykle z pracy, a część rachunku za leczenie i tak płaci się samemu.',
  'Praca: Kowalskiego na etacie chroni okres wypowiedzenia. Smitha można zwolnić niemal z dnia na dzień, ale zwykle szybciej znajduje nową pracę.',
  'Majątek: Polacy trzymają go głównie w mieszkaniu. Amerykanie częściej mają też akcje, na przykład na koncie emerytalnym.',
  'Kredyt na dom: w Stanach rata jest zwykle stała przez 30 lat. W Polsce stopa jest zmienna albo stała tylko na kilka lat, więc rata może się zmienić.',
  'Firma: pani Kowalska płaci składki ZUS także wtedy, gdy nie zarabia. Pani Smith ma ogromny rynek, ale drogie ubezpieczenia pracowników.',
];

/** Fakt do czytania na głos: bez dat w nawiasach, „%” słownie. */
const say = (s: string): string => s.replace(/ \([^)]*\d{4}[^)]*\)/g, '').replace(/%/g, ' procent').replace(/\.?$/, '.');
/** Tekst AI, a gdy go nie ma, dwa pierwsze fakty ze skryptu. */
export const lines = (x: { tekst?: string; fakty: string[] }): string => x.tekst ?? x.fakty.slice(0, 2).map((s) => s.replace(/\.?$/, '.')).join(' ');
const read = (x: { tekst?: string; fakty: string[] }): string => (x.tekst ? say(x.tekst) : x.fakty.slice(0, 2).map(say).join(' '));

/** Tekst do odsłuchania: jedna osoba (`id`), sam Bitcoin (`bitcoin`) albo wszystko. */
export function lifeSpeech(l: Life, id?: string): string {
  const person = (o: LifePerson) => [`${o.imie}, ${o.kraj === 'USA' ? 'Stany Zjednoczone' : o.kraj}.`, o.wstep ? say(o.wstep) : '', ...o.tematy.map((t) => `${t.t}. ${read(t)}`)].filter(Boolean).join(' ');
  const btc = l.bitcoin.tekst || l.bitcoin.fakty.length ? `Bitcoin. ${read(l.bitcoin)}` : '';
  if (id === 'bitcoin') return btc;
  if (id === 'roznice') return LIFE_DIFF.join(' ');
  if (id) return l.osoby.filter((o) => o.id === id).map(person).join(' ');
  return [...l.osoby.map(person), btc].filter(Boolean).join(' ');
}
