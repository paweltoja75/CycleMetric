/** Spis wykresów na ekranie: stałe id `jv-`, opis dla ułatwień dostępu i pomiar tego, co wykres teraz pokazuje. */
import { CARDS, chartId, START_CARDS, startChartId, type CardChart } from '../../core/jarvisCards';

export interface ChartView {
  /** Pole wykresu bez osi, w pikselach strony (jak getBoundingClientRect). */
  plot: [number, number, number, number];
  /** Zakres osi X: czas (ms) albo liczba, gdy `time` = false. */
  from: number; to: number; time: boolean;
  min: number; max: number; scale: 'linear' | 'log';
}
export interface ChartApi {
  view: () => ChartView | null;
  /** Ustawia zakres dat na czas oglądania. Niczego nie zapisuje. */
  range?: (from: number, to: number) => void;
}
export interface LiveChart extends ChartApi { id: string; el: Element }

const live: LiveChart[] = [];

function find(root: Element): { id: string; def: CardChart } | null {
  const at = (el: Element | null | undefined, charts: CardChart[] | undefined, id: (c: CardChart) => string) => {
    const def = el && charts?.find((c) => c.host && root.matches(c.host));
    return def ? { id: id(def), def } : null;
  };
  const feat = root.closest<HTMLElement>('[data-feat]')?.dataset.feat ?? root.closest<HTMLElement>('[data-card]')?.dataset.card ?? (root.matches('.cl-host') ? 'chartlab' : '');
  const w = root.closest<HTMLElement>('[data-w]')?.dataset.w ?? '';
  return at(root, CARDS[feat]?.charts, (c) => chartId(feat, c)) ?? at(root, START_CARDS[w]?.charts, (c) => startChartId(w, c));
}

/** Silnik wykresu zgłasza się tu przy tworzeniu. Wykres spoza tabeli (np. Kula Śnieżna) zostaje bez id i nie trafia do JARVISA. */
export function registerChart(el: Element, root: Element, api: ChartApi): void {
  const hit = find(root);
  if (!hit) return;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', hit.def.name);
  addChart(hit.id, el, api);
}
export function addChart(id: string, el: Element, api: ChartApi): void {
  for (let i = live.length - 1; i >= 0; i--) if (!live[i].el.isConnected || live[i].el === el) live.splice(i, 1);
  // Chart Lab na pełnym ekranie to drugi wykres o tym samym id: atrybut dostaje ten nowszy.
  for (const c of live) if (c.id === id) c.el.removeAttribute('id');
  el.id = id;
  live.push({ id, el, ...api });
}
export function liveChart(id: string): LiveChart | undefined {
  const c = live.filter((x) => x.id === id && x.el.isConnected).at(-1);
  if (c && !c.el.id) c.el.id = id;
  return c;
}
export const chartOf = (el: Element | null): LiveChart | undefined => (el ? live.find((c) => c.el === el || c.el.contains(el)) : undefined);
