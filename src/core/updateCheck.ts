/**
 * Sprawdzanie aktualizacji: czyta publiczne wydanie „debug-latest” z GitHuba (bez klucza),
 * wyciąga numer wersji z opisu („Wersja 1.0.N”) i porównuje z zainstalowaną.
 * Najwyżej raz na 6 godzin, wynik w pamięci telefonu.
 */
import { fetchWithTimeout } from './dataClient';

export const APK_URL = 'https://github.com/paweltoja75/CycleMetric/releases/download/debug-latest/CycleMetric-by-SAZ-debug.apk';
const API = 'https://api.github.com/repos/paweltoja75/CycleMetric/releases/tags/debug-latest';
const KEY = 'cm_upd_v1';
const SKIP = 'cm_upd_skip';
const EVERY = 6 * 3600_000;

export interface UpdateInfo { latest: string; at: number; publishedAt?: string }

/** Porównuje wersje „1.0.52” liczba po liczbie. */
export function isNewer(latest: string, current: string): boolean {
  const a = latest.split('.').map(Number);
  const b = current.split('.').map(Number);
  if (a.some(isNaN) || b.some(isNaN) || !b.length) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export function parseRelease(j: unknown): UpdateInfo | null {
  const r = j as { body?: string; published_at?: string; assets?: Array<{ name?: string; updated_at?: string }> };
  const m = String(r?.body ?? '').match(/Wersja\s+(\d+\.\d+\.\d+)/);
  if (!m) return null;
  return { latest: m[1], at: Date.now(), publishedAt: r.assets?.find((a) => a.name?.endsWith('.apk'))?.updated_at ?? r.published_at };
}

export function cachedUpdate(): UpdateInfo | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') as UpdateInfo | null;
  } catch {
    return null;
  }
}

export async function checkUpdate(force = false): Promise<UpdateInfo | null> {
  const c = cachedUpdate();
  if (!force && c && Date.now() - c.at < EVERY) return c;
  try {
    const res = await fetchWithTimeout(API, 10000);
    const u = parseRelease(await res.json());
    if (u) localStorage.setItem(KEY, JSON.stringify(u));
    return u ?? c;
  } catch {
    return c;
  }
}

export const skippedVersion = (): string => localStorage.getItem(SKIP) ?? '';
export const skipVersion = (v: string): void => localStorage.setItem(SKIP, v);
