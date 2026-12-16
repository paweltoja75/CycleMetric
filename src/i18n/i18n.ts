/**
 * Języki aplikacji. Polski to język źródłowy: teksty w kodzie są po polsku, a dla innych języków
 * warstwa tłumaczeń podmienia gotowe teksty na ekranie według słownika (src/i18n/dict.txt).
 * Słownik ładuje się dopiero po wybraniu innego języka niż polski.
 * Teksty bez tłumaczenia zostają po polsku, więc nic się nie psuje, gdy czegoś brakuje.
 */
export interface Lang { id: string; flag: string; name: string; col: number }
export const LANGS: Lang[] = [
  { id: 'pl', flag: '🇵🇱', name: 'Polski', col: 0 },
  { id: 'en', flag: '🇬🇧', name: 'English', col: 1 },
];
/** Kolejne języki (słownik ma już część tłumaczeń): de 2, es 3, fr 4, it 5, pt 6. Dodamy po uzupełnieniu. */
const KEY = 'cm_lang';

export function currentLang(): Lang {
  let id = 'pl';
  try { id = JSON.parse(localStorage.getItem(KEY) || '"pl"'); } catch { /* domyślnie polski */ }
  return LANGS.find((l) => l.id === id) ?? LANGS[0];
}
export function setLang(id: string): void { localStorage.setItem(KEY, JSON.stringify(id)); }

export interface Dict { exact: Map<string, string>; words: Array<[RegExp, string]>; tmpl: Map<string, string> }

/** Liczby, daty i godziny (razem z odstępem/przecinkiem po nich) zamieniamy na „#”, żeby jeden wiersz słownika pasował do każdej wartości. */
const NUM = /\d[\d\s,.:]*/g;
export const tmplKey = (t: string): string => t.replace(NUM, '#');
const UNITS = new Set(['x', 'y', 'k', 'pp', 'sat', 'vB', 'min', 'h', 'd', 'sek']);
const PL_CH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

/** Kolumny rozdzielone „|”: pl, en, de, es, fr, it, pt. Wiersz zaczynający się od „~” to zamiana słowa w tekstach z liczbami. */
export function parseDict(tsv: string, col: number): Dict {
  const exact = new Map<string, string>();
  const words: Array<[RegExp, string]> = [];
  const tmpl = new Map<string, string>();
  for (const line of tsv.split('\n')) {
    if (!line.trim() || line.startsWith('# ')) continue;
    const c = line.split('|');
    const src = c[0];
    const dst = (c[col] ?? '').trim();
    if (!src || !dst) continue;
    if (src.startsWith('~')) {
      const w = src.slice(1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      words.push([new RegExp(`(^|[\\s(·/,])${w}(?=$|[\\s).,:·/])`, 'g'), dst]);
    } else if (src.includes('#')) tmpl.set(src, dst);
    else exact.set(src, dst);
  }
  return { exact, words, tmpl };
}

const PRE = /^([●▲▼↑↓←→+−\-•·✓✱○⚠🔥]+\s*)/;
const POST = /(\s*[›▾:…*]+)$/;

/** Tłumaczy jeden tekst. Zwraca null, gdy nie ma tłumaczenia. */
export function translate(d: Dict, text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const hit = d.exact.get(t);
  if (hit) return text.replace(t, hit);
  const pre = t.match(PRE)?.[1] ?? '';
  const post = t.slice(pre.length).match(POST)?.[1] ?? '';
  const core = t.slice(pre.length, t.length - post.length);
  if ((pre || post) && core) {
    const h = d.exact.get(core);
    if (h) return text.replace(t, pre + h + post);
  }
  if (/\d/.test(t)) {
    const nums = t.match(NUM) ?? [];
    const tp = d.tmpl.get(tmplKey(t));
    if (tp) {
      let i = 0;
      const out = tp.replace(/#(\d)?/g, (_m, k?: string) => nums[k ? +k - 1 : i++] ?? '');
      return text.replace(t, out);
    }
    if (d.words.length && t.length <= 60) {
      let out = t;
      let rest = t;
      for (const [re, w] of d.words) {
        out = out.replace(re, (_m, a: string) => a + w);
        rest = rest.replace(re, '$1 ');
      }
      // Słowa podmieniamy tylko wtedy, gdy przetłumaczymy całą etykietę (bez mieszanki języków).
      const left = rest.match(/\p{L}+/gu) ?? [];
      const ok = left.every((x) => /^[A-Z]+$/.test(x) || UNITS.has(x));
      if (out !== t && ok && !PL_CH.test(out)) return text.replace(t, out);
    }
  }
  return null;
}

const ATTRS = ['placeholder', 'aria-label', 'title'];

function apply(d: Dict, root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement;
    if (p && (p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('textarea,[data-noi18n]'))) return;
    const v = translate(d, root.nodeValue ?? '');
    if (v != null && v !== root.nodeValue) root.nodeValue = v;
    return;
  }
  if (!(root instanceof Element)) return;
  if (root.closest('[data-noi18n]')) return;
  const els = [root, ...root.querySelectorAll('[placeholder],[aria-label],[title]')];
  for (const e of els) for (const a of ATTRS) {
    const v = e.getAttribute(a);
    if (v) { const t = translate(d, v); if (t != null && t !== v) e.setAttribute(a, t); }
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list: Node[] = [];
  let n: Node | null;
  while ((n = w.nextNode())) list.push(n);
  for (const x of list) apply(d, x);
}

/** Uruchamia tłumaczenie całej strony i obserwuje zmiany. */
export async function initI18n(): Promise<void> {
  const L = currentLang();
  document.documentElement.lang = L.id;
  if (L.id === 'pl') return;
  const raw = (await import('./dict.txt?raw')).default as string;
  const d = parseDict(raw, L.col);
  let busy = false;
  const run = (nodes: Node[]) => { if (busy) return; busy = true; try { nodes.forEach((x) => apply(d, x)); } finally { busy = false; } };
  run([document.body]);
  new MutationObserver((ms) => {
    const nodes: Node[] = [];
    for (const m of ms) {
      if (m.type === 'characterData') nodes.push(m.target);
      else m.addedNodes.forEach((x) => nodes.push(x));
    }
    run(nodes);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

/** Wybór języka w Ustawieniach: flagi z nazwami. */
export function mountLangPicker(el: HTMLElement): void {
  const cur = currentLang();
  el.setAttribute('data-noi18n', '');
  el.innerHTML = `<div class="eb">Język · Language</div>
  <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${LANGS.map((l) => `<button class="m" data-lang="${l.id}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;font-size:14px;${l.id === cur.id ? 'border-color:var(--p);color:var(--p);font-weight:600' : ''}"><span style="font-size:22px;line-height:1">${l.flag}</span>${l.name}</button>`).join('')}</div>
  <p class="sm">${cur.id === 'pl' ? 'Zmiana języka uruchomi aplikację ponownie.' : 'The app restarts after changing the language. A few texts may still appear in Polish while translation is completed.'}</p>`;
  el.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => (b.onclick = () => {
    if (b.dataset.lang === cur.id) return;
    setLang(b.dataset.lang!);
    location.reload();
  }));
}
