/**
 * Tryb prywatny w Kuli Śnieżnej: kwota, ilość i procent w ogóle nie trafiają do HTML. W ich miejscu jest „•••”,
 * więc nie odczyta ich zrzut ekranu, wyszukiwarka ani aplikacja z ułatwieniami dostępu (Saz, 27.12.2026).
 */
export const DOTS = '•••';
/** Zdarzenie po każdej zmianie trybu prywatnego (Ustawienia → Prywatność). */
export const PRIV_EVENT = 'cm-priv';

export function isPriv(): boolean {
  try {
    return localStorage.getItem('cm_priv') === '1';
  } catch {
    return true; // bez dostępu do ustawień lepiej ukryć niż pokazać
  }
}

/** Tekst z kwotą albo „•••”. Wartość liczy się dopiero, gdy wolno ją pokazać. */
export const priv = (text: () => string): string => (isPriv() ? DOTS : text());
/** Klasa koloru zysku i straty; w trybie prywatnym pusta, bo sam kolor zdradza wynik. */
export const privCls = (cls: string): string => (isPriv() ? '' : cls);
/** Szerokość paska postępu w %; w trybie prywatnym 0. */
export const privPct = (v: number): string => (isPriv() ? '0' : Math.max(0, Math.min(100, v)).toFixed(1));

/** Pole edycji: w trybie prywatnym puste z „•••”, a wpisana wartość zastępuje starą. */
export const privField = (value: string, placeholder = ''): string => (isPriv() ? `value="" placeholder="${DOTS}"` : `value="${value}" placeholder="${placeholder}"`);

/** Miejsce wykresu w trybie prywatnym. */
export const dotsChart = (h = 120): string =>
  `<div style="height:${h}px;display:flex;align-items:center;justify-content:center;border:1px dashed var(--b);border-radius:12px;margin:8px 0;letter-spacing:4px" class="mut">${DOTS}</div>`;
