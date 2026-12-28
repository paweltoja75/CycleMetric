/** Ustawienia: karta Kuli Śnieżnej i dwie zgody dla JARVISA (obie domyślnie wyłączone). */
import { CmJarvis, JARVIS_EVENT, type JarvisFlags } from '../../core/jarvis';
import { isNative } from '../../core/native';
import { kulaEnabled, setKulaEnabled } from '../portfolio/kulaGate';

const row = (k: string, title: string, note: string): string =>
  `<label class="row" style="min-height:48px"><span>${title}<br><span class="sm">${note}</span></span><input type="checkbox" data-jv="${k}" style="width:22px;height:22px;accent-color:var(--p);flex-shrink:0"></label>`;

export function mountJarvisSettings(el: HTMLElement): void {
  const native = isNative();
  el.innerHTML = `${row('kula', 'Karta „Kula Śnieżna”', 'Po wyłączeniu znika też jej przycisk ze Startu i z „Więcej”. Dane zostają. Włączenie i każde wejście wymagają PIN-u albo odcisku palca.')}
    <div class="eb">JARVIS</div>
    ${row('read', 'JARVIS może czytać w tle', 'Rynek, ryzyko, cykle, makro i wykresy. Bez Kuli Śnieżnej, Twoich kwot, notatek i kluczy. Wyłączenie od razu kasuje zapisane dla niego dane.')}
    ${row('show', 'JARVIS może pokazywać na ekranie', 'Widzi, co jest teraz na ekranie i gdzie dotykasz wykresu, i może otworzyć wskazane miejsce. Nigdy Kulę Śnieżną.')}
    ${native ? '' : '<p class="sm">JARVIS działa tylko w aplikacji na Androida.</p>'}`;
  const box = (k: string): HTMLInputElement => el.querySelector<HTMLInputElement>(`[data-jv=${k}]`)!;
  const kula = box('kula');
  kula.checked = kulaEnabled();
  kula.onchange = async () => {
    const want = kula.checked;
    kula.checked = !want; // zmienia się dopiero po PIN-ie
    if (await setKulaEnabled(want)) kula.checked = want;
  };
  const show = (f: JarvisFlags): void => { box('read').checked = f.read; box('show').checked = f.show; };
  for (const name of ['read', 'show'] as const) {
    const b = box(name);
    b.disabled = !native;
    b.onchange = async () => {
      try {
        const f = await CmJarvis.setFlag({ name, on: b.checked });
        show(f);
        window.dispatchEvent(new CustomEvent(JARVIS_EVENT, { detail: f }));
      } catch {
        b.checked = !b.checked;
        window.__CM_TOAST__?.('Nie udało się zapisać zgody.');
      }
    };
  }
  if (native) void CmJarvis.flags().then(show).catch(() => undefined);
}
