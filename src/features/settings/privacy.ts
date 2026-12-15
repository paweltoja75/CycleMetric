/** Tryb prywatny: przełącznik w ustawieniach i oko na górnym pasku. Stan w `cm_priv`. */
const KEY = 'cm_priv';

function apply(on: boolean): void {
  document.body.dataset.priv = on ? 'on' : 'off';
  const t = document.getElementById('privTog') as HTMLInputElement | null;
  if (t) t.checked = on;
}

export function initPrivacy(): void {
  let on = localStorage.getItem(KEY) === '1';
  apply(on);
  const set = (v: boolean) => {
    on = v;
    localStorage.setItem(KEY, v ? '1' : '0');
    apply(v);
    window.__CM_TOAST__?.(v ? 'Tryb prywatny włączony: kwoty są rozmyte' : 'Tryb prywatny wyłączony');
  };
  document.getElementById('privBtn')?.addEventListener('click', () => set(!on));
  document.getElementById('privTog')?.addEventListener('change', (e) => set((e.target as HTMLInputElement).checked));
}
