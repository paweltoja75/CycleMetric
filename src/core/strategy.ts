/**
 * Strategia do udostępnienia: zasady i ustawienia analizy BEZ danych o Twoim portfelu.
 * Zawiera model ryzyka, wygładzanie, tryb sprzedaży DCA, wskaźniki Chart Lab, własne pary,
 * wykresy syntetyczne, scenariusze i progi powiadomień oraz opis planu słowami.
 * Nie zawiera: aktywów, transakcji, kwot, celu, notatek, markerów, kluczy API.
 * Format: tekstowy kod „CMSTRAT1:” + base64url(JSON), łatwy do wysłania komunikatorem, albo plik .json.
 */

export const STRAT_PREFIX = 'CMSTRAT1:';
export const STRAT_META = 'cm_strat_meta';
export const STRAT_PREV = 'cm_strat_prev';

/** Klucze, które strategia może przenieść. Wszystko inne jest ignorowane przy imporcie. */
export const STRATEGY_KEYS: Record<string, string> = {
  cm_risk_model: 'model ryzyka',
  cm_risk_smooth: 'wygładzanie ryzyka',
  cm_sp: 'sprzedaż DCA jako % BTC',
  cm_ind_v1: 'wskaźniki w Chart Lab',
  cm_pairs: 'własne pary',
  cm_syn_list: 'wykresy syntetyczne',
  cm_scen_v1: 'scenariusze',
  cm_ntf_v1: 'progi powiadomień',
};

/** Ustawienia domyślne, które aplikacja nie zapisuje, dopóki ich nie zmienisz. */
const DEFAULTS: Record<string, string> = { cm_risk_model: '"cowen"', cm_risk_smooth: '0', cm_sp: '0' };

export interface StrategyMeta { name: string; author: string; desc: string }

export interface StrategyFile {
  app: 'CycleMetric by SAZ';
  kind: 'strategy';
  v: 1;
  createdAt: string;
  meta: StrategyMeta;
  settings: Record<string, string>;
}

const MAX_LEN = 200_000;

/** Quiz z wersji do 1.66 dopisywał do opisu miesięczną kwotę. Ta linia nie jest już pokazywana ani udostępniana. */
const withoutAmount = (d: string): string => d.replace(/^Inwestuję około \S+ USD miesięcznie[^\n]*\n?/, '');

export function readMeta(storage: Storage = localStorage): StrategyMeta {
  try {
    const m = JSON.parse(storage.getItem(STRAT_META) || '{}') as Partial<StrategyMeta>;
    return { name: String(m.name ?? ''), author: String(m.author ?? ''), desc: withoutAmount(String(m.desc ?? '')) };
  } catch {
    return { name: '', author: '', desc: '' };
  }
}

export function makeStrategy(meta: StrategyMeta, storage: Storage = localStorage, now = new Date()): StrategyFile {
  const settings: Record<string, string> = {};
  for (const k of Object.keys(STRATEGY_KEYS)) {
    const v = storage.getItem(k) ?? DEFAULTS[k];
    if (v != null) settings[k] = v;
  }
  return { app: 'CycleMetric by SAZ', kind: 'strategy', v: 1, createdAt: now.toISOString(), meta: { name: meta.name.trim().slice(0, 80), author: meta.author.trim().slice(0, 60), desc: meta.desc.trim().slice(0, 4000) }, settings };
}

const toB64 = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s: string): string => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export const encodeStrategy = (f: StrategyFile): string => STRAT_PREFIX + toB64(JSON.stringify(f));

/** Czyta kod (także wklejony w środku wiadomości) albo JSON z pliku. Niczego nie zapisuje. */
export function parseStrategy(text: string): { ok: true; file: StrategyFile; skipped: string[] } | { ok: false; error: string } {
  if (!text || text.length > MAX_LEN) return { ok: false, error: 'Pusty albo zbyt duży plik.' };
  let raw = text.trim();
  const at = raw.indexOf(STRAT_PREFIX);
  if (at >= 0) {
    const code = raw.slice(at + STRAT_PREFIX.length).match(/^[A-Za-z0-9_-]+/)?.[0] ?? '';
    try {
      raw = fromB64(code);
    } catch {
      return { ok: false, error: 'Kod strategii jest uszkodzony. Skopiuj go w całości.' };
    }
  }
  let j: unknown;
  try {
    j = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Nie rozpoznano strategii. Wklej kod zaczynający się od CMSTRAT1: albo wybierz plik.' };
  }
  const f = j as Partial<StrategyFile>;
  if (!f || f.app !== 'CycleMetric by SAZ' || f.kind !== 'strategy') return { ok: false, error: 'To nie jest strategia CycleMetric.' };
  if (f.v !== 1) return { ok: false, error: 'Strategia pochodzi z nowszej wersji aplikacji.' };
  const settings: Record<string, string> = {};
  const skipped: string[] = [];
  for (const [k, v] of Object.entries(f.settings ?? {})) {
    if (!(k in STRATEGY_KEYS) || typeof v !== 'string') { skipped.push(k); continue; }
    try { JSON.parse(v); } catch { skipped.push(k); continue; }
    settings[k] = v;
  }
  const m = (f.meta ?? {}) as Partial<StrategyMeta>;
  const meta = { name: String(m.name ?? '').slice(0, 80), author: String(m.author ?? '').slice(0, 60), desc: String(m.desc ?? '').slice(0, 4000) };
  return { ok: true, file: { app: 'CycleMetric by SAZ', kind: 'strategy', v: 1, createdAt: String(f.createdAt ?? ''), meta, settings }, skipped };
}

/** Wgrywa strategię: najpierw zapisuje obecne ustawienia do cofnięcia. Portfel i notatki zostają nietknięte. */
export function applyStrategy(f: StrategyFile, storage: Storage = localStorage): number {
  const prev = makeStrategy(readMeta(storage), storage);
  storage.setItem(STRAT_PREV, JSON.stringify(prev));
  let n = 0;
  for (const [k, v] of Object.entries(f.settings)) {
    if (k in STRATEGY_KEYS) { storage.setItem(k, v); n++; }
  }
  storage.setItem(STRAT_META, JSON.stringify(f.meta));
  return n;
}

/** Cofa ostatni import strategii. */
export function undoStrategy(storage: Storage = localStorage): boolean {
  const raw = storage.getItem(STRAT_PREV);
  if (!raw) return false;
  const p = parseStrategy(raw);
  if (!p.ok) return false;
  for (const k of Object.keys(STRATEGY_KEYS)) storage.removeItem(k);
  for (const [k, v] of Object.entries(p.file.settings)) storage.setItem(k, v);
  storage.setItem(STRAT_META, JSON.stringify(p.file.meta));
  storage.removeItem(STRAT_PREV);
  return true;
}

/** Krótki, ludzki opis tego, co strategia ustawia. */
export function describeStrategy(f: StrategyFile): string[] {
  const out: string[] = [];
  const g = (k: string) => { try { return JSON.parse(f.settings[k]); } catch { return undefined; } };
  const model = g('cm_risk_model');
  if (model) out.push('Model ryzyka: ' + (model === 'cowen' ? 'Cowen' : model === 'pl' ? 'Power Law' : 'średnia Cowen i Power Law'));
  const sm = g('cm_risk_smooth');
  if (typeof sm === 'number') out.push('Wygładzanie ryzyka: ' + (sm > 0 ? `EMA ${sm} dni` : 'brak'));
  const sp = g('cm_sp');
  if (typeof sp === 'number') out.push('Sprzedaż DCA: ' + (sp > 0 ? `${sp}% posiadanych BTC na krok` : 'stała kwota w USD'));
  const ind = g('cm_ind_v1');
  if (Array.isArray(ind) && ind.length) out.push(`Wskaźniki Chart Lab: ${ind.length}`);
  const pairs = g('cm_pairs');
  if (Array.isArray(pairs) && pairs.length) out.push(`Własne pary: ${pairs.slice(0, 6).join(', ')}${pairs.length > 6 ? '…' : ''}`);
  const syn = g('cm_syn_list');
  if (Array.isArray(syn) && syn.length) out.push(`Wykresy syntetyczne: ${syn.length}`);
  const sc = g('cm_scen_v1');
  if (Array.isArray(sc) && sc.length) out.push(`Zestawy scenariuszy: ${sc.length}`);
  if (f.settings.cm_ntf_v1) out.push('Progi powiadomień');
  return out;
}
