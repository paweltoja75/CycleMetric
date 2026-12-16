import type { NavTarget, SearchEntry } from './searchIndex';
import { norm } from './searchIndex';

declare global {
  interface Window {
    __CM_CUR__?: () => NavTarget;
    __CM_VER__?: string;
  }
}

type QuietNav = (t: NavTarget, quiet?: boolean) => void;

/** Wszystkie ekrany, które przechodzimy, żeby zebrać to, co naprawdę widać w aplikacji. */
export const CRAWL: Array<[NavTarget, string]> = [
  [{ page: 'start' }, 'Start'],
  [{ page: 'analiza', an: 'terminal' }, 'Analiza · Terminal'],
  [{ page: 'analiza', an: 'kompas' }, 'Analiza · Kompas'],
  [{ page: 'analiza', an: 'chart' }, 'Analiza · Chart Lab'],
  [{ page: 'analiza', an: 'risk', rk: 0 }, 'Analiza · Ryzyko'],
  [{ page: 'analiza', an: 'risk', rk: 1 }, 'Analiza · Sentyment'],
  [{ page: 'analiza', an: 'risk', rk: 2 }, 'Analiza · On-chain'],
  [{ page: 'analiza', an: 'risk', rk: 3 }, 'Analiza · ETF'],
  ...[0, 1, 2, 3, 4].map((mc): [NavTarget, string] => [{ page: 'analiza', an: 'macro', mc }, 'Analiza · Macro']),
  [{ page: 'analiza', an: 'macro', mc: 5, mf: 0 }, 'Analiza · Macro · Mapa cykli'],
  ...[0, 1, 2, 3, 4].map((rp): [NavTarget, string] => [{ page: 'raporty', rp }, 'Raporty']),
  [{ page: 'wiecej' }, 'Więcej'],
];

const HEAD = 'h1, h2, h3, summary, .eb';

/** Tekst elementu ze spacjami między węzłami (textContent skleja „cena”+„200D”). */
function textOf(el: Element | null): string {
  if (!el) return '';
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  let n: Node | null;
  while ((n = w.nextNode())) { const t = n.nodeValue?.trim(); if (t) parts.push(t); }
  return parts.join(' ').replace(/\s+/g, ' ');
}

/** Zbiera nagłówki kart i ich treść z jednego ekranu. */
export function harvest(root: ParentNode, nav: NavTarget, where: string): SearchEntry[] {
  const out: SearchEntry[] = [];
  const seen = new Set<string>();
  root.querySelectorAll<HTMLElement>(HEAD).forEach((h) => {
    const title = (h.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!title || title.length > 80 || seen.has(title)) return;
    seen.add(title);
    const box = h.closest<HTMLElement>('details, .card, section') ?? h.parentElement;
    const body = textOf(box).slice(0, 1500);
    out.push({ title, where, kw: body, nav: { ...nav, find: title }, live: true });
  });
  return out;
}

let cache: { key: string; list: SearchEntry[] } | null = null;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Buduje indeks z żywego interfejsu (raz na wersję i język). Po zakończeniu wraca na ekran użytkownika. */
export async function buildLiveIndex(): Promise<SearchEntry[]> {
  const key = `${window.__CM_VER__ ?? ''}|${localStorage.getItem('cm_lang') ?? ''}`;
  if (cache && cache.key === key) return cache.list;
  const nav = window.__CM_NAV__ as QuietNav | undefined;
  const view = document.getElementById('view');
  if (!nav || !view) return [];
  const back = window.__CM_CUR__?.() ?? { page: 'start' };
  const y = window.scrollY;
  document.documentElement.classList.add('cm-crawl');
  const list: SearchEntry[] = [];
  try {
    for (const [t, where] of CRAWL) {
      nav({ ...t }, true);
      await tick();
      await tick(); // tłumaczenie (MutationObserver) i moduły ładowane zaraz po renderze
      list.push(...harvest(view, t, where));
    }
    const sheet = document.getElementById('sheet');
    if (sheet) list.push(...harvest(sheet, { page: 'start', sheet: 'set' }, 'Ustawienia'));
  } finally {
    nav(back, true);
    window.scrollTo(0, y);
    document.documentElement.classList.remove('cm-crawl');
  }
  cache = { key, list };
  return list;
}

/** Fragment tekstu wokół trafienia, do podglądu pod wynikiem. */
export function snippet(text: string, q: string, len = 90): string {
  const n = norm(text);
  const w = norm(q).split(/\s+/).filter(Boolean)[0] ?? '';
  const i = w ? n.indexOf(w) : -1;
  if (i < 0) return '';
  const a = Math.max(0, i - 30);
  return (a > 0 ? '…' : '') + text.slice(a, a + len).trim() + (a + len < text.length ? '…' : '');
}
