/**
 * Tryb prywatny: rozmywa kwoty osobiste. Jedyny przełącznik jest na końcu Ustawień (Saz, 27.12.2026: bez skrótu
 * na górnym pasku). Włączenie działa od razu, a wyłączenie wymaga potwierdzenia, które odblokowuje się po 10 s.
 * To samo pytanie chroni edycję aktywów w Kuli Śnieżnej (`__CM_REVEAL__`), bo widać tam ilości. Stan w `cm_priv`.
 */
const KEY = 'cm_priv';
export const REVEAL_WAIT_S = 10;

declare global { interface Window { __CM_REVEAL__?: (show: () => void) => void } }

/** Odlicza co sekundę od `from` do 0; `tick` dostaje też wartość początkową. Zwraca funkcję, która przerywa odliczanie. */
export function countdown(from: number, tick: (left: number) => void): () => void {
  let left = from;
  tick(left);
  const id = setInterval(() => {
    left -= 1;
    if (left <= 0) clearInterval(id);
    tick(left);
  }, 1000);
  return () => clearInterval(id);
}

/** Pyta, czy na pewno pokazać kwoty. Każde inne zamknięcie niż potwierdzenie (Anuluj, Wstecz, wyjście z aplikacji) to rezygnacja. */
function askReveal(text: string, onConfirm: () => void): void {
  if (document.querySelector('dialog[open]')) return;
  const box = document.createElement('dialog');
  box.className = 'privdlg';
  box.setAttribute('aria-labelledby', 'privAskT');
  box.innerHTML = `<h2 id="privAskT">Na pewno pokazać aktywa?</h2>
    <p>${text}</p>
    <button class="sbtn" data-pv-no autofocus>Anuluj</button>
    <button class="sbtn privyes" data-pv-yes disabled></button>`;
  const yes = box.querySelector<HTMLButtonElement>('[data-pv-yes]')!;
  const stop = countdown(REVEAL_WAIT_S, (left) => {
    yes.disabled = left > 0;
    yes.textContent = left > 0 ? `Pokaż aktywa (${left})` : 'Pokaż aktywa';
  });
  const onHide = (): void => { if (document.hidden) box.close(); };
  document.addEventListener('visibilitychange', onHide);
  box.addEventListener('close', () => {
    stop();
    document.removeEventListener('visibilitychange', onHide);
    box.remove();
  });
  box.querySelector<HTMLButtonElement>('[data-pv-no]')!.onclick = () => box.close();
  yes.onclick = () => { box.close(); onConfirm(); };
  document.body.appendChild(box);
  box.showModal();
}

export function initPrivacy(): void {
  const tog = document.getElementById('privTog') as HTMLInputElement | null;
  const apply = (on: boolean): void => {
    document.body.dataset.priv = on ? 'on' : 'off';
    if (tog) tog.checked = on;
  };
  const set = (on: boolean): void => {
    localStorage.setItem(KEY, on ? '1' : '0');
    apply(on);
    window.__CM_TOAST__?.(on ? 'Tryb prywatny włączony: kwoty są rozmyte' : 'Tryb prywatny wyłączony');
  };
  apply(localStorage.getItem(KEY) === '1');
  tog?.addEventListener('change', () => {
    if (tog.checked) { set(true); return; }
    tog.checked = true; // zostaje włączony, dopóki użytkownik nie potwierdzi
    askReveal('Kwoty portfela, Kuli Śnieżnej, rejestru i DCA będą widoczne dla każdego, kto patrzy na ekran.', () => set(false));
  });
  window.__CM_REVEAL__ = (show) => {
    if (localStorage.getItem(KEY) !== '1') { show(); return; }
    askReveal('Ilości i ceny zakupu będą widoczne tylko w oknie edycji. Tryb prywatny zostaje włączony.', show);
  };
}
