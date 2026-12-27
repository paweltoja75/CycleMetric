/**
 * Zapisuje migawkę i serie dla JARVISA po stronie natywnej, gdy zmieniają się dane.
 * Działa tylko z włączoną zgodą „JARVIS może czytać w tle”. Bez niej nic nie liczy i nic nie zapisuje.
 */
import { CmJarvis, JARVIS_EVENT, type JarvisFlags } from './jarvis';
import { buildSeries, buildSnapshot, SERIES_IDS } from './jarvisExport';
import { isNative } from './native';
import { subscribe } from './store';

const SETTLE_MS = 5_000;
const SNAP_EVERY_MS = 60_000;
const SERIES_EVERY_MS = 10 * 60_000;

let on = false;
let started = false;
let snapTimer = 0;
let lastSnap = 0;
let seriesTimer = 0;
let lastSeries = 0;
let run = 0;
/** Ostatnio zapisane serie bez pola `updated`: niezmienionych nie zapisujemy ponownie. */
const saved = new Map<string, string>();

const pause = (ms: number): Promise<void> => new Promise((r) => { window.setTimeout(r, ms); });

async function writeSnapshot(): Promise<void> {
  if (!on) return;
  lastSnap = Date.now();
  const json = JSON.stringify(buildSnapshot());
  if (on) await CmJarvis.putSnapshot({ json }).catch(() => undefined);
}

/** Po jednej serii naraz, z przerwami, żeby ekran się nie zacinał. Nowy przebieg przerywa poprzedni. */
async function writeSeries(): Promise<void> {
  if (!on) return;
  const my = ++run;
  lastSeries = Date.now();
  for (const id of SERIES_IDS) {
    if (my !== run || !on || document.hidden) { if (my === run) lastSeries = 0; return; }
    const s = buildSeries(id);
    const key = s ? JSON.stringify([s.name, s.unit, s.note, s.points]) : '';
    // Brak danych po uruchomieniu nie kasuje serii z poprzedniego dnia: aplikacja mogła jej jeszcze nie pobrać.
    if (s && saved.get(id) !== key) {
      try { await CmJarvis.putSeries({ id, json: JSON.stringify(s) }); saved.set(id, key); } catch { /* następnym razem */ }
    }
    await pause(12);
  }
}

function plan(): void {
  if (!on || document.hidden) return;
  window.clearTimeout(snapTimer);
  snapTimer = window.setTimeout(() => void writeSnapshot(), Math.max(SETTLE_MS, lastSnap + SNAP_EVERY_MS - Date.now()));
  if (seriesTimer) return;
  seriesTimer = window.setTimeout(() => { seriesTimer = 0; void writeSeries(); }, Math.max(3 * SETTLE_MS, lastSeries + SERIES_EVERY_MS - Date.now()));
}

/** Karta właśnie dociągnęła dane: serie odświeżą się wcześniej niż po 10 minutach. */
export function seriesSoon(): void {
  if (!on || Date.now() - lastSeries < SNAP_EVERY_MS) return;
  lastSeries = Math.min(lastSeries, Date.now() - SERIES_EVERY_MS + 3 * SETTLE_MS);
  window.clearTimeout(seriesTimer);
  seriesTimer = 0;
  plan();
}

function setOn(f: JarvisFlags): void {
  if (f.read === on) return;
  on = f.read;
  run++;
  saved.clear();
  lastSnap = lastSeries = 0;
  window.clearTimeout(snapTimer);
  window.clearTimeout(seriesTimer);
  seriesTimer = 0;
  if (!on) return;
  void CmJarvis.keepSeries({ ids: SERIES_IDS }).catch(() => undefined);
  plan();
}

export function initJarvisSync(): void {
  if (started || !isNative()) return;
  started = true;
  void CmJarvis.flags().then(setOn).catch(() => undefined);
  window.addEventListener(JARVIS_EVENT, (e) => setOn((e as CustomEvent<JarvisFlags>).detail));
  subscribe(plan);
  // Dane pobierane dopiero po otwarciu karty nie przechodzą przez magazyn, więc zaglądamy po nie po zmianie ekranu.
  document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest?.('[data-nav],[data-sub],[data-swp],[data-an],[data-go]')) window.setTimeout(seriesSoon, SETTLE_MS); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (on && Date.now() - lastSnap > SETTLE_MS) void writeSnapshot(); } else plan(); });
}
