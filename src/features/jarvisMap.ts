/**
 * Mapa aplikacji dla JARVISA: ekrany, karty, wykresy i przełączniki ze stałymi id. Powstaje z layout.ts, layoutInfo.ts
 * i tabeli kart. `npm run mapa` zapisuje ją do public/jarvis-map.json, a okienko oddaje metodą call("map").
 */
import { CARDS, cardId, chartId, GESTURES, NESTED, SCREENS, START_CARDS, startChartId, startId, switchId, type CardChart, type CardDef } from '../core/jarvisCards';
import { keysOf, LAYOUT, type Block, type NavLike } from './layout';
import { INFO } from './layoutInfo';

export interface MapElement {
  id: string; name: string; kind: 'karta' | 'wykres' | 'przycisk' | 'przełącznik'; desc: string;
  gestures?: string[]; series?: string[]; items?: string[]; modes?: Record<string, string[]>; options?: string[]; range?: boolean; card?: string; switch?: string; option?: string;
}
export interface MapScreen { id: string; name: string; desc: string; path: string; elements: MapElement[] }
export interface JarvisMap { schema: 1; app: 'CycleMetric'; screens: MapScreen[]; closed: Array<{ name: string; why: string }> }

const short = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n).replace(/[\s,;(]+\S*$/, '')}…` : s);
const chartEl = (id: string, card: string, c: CardChart, at: Partial<MapElement>): MapElement => ({
  id, name: c.name, kind: 'wykres', desc: c.time ? 'Wykres w czasie.' : 'Wykres bez osi dat.', gestures: GESTURES[c.engine], series: c.series,
  ...(c.modes ? { modes: c.modes } : {}), range: c.time && (c.engine === 'multi' || c.engine === 'engine'), card, ...at,
});
function cardEls(key: string, at: Partial<MapElement> = {}): MapElement[] {
  const c: CardDef = CARDS[key];
  const card: MapElement = {
    id: cardId(key), name: INFO[key]?.[0] ?? key, kind: key === 'kulabtn' ? 'przycisk' : 'karta', desc: short(INFO[key]?.[1] ?? c.skip ?? '', 400),
    ...(c.items?.length ? { items: c.items } : {}), ...(c.series?.length ? { series: c.series } : {}), ...at,
  };
  return [card, ...(c.charts ?? []).map((x) => chartEl(chartId(key, x), card.id, x, at)), ...Object.entries(NESTED).filter(([, p]) => p === key).flatMap(([k]) => cardEls(k, { ...at, card: card.id }))];
}
const NESTED_INFO: Record<string, [string, string]> = {
  longcycles: ['Długie cykle', 'Cykle cywilizacyjne i to, co mówią o ryzyku. Dowody bywają słabe.'], metcalfe: ['Wartość sieci', 'Ile BTC byłby wart według liczby aktywnych adresów (prawo Metcalfe’a).'],
  cyclelevels: ['Poziomy cyklu', 'Szczyty, dna i połowa drogi między nimi.'], horizon: ['Horyzont pieniądza', 'Kalkulator: pieniądz, kredyt czy kapitał, bon USA czy stablecoin.'], sthregime: ['Reżim krótkoterminowych', 'Czy cena jest nad kosztem krótkoterminowych posiadaczy.'],
};
const blockEls = (b: Block): MapElement[] => {
  if (typeof b === 'string') return cardEls(b);
  const id = switchId(b.sw);
  return [
    { id, name: b.title, kind: 'przełącznik', desc: 'Pokazuje jedną z kart naraz.', gestures: ['dotknięcie pozycji: zmienia kartę'], options: b.items.map((i) => i[0]) },
    ...b.items.flatMap((i) => [i[1]].flat().flatMap((k) => cardEls(k, { switch: id, option: i[0] }))),
  ];
};

export function buildJarvisMap(): JarvisMap {
  const start: MapScreen = {
    id: SCREENS.start, name: 'Start', desc: 'Najważniejsze na dziś. Część kart znika przy spokojniejszym widoku albo innym pulpicie.', path: 'Start',
    elements: Object.entries(START_CARDS).flatMap(([k, c]) => {
      const card: MapElement = { id: startId(k), name: c.nazwa, kind: k === 'snow' ? 'przycisk' : 'karta', desc: c.opis, ...(c.items ? { items: c.items } : {}), ...(c.series ? { series: c.series } : {}) };
      return [card, ...(c.charts ?? []).map((x) => chartEl(startChartId(k, x), card.id, x, {}))];
    }),
  };
  const screens = LAYOUT.filter((t) => t.page !== 'kula').flatMap((t) => t.subs.map((s): MapScreen => {
    const path = [t.page === 'analiza' ? 'Analiza' : '', t.label, t.subs.length > 1 ? s.label : ''].filter(Boolean).join(' → ');
    return { id: SCREENS[s.id], name: s.label, desc: `Karty: ${s.blocks.flatMap(keysOf).map((k) => INFO[k]?.[0] ?? k).join(', ')}.`, path, elements: s.blocks.flatMap(blockEls).map((e) => { const n = NESTED_INFO[e.id.slice(3)]; return n ? { ...e, name: n[0], desc: n[1] } : e; }) };
  }));
  return { schema: 1, app: 'CycleMetric', screens: [start, ...screens], closed: [{ name: 'Kula Śnieżna', why: 'Prywatne kwoty właściciela. Ekran zamknięty na PIN, nie otwieraj go i nie pytaj o niego.' }, { name: 'Kopia zapasowa', why: 'Zawiera Kulę Śnieżną. Zamknięta na PIN.' }] };
}

/** Dokąd przejść po id z mapy. null = id nie ma na mapie. Kuli nie ma tu nigdy. */
export function placeOf(id: string): NavLike | null {
  if (id === SCREENS.start || Object.entries(START_CARDS).some(([k, c]) => id === startId(k) || c.charts?.some((x) => id === startChartId(k, x)))) return { page: 'start' };
  for (const t of LAYOUT) if (t.page !== 'kula') for (const s of t.subs) {
    const nav: NavLike = { page: t.page, an: t.page === 'analiza' ? t.id : undefined, sub: s.id };
    if (id === SCREENS[s.id]) return nav;
    for (const b of s.blocks) {
      if (typeof b !== 'string' && id === switchId(b.sw)) return nav;
      for (const k of keysOf(b)) if (cardEls(k).some((e) => e.id === id)) return { page: t.page, feat: k };
    }
  }
  return null;
}
