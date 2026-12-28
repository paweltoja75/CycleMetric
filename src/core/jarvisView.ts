/**
 * Co jest teraz na ekranie i otwieranie miejsc z mapy, oba tylko z włączoną zgodą „JARVIS może pokazywać na ekranie”.
 * Pomiar działa wyłącznie wtedy, gdy strona natywna mówi, że JARVIS właśnie pyta (jvWatch), i trafia tylko do pamięci.
 */
import { CARDS, cardId, SCREENS, START_CARDS, startId, switchId } from './jarvisCards';
import { CmJarvis } from './jarvis';
import { isNative } from './native';
import { placeOf } from '../features/jarvisMap';
import type { NavTarget } from '../features/search/searchIndex';
import { chartOf, liveChart, type ChartView } from '../ui/chart/jarvisCharts';

const EVERY_MS = 200;
const TOUCH_MS = 10_000;
const DAY = 86_400_000;
type Box = [number, number, number, number];
interface Touch { id: string; x: number; y: number; date?: string; value?: number }
export interface JvView {
  schema: 1; app: 'CycleMetric'; at: string; screen: string;
  elements: Array<{ id: string; box: Box }>;
  charts: Array<{ id: string; plot: Box; from: string | number; to: string | number; min: number; max: number; scale: string }>;
  touch?: Touch;
}

const day = (t: number): string => new Date(t).toISOString().slice(0, 10);
const num = (v: number): number => Number(v.toPrecision(6));
const screens = new Set(Object.values(SCREENS));

/** Data i wartość pod palcem, liczone z zakresu wykresu. Poza polem wykresu nic. */
export function readAt(v: ChartView, x: number, y: number): { date?: string; value: number } | null {
  const [l, t, r, b] = v.plot;
  if (x < l || x > r || y < t || y > b || r <= l || b <= t) return null;
  const fx = (x - l) / (r - l), fy = (b - y) / (b - t);
  const at = v.from + (v.to - v.from) * fx;
  const value = v.scale === 'log' ? Math.exp(Math.log(v.min) + (Math.log(v.max) - Math.log(v.min)) * fy) : v.min + (v.max - v.min) * fy;
  return { ...(v.time ? { date: day(at) } : {}), value: num(value) };
}

/** Nadaje kartom, przełącznikom i ekranom stałe id. Wołane po każdym narysowaniu. */
export function tagIds(root: ParentNode): void {
  const put = (el: Element, id: string): void => { if (!el.id) el.id = id; };
  root.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => { if (START_CARDS[el.dataset.w!] && el.closest('#jv-start')) put(el, startId(el.dataset.w!)); });
  root.querySelectorAll<HTMLElement>('[data-feat],[data-card]').forEach((el) => {
    const k = el.dataset.feat ?? el.dataset.card!;
    const at = el.closest('#view > [id^="jv-"]');
    if (CARDS[k] && at && at.id !== SCREENS.start) put(el, cardId(k));
  });
  root.querySelectorAll<HTMLElement>('[data-swh]').forEach((el) => put(el, switchId(el.dataset.swh!)));
}

/** Widoczna część elementu w pikselach strony albo null. Zasłonięte (arkusz, menu, pasek) się nie liczą. */
function seen(el: Element, clip: Box): Box | null {
  const r = el.getBoundingClientRect();
  const b: Box = [Math.max(r.left, clip[0]), Math.max(r.top, clip[1]), Math.min(r.right, clip[2]), Math.min(r.bottom, clip[3])];
  if (b[2] - b[0] < 8 || b[3] - b[1] < 8) return null;
  for (const fy of [0.5, 0.1, 0.9]) for (const fx of [0.5, 0.1, 0.9]) {
    const hit = document.elementFromPoint(b[0] + (b[2] - b[0]) * fx, b[1] + (b[3] - b[1]) * fy);
    if (hit && (hit === el || el.contains(hit) || (el instanceof HTMLCanvasElement || el instanceof SVGElement) && hit.contains(el) && hit !== document.body && hit.closest('[id^="jv-"]') !== null && !screens.has(hit.id))) return b;
  }
  return null;
}

let touch: (Touch & { t: number }) | null = null;

/** Strona w pikselach ekranu telefonu. Położenie okna WebView dodaje strona natywna. */
export function collectView(now = Date.now()): JvView {
  const vv = window.visualViewport, k = window.devicePixelRatio * (vv?.scale ?? 1), ox = vv?.offsetLeft ?? 0, oy = vv?.offsetTop ?? 0;
  const px = (b: Box): Box => [Math.round((b[0] - ox) * k), Math.round((b[1] - oy) * k), Math.round((b[2] - ox) * k), Math.round((b[3] - oy) * k)];
  const top = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0, bottom = document.getElementById('nav')?.getBoundingClientRect().top ?? window.innerHeight;
  const full: Box = [0, 0, window.innerWidth, window.innerHeight], page: Box = [0, Math.max(0, top), window.innerWidth, Math.min(window.innerHeight, bottom)];
  const out: JvView = { schema: 1, app: 'CycleMetric', at: new Date(now).toISOString(), screen: document.querySelector('#view > [id^="jv-"]')?.id ?? 'jv-start', elements: [], charts: [] };
  document.querySelectorAll('[id^="jv-"]').forEach((el) => {
    if (screens.has(el.id)) return;
    let clip = el.closest('#view') ? page : full;
    const host = el.closest('.cl-host');
    if (host) { const h = host.getBoundingClientRect(); clip = [Math.max(clip[0], h.left), Math.max(clip[1], h.top), Math.min(clip[2], h.right), Math.min(clip[3], h.bottom)]; }
    const box = seen(el, clip);
    if (!box) return;
    out.elements.push({ id: el.id, box: px(box) });
    const v = liveChart(el.id)?.view();
    if (!v) return;
    const p: Box = [Math.max(v.plot[0], clip[0]), Math.max(v.plot[1], clip[1]), Math.min(v.plot[2], clip[2]), Math.min(v.plot[3], clip[3])];
    if (p[2] - p[0] < 8 || p[3] - p[1] < 8) return;
    // Gdy widać tylko część wykresu, zakresy opisują tę część, a nie całość.
    const at = (x: number): number => v.from + ((v.to - v.from) * (x - v.plot[0])) / (v.plot[2] - v.plot[0]);
    const x = (t: number): string | number => (v.time ? day(t) : Math.round(t));
    out.charts.push({ id: el.id, plot: px(p), from: x(at(p[0])), to: x(at(p[2])), min: readAt(v, p[0], p[3])?.value ?? num(v.min), max: readAt(v, p[0], p[1])?.value ?? num(v.max), scale: v.scale });
  });
  if (touch && now - touch.t <= TOUCH_MS) { const { t: _t, ...o } = touch; const [x, y] = px([o.x, o.y, o.x, o.y]); out.touch = { ...o, x, y }; }
  return out;
}

function onTouch(e: PointerEvent): void {
  const el = e.target as Element | null;
  // Pól tekstowych nie podajemy nigdy: tam mogą być notatki i kwoty.
  if (!el?.closest || el.closest('input,textarea,select,[contenteditable],[data-vault]')) return;
  if (e.type === 'pointermove' && !e.buttons && e.pointerType === 'mouse') return;
  const own = el.closest('[id^="jv-"]');
  if (!own || screens.has(own.id)) return;
  const c = chartOf(el), v = c?.view();
  touch = { id: c?.id ?? own.id, x: e.clientX, y: e.clientY, ...(v ? readAt(v, e.clientX, e.clientY) ?? {} : {}), t: Date.now() };
}

let timer = 0;
let sent = '';
let sentAt = 0;
const EVENTS = ['pointerdown', 'pointermove'] as const;

function watch(on: boolean): void {
  if (on === !!timer) return;
  if (!on) {
    window.clearInterval(timer);
    timer = 0;
    touch = null;
    sent = '';
    for (const ev of EVENTS) document.removeEventListener(ev, onTouch, true);
    return;
  }
  for (const ev of EVENTS) document.addEventListener(ev, onTouch, { capture: true, passive: true });
  const tick = (): void => {
    if (document.hidden || window.__CM_KULA__?.isOpen()) return;
    const v = collectView(), key = JSON.stringify({ ...v, at: '' });
    if (key === sent && Date.now() - sentAt < 1000) return;
    sent = key;
    sentAt = Date.now();
    void CmJarvis.putView({ json: JSON.stringify(v) }).catch(() => undefined);
  };
  timer = window.setInterval(tick, EVERY_MS);
  tick();
}

/** Przewija tak, żeby element był pod górnym paskiem (wysoki) albo na środku ekranu. */
function bring(el: Element): void {
  // Element w zwiniętym „Pokaż więcej” trzeba najpierw rozwinąć, inaczej nie ma czego pokazać.
  for (let d = el.parentElement?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  el.scrollIntoView({ block: el.getBoundingClientRect().height > window.innerHeight * 0.6 ? 'start' : 'center' });
  if (el.getBoundingClientRect().top < 64) window.scrollBy(0, el.getBoundingClientRect().top - 64);
}

/** Karty wyżej mogą jeszcze dostać dane i zepchnąć element z ekranu. Przez 2 s wraca na miejsce, chyba że ktoś dotknie ekranu. */
function hold(id: string): void {
  let left = 10;
  const stop = (): void => { left = 0; };
  for (const ev of ['pointerdown', 'wheel'] as const) document.addEventListener(ev, stop, { capture: true, passive: true, once: true });
  const again = (): void => {
    const el = document.getElementById(id), r = el?.getBoundingClientRect();
    if (left-- <= 0 || !el || !r) { for (const ev of ['pointerdown', 'wheel'] as const) document.removeEventListener(ev, stop, true); return; }
    if (r.height > 0 && (r.top > window.innerHeight - 120 || r.bottom < 120)) bring(el);
    window.setTimeout(again, 200);
  };
  window.setTimeout(again, 200);
}

/** Przechodzi do miejsca z mapy. Zmienia tylko widok: niczego nie zapisuje i nigdy nie otwiera Kuli. */
export function openPlace(o: { id?: string; from?: string; to?: string }): boolean {
  if (!o.id || window.__CM_KULA__?.isOpen()) return false;
  const nav = placeOf(o.id);
  if (!nav || nav.page === 'kula') return false;
  const id = o.id;
  if (document.getElementById(id)?.getClientRects().length) window.__CM_CLOSE__?.();
  else window.__CM_NAV__?.(nav as NavTarget);
  if (screens.has(id)) { window.scrollTo(0, 0); return true; }
  const from = Date.parse(o.from ?? ''), to = Date.parse(o.to ?? '');
  let left = 80, placed = false;
  const step = (): void => {
    const el = document.getElementById(id);
    if (el && !placed) { placed = true; bring(el); hold(id); }
    const c = liveChart(id), wants = Number.isFinite(from) && Number.isFinite(to) && to > from;
    if (el && (!wants || !isRangeable(id))) return;
    if (c?.range && c.view()) { c.range(from, to + DAY); return; }
    if (left-- > 0) window.setTimeout(step, 100); // wykres jeszcze czeka na dane
  };
  window.setTimeout(step, 60);
  return true;
}
const isRangeable = (id: string): boolean => [...Object.entries(CARDS), ...Object.entries(START_CARDS).map(([k, c]) => [`start-${k}`, c] as const)].some(([k, c]) => c.charts?.some((x) => x.time && (x.engine === 'multi' || x.engine === 'engine') && `jv-${k}${x.n ? `-${x.n}` : ''}` === id));

export function initJarvisView(): void {
  if (!isNative()) return;
  void CmJarvis.addListener('jvWatch', (d) => watch(d.on)).catch(() => undefined);
  void CmJarvis.addListener('jvOpen', (d) => void openPlace(d)).catch(() => undefined);
  void CmJarvis.takeOpen().then((d) => { if (d.id) openPlace(d); }).catch(() => undefined);
}
