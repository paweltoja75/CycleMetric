/** Kopia zapasowa: eksport i import danych użytkownika jako wersjonowany JSON (spec. pkt 9). */

export const BACKUP_SCHEMA = 1;
const CACHE_KEYS = /^(cm_market_cache_v1|cm_extra_cache_v1|cm_onchain_v1|cm_fred_.*|cm_eq_.*|cm_rcap_v\d|cm_sr3_v1|cm_aggvol_v1|cm_proto_v1|cm_sty_v1|cm_btcx_v1|cm_backup_prev|cm_gemini_key|cm_cowen_v1|cm_creator_mode|cm_app_map|cm_bot_token|cm_bot_v1|cm_kula_on|cm_dcenters_v1|cm_cot_v1|cm_flow_v1|cm_book_v1|cm_dexfund_v1|cm_panic_v1|cm_diff_v1)$/;

export interface BackupFile {
  app: 'CycleMetric by SAZ';
  schema: number;
  exportedAt: string;
  data: Record<string, string>;
}

/** Klucze danych użytkownika (bez cache rynkowego, który da się pobrać ponownie). */
export function userKeys(storage: Storage = localStorage): string[] {
  const out: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith('cm_') && !CACHE_KEYS.test(k)) out.push(k);
  }
  return out.sort();
}

export function makeBackup(storage: Storage = localStorage, now = new Date()): BackupFile {
  const data: Record<string, string> = {};
  for (const k of userKeys(storage)) data[k] = storage.getItem(k) ?? '';
  return { app: 'CycleMetric by SAZ', schema: BACKUP_SCHEMA, exportedAt: now.toISOString(), data };
}

/** Sprawdza plik bez wykonywania czegokolwiek: tylko klucze cm_* i wartości tekstowe. */
export function validateBackup(text: string): { ok: true; file: BackupFile } | { ok: false; error: string } {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return { ok: false, error: 'To nie jest poprawny plik JSON.' };
  }
  const f = j as Partial<BackupFile>;
  if (!f || typeof f !== 'object' || f.app !== 'CycleMetric by SAZ') return { ok: false, error: 'To nie jest kopia CycleMetric.' };
  if (typeof f.schema !== 'number' || f.schema > BACKUP_SCHEMA) return { ok: false, error: 'Kopia pochodzi z nowszej wersji aplikacji.' };
  if (!f.data || typeof f.data !== 'object') return { ok: false, error: 'Kopia nie zawiera danych.' };
  for (const [k, v] of Object.entries(f.data)) {
    if (!k.startsWith('cm_') || typeof v !== 'string') return { ok: false, error: `Nieprawidłowy wpis: ${k}` };
    if (CACHE_KEYS.test(k)) continue;
    try { JSON.parse(v); } catch { return { ok: false, error: `Uszkodzona wartość: ${k}` }; }
  }
  return { ok: true, file: f as BackupFile };
}

/** Przed nadpisaniem zapisuje kopię awaryjną bieżących danych. */
export function applyBackup(file: BackupFile, storage: Storage = localStorage): number {
  storage.setItem('cm_backup_prev', JSON.stringify(makeBackup(storage)));
  const priv = storage.getItem('cm_priv') === '1';
  for (const k of userKeys(storage)) storage.removeItem(k);
  let n = 0;
  for (const [k, v] of Object.entries(file.data)) { if (!CACHE_KEYS.test(k)) { storage.setItem(k, v); n++; } }
  if (priv) storage.setItem('cm_priv', '1'); // stara kopia nie może po cichu odsłonić kwot
  return n;
}
