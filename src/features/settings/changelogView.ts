import { CHANGELOG } from '../../data/changelog';
import { esc } from '../ui';

/** Wersja z CI (1.0.N) albo „lokalna” przy budowie poza CI. */
export const APP_VERSION: string = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_APP_VERSION ?? 'lokalna';
const SEEN = 'cm_seen_version';

const list = (n = CHANGELOG.length): string =>
  CHANGELOG.slice(0, n).map((r, i) => `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><b>${esc(r.title)}</b>${i === 0 ? '<span class="chip ok">nowe</span>' : ''}</div><div class="sm">${esc(r.date)}</div>
    <ul style="margin:6px 0 0 18px;padding:0">${r.items.map((x) => `<li class="sm" style="margin:3px 0;color:var(--t1)">${esc(x)}</li>`).join('')}</ul></div>`).join('');

/** Karta w Więcej: numer wersji i pełna lista zmian. */
export function mountChangelog(el: HTMLElement): void {
  el.innerHTML = `<div class="card"><div class="row"><h2>Co nowego</h2><span class="chip">wersja ${esc(APP_VERSION)}</span></div>
  <p class="sm">Nowa instalka nadpisuje poprzednią wersję, a Twoje dane zostają na telefonie.</p>
  ${list(1)}${CHANGELOG.length > 1 ? `<details><summary class="sm">Wcześniejsze wersje</summary>${list().slice(list(1).length)}</details>` : ''}</div>`;
}

/** Okienko „Co nowego” raz po każdej aktualizacji (nie przy pierwszej instalacji). */
export function showWhatsNewOnce(): void {
  try {
    const seen = localStorage.getItem(SEEN);
    localStorage.setItem(SEEN, APP_VERSION);
    if (!seen || seen === APP_VERSION || APP_VERSION === 'lokalna') return;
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
