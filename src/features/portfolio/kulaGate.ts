import { CmLock, isNative } from '../../core/native';
import { LEDGER_EVENT } from './ledgerStore';
import { PRIV_EVENT } from './kulaPriv';

/**
 * Jedyne wejście do Kuli Śnieżnej i do kopii zapasowej (Saz, 27.12.2026). O wpuszczeniu decyduje kod natywny
 * (CmLockPlugin.java): stan JARVISA, PIN albo odcisk palca, osłona ekranu FLAG_SECURE. Tutaj są tylko dwie rzeczy:
 * nic z Kuli nie trafia do HTML, zanim zamek nie odpowie „wpuszczam”, i wszystko z HTML znika, zanim osłona zniknie.
 * W przeglądarce (praca nad aplikacją) zamka nie ma, ale zamykanie po 2 minutach i po wyjściu działa tak samo.
 */
export type Vault = 'kula' | 'backup';
const IDLE_MS = 120_000;
const KEY_ON = 'cm_kula_on';

interface NavLike { page: string; [k: string]: unknown }
declare global {
  interface Window {
    __CM_KULA__?: { enabled: () => boolean; isOpen: () => boolean; enter: (t: NavLike) => void; left: () => void; sheetClosed: () => void };
    __CM_KULA_SHOW__?: (t: NavLike) => void;
    __CM_KULA_SHEET__?: (sheet: 'hold' | 'dca') => void;
    __CM_CLOSE__?: () => void;
  }
}

const open = new Set<Vault>();
let entering = false;
let idle = 0;
let lastPing = 0;

/** Czy karta „Kula Śnieżna” jest włączona (Ustawienia). Wyłączenie chowa przyciski, dane zostają. */
export const kulaEnabled = (): boolean => localStorage.getItem(KEY_ON) !== '0';
export const isOpen = (v: Vault): boolean => open.has(v);
export const anyOpen = (): boolean => open.size > 0;

/** Prosi zamek o wejście. true = można rysować kwoty. */
export async function openVault(v: Vault): Promise<boolean> {
  if (open.size) { open.add(v); return true; }
  if (entering) return false;
  entering = true;
  try {
    if (isNative()) {
      const r = await CmLock.enter({ what: v, lang: document.documentElement.lang });
      if (!r.ok) {
        if (r.reason) window.__CM_TOAST__?.(r.reason);
        return false;
      }
    }
    if (document.hidden) { void unlockDone(); return false; }
    open.add(v);
    touch();
    return true;
  } catch {
    window.__CM_TOAST__?.('Zamek Kuli nie odpowiada. Spróbuj ponownie.');
    return false;
  } finally {
    entering = false;
  }
}

/** Włączenie karty w Ustawieniach: najpierw PIN albo odcisk palca. */
export async function setKulaEnabled(on: boolean): Promise<boolean> {
  if (on) {
    if (!(await openVault('kula'))) return false;
    releaseVault('kula');
  }
  localStorage.setItem(KEY_ON, on ? '1' : '0');
  window.dispatchEvent(new Event('cm-kula'));
  return true;
}

/** Zamykanie po stronie HTML: najpierw znika treść, dopiero potem (po narysowaniu pustego ekranu) osłona. */
export function releaseVault(v: Vault): void {
  if (!open.delete(v) || open.size) return;
  window.clearTimeout(idle);
  void unlockDone();
}

const frame = (): Promise<void> => new Promise((r) => {
  const t = window.setTimeout(r, 150); // w tle requestAnimationFrame nie działa
  requestAnimationFrame(() => { window.clearTimeout(t); r(); });
});
async function unlockDone(): Promise<void> {
  if (!isNative()) return;
  await frame();
  await frame();
  if (!open.size) await CmLock.leave().catch(() => undefined);
}

/** Usuwa z HTML wszystko, co pochodzi z Kuli, i zamyka ją. Wołane przez zamek, bezczynność i wyjście z aplikacji. */
export function closeVault(reason?: string): void {
  const was = open.size > 0;
  const page = document.getElementById('kula');
  if (page) page.innerHTML = '';
  open.clear();
  if (was) window.__CM_CLOSE__?.();
  clearVaultSheet();
  window.clearTimeout(idle);
  if (page) window.__CM_NAV__?.({ page: 'start' });
  if (was && reason) window.__CM_TOAST__?.(reason);
  void unlockDone();
}

function touch(): void {
  if (!open.size) return;
  window.clearTimeout(idle);
  idle = window.setTimeout(() => closeVault('Kula Śnieżna zamknięta: 2 minuty bez dotyku.'), IDLE_MS);
  if (isNative() && Date.now() - lastPing > 5000) { lastPing = Date.now(); void CmLock.touch().catch(() => undefined); }
}

/** Arkusz z treścią Kuli albo kopii: niewidoczny dla ułatwień dostępu, a po zamknięciu pusty. */
export function vaultSheet(title: string, html: string): HTMLElement | null {
  if (!open.size) return null;
  window.__CM_SHEET2__?.(title, '');
  const s = document.getElementById('sheet2');
  const b = document.getElementById('s2b');
  if (!s || !b) return null;
  s.setAttribute('aria-hidden', 'true');
  s.dataset.vault = '1';
  b.innerHTML = html;
  window.__CM_FEAT__?.(b);
  return b;
}
/** Sprząta arkusz; powłoka woła to przy każdym zamknięciu arkusza. */
export function clearVaultSheet(): void {
  const s = document.getElementById('sheet2');
  if (!s?.dataset.vault) return;
  delete s.dataset.vault;
  s.removeAttribute('aria-hidden');
  s.classList.remove('on');
  for (const id of ['s2b', 's2t']) { const e = document.getElementById(id); if (e) e.innerHTML = ''; }
  releaseVault('backup');
}

export function initKula(): void {
  window.__CM_KULA__ = {
    enabled: kulaEnabled,
    isOpen: () => open.has('kula'),
    enter: (t) => {
      if (!kulaEnabled()) { window.__CM_TOAST__?.('Karta Kula Śnieżna jest wyłączona w Ustawieniach.'); return; }
      void openVault('kula').then((ok) => { if (ok) window.__CM_KULA_SHOW__?.(t); });
    },
    left: () => releaseVault('kula'),
    sheetClosed: clearVaultSheet,
  };
  for (const ev of ['pointerdown', 'keydown', 'input', 'scroll'] as const) document.addEventListener(ev, touch, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && open.size) closeVault(); });
  window.addEventListener(PRIV_EVENT, () => {
    clearVaultSheet();
    window.dispatchEvent(new Event(LEDGER_EVENT));
  });
  // Świeżo wczytana strona nie ma nic z Kuli: potwierdza to zamkowi, gdyby czekał po awaryjnym przeładowaniu.
  if (isNative()) void CmLock.leave().catch(() => undefined);
  if (isNative()) void CmLock.addListener('lockClose', (d) => closeVault(d.reason)).catch(() => undefined);
}
