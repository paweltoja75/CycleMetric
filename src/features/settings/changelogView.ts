import { CHANGELOG, changesLabel } from '../../data/changelog';
import { versionLabel } from '../../core/updateCheck';
import { automatProblemy, cachedStan } from '../../core/automatStan';
import { creatorMode } from '../../core/creators';
import { esc } from '../ui';
import { bindUpdateRow, updateRowHTML } from './updateView';

const ENV = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
/** Wersja aplikacji: numer najnowszego wpisu „Co nowego” (MAJOR.MINOR.PATCH). */
export const APP_VERSION: string = CHANGELOG[0].version;
/** Numer buildu z CI (rośnie przy każdym buildzie); null przy budowie poza CI. */
export const APP_BUILD: number | null = Number(ENV?.VITE_APP_BUILD) || null;
/** Wersja do pokazania: „1.27.1 (build 93)” albo „1.27.1 (lokalna)”. */
export const APP_LABEL: string = APP_BUILD ? versionLabel(APP_VERSION, APP_BUILD) : `${APP_VERSION} (lokalna)`;
const SEEN = 'cm_seen_version';

const list = (n = CHANGELOG.length): string =>
  CHANGELOG.slice(0, n).map((r, i) => `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><b>${esc(r.title)}</b>${i === 0 ? '<span class="chip ok">nowe</span>' : ''}</div><div class="sm">${esc(r.version)} · <span>${changesLabel(r.changes)}</span> · ${esc(r.date)}</div>
    <ul style="margin:6px 0 0 18px;padding:0">${r.items.map((x) => `<li class="sm" style="margin:3px 0;color:var(--t1)">${esc(x)}</li>`).join('')}</ul></div>`).join('');

/** Karta w Więcej: numer wersji i pełna lista zmian. */
export function mountChangelog(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Co nowego</h2><span class="chip">wersja ${esc(APP_LABEL)}</span></div>
  <p class="sm">Nowa instalka nadpisuje poprzednią wersję, a Twoje dane zostają na telefonie.</p>
  ${list(1)}${CHANGELOG.length > 1 ? `<details><summary class="sm">Wcześniejsze wersje</summary>${list().slice(list(1).length)}</details>` : ''}</div>`;
}

/** Okienko „Co nowego” raz po każdej aktualizacji (nie przy pierwszej instalacji). */
export function showWhatsNewOnce(): void {
  try {
    const seen = localStorage.getItem(SEEN);
    localStorage.setItem(SEEN, APP_VERSION);
    if (!seen || seen === APP_VERSION || !APP_BUILD) return;
  } catch {
    return;
  }
  const r = CHANGELOG[0];
  const box = document.createElement('div');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Co nowego');
  box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center';
  box.innerHTML = `<div class="card" style="width:100%;max-width:520px;max-height:80vh;overflow:auto;margin:0;border-radius:20px 20px 0 0">
    <div class="row"><h2>Co nowego w ${esc(APP_VERSION)}</h2><button class="chip" data-wn-x aria-label="Zamknij">✕</button></div>
    <b style="display:block;margin-top:6px">${esc(r.title)}</b>
    <ul style="margin:8px 0 0 18px;padding:0">${r.items.map((x) => `<li style="margin:4px 0;font-size:14px">${esc(x)}</li>`).join('')}</ul>
    <button class="sbtn" data-wn-x style="margin-top:12px">Super</button></div>`;
  document.body.appendChild(box);
  const close = (): void => box.remove();
  box.querySelectorAll<HTMLElement>('[data-wn-x]').forEach((b) => (b.onclick = close));
  box.onclick = (e) => { if (e.target === box) close(); };
}

const FAQ: Array<[string, string]> = [
  ['Jak zaktualizować aplikację?', 'Pobierz nowe APK z linku i zainstaluj na wierzch. Dane zostają na telefonie. Odinstalowanie usuwa dane, więc wcześniej zrób pełną kopię w Ustawieniach.'],
  ['Gdzie są moje dane?', 'Tylko na Twoim telefonie. Aplikacja pobiera dane rynkowe z publicznych źródeł, ale nie wysyła nigdzie Twojego portfela, transakcji ani notatek.'],
  ['Jak dać dane do analizy AI?', 'Ustawienia → Wyciąg danych → „Kopiuj dla AI” i wklej do czatu. Plik zawiera transakcje z ryzykiem w dniu zakupu, plan, cele i notatki.'],
  ['Jak podzielić się strategią z kolegą?', 'Więcej → Strategia → Udostępnij. Kolega wkleja wiadomość w „Wczytaj”. Przechodzą tylko zasady, nigdy Twój portfel.'],
  ['Jak zmienić profil inwestora?', 'Więcej → Strategia → Profil inwestora. Quiz możesz powtórzyć w każdej chwili.'],
  ['Co znaczy ryzyko 0–1?', 'Gdzie jest cena w cyklu BTC: 0 to okolice den, 1 okolice szczytów. Poniżej 0,45 plan DCA kupuje więcej, powyżej 0,55 stopniowo sprzedaje. To model z historii, nie prognoza.'],
];

/** Notka autora o kłopotach darmowych AI, które wdrażają sugestie. Bez kłopotów jej nie ma. */
function automatNote(): string {
  const s = creatorMode() ? cachedStan() : null, p = s ? automatProblemy(s) : [];
  return p.length ? `<div class="card" style="border-color:var(--wa);margin:10px 0"><b>Automat sugestii: kłopot z AI</b>${p.map((x) => `<p class="sm">${esc(x)}</p>`).join('')}</div>` : '';
}

/** Treść okienka „Pomoc”: wersja, pełna historia zmian i najczęstsze pytania. */
export function helpHTML(): string {
  return `<div class="row"><span class="sm">Wersja aplikacji</span><b>${esc(APP_LABEL)}</b></div>${updateRowHTML()}${automatNote()}
  <h3 style="margin:14px 0 4px">Co nowego</h3>
  <p class="sm">Każda aktualizacja: co dodaliśmy i co poprawiliśmy. Najnowsze na górze.</p>
  ${list()}
  <h3 style="margin:16px 0 4px">Najczęstsze pytania</h3>
  ${FAQ.map(([q, a]) => `<details class="rw"><summary><span>${esc(q)}</span></summary><p class="sm">${esc(a)}</p></details>`).join('')}
  <p class="sm" style="margin-top:12px">CycleMetric by SAZ to narzędzie edukacyjne. Nic tutaj nie jest poradą inwestycyjną.</p>`;
}

export function openHelp(): void {
  (window as unknown as { __CM_SHEET2__?: (t: string, h: string) => void }).__CM_SHEET2__?.('Pomoc i aktualizacje', helpHTML());
  const b = document.getElementById('s2b');
  if (b) bindUpdateRow(b);
}
