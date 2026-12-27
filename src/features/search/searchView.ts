import { STATIC_INDEX, search, type NavTarget, type SearchEntry } from './searchIndex';
import { esc } from '../ui';
import { buildLiveIndex, snippet } from './liveIndex';

declare global {
  interface Window {
    __CM_NAV__?: (t: NavTarget, quiet?: boolean) => void;
  }
}

function dynamicEntries(): SearchEntry[] {
  const out: SearchEntry[] = [];
  try {
    const notes = JSON.parse(localStorage.getItem('cm_notes') || '[]') as Array<[string, string, string, string]>;
    for (const n of notes) out.push({ title: n[0], where: 'Raporty · notatka ' + n[1], kw: `${n[2]} ${n[3]}`, nav: { page: 'raporty', feat: 'brief', find: n[0] } });
  } catch { /* brak notatek */ }
  try {
    const mk = window.__CM_CHART__?.markers() ?? [];
    for (const m of mk) out.push({ title: 'Marker: ' + m.label, where: 'Analiza · Chart Lab · marker · ' + new Date(m.t).toLocaleDateString('pl-PL'), kw: 'marker', nav: { page: 'analiza', feat: 'markers', find: m.label } });
  } catch { /* brak markerów */ }
  return out;
}

/** Podpina pole „Szukaj w aplikacji” w panelu bocznym. */
export function mountSearch(drawer: HTMLElement): void {
  const input = drawer.querySelector<HTMLInputElement>('.search input');
  if (!input || input.dataset.bound) return;
  input.dataset.bound = '1';
  const box = document.createElement('div');
  box.className = 'sres';
  input.closest('label')!.after(box);
  let hits: SearchEntry[] = [];
  let live: SearchEntry[] = [];
  let state: 'idle' | 'busy' | 'ready' = 'idle';
  const warm = () => {
    if (state !== 'idle') return;
    state = 'busy';
    buildLiveIndex()
      .then((l) => { live = l; })
      .catch(() => { /* zostaje indeks ręczny */ })
      .finally(() => { state = 'ready'; draw(); });
  };
  const draw = () => {
    const q = input.value.trim();
    hits = q ? search(q, [...STATIC_INDEX, ...dynamicEntries(), ...live]) : [];
    const more = state === 'busy' ? '<p class="sm" style="padding:6px 4px">Przeszukuję wszystkie ekrany…</p>' : '';
    box.innerHTML = q
      ? hits.length
        ? hits.map((h, i) => {
            const sn = h.live ? snippet(h.kw, q) : '';
            return `<button class="item" data-hit="${i}"><span>${esc(h.title)}<small>${esc(h.where)}</small>${sn && sn !== h.title ? `<small class="snip">${esc(sn)}</small>` : ''}</span></button>`;
          }).join('') + more
        : state === 'busy'
          ? more
          : `<p class="sm" style="padding:8px 4px">Nic nie znaleziono dla „${esc(q)}”. Spróbuj: DCA, ryzyko, cel, CPI, płynność, halving, ETF.</p>`
      : '';
    box.querySelectorAll<HTMLElement>('[data-hit]').forEach((b) => (b.onclick = () => {
      const h = hits[+b.dataset.hit!];
      input.value = '';
      draw();
      window.__CM_NAV__?.(h.nav);
    }));
  };
  input.addEventListener('focus', warm);
  input.addEventListener('input', () => { warm(); draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && hits[0]) { const h = hits[0]; input.value = ''; draw(); input.blur(); window.__CM_NAV__?.(h.nav); }
  });
}

/** Po nawigacji: przewija do elementu z danym tekstem i na chwilę go podświetla. */
export function findAndFlash(text: string): void {
  const view = document.getElementById('view');
  if (!view) return;
  let el: HTMLElement | null = null;
  if (text.startsWith('w:')) el = view.querySelector<HTMLElement>(`[data-w="${text.slice(2)}"]`);
  else {
    const n = text.toLowerCase();
    const cand = view.querySelectorAll<HTMLElement>('h1, h2, h3, summary, .eb, b, label');
    for (const c of cand) if (c.textContent && c.textContent.toLowerCase().includes(n)) { el = c; break; }
  }
  if (!el) return;
  const det = el.closest('details');
  if (det) det.open = true;
  const card = el.closest<HTMLElement>('.card, section, details') ?? el;
  if (card.offsetParent === null) return;
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.add('flash');
  setTimeout(() => card.classList.remove('flash'), 1800);
}

/** Lupa na górnym pasku: otwiera menu i od razu ustawia kursor w polu wyszukiwania. */
export function mountSearchButton(): void {
  const brief = document.getElementById('briefBtn');
  if (!brief || document.getElementById('srchBtn')) return;
  const b = document.createElement('button');
  b.className = 'ib';
  b.id = 'srchBtn';
  b.setAttribute('aria-label', 'Szukaj');
  b.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  brief.before(b);
  b.onclick = () => {
    document.getElementById('menu')?.click();
    const i = document.querySelector<HTMLInputElement>('#drawer .search input');
    setTimeout(() => i?.focus(), 60);
  };
}
