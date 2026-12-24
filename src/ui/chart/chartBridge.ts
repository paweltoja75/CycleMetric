import { BAR_PATTERN_MODES, EMOJI_TOOLS, GROUPS, TEXT_TOOLS, TOOL_DEFS, toolDef } from './drawTools';
import { EMOJI_CATS, ICON_SET, STICKERS } from './emojiSets';
import { AI_SUGGESTIONS, aiPrompt } from '../../math/aiRange';
import { askGemini, geminiKey, setGeminiKey } from '../../core/creators';
import { atEnd, closePos, newReplay, openPos, posPnl, startIndex, stepReplay, totalPnl, type ReplayState } from '../../math/barReplay';
import { ChartEngine, type Bar, type ChartMarker, type CursorStyle, type Drawing, type LayerFlags, type ToolId } from './chartEngine';
import type { Kline } from '../../core/dataClient';
import { getData } from '../../core/store';
import { INTERVALS, PAIRS, aggregate, loadInterval, loadPair, monthlyFromDaily, pairDef, quickQuote, refreshEvery, type PairId } from '../../core/pairData';
import { loadGlobalRows } from '../../core/globalHistory';
import { START_ASSETS, globalBars, loadFredAsset, loadGlobal, startAsset, startQuote } from '../../core/startAssets';
import { SYN_EXAMPLES, FRED_ALIASES, loadSynthetic, parseFormula } from '../../core/synthetic';
import { getCvddKey, loadCvdd, loadOnchain, setCvddKey } from '../../core/cvddData';
import { loadCbbi, loadWooCvdd } from '../../core/chainExtra';
import { attachChartEvents } from '../../features/start/chartEvents';
import { EXTRAS, INDICATORS, VIS_GROUPS, defaultParams, indicatorDef, type ActiveIndicator, type IndicatorDef, type LineStyle, type ParamDef } from '../../math/indicators';

/** Most między powłoką interfejsu (shell.js) a silnikiem wykresu. */

export interface MarkerEntry {
  id: string;
  t: number;
  label: string;
  on: boolean;
  custom?: boolean;
}

const LAYERS_KEY = 'cm_layers_v1';
const MARKERS_KEY = 'cm_markers_v1';
const TF_KEY = 'cm_lab_tf';
const PAIR_KEY = 'cm_lab_pair';
const MAGNET_KEY = 'cm_lab_magnet';
const DAY = 864e5;

const DEFAULT_MARKERS: MarkerEntry[] = [
  ['h1', '2012-11-28', 'Halving 1'],
  ['h2', '2016-07-09', 'Halving 2'],
  ['h3', '2020-05-11', 'Halving 3'],
  ['h4', '2024-04-20', 'Halving 4'],
  ['t17', '2017-12-17', 'Szczyt 2017'],
  ['b18', '2018-12-15', 'Dno 2018'],
  ['t21', '2021-11-10', 'Szczyt 2021'],
  ['b22', '2022-11-21', 'Dno 2022'],
  ['e16', '2016-11-08', 'Wybory USA'],
  ['e20', '2020-11-03', 'Wybory USA'],
  ['e24', '2024-11-05', 'Wybory USA'],
  ['etf', '2024-01-11', 'Start ETF Spot'],
  ['cv', '2020-03-12', 'Krach COVID'],
  ['ftx', '2022-11-08', 'Upadek FTX'],
  ['b11', '2011-11-18', 'Dno 2011'],
  ['t13', '2013-12-04', 'Szczyt 2013'],
  ['gox', '2014-02-24', 'Upadek Mt. Gox'],
  ['b15', '2015-01-14', 'Dno 2015'],
  ['t25', '2025-10-06', 'Szczyt 2025'],
  ['fut', '2017-12-18', 'Start futures CME'],
  ['luna', '2022-05-09', 'Upadek Terra/LUNA'],
  ['qt22', '2022-03-16', 'Fed: start podwyżek 2022'],
  ['cut24', '2024-09-18', 'Fed: pierwsza obniżka 2024'],
  ['h5', '2028-04-15', 'Halving 5 (szacunek)'],
].map(([id, d, label]) => ({ id, t: Date.parse(d + 'T00:00:00Z'), label, on: !id.startsWith('e') && !['cv', 'ftx', 'gox', 'fut', 'luna', 'qt22', 'cut24'].includes(id) }));

let daily: Bar[] = [];
let weekly: Bar[] = [];
const engines = new Map<string, ChartEngine>();
type EvCtl = ReturnType<typeof attachChartEvents>;
const evCtls = new Map<string, EvCtl>();

/** Włącza albo wyłącza znaczniki wiadomości i wydarzeń makro na danym wykresie. */
function setChartEvents(slot: string, e: ChartEngine, wrap: HTMLElement, on: boolean): void {
  evCtls.get(slot)?.detach();
  evCtls.delete(slot);
  if (on) evCtls.set(slot, attachChartEvents(e, wrap));
}
const evTap = (slot: string) => (ev: Parameters<EvCtl['onTap']>[0]) => evCtls.get(slot)?.onTap(ev);
const AS_EV_KEY = 'cm_as_events';

function toBars(rows: Kline[] | undefined | null): Bar[] {
  return (rows ?? []).map((k) => ({ t: k[0], o: k[1], h: k[2], l: k[3], c: k[4], v: k[5] }));
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* brak miejsca */
  }
}

export function getMarkers(): MarkerEntry[] {
  const saved = load<MarkerEntry[]>(MARKERS_KEY, []);
  const byId = new Map(saved.map((m) => [m.id, m]));
  const merged = DEFAULT_MARKERS.map((m) => ({ ...m, on: byId.get(m.id)?.on ?? m.on }));
  return merged.concat(saved.filter((m) => m.custom)).sort((a, b) => a.t - b.t);
}

export function setMarkers(list: MarkerEntry[]): void {
  save(MARKERS_KEY, list);
  const active = activeMarkers();
  engines.forEach((e, k) => e.setMarkers(k.startsWith('lab') ? labMarkers() : active));
}

function activeMarkers(): ChartMarker[] {
  return getMarkers()
    .filter((m) => m.on)
    .map((m) => ({ t: m.t, label: m.label }));
}

function layers(): LayerFlags {
  return { bmsb: false, ...load<LayerFlags>(LAYERS_KEY, { sma20: true, ema21: false, sma50: true, sma200: true }) };
}

function toKlines(b: Bar[]): Kline[] {
  return b.map((k) => [k.t, k.o, k.h, k.l, k.c, k.v ?? 0]);
}

const SYN_KEY = 'cm_syn_list';
const synList = (): string[] => load<string[]>(SYN_KEY, []).filter((x) => typeof x === 'string');

/** Definicja pary albo wykresu syntetycznego (id zaczyna się od „=”). */
function defOf(p: string): { label: string; decimals?: number; note: string } {
  if (p.startsWith('=')) return { label: `ƒ ${p.slice(1)}`, decimals: undefined, note: 'Wykres syntetyczny.' };
  const d = pairDef(p);
  return { label: d.label, decimals: p === 'BTC/USD' ? undefined : d.decimals, note: d.note };
}

/** Świece dla pary i interwału. BTC/USD (1D i dłużej) z pełnej historii (od 2011), reszta z Binance. */
async function barsFor(pair: PairId, tf: string): Promise<{ bars: Bar[]; note: string }> {
  if (pair.startsWith('=')) {
    const r = await loadSynthetic(pair.slice(1), tf, () => toKlines(daily));
    return { bars: toBars(r.rows), note: r.note };
  }
  if (pair === 'BTC/USD' && daily.length) {
    if (tf === '1D') return { bars: daily, note: '' };
    if (tf === '1W') return { bars: weekly, note: '' };
    const m = monthlyFromDaily(toKlines(daily));
    if (tf === '1M') return { bars: toBars(m), note: '' };
    const f = { '3M': 3, '6M': 6, '12M': 12 }[tf];
    if (f) return { bars: toBars(aggregate(m, f, true)), note: '' };
  }
  const r = await loadInterval(pair, tf);
  return { bars: toBars(r.rows), note: r.note };
}

function mount(slot: string, create: () => ChartEngine): ChartEngine {
  evCtls.get(slot)?.detach();
  evCtls.delete(slot);
  engines.get(slot)?.destroy();
  const e = create();
  engines.set(slot, e);
  return e;
}

export function setSeries(d: Kline[] | null | undefined, w: Kline[] | null | undefined): void {
  daily = toBars(d);
  weekly = toBars(w);
}

// ------------------------------------------------------------------ Start

/** Wszystkie pary: wbudowane + własne dodane przez użytkownika na Starcie. */
export function allPairs(): string[] {
  const custom = load<string[]>('cm_pairs', []).filter((p) => typeof p === 'string' && /^[A-Z0-9]{2,10}\/[A-Z0-9]{2,10}$/.test(p));
  return [...PAIRS.map((p) => p.id), ...custom.filter((c) => !PAIRS.some((p) => p.id === c))];
}

/** Lista aktywów do wyboru na Starcie: najczęściej obserwowane tickery (id i opis). */
export function startList(): Array<[string, string]> {
  return START_ASSETS.map((a) => [a.id, a.label]);
}

/** Notowanie pary z cache; gdy brak, pobiera w tle i woła `onReady`. */
export function pairQuote(pair: string, onReady?: () => void): { v: number; ch: number; dec: number; unit: string } | null {
  const sa = startAsset(pair);
  if (sa && sa.kind !== 'pair') return startQuote(pair, onReady);
  const q = quickQuote(pair);
  if (!q && onReady)
    loadPair(pair, '1d')
      .then(onReady)
      .catch(() => undefined);
  return q;
}

/** Świece tygodniowe z dziennych (tydzień od poniedziałku, UTC). */
export function weekAgg(bars: Bar[]): Bar[] {
  const out: Bar[] = [];
  for (const k of bars) {
    const d = new Date(k.t);
    const wk = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * DAY;
    const last = out[out.length - 1];
    if (last && last.t === wk) {
      last.h = Math.max(last.h, k.h);
      last.l = Math.min(last.l, k.l);
      last.c = k.c;
      last.v += k.v;
    } else out.push({ t: wk, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v });
  }
  return out;
}

/** Czy dane mają prawdziwe świece (a nie tylko zamknięcia, jak FRED i CoinGecko). */
export const hasOHLC = (bars: Bar[]): boolean => bars.slice(-60).some((k) => k.h !== k.l);

const PERIODS: [string, number][] = [
  ['1M', 30],
  ['3M', 91],
  ['6M', 182],
  ['1R', 365],
  ['5L', 1826],
  ['Max', 0],
];

/**
 * Wachlarz kwantylowy na wykresie Głównego aktywa (Saz, 19.12.2026): tylko gdy jednocześnie
 * BTC/USD, świece i skala LOG. W każdym innym układzie wykres zostaje czysty.
 * Spokojna wersja wskaźnika Saz (model 1, same pasma, bez etykiet stref i halvingów).
 */
export const ASSET_FAN: ActiveIndicator = {
  uid: 'asset-qfan', id: 'sazcowen', params: { model: 1, metcalfe: 0, halvings: 0, zones: 0, ribbon: 0, traffic: 0, forecast: 0, wicks: 0 },
};
export const showAssetFan = (pair: string, candles: boolean, log: boolean): boolean => pair === 'BTC/USD' && candles && log;

export function mountAsset(root: HTMLElement | null, pair: string, readout: HTMLElement | null): void {
  if (!root) return;
  root.innerHTML = `<div class="as-wrap" style="position:relative"><div class="as-host" style="height:330px;margin-top:8px"></div></div><div class="pills as-per" style="padding:6px 0 0;flex-wrap:wrap">${PERIODS.map(
    ([l, d]) => `<button data-per="${d}" class="${l === '1R' ? 'on' : ''}">${l}</button>`,
  ).join('')}<button data-astype aria-label="Typ wykresu" title="Linia albo świece">${load<string>('cm_as_type', 'line') === 'candles' ? 'Świece' : 'Linia'}</button><button data-aslog class="${load<boolean>('cm_as_log', false) ? 'on' : ''}" aria-pressed="${load<boolean>('cm_as_log', false)}" title="Skala logarytmiczna">LOG</button><button data-asev class="${load<boolean>(AS_EV_KEY, true) ? 'on' : ''}" aria-pressed="${load<boolean>(AS_EV_KEY, true)}" title="Wiadomości i dane makro na wykresie">⚡ Wydarzenia</button></div><div class="sm">Przesuń palcem, aby przewijać. Dwa palce: powiększenie. Przytrzymaj: kursor. Oś cen: przeciągnij, aby skalować.</div>`;
  const host = root.querySelector<HTMLElement>('.as-host') as HTMLElement;
  let bars = pair === 'BTC/USD' ? daily : [];
  const e = mount('asset', () =>
    new ChartEngine(host, {
      mode: 'line',
      tools: false,
      timeframe: '1D',
      onEvent: evTap('asset'),
      onRange: (a, b) => {
        if (!readout || !bars.length) return;
        const first = bars.find((k) => k.t >= a) ?? bars[0];
        const lastIdx = bars.findIndex((k) => k.t > b);
        const last = bars[lastIdx === -1 ? bars.length - 1 : Math.max(0, lastIdx - 1)];
        const ch = (last.c / first.c - 1) * 100;
        readout.textContent = `${new Date(first.t).toLocaleDateString('pl-PL')} – ${new Date(last.t).toLocaleDateString('pl-PL')} · ${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1).replace('.', ',')}%`;
      },
    }),
  );
  e.setData(bars);
  e.setLog(load<boolean>('cm_as_log', false));
  let fanOn: boolean | null = null;
  const syncFan = (candles: boolean): void => {
    const on = showAssetFan(pair, candles, e.isLog());
    if (on === fanOn) return;
    fanOn = on;
    e.setIndicators(on ? [ASSET_FAN] : []);
  };
  const wrap = root.querySelector<HTMLElement>('.as-wrap') as HTMLElement;
  setChartEvents('asset', e, wrap, load<boolean>(AS_EV_KEY, true));
  const evBtn = root.querySelector<HTMLButtonElement>('[data-asev]');
  if (evBtn)
    evBtn.onclick = () => {
      const on = !load<boolean>(AS_EV_KEY, true);
      save(AS_EV_KEY, on);
      evBtn.classList.toggle('on', on);
      evBtn.setAttribute('aria-pressed', String(on));
      setChartEvents('asset', e, wrap, on);
    };
  const logBtn = root.querySelector<HTMLButtonElement>('[data-aslog]');
  if (logBtn)
    logBtn.onclick = () => {
      const on = !e.isLog();
      e.setLog(on);
      save('cm_as_log', on);
      logBtn.classList.toggle('on', on);
      logBtn.setAttribute('aria-pressed', String(on));
      syncFan(e.getMode() === 'candles');
    };
  const sa = startAsset(pair);
  if (sa && sa.kind !== 'pair') {
    const fill = (rows: Kline[], note?: string): void => {
      bars = toBars(rows);
      e.setData(bars);
      (root.querySelector('.as-per button.on') as HTMLButtonElement | null)?.click();
      if (note && readout) readout.textContent = note;
    };
    if (sa.kind === 'fred')
      loadFredAsset(pair)
        .then((r) => fill(r))
        .catch(() => readout && (readout.textContent = `Nie udało się pobrać ${sa.label} z FRED.`));
    else {
      const show = (): void => {
        const rows = globalBars(pair);
        fill(rows, rows.length < 30 ? 'Pobieram historię z CoinMarketCap…' : undefined);
      };
      show();
      void loadGlobalRows().then((r) => (r.length ? show() : loadGlobal().then(show)));
    }
  } else if (pair !== 'BTC/USD') {
    const def = pairDef(pair);
    loadPair(pair, '1d')
      .then((r) => {
        bars = toBars(r.rows);
        e.setData(bars);
        (root.querySelector('.as-per button.on') as HTMLButtonElement | null)?.click();
      })
      .catch(() => {
        if (readout) readout.textContent = `Nie udało się pobrać danych ${def.label}.`;
      });
  }
  const typeBtn = root.querySelector<HTMLButtonElement>('[data-astype]');
  const apply = (days: number): void => {
    if (!bars.length) return;
    const ohlc = hasOHLC(bars);
    const cand = load<string>('cm_as_type', 'line') === 'candles' && ohlc;
    if (typeBtn) {
      typeBtn.disabled = !ohlc;
      typeBtn.title = ohlc ? 'Linia albo świece' : 'To źródło podaje tylko zamknięcia, więc pokazuję linię';
      typeBtn.style.opacity = ohlc ? '' : '.5';
    }
    e.setMode(cand ? 'candles' : 'line');
    const view = cand && (days === 0 || days > 400) ? weekAgg(bars) : bars;
    e.setData(view);
    syncFan(cand);
    if (days === 0) e.showAll();
    else e.setRangeByTime(view[view.length - 1].t - days * DAY);
  };
  if (typeBtn)
    typeBtn.onclick = () => {
      const next = load<string>('cm_as_type', 'line') === 'candles' ? 'line' : 'candles';
      save('cm_as_type', next);
      typeBtn.textContent = next === 'candles' ? 'Świece' : 'Linia';
      (root.querySelector('.as-per button.on') as HTMLButtonElement | null)?.click();
    };
  root.querySelectorAll<HTMLButtonElement>('[data-per]').forEach((b) => {
    b.onclick = () => {
      root.querySelectorAll('[data-per]').forEach((x) => x.classList.toggle('on', x === b));
      apply(Number(b.dataset.per));
      if (readout && bars.length) {
        const days = Number(b.dataset.per);
        const first = days === 0 ? bars[0] : bars.find((k) => k.t >= bars[bars.length - 1].t - days * DAY) ?? bars[0];
        const last = bars[bars.length - 1];
        const ch = (last.c / first.c - 1) * 100;
        readout.textContent = `${new Date(first.t).toLocaleDateString('pl-PL')} – dziś · ${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1).replace('.', ',')}%`;
      }
    };
  });
  (root.querySelector('[data-per="365"]') as HTMLButtonElement | null)?.click();
}

// --------------------------------------------------------------- Chart Lab

const I = (d: string): string =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

const ICONS: Record<string, string> = {
  cursor: I('<path d="M5 3l14 8-6 1.5L10 19z"/>'),
  trend: I('<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>'),
  hline: I('<path d="M3 12h18"/><path d="M3 7h3M3 17h3" opacity=".4"/>'),
  vline: I('<path d="M12 3v18"/><path d="M7 3v3M17 3v3" opacity=".4"/>'),
  measure: I('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'),
  zone: I('<rect x="4" y="7" width="16" height="10" rx="1.5"/><path d="M4 12h16" opacity=".4"/>'),
  ind: I('<path d="M3 17l5-6 4 3 4-7 5 5"/><path d="M3 21h18" opacity=".5"/>'),
  layers: I('<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/>'),
  marks: I('<path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/>'),
  eye: I('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>'),
  undo: I('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>'),
  lines: I('<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>'),
  fib: I('<path d="M3 5h18M3 9.5h18M3 13h18M3 16h18M3 19h18" opacity=".9"/>'),
  patterns: I('<path d="M3 17l4-9 4 6 4-10 6 12"/>'),
  forecast: I('<rect x="5" y="4" width="14" height="7" rx="1"/><rect x="5" y="13" width="14" height="7" rx="1" opacity=".5"/>'),
  shapes: I('<path d="M4 20c4-1 5-6 9-8s6-6 7-8"/><path d="M15 4l5 5"/>'),
  text: I('<path d="M5 5h14M12 5v15"/>'),
  lock: I('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
  emoji: I('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5a4.5 4.5 0 007 0"/><path d="M9 10h.01M15 10h.01"/>'),
  ai: I('<path d="M5 4v16M19 4v16"/><path d="M12 7l1.3 3.2L16.5 11.5l-3.2 1.3L12 16l-1.3-3.2L7.5 11.5l3.2-1.3z"/>'),
  ruler: I('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'),
  zoom: I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M11 8v6M8 11h6"/>'),
  magnet: I('<path d="M6 4v8a6 6 0 0012 0V4"/><path d="M6 8h4M14 8h4"/>'),
  keep: I('<path d="M4 20l1-4L15 6l3 3L8 19z"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M15.5 14v-1.5a2 2 0 014 0V14"/>'),
  trash: I('<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13"/>'),
};

const GROUP_LABEL: Record<string, string> = { lines: 'Linie', fib: 'Fib', patterns: 'Formacje', forecast: 'Prognozy', shapes: 'Kształty', text: 'Tekst', emoji: 'Emotki' };
const GROUP_DEFAULT: Record<string, string> = { lines: 'trend', fib: 'fib', patterns: 'xabcd', forecast: 'long', shapes: 'zone', text: 'text', emoji: 'emoji' };
const CURSORS: Array<[CursorStyle, string]> = [
  ['cross', 'Krzyżyk'],
  ['hcross', 'Kursor poziomy'],
  ['vcross', 'Kursor pionowy'],
  ['dot', 'Kropka'],
  ['arrow', 'Strzałka'],
  ['demo', 'Demonstracyjny'],
  ['magic', 'Magia'],
];
const CURSOR_KEY = 'cm_lab_cursor';
const VALTIP_KEY = 'cm_lab_valtip';
const KEEP_KEY = 'cm_lab_keep';
const MAG_MODE_KEY = 'cm_lab_magnet_mode';
const MAG_IND_KEY = 'cm_lab_magnet_ind';
const LOCKIND_KEY = 'cm_lab_lockind';
const HIDEPOS_KEY = 'cm_lab_hidepos';
const DELLOCK_KEY = 'cm_lab_dellocked';
const POS_TYPES = ['long', 'short', 'forecast'];
const lastTool = (g: string): string => {
  const t = load<string>(`cm_lab_last_${g}`, GROUP_DEFAULT[g]);
  return toolDef(t)?.group === g ? t : GROUP_DEFAULT[g];
};

const IND_KEY = 'cm_ind_v1';
const MARKS_KEY = 'cm_lab_marks';
const LAB_EV_KEY = 'cm_lab_events';
const QUICK_TF = ['1D', '1W', '1M'];
const timers = new Map<string, number>();

function labMarkers(): ChartMarker[] {
  return load<boolean>(MARKS_KEY, true) ? activeMarkers() : [];
}

function loadIndicators(): ActiveIndicator[] {
  const raw = load<ActiveIndicator[]>(IND_KEY, []);
  return Array.isArray(raw) ? raw.filter((a) => a && typeof a.uid === 'string' && indicatorDef(a.id)) : [];
}

const shortName = (n: string): string => (n.length > 11 ? `${n.slice(0, 10)}…` : n);

const tfLabel = (tf: string): string => (tf === '1W' ? '1T' : INTERVALS.find((x) => x.id === tf)?.label ?? tf);

/** Kolor CSS (#rgb, #rrggbb, rgb/rgba) na #rrggbb dla pola wyboru koloru. */
function toHex(c: string): string {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('');
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b] = m[1].split(',').map((x) => Math.max(0, Math.min(255, Math.round(Number(x)))));
    return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  return '#94a3b8';
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] as string);

function pairOptions(): string {
  return (
    allPairs()
      .map((p) => `<option value="${p}">${esc(defOf(p).label)}</option>`)
      .join('') +
    synList()
      .map((f) => `<option value="=${esc(f)}">ƒ ${esc(f)}</option>`)
      .join('') +
    '<option value="__syn">＋ Wzór (syntetyczny)…</option>'
  );
}

export function mountLab(root: HTMLElement | null, fullscreen = false, onClose?: () => void): void {
  if (!root) return;
  const slot = fullscreen ? 'lab-fs' : 'lab';
  let tf = load<string>(TF_KEY, '1W');
  if (!INTERVALS.some((x) => x.id === tf)) tf = '1W';
  let pair = load<PairId>(PAIR_KEY, 'BTC/USD');
  if (!allPairs().includes(pair) && !synList().includes(pair.slice(1))) pair = 'BTC/USD';
  let inds = loadIndicators();
  const btn = (attr: string, icon: string, label: string): string =>
    `<button ${attr} style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4px 2px">${ICONS[icon]}<span>${label}</span></button>`;
  root.innerHTML = `
<div class="cl-top" style="display:flex;align-items:center;gap:6px;padding:${fullscreen ? '4px 8px' : '0 12px'};flex-wrap:wrap">
  ${fullscreen ? '<button class="ib cl-x" aria-label="Zamknij"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' : ''}
  <select class="cl-pair" aria-label="Para" style="min-height:40px;border:1px solid var(--b);border-radius:10px;background:var(--s2,transparent);color:var(--t);padding:0 8px;font-weight:700">${pairOptions()}</select>
  <div class="pills" style="padding:0;gap:6px;flex-wrap:wrap;overflow:visible">
    <button data-tf="1D">1D</button><button data-tf="1W">1T</button><button data-tf="1M">1M</button><button data-act="tf" class="cl-tfbtn" title="Własny interwał">Interwał ▾</button><button data-log="1">Log</button><button data-rep="1" title="Replay: odtwarzanie świeca po świecy">▶ Replay</button>
  </div>
  ${fullscreen ? '' : '<button class="chip cl-full" style="min-height:36px;margin-left:auto">Pełny ekran</button>'}
</div>
<div class="sm cl-note" style="padding:4px ${fullscreen ? '8px' : '12px'} 0"></div>
<div class="cl-rep" style="display:none;padding:6px ${fullscreen ? '8px' : '12px'} 0"></div>
<div style="position:relative;${fullscreen ? 'flex:1;min-height:0;display:flex;flex-direction:column' : ''}"><div class="cl-host" style="${fullscreen ? 'flex:1;min-height:0' : 'height:460px'};margin-top:6px"></div><button class="cl-markeye" aria-label="Pokaż lub ukryj znaczniki" title="Znaczniki: szczyty, dna, halvingi" style="position:absolute;top:30px;right:68px;width:36px;height:36px;border-radius:18px;border:1px solid var(--b);background:rgba(17,27,43,.85);color:var(--t);display:flex;align-items:center;justify-content:center;padding:0;z-index:2"></button><button class="cl-zoomout chip" style="display:none;position:absolute;top:30px;left:10px;min-height:34px;z-index:2;background:rgba(17,27,43,.9)">－ Oddal</button>${fullscreen ? '<button class="cl-panes chip" style="display:none;position:absolute;left:calc((100% - 62px)/2);transform:translateX(-50%);bottom:58px;min-height:34px;z-index:2;white-space:nowrap;background:rgba(17,27,43,.9)"></button>' : ''}</div>
<div class="cl-sel" style="display:none;gap:6px;padding:8px;flex-wrap:wrap;justify-content:center"></div>
<div class="cl-panel" style="display:none;padding:8px 12px;max-height:${fullscreen ? '45vh' : 'none'};overflow:auto"></div>
<div class="tb8 cl-tools" style="grid-template-columns:repeat(7,1fr)">${btn('data-act="cursor"', 'cursor', 'Kursor ▾')}${GROUPS.map((g) => btn(`data-grp="${g.id}"`, g.id, `${GROUP_LABEL[g.id]} ▾`)).join('')}${btn('data-tool="airange"', 'ai', 'Zakres AI')}${btn('data-tool="measure"', 'ruler', 'Linijka')}${btn('data-tool="zoom"', 'zoom', 'Powiększ')}${btn('data-act="mag"', 'magnet', 'Magnes ▾')}${btn('data-act="keep"', 'keep', 'Kontynuuj')}${btn('data-act="lock"', 'lock', 'Blokada ▾')}${btn('data-act="eye"', 'eye', 'Oko ▾')}${btn('data-act="trash"', 'trash', 'Usuń ▾')}${btn('data-act="ind"', 'ind', 'Wskaźniki')}${btn('data-act="layers"', 'layers', 'Warstwy')}${btn('data-act="marks"', 'marks', 'Znaczniki')}${btn('data-act="undo"', 'undo', 'Cofnij')}</div>
<div class="sm" style="padding:0 12px 6px">Pasek jak w TradingView. Dotknij grupę, żeby użyć ostatniego narzędzia; przytrzymaj albo dotknij ponownie, żeby wybrać inne.</div>`;
  if (fullscreen) root.style.cssText += ';display:flex;flex-direction:column;height:100%';
  const host = root.querySelector<HTMLElement>('.cl-host') as HTMLElement;
  const selBox = root.querySelector<HTMLElement>('.cl-sel') as HTMLElement;
  const panel = root.querySelector<HTMLElement>('.cl-panel') as HTMLElement;
  let panelMode = '';

  const refreshTools = (): void => {
    root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === e.getTool()));
    const active = toolDef(e.getTool());
    root.querySelectorAll<HTMLButtonElement>('[data-grp]').forEach((b) => {
      const on = active?.group === b.dataset.grp || (panelMode === `grp-${b.dataset.grp}`);
      b.classList.toggle('on', on);
      const sp = b.querySelector('span');
      if (sp) sp.textContent = active && active.group === b.dataset.grp ? `${shortName(active.name)} ▾` : `${GROUP_LABEL[b.dataset.grp as string]} ▾`;
    });
    (root.querySelector('[data-act=lock]') as HTMLElement).classList.toggle('on', load<boolean>('cm_lab_lockall', false) || load<boolean>(LOCKIND_KEY, false) || panelMode === 'lock');
    const cb = root.querySelector('[data-act=cursor]') as HTMLElement;
    cb.classList.toggle('on', e.getTool() === 'cursor' || panelMode === 'cursor');
    const cl = cb.querySelector('span');
    if (cl) cl.textContent = `${shortName(e.getCursorStyle() === 'eraser' ? 'Gumka' : (CURSORS.find(([k]) => k === e.getCursorStyle())?.[1] ?? 'Kursor'))} ▾`;
    (root.querySelector('[data-act=mag]') as HTMLElement).classList.toggle('on', e.isMagnet() || panelMode === 'mag');
    (root.querySelector('[data-act=keep]') as HTMLElement).classList.toggle('on', load<boolean>(KEEP_KEY, false));
    (root.querySelector('[data-act=trash]') as HTMLElement).classList.toggle('on', panelMode === 'trash');
    const zo = root.querySelector('.cl-zoomout') as HTMLElement;
    zo.style.display = e.canZoomOut() ? '' : 'none';
    root.querySelectorAll<HTMLButtonElement>('[data-tf]').forEach((b) => b.classList.toggle('on', b.dataset.tf === tf));
    const tfBtn = root.querySelector('.cl-tfbtn') as HTMLElement;
    tfBtn.classList.toggle('on', !QUICK_TF.includes(tf) || panelMode === 'tf');
    tfBtn.textContent = QUICK_TF.includes(tf) ? 'Interwał ▾' : `${tfLabel(tf)} ▾`;
    (root.querySelector('[data-log]') as HTMLElement).classList.toggle('on', e.isLog());
    (root.querySelector('[data-act=eye]') as HTMLElement).classList.toggle('on', e.isHidden() || e.isIndicatorsHidden() || panelMode === 'eye');
    (root.querySelector('[data-act=marks]') as HTMLElement).classList.toggle('on', load<boolean>(MARKS_KEY, true));
    const me = root.querySelector('.cl-markeye') as HTMLElement;
    const mOn = load<boolean>(MARKS_KEY, true);
    me.innerHTML = mOn ? ICONS.eye : I('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 4l16 16"/>');
    me.style.opacity = mOn ? '1' : '.7';
    (root.querySelector('[data-act=ind]') as HTMLElement).classList.toggle('on', inds.some((a) => !a.hidden) || panelMode === 'ind');
    (root.querySelector('[data-act=layers]') as HTMLElement).classList.toggle('on', panelMode === 'layers');
    root.querySelector<HTMLElement>('[data-rep]')?.classList.toggle('on', root.querySelector<HTMLElement>('.cl-rep')?.style.display === '');
  };

  // wybrana w panelu emotikona, naklejka albo ikona (trafia do rysunku po postawieniu)
  let emojiPick: { type: string; text: string; color?: string } = load(`cm_lab_emoji_pick`, { type: 'emoji', text: '🚀' });
  const pickImage = (): void => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        const im = new Image();
        im.onload = () => {
          // pomniejszamy, żeby rysunki zmieściły się w pamięci telefonu
          const k = Math.min(1, 480 / Math.max(im.width, im.height));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.width * k));
          cv.height = Math.max(1, Math.round(im.height * k));
          cv.getContext('2d')?.drawImage(im, 0, 0, cv.width, cv.height);
          e.updateSelected({ img: cv.toDataURL('image/jpeg', 0.75) });
        };
        im.src = String(rd.result);
      };
      rd.readAsDataURL(f);
    };
    inp.click();
  };
  const askText = (): void => {
    const cur = e.getSelected();
    if (!cur) return;
    if (cur.type === 'image') return pickImage();
    if (cur.type === 'table') {
      const t = window.prompt('Tabela: wiersze oddziel średnikiem (;), komórki kreską (|)', cur.text ?? 'Kolumna 1|Kolumna 2;Wartość|Wartość');
      if (t != null) e.updateSelected({ text: t.slice(0, 600) });
      return;
    }
    if (cur.type === 'post' || cur.type === 'idea') {
      const u = window.prompt(cur.type === 'post' ? 'Link do posta na X (x.com/…)' : 'Link do pomysłu (np. tradingview.com/chart/…), może być pusty', cur.url ?? '');
      if (u == null) return;
      const t = window.prompt(cur.type === 'post' ? 'Treść posta (skrót)' : 'Opis pomysłu', cur.text ?? '');
      e.updateSelected({ url: u.trim().slice(0, 300), text: (t ?? cur.text ?? '').slice(0, 280) });
      return;
    }
    const t = window.prompt('Tekst na wykresie', cur.text ?? '');
    if (t != null) e.updateSelected({ text: t.slice(0, 120) });
  };
  /** Rysunek postawiony: emotikona dostaje wybrany znak, tekstowe pytają o treść. */
  const placed = (d: Drawing): void => {
    if (EMOJI_TOOLS.has(d.type)) {
      e.updateSelected({ text: emojiPick.text, ...(emojiPick.color ? { color: emojiPick.color } : {}), size: d.type === 'sticker' ? 28 : 32 });
      return;
    }
    askText();
  };
  const showSel = (d: Drawing | null): void => {
    if (!d) {
      selBox.style.display = 'none';
      return;
    }
    selBox.style.display = 'flex';
    selBox.innerHTML = `<span class="sm" style="align-self:center;max-width:100%">${esc(toolDef(d.type)?.name ?? d.type)}${d.locked ? ' · zablokowany' : ' · przeciągnij, aby przesunąć; kropki zmieniają końce'}</span>
<button class="chip" data-s="color" style="min-height:40px" title="Kolor"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${esc(d.color ?? '#318ce7')};vertical-align:-2px"></span> Kolor</button>
<button class="chip" data-s="set" style="min-height:40px" title="Ustawienia">⚙ Ustawienia</button>
<button class="chip" data-s="lock" style="min-height:40px">${d.locked ? '🔒 Odblokuj' : '🔓 Zablokuj'}</button>${TEXT_TOOLS.has(d.type) || ['arrowup', 'arrowdown', 'flag', 'arrowmark'].includes(d.type) ? `<button class="chip" data-s="text" style="min-height:40px">${d.type === 'image' ? 'Zmień obraz' : d.type === 'post' || d.type === 'idea' ? 'Link i treść' : 'Tekst'}</button>` : ''}${d.url ? '<button class="chip" data-s="open" style="min-height:40px">Otwórz link</button>' : ''}${EMOJI_TOOLS.has(d.type) ? '<button class="chip" data-s="big" style="min-height:40px">A+</button><button class="chip" data-s="small" style="min-height:40px">A−</button>' : ''}
<button class="chip" data-s="del" style="min-height:40px;color:var(--er)">Usuń</button>
<button class="chip" data-s="more" style="min-height:40px" aria-label="Więcej">⋯</button>`;
    selBox.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => {
      b.onclick = () => {
        const s = b.dataset.s;
        const cur = e.getSelected();
        if (!cur) return;
        if (s === 'lock') e.updateSelected({ locked: !cur.locked });
        else if (s === 'pin') e.updateSelected({ pinned: !cur.pinned });
        else if (s === 'color' || s === 'set') return showDrawSet();
        else if (s === 'more') return showDrawMore();
        else if (s === 'text') askText();
        else if (s === 'open' && cur.url) window.open(/^https?:/.test(cur.url) ? cur.url : `https://${cur.url}`, '_blank');
        else if (s === 'big' || s === 'small') e.updateSelected({ size: Math.max(14, Math.min(120, (cur.size ?? 32) + (s === 'big' ? 8 : -8))) });
        else if (s === 'del') e.updateSelected('delete');
        showSel(e.getSelected());
      };
    });
  };

  const SWATCHES = ['#ffffff', '#b2b5be', '#2962ff', '#318ce7', '#00bcd4', '#089981', '#24c58a', '#cddc39', '#ffeb3b', '#ff9800', '#f23645', '#e91e63', '#9c27b0', '#a78bfa', '#795548'];
  /** Ustawienia zaznaczonego rysunku: kolor (Styl), a dla formacji słupków tryb, lustro i odwrócenie. */
  const showDrawSet = (): void => {
    const d = e.getSelected();
    if (!d) return;
    const name = toolDef(d.type)?.name ?? d.type;
    const bp = d.type === 'barpattern';
    openPanel(
      'dset',
      `<div style="font-weight:700;margin-bottom:6px">${esc(name)}</div>
<div class="sm" style="font-weight:700;margin:6px 0 4px">Styl · Kolor</div>
<div style="display:flex;flex-wrap:wrap;gap:6px">${SWATCHES.map((c) => `<button data-sw="${c}" aria-label="Kolor ${c}" style="width:30px;height:30px;border-radius:8px;border:2px solid ${(d.color ?? '#318ce7') === c ? 'var(--p)' : 'var(--b)'};background:${c}"></button>`).join('')}</div>
${bp ? `<label class="sm" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:10px 0 4px">Tryb<select class="cl-bpmode" style="min-height:36px;border:1px solid var(--b);border-radius:8px;background:var(--s,#111b2b);color:var(--t);padding:0 6px">${BAR_PATTERN_MODES.map(([k, l]) => `<option value="${k}" ${(d.mode ?? 'hl') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
<label class="src" style="width:100%;display:flex;align-items:center;justify-content:space-between">Lustrzane odbicie<input type="checkbox" data-bpf="mirror" ${d.mirror ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--p)"></label>
<label class="src" style="width:100%;display:flex;align-items:center;justify-content:space-between">Odwrócone<input type="checkbox" data-bpf="flip" ${d.flip ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--p)"></label>
<div class="sm" style="margin-top:6px">Przeciągnij kopię, żeby ją przenieść. Kółka na końcach rozciągają ją w prawo i w lewo, w górę i w dół; koniec poniżej początku odwraca ruch.</div>` : ''}
<div class="sm" style="font-weight:700;margin:10px 0 4px">Widoczność</div>
<label class="src" style="width:100%;display:flex;align-items:center;justify-content:space-between">Na wszystkich interwałach<input type="checkbox" data-pinall ${d.pinned ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--p)"></label>
<div style="display:flex;gap:6px;margin-top:8px"><button class="chip" data-ok="1" style="min-height:38px">Gotowe</button></div>`,
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-sw]').forEach((b) => (b.onclick = () => (e.updateSelected({ color: b.dataset.sw }), showDrawSet())));
    const md = panel.querySelector<HTMLSelectElement>('.cl-bpmode');
    if (md) md.onchange = () => e.updateSelected({ mode: md.value });
    panel.querySelectorAll<HTMLInputElement>('[data-bpf]').forEach((x) => (x.onchange = () => e.updateSelected({ [x.dataset.bpf as 'mirror' | 'flip']: x.checked })));
    (panel.querySelector('[data-pinall]') as HTMLInputElement).onchange = (ev) => e.updateSelected({ pinned: (ev.target as HTMLInputElement).checked });
    (panel.querySelector('[data-ok]') as HTMLButtonElement).onclick = () => closePanel();
  };
  /** Menu ⋯ rysunku: kolejność wyświetlania, widoczność w interwałach, klonuj, lustro, odwrócenie, ukryj. */
  const showDrawMore = (): void => {
    const d = e.getSelected();
    if (!d) return;
    const it = (k: string, l: string) => `<button class="src" data-mo="${k}" style="width:100%;text-align:left">${l}</button>`;
    const hd = (l: string) => `<div class="sm" style="font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin:8px 0 4px">${l}</div>`;
    openPanel(
      'dmore',
      hd('Kolejność wyświetlania') + it('front', 'Przenieś na pierwszy plan') + it('back', 'Wyślij wstecz') + it('up', 'Przenieś poziom wyżej') + it('down', 'Przenieś poziom niżej') +
        hd('Widoczność w interwałach') + it('pin', d.pinned ? 'Pokaż tylko na tym interwale' : 'Pokaż na wszystkich interwałach') +
        hd('Inne') + it('clone', 'Klonuj') + (d.type === 'barpattern' ? it('mirror', `Lustrzane odbicie${d.mirror ? ' ✓' : ''}`) + it('flip', `Odwrócone${d.flip ? ' ✓' : ''}`) : '') + it('hide', 'Ukryj'),
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-mo]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.mo as string;
        const cur = e.getSelected();
        if (!cur) return closePanel();
        if (k === 'front' || k === 'back' || k === 'up' || k === 'down') e.reorderSelected(k);
        else if (k === 'pin') e.updateSelected({ pinned: !cur.pinned });
        else if (k === 'clone') e.cloneSelected();
        else if (k === 'mirror') e.updateSelected({ mirror: !cur.mirror });
        else if (k === 'flip') e.updateSelected({ flip: !cur.flip });
        else if (k === 'hide') {
          e.updateSelected({ off: true });
          window.__CM_TOAST__?.('Rysunek ukryty. Pokażesz go w Oko ▾ → Pokaż ukryte rysunki');
          showSel(null);
          return closePanel();
        }
        if (['clone', 'pin', 'mirror', 'flip'].includes(k)) showDrawMore();
      };
    });
  };

  // Pełny ekran: wykres ma stałą wielkość, a panele wskaźników są pod nim po przewinięciu (Saz, 24.12.2026)
  const panesBtn = root.querySelector<HTMLButtonElement>('.cl-panes');
  let atPanes = false;
  const onPaneScroll = (top: number, max: number, n: number): void => {
    if (!panesBtn) return;
    atPanes = max > 0 && top > Math.min(40, max / 2);
    panesBtn.style.display = n ? '' : 'none';
    panesBtn.style.top = atPanes ? '10px' : '';
    panesBtn.style.bottom = atPanes ? 'auto' : '58px';
    const text = atPanes ? '↑ Wykres' : `↓ Wskaźniki: ${n}`;
    if (panesBtn.textContent !== text) panesBtn.textContent = text;
    // przyciski wykresu przewijają się razem z nim
    root.querySelectorAll<HTMLElement>('.cl-markeye,.cl-zoomout').forEach((b) => {
      b.style.transform = `translateY(${-top}px)`;
      b.style.visibility = top > 30 ? 'hidden' : '';
    });
  };

  const e = mount(slot, () =>
    new ChartEngine(host, {
      mode: 'candles',
      tools: true,
      scrollPanes: fullscreen,
      onPaneScroll,
      timeframe: tf,
      pair,
      magnet: load<boolean>(MAGNET_KEY, true),
      magnetStrong: load<string>(MAG_MODE_KEY, 'weak') === 'strong',
      magnetInd: load<boolean>(MAG_IND_KEY, false),
      keepDrawing: load<boolean>(KEEP_KEY, false),
      onAiRange: (t0, t1) => showAi(t0, t1),
      decimals: defOf(pair).decimals,
      layers: layers(),
      markers: labMarkers(),
      onEvent: evTap(slot),
      indicators: inds,
      onSelect: showSel,
      onToolDone: () => refreshTools(),
      onText: (d) => window.setTimeout(() => placed(d), 30),
    }),
  );
  const evWrap = host.parentElement as HTMLElement;
  setChartEvents(slot, e, evWrap, load<boolean>(LAB_EV_KEY, true));
  const noteEl = root.querySelector<HTMLElement>('.cl-note') as HTMLElement;
  const pairSel = root.querySelector<HTMLSelectElement>('.cl-pair') as HTMLSelectElement;
  pairSel.value = pair;
  let req = 0;
  let lastBars: Bar[] = [];
  let rep: ReplayState | null = null;
  let repFull: Bar[] = [];
  let repTimer = 0;
  let repSpeed = 1;
  const reload = async (live = false): Promise<void> => {
    if (rep && live) return; // w trakcie Replay nie dociągamy nowych świec
    if (rep) stopReplay(false);
    const my = ++req;
    const def = defOf(pair);
    if (!live) noteEl.textContent = `${def.note} Ładowanie…`;
    try {
      const r = await barsFor(pair, tf);
      if (my !== req) return;
      lastBars = r.bars;
      e.setData(r.bars, live);
      const at = live ? ` · odświeżono ${new Date().toLocaleTimeString('pl-PL')}` : '';
      noteEl.textContent = `${def.note}${r.note ? ` · ${r.note}` : ''}${at}`;
      if (!r.bars.length) noteEl.textContent = `${def.note} Brak danych dla tego interwału.`;
    } catch (err) {
      if (my !== req || live) return;
      e.setData([]);
      noteEl.textContent = `${def.note} ${err instanceof Error && pair.startsWith('=') ? err.message : 'Nie udało się pobrać danych. Spróbuj później.'}`;
    }
  };
  // odświeżanie na żywo dla interwałów śróddziennych
  const startTimer = (): void => {
    clearInterval(timers.get(slot));
    const every = refreshEvery(tf);
    if (!every) return;
    const id = window.setInterval(() => {
      if (!root.isConnected) {
        clearInterval(id);
        return;
      }
      if (document.visibilityState === 'visible') void reload(true);
    }, every);
    timers.set(slot, id);
  };
  const setTf = (next: string): void => {
    tf = next;
    save(TF_KEY, tf);
    e.setTimeframe(tf);
    refreshTools();
    void reload();
    startTimer();
  };
  const choosePair = (next: string): void => {
    pair = next;
    save(PAIR_KEY, pair);
    pairSel.innerHTML = pairOptions();
    pairSel.value = pair;
    e.setPair(pair, defOf(pair).decimals);
    void reload();
  };
  pairSel.onchange = () => {
    if (pairSel.value === '__syn') {
      pairSel.value = pair;
      showSyn();
      return;
    }
    choosePair(pairSel.value);
  };

  // ---------------------------------------------------- wykresy syntetyczne
  const showSyn = (msg = ''): void => {
    const list = synList();
    openPanel(
      'syn',
      `<div style="font-weight:700;margin-bottom:6px">Wykres syntetyczny (wzór)</div>
<div style="display:flex;gap:6px"><input class="cl-synq" placeholder="np. BTCUSD*NDX*WM2NS/(US10Y*DXY)" autocapitalize="characters" autocomplete="off" style="flex:1;min-height:40px;border:1px solid var(--b);border-radius:10px;background:transparent;color:var(--t);padding:0 10px;min-width:0"><button class="chip cl-syngo" style="min-height:40px">Pokaż</button></div>
<div class="sm" style="margin-top:6px;color:var(--er)">${esc(msg)}</div>
<div class="sm" style="margin:8px 0 4px">Przykłady:</div><div style="display:flex;flex-wrap:wrap;gap:6px">${SYN_EXAMPLES.map((x) => `<button class="chip" data-synex="${esc(x)}" style="min-height:34px">${esc(x)}</button>`).join('')}</div>
${list.length ? `<div class="sm" style="margin:10px 0 4px">Zapisane wzory:</div>${list.map((x) => `<div style="display:flex;gap:6px;align-items:center;margin:4px 0"><button class="src" data-synopen="${esc(x)}" style="flex:1;text-align:left">ƒ ${esc(x)}</button><button class="chip" data-syndel="${esc(x)}" style="min-height:36px;color:var(--er)">✕</button></div>`).join('')}` : ''}
<div class="sm" style="margin-top:10px">Działania: + − * / ^ i nawiasy. Krypto: dowolna para z Binance (BTCUSD, ETHUSD, SOLBTC, BINANCE:XRPUSDT…), XAUUSD/GOLD = PAXG. Makro i indeksy z FRED: ${Object.keys(FRED_ALIASES).join(', ')}, a także dowolna seria jako FRED:KOD. DXY to zastępczo szeroki indeks dolara Fed, a USIRYY to inflacja CPI r/r. TOTAL, TOTAL3, BTC.D i USDT.D nie mają darmowej historii, więc na razie nie działają. Rzadsze dane (tygodniowe, miesięczne) są przenoszone do przodu jak w TradingView. Interwały: 1D, 1T, 1M.</div>`,
    );
    const q = panel.querySelector<HTMLInputElement>('.cl-synq') as HTMLInputElement;
    const go = (): void => {
      const f = q.value.trim().toUpperCase().replace(/\s+/g, '');
      if (!f) return;
      try {
        parseFormula(f);
      } catch (err) {
        showSyn(err instanceof Error ? err.message : 'Błędny wzór.');
        return;
      }
      save(SYN_KEY, [f, ...synList().filter((x) => x !== f)].slice(0, 30));
      closePanel();
      if (!['1D', '1W', '1M'].includes(tf)) setTf('1D');
      choosePair(`=${f}`);
    };
    (panel.querySelector('.cl-syngo') as HTMLButtonElement).onclick = go;
    q.onkeydown = (ev) => {
      if (ev.key === 'Enter') go();
    };
    panel.querySelectorAll<HTMLButtonElement>('[data-synex]').forEach((b) => (b.onclick = () => ((q.value = b.dataset.synex as string), go())));
    panel.querySelectorAll<HTMLButtonElement>('[data-synopen]').forEach((b) => (b.onclick = () => ((q.value = b.dataset.synopen as string), go())));
    panel.querySelectorAll<HTMLButtonElement>('[data-syndel]').forEach(
      (b) =>
        (b.onclick = () => {
          save(SYN_KEY, synList().filter((x) => x !== b.dataset.syndel));
          if (pair === `=${b.dataset.syndel}`) choosePair('BTC/USD');
          showSyn();
        }),
    );
  };
  // ------------------------------------------------------------ Replay
  const repBox = root.querySelector<HTMLElement>('.cl-rep') as HTMLElement;
  const repBtn = root.querySelector<HTMLButtonElement>('[data-rep]') as HTMLButtonElement;
  const fmtP = (v: number): string => v.toLocaleString('pl-PL', { maximumFractionDigits: v >= 100 ? 0 : v >= 1 ? 2 : 6 });
  const pause = (): void => {
    clearInterval(repTimer);
    repTimer = 0;
  };
  const showRep = (): void => {
    if (!rep) return;
    const b = repFull[rep.k];
    const b0 = repFull[rep.startK];
    const px = b.c;
    const pnl = rep.pos ? posPnl(rep.pos, px) : null;
    const tot = totalPnl(rep.trades);
    const cs = 'min-height:40px;min-width:44px;justify-content:center';
    repBox.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
<button class="chip" data-rp="back" style="${cs}" aria-label="Świeca wstecz">⏮</button><button class="chip" data-rp="play" style="${cs};${repTimer ? 'border-color:var(--p);color:var(--p)' : ''}" aria-label="Odtwarzaj">${repTimer ? '⏸' : '▶'}</button><button class="chip" data-rp="next" style="${cs}" aria-label="Następna świeca">⏭</button><button class="chip" data-rp="speed" style="${cs}" title="Prędkość: świece na sekundę">${repSpeed}×</button><button class="chip" data-rp="pick" style="min-height:40px" title="Wybierz nowy start">✂ Start</button><button class="chip" data-rp="exit" style="min-height:40px;margin-left:auto">Koniec</button></div>
<div class="row sm" style="margin-top:4px"><span><b style="color:var(--t)">${new Date(b.t).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' })}</b> · świeca ${rep.k - rep.startK} z ${rep.max - rep.startK}</span><span>od startu ${((px / b0.c - 1) * 100 >= 0 ? '+' : '−') + Math.abs((px / b0.c - 1) * 100).toFixed(1).replace('.', ',')}%</span></div>
<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px">${rep.pos ? `<span class="sm">${rep.pos.side === 'long' ? 'Long' : 'Short'} od ${fmtP(rep.pos.entry)}: <b style="color:${pnl! >= 0 ? 'var(--ok)' : 'var(--er)'}">${(pnl! >= 0 ? '+' : '−') + Math.abs(pnl!).toFixed(1).replace('.', ',')}%</b></span><button class="chip" data-rp="close" style="min-height:36px">Zamknij pozycję</button>` : `<span class="sm">Ćwiczenie:</span><button class="chip" data-rp="long" style="min-height:36px;color:var(--ok)">Kup (long)</button><button class="chip" data-rp="short" style="min-height:36px;color:var(--er)">Sprzedaj (short)</button>`}<span class="sm" style="margin-left:auto">${rep.trades.length ? `${rep.trades.length} transakcji · razem ${(tot >= 0 ? '+' : '−') + Math.abs(tot).toFixed(1).replace('.', ',')}%` : ''}</span></div>
${atEnd(rep) ? '<div class="sm" style="margin-top:4px">Koniec historii: to już dzisiejsza świeca.</div>' : ''}`;
    repBox.querySelectorAll<HTMLButtonElement>('[data-rp]').forEach((x) => (x.onclick = () => repAct(x.dataset.rp as string)));
  };
  const setK = (k: number, force = false): void => {
    if (!rep) return;
    rep = { ...rep, k };
    e.setData(repFull.slice(0, k + 1), true);
    e.followLast(force);
    showRep();
  };
  const step = (n: number): void => {
    if (!rep) return;
    const next = stepReplay(rep, n);
    if (next.k === rep.k && n > 0) pause();
    setK(next.k);
  };
  const play = (): void => {
    if (repTimer) { pause(); showRep(); return; }
    if (rep && atEnd(rep)) return;
    repTimer = window.setInterval(() => {
      if (!root.isConnected || !rep) { pause(); return; }
      step(1);
      if (rep && atEnd(rep)) { pause(); showRep(); }
    }, Math.round(1000 / repSpeed));
    showRep();
  };
  const begin = (t: number): void => {
    repFull = lastBars.slice();
    if (repFull.length < 30) { window.__CM_TOAST__?.('Za mało świec na Replay'); return; }
    const k = startIndex(repFull.map((b) => b.t), t);
    rep = newReplay(k, repFull.length - 1);
    noteEl.textContent = 'Replay: przyszłe świece są ukryte. ▶ odtwarza, ⏭ dodaje jedną świecę.';
    setK(k, true);
    refreshTools();
  };
  const pickStart = (): void => {
    pause();
    if (rep) { e.setData(repFull, true); rep = null; }
    repBox.style.display = '';
    repBox.innerHTML = `<div class="row sm" style="gap:6px;flex-wrap:wrap"><span><b style="color:var(--t)">Replay:</b> stuknij świecę, od której zacząć, albo wpisz datę</span><input type="date" class="cl-repd" style="min-height:36px;border:1px solid var(--b);border-radius:10px;background:transparent;color:var(--t);padding:0 6px"><button class="chip" data-rp="exit" style="min-height:36px">Anuluj</button></div>`;
    (repBox.querySelector('[data-rp=exit]') as HTMLButtonElement).onclick = () => stopReplay(true);
    const di = repBox.querySelector<HTMLInputElement>('.cl-repd') as HTMLInputElement;
    di.onchange = () => { const t = Date.parse(di.value + 'T12:00:00Z'); if (Number.isFinite(t)) { e.pickTime(null); begin(t); } };
    e.pickTime((t) => begin(t));
    refreshTools();
  };
  const stopReplay = (restore: boolean): void => {
    pause();
    e.pickTime(null);
    const had = rep != null;
    rep = null;
    repBox.style.display = 'none';
    repBox.innerHTML = '';
    if (restore && had && repFull.length) { e.setData(lastBars.length ? lastBars : repFull, true); e.followLast(true); }
    if (restore) noteEl.textContent = defOf(pair).note;
    refreshTools();
  };
  const repAct = (a: string): void => {
    if (!rep) return;
    const px = repFull[rep.k].c;
    if (a === 'back') { pause(); step(-1); } else if (a === 'next') { pause(); step(1); } else if (a === 'play') play();
    else if (a === 'speed') { repSpeed = repSpeed === 1 ? 2 : repSpeed === 2 ? 5 : repSpeed === 5 ? 10 : 1; if (repTimer) { pause(); play(); } else showRep(); }
    else if (a === 'pick') pickStart();
    else if (a === 'exit') stopReplay(true);
    else if (a === 'long' || a === 'short') { rep = openPos(rep, a, px); showRep(); }
    else if (a === 'close') { rep = closePos(rep, px); showRep(); }
  };
  repBtn.onclick = () => (rep || repBox.style.display !== 'none' ? stopReplay(true) : pickStart());

  setTf(tf);

  root.querySelectorAll<HTMLButtonElement>('[data-tf]').forEach((b) => (b.onclick = () => setTf(b.dataset.tf as string)));
  (root.querySelector('[data-log]') as HTMLButtonElement).onclick = () => {
    e.setLog(!e.isLog());
    refreshTools();
  };
  root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(
    (b) =>
      (b.onclick = () => {
        const t = b.dataset.tool as ToolId;
        e.setTool(e.getTool() === t ? 'cursor' : t);
        if (panelMode.startsWith('grp-')) closePanel();
        refreshTools();
      }),
  );

  // ---------------------------------------------------- grupy narzędzi
  const pickTool = (id: string): void => {
    const def = toolDef(id);
    if (!def) return;
    save(`cm_lab_last_${def.group}`, id);
    e.setTool(id);
    closePanel();
    refreshTools();
  };
  let emojiTab = 'emoji';
  let emojiCat = EMOJI_CATS[0].id;
  const showEmoji = (): void => {
    const tab = (id: string, l: string) => `<button class="chip" data-etab="${id}" style="min-height:34px;${emojiTab === id ? 'border-color:var(--p);color:var(--p)' : ''}">${l}</button>`;
    const cell = 'font-size:24px;line-height:1;padding:6px 0;background:none;border:0;cursor:pointer';
    let body = '';
    if (emojiTab === 'emoji') {
      const cat = EMOJI_CATS.find((c) => c.id === emojiCat) ?? EMOJI_CATS[0];
      body = `<div style="display:flex;gap:4px;flex-wrap:wrap;margin:6px 0">${EMOJI_CATS.map((c) => `<button class="chip" data-ecat="${c.id}" title="${esc(c.name)}" style="min-height:34px;font-size:18px;${c.id === cat.id ? 'border-color:var(--p)' : ''}">${c.icon}</button>`).join('')}</div>
<div class="sm" style="font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin:4px 0">${esc(cat.name)}</div>
<div style="display:grid;grid-template-columns:repeat(8,1fr);gap:2px">${cat.items.map((x) => `<button data-epick="${esc(x)}" style="${cell}">${x}</button>`).join('')}</div>`;
    } else if (emojiTab === 'sticker') {
      body = `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${STICKERS.map((x, i) => `<button data-espick="${i}" style="border:0;border-radius:16px;padding:6px 12px;font-weight:800;color:#fff;background:${x.color};cursor:pointer">${esc(x.text)}</button>`).join('')}</div>`;
    } else {
      body = `<div style="display:grid;grid-template-columns:repeat(8,1fr);gap:2px;margin-top:8px">${ICON_SET.map((x) => `<button data-eipick="${esc(x)}" style="${cell};color:var(--t)">${x}</button>`).join('')}</div>`;
    }
    openPanel('grp-emoji', `<div style="display:flex;gap:6px">${tab('emoji', 'Emotikony')}${tab('sticker', 'Naklejki')}${tab('icon', 'Ikony')}</div>${body}<div class="sm" style="margin-top:8px">Wybierz znak, potem dotknij miejsce na wykresie. A+ i A− po zaznaczeniu zmieniają wielkość.</div>`);
    const choose = (type: string, text: string, color?: string): void => {
      emojiPick = { type, text, color };
      save('cm_lab_emoji_pick', emojiPick);
      pickTool(type);
    };
    panel.querySelectorAll<HTMLButtonElement>('[data-etab]').forEach((b) => (b.onclick = () => ((emojiTab = b.dataset.etab as string), showEmoji())));
    panel.querySelectorAll<HTMLButtonElement>('[data-ecat]').forEach((b) => (b.onclick = () => ((emojiCat = b.dataset.ecat as string), showEmoji())));
    panel.querySelectorAll<HTMLButtonElement>('[data-epick]').forEach((b) => (b.onclick = () => choose('emoji', b.dataset.epick as string)));
    panel.querySelectorAll<HTMLButtonElement>('[data-eipick]').forEach((b) => (b.onclick = () => choose('icon', b.dataset.eipick as string)));
    panel.querySelectorAll<HTMLButtonElement>('[data-espick]').forEach((b) => (b.onclick = () => { const x = STICKERS[Number(b.dataset.espick)]; choose('sticker', x.text, x.color); }));
  };
  const showGroup = (g: string): void => {
    if (g === 'emoji') return showEmoji();
    const tools = TOOL_DEFS.filter((t) => t.group === g);
    const sections = [...new Set(tools.map((t) => t.section))];
    openPanel(
      `grp-${g}`,
      sections
        .map(
          (sec) =>
            `<div class="sm" style="margin:8px 0 4px;font-weight:700;text-transform:uppercase;letter-spacing:.04em">${esc(sec)}</div>` +
            tools
              .filter((t) => t.section === sec)
              .map((t) => `<button class="src" data-pick="${t.id}" style="width:100%;text-align:left${e.getTool() === t.id ? ';border-color:var(--p);color:var(--p)' : ''}">${esc(t.name)}<span class="s">${t.points === 0 ? 'rysuj' : t.points === 1 ? '1 pkt' : `${t.points} pkt`}</span></button>`)
              .join(''),
        )
        .join(''),
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) => (b.onclick = () => pickTool(b.dataset.pick as string)));
  };
  root.querySelectorAll<HTMLButtonElement>('[data-grp]').forEach((b) => {
    const g = b.dataset.grp as string;
    let timer = 0;
    let long = false;
    b.onpointerdown = () => {
      long = false;
      timer = window.setTimeout(() => {
        long = true;
        showGroup(g);
      }, 450);
    };
    const cancel = () => clearTimeout(timer);
    b.onpointerup = cancel;
    b.onpointerleave = cancel;
    b.oncontextmenu = (ev) => ev.preventDefault();
    b.onclick = () => {
      if (long) return;
      if (panelMode === `grp-${g}`) {
        closePanel();
        return;
      }
      const cur = toolDef(e.getTool());
      if (cur?.group === g || g === 'emoji') showGroup(g);
      else {
        e.setTool(lastTool(g));
        if (panelMode.startsWith('grp-')) closePanel();
        refreshTools();
      }
    };
  });

  // ---------------------------------------------------- kursor, magnes, blokada, oko, kosz (menu jak w TradingView)
  const toggleRow = (key: string, label: string, on: boolean): string =>
    `<label class="src" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px">${label}<input type="checkbox" data-tg="${key}" ${on ? 'checked' : ''} style="width:22px;height:22px;flex:none;accent-color:var(--p)"></label>`;
  const item = (attr: string, label: string, on = false, right = ''): string =>
    `<button class="src" ${attr} style="width:100%;text-align:left${on ? ';border-color:var(--p);color:var(--p)' : ''}">${label}<span class="s">${right}</span></button>`;
  const sep = '<div style="border-top:1px solid var(--b);margin:8px 0"></div>';
  const applyCursor = (st: CursorStyle): void => {
    save(CURSOR_KEY, st);
    e.setCursorStyle(st);
    closePanel();
  };
  const showCursor = (): void => {
    const cur = e.getCursorStyle();
    openPanel('cursor', CURSORS.map(([k, l]) => item(`data-cur="${k}"`, l, cur === k && e.getTool() === 'cursor')).join('') + sep + item('data-cur="eraser"', 'Gumka', cur === 'eraser', 'dotknij rysunek') + sep + toggleRow('valtip', 'Dymek z wartościami po dłuższym naciśnięciu', load<boolean>(VALTIP_KEY, true)));
    panel.querySelectorAll<HTMLButtonElement>('[data-cur]').forEach((b) => (b.onclick = () => applyCursor(b.dataset.cur as CursorStyle)));
    (panel.querySelector('[data-tg=valtip]') as HTMLInputElement).onchange = (ev) => {
      const on = (ev.target as HTMLInputElement).checked;
      save(VALTIP_KEY, on);
      e.setValueTip(on);
    };
  };
  const cursorBtn = root.querySelector('[data-act=cursor]') as HTMLButtonElement;
  {
    let timer = 0;
    let long = false;
    cursorBtn.onpointerdown = () => {
      long = false;
      timer = window.setTimeout(() => ((long = true), showCursor()), 450);
    };
    cursorBtn.onpointerup = cursorBtn.onpointerleave = () => clearTimeout(timer);
    cursorBtn.oncontextmenu = (ev) => ev.preventDefault();
    cursorBtn.onclick = () => {
      if (long) return;
      if (panelMode === 'cursor') return closePanel();
      if (e.getTool() !== 'cursor') {
        e.setTool('cursor');
        if (panelMode.startsWith('grp-')) closePanel();
        refreshTools();
      } else showCursor();
    };
  }

  const magMode = (): 'off' | 'weak' | 'strong' => (load<boolean>(MAGNET_KEY, true) ? (load<string>(MAG_MODE_KEY, 'weak') === 'strong' ? 'strong' : 'weak') : 'off');
  const applyMag = (): void => e.setMagnetMode(magMode(), load<boolean>(MAG_IND_KEY, false));
  const showMag = (): void => {
    const m = magMode();
    openPanel('mag', item('data-mg="weak"', 'Słaby magnes', m === 'weak', 'blisko świecy') + item('data-mg="strong"', 'Silny magnes', m === 'strong', 'zawsze O/H/L/C') + toggleRow('magind', 'Dopasuj do wskaźników', load<boolean>(MAG_IND_KEY, false)) + '<div class="sm" style="margin-top:6px">Dotknij włączony magnes jeszcze raz, żeby go wyłączyć.</div>');
    panel.querySelectorAll<HTMLButtonElement>('[data-mg]').forEach((b) => {
      b.onclick = () => {
        const want = b.dataset.mg as 'weak' | 'strong';
        if (magMode() === want) save(MAGNET_KEY, false);
        else {
          save(MAGNET_KEY, true);
          save(MAG_MODE_KEY, want);
        }
        applyMag();
        showMag();
      };
    });
    (panel.querySelector('[data-tg=magind]') as HTMLInputElement).onchange = (ev) => {
      save(MAG_IND_KEY, (ev.target as HTMLInputElement).checked);
      applyMag();
    };
  };
  (root.querySelector('[data-act=mag]') as HTMLButtonElement).onclick = () => (panelMode === 'mag' ? closePanel() : showMag());
  (root.querySelector('[data-act=keep]') as HTMLButtonElement).onclick = () => {
    const on = !load<boolean>(KEEP_KEY, false);
    save(KEEP_KEY, on);
    e.setKeepDrawing(on);
    window.__CM_TOAST__?.(on ? 'Kontynuuj rysowanie: narzędzie zostaje po narysowaniu' : 'Po narysowaniu wracasz do kursora');
    refreshTools();
  };

  const showLock = (): void => {
    const dr = load<boolean>('cm_lab_lockall', false);
    const ind = load<boolean>(LOCKIND_KEY, false);
    openPanel('lock', item('data-lk="draw"', 'Zablokuj rysunki', dr, dr ? 'WŁ' : '') + item('data-lk="ind"', 'Zablokuj wskaźniki', ind, ind ? 'WŁ' : '') + item('data-lk="all"', 'Zablokuj wszystko', dr && ind, dr && ind ? 'WŁ' : ''));
    panel.querySelectorAll<HTMLButtonElement>('[data-lk]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.lk;
        const setDraw = (on: boolean) => {
          save('cm_lab_lockall', on);
          e.lockAll(on);
        };
        if (k === 'draw') setDraw(!dr);
        else if (k === 'ind') save(LOCKIND_KEY, !ind);
        else {
          const on = !(dr && ind);
          setDraw(on);
          save(LOCKIND_KEY, on);
        }
        showLock();
      };
    });
  };
  (root.querySelector('[data-act=lock]') as HTMLButtonElement).onclick = () => (panelMode === 'lock' ? closePanel() : showLock());

  const showEye = (): void => {
    const marks = load<boolean>(MARKS_KEY, true);
    const evs = load<boolean>(LAB_EV_KEY, true);
    const pos = load<boolean>(HIDEPOS_KEY, false);
    const opts: Array<[string, string, boolean]> = [
      ['draw', 'Ukryj rysunki', e.isHidden()],
      ['ind', 'Ukryj wskaźniki', e.isIndicatorsHidden()],
      ['pos', 'Ukryj pozycje i zlecenia', pos],
      ['marks', 'Ukryj znaczniki (szczyty, dna, halvingi)', !marks],
      ['ev', 'Ukryj wiadomości i wydarzenia makro', !evs],
      ['all', 'Ukryj wszystko', e.isHidden() && e.isIndicatorsHidden() && pos && !marks && !evs],
    ];
    const nh = e.hiddenCount();
    openPanel('eye', opts.map(([k, l, on]) => `<button class="src" style="width:100%" data-eye="${k}">${l}<span class="s ${on ? 'ok' : ''}">${on ? 'UKRYTE' : 'WIDOCZNE'}</span></button>`).join('') + (nh ? `<button class="src" style="width:100%" data-eye="unhide">Pokaż ukryte rysunki<span class="s">${nh}</span></button>` : '') + '<div class="sm" style="margin-top:6px">Pozycje i zlecenia to rysunki pozycji długiej, krótkiej i prognozy pozycji.</div>');
    panel.querySelectorAll<HTMLButtonElement>('[data-eye]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.eye;
        const setMarks = (on: boolean) => {
          save(MARKS_KEY, on);
          engines.forEach((x, key) => key.startsWith('lab') && x.setMarkers(labMarkers()));
        };
        const setEv = (on: boolean) => {
          save(LAB_EV_KEY, on);
          setChartEvents(slot, e, evWrap, on);
        };
        const setPos = (on: boolean) => {
          save(HIDEPOS_KEY, on);
          e.setHiddenTypes(on ? POS_TYPES : []);
        };
        if (k === 'unhide') e.showHiddenDrawings();
        else if (k === 'draw') e.setHidden(!e.isHidden());
        else if (k === 'ind') e.setIndicatorsHidden(!e.isIndicatorsHidden());
        else if (k === 'pos') setPos(!pos);
        else if (k === 'marks') setMarks(!marks);
        else if (k === 'ev') setEv(!evs);
        else {
          const hideAll = !(e.isHidden() && e.isIndicatorsHidden() && pos && !marks && !evs);
          e.setHidden(hideAll);
          e.setIndicatorsHidden(hideAll);
          setPos(hideAll);
          setMarks(!hideAll);
          setEv(!hideAll);
        }
        showEye();
      };
    });
  };
  (root.querySelector('[data-act=eye]') as HTMLButtonElement).onclick = () => (panelMode === 'eye' ? closePanel() : showEye());

  const showTrash = (sure = ''): void => {
    const withLocked = load<boolean>(DELLOCK_KEY, false);
    const nd = e.drawingCount(withLocked);
    const ni = inds.length;
    const lab = (k: string, t: string) => (sure === k ? 'Na pewno? Dotknij jeszcze raz' : t);
    openPanel(
      'trash',
      item('data-tr="draw"', lab('draw', `Usuń ${nd} rysunków`)) +
        item('data-tr="ind"', lab('ind', `Usuń ${ni} wskaźników`)) +
        item('data-tr="all"', lab('all', `Usuń ${nd} rysunków i ${ni} wskaźników`)) +
        sep +
        toggleRow('dellock', 'Zawsze usuwaj zablokowane rysunki', withLocked) +
        '<div class="sm" style="margin-top:6px">Usuwa rysunki tej pary i tego interwału. Przycisk Cofnij przywraca rysunki.</div>',
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.tr as string;
        if (sure !== k) return showTrash(k);
        if (k !== 'ind') e.removeDrawings(withLocked);
        if (k !== 'draw') {
          if (load<boolean>(LOCKIND_KEY, false)) window.__CM_TOAST__?.('Wskaźniki są zablokowane (Blokada ▾)');
          else {
            inds = [];
            saveInds();
          }
        }
        showTrash();
      };
    });
    (panel.querySelector('[data-tg=dellock]') as HTMLInputElement).onchange = (ev) => {
      save(DELLOCK_KEY, (ev.target as HTMLInputElement).checked);
      showTrash();
    };
  };
  (root.querySelector('[data-act=trash]') as HTMLButtonElement).onclick = () => (panelMode === 'trash' ? closePanel() : showTrash());
  (root.querySelector('.cl-zoomout') as HTMLButtonElement).onclick = () => {
    e.zoomOut();
    refreshTools();
  };

  // ---------------------------------------------------- Zakres AI
  let aiRange: [number, number] | null = null;
  let aiAnswer = '';
  let aiBusy = false;
  const showAi = (t0?: number, t1?: number): void => {
    if (t0 != null && t1 != null) {
      aiRange = [t0, t1];
      aiAnswer = '';
    }
    if (!aiRange) return;
    const [a, b] = aiRange;
    const d = (t: number) => new Date(t).toLocaleDateString('pl-PL');
    const key = geminiKey();
    openPanel(
      'ai',
      `<div style="font-weight:700">Zakres AI · ${esc(pair)} · ${d(a)} – ${d(b)}</div>
${key ? '' : `<div class="sm" style="margin:6px 0">Odpowiada Gemini na Twoim darmowym kluczu (ten sam co w Wiadomościach). Wklej go raz:</div><div style="display:flex;gap:6px"><input class="fld cl-aikey" type="password" placeholder="Klucz Gemini" style="flex:1;min-height:40px"><button class="chip cl-aikeyok" style="min-height:40px">Zapisz</button></div>`}
<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${AI_SUGGESTIONS.map((x) => `<button class="src" data-aiq="${x.id}" style="width:100%;text-align:left" ${aiBusy || !key ? 'disabled' : ''}>${esc(x.label)}</button>`).join('')}</div>
<div style="display:flex;gap:6px;margin-top:6px"><input class="fld cl-aiown" placeholder="Albo zapytaj własnymi słowami…" style="flex:1;min-height:40px" ${aiBusy || !key ? 'disabled' : ''}><button class="chip cl-aigo" style="min-height:40px" ${aiBusy || !key ? 'disabled' : ''}>Zapytaj</button></div>
<div class="cl-aians" style="margin-top:8px;white-space:pre-wrap;font-size:13px;line-height:1.45">${aiBusy ? '<span class="sm">AI analizuje zakres…</span>' : esc(aiAnswer)}</div>
<div class="sm" style="margin-top:6px">Zaznaczenie jest tymczasowe i znika po zamknięciu panelu. To nie jest porada inwestycyjna.</div>`,
    );
    const ask = (q: string): void => {
      if (!q.trim() || !aiRange) return;
      aiBusy = true;
      showAi();
      void askGemini(aiPrompt(pair, tfLabel(tf), e.barsBetween(aiRange[0], aiRange[1]), q))
        .then((t) => (aiAnswer = t))
        .catch((err) => (aiAnswer = `Nie udało się zapytać AI: ${err instanceof Error ? err.message : String(err)}. Spróbuj za chwilę.`))
        .finally(() => {
          aiBusy = false;
          if (panelMode === 'ai') showAi();
        });
    };
    panel.querySelectorAll<HTMLButtonElement>('[data-aiq]').forEach((x) => (x.onclick = () => ask(AI_SUGGESTIONS.find((s2) => s2.id === x.dataset.aiq)?.ask ?? '')));
    const own = panel.querySelector<HTMLInputElement>('.cl-aiown');
    const go = panel.querySelector<HTMLButtonElement>('.cl-aigo');
    if (go && own) {
      go.onclick = () => ask(own.value);
      own.onkeydown = (ev) => ev.key === 'Enter' && ask(own.value);
    }
    const kb = panel.querySelector<HTMLButtonElement>('.cl-aikeyok');
    if (kb)
      kb.onclick = () => {
        const v = (panel.querySelector('.cl-aikey') as HTMLInputElement).value.trim();
        if (v) {
          setGeminiKey(v);
          showAi();
        }
      };
  };

  // ustawienia z poprzedniej sesji
  e.setCursorStyle(load<CursorStyle>(CURSOR_KEY, 'cross'));
  e.setValueTip(load<boolean>(VALTIP_KEY, true));
  if (load<boolean>(HIDEPOS_KEY, false)) e.setHiddenTypes(POS_TYPES);

  if (panesBtn) panesBtn.onclick = () => e.scrollToPanes(!atPanes);
  (root.querySelector('.cl-markeye') as HTMLButtonElement).onclick = () => (root.querySelector('[data-act=marks]') as HTMLButtonElement).click();
  (root.querySelector('[data-act=marks]') as HTMLButtonElement).onclick = () => {
    const on = !load<boolean>(MARKS_KEY, true);
    save(MARKS_KEY, on);
    engines.forEach((x, k) => k.startsWith('lab') && x.setMarkers(labMarkers()));
    window.__CM_TOAST__?.(on ? 'Znaczniki widoczne (szczyty, dna, halvingi)' : 'Znaczniki ukryte: czyste świece');
    refreshTools();
  };
  (root.querySelector('[data-act=undo]') as HTMLButtonElement).onclick = () => e.undo();

  const closePanel = (): void => {
    if (panelMode === 'ai') e.setAiBand(null);
    panel.style.display = 'none';
    panelMode = '';
    refreshTools();
  };
  const openPanel = (mode: string, html: string): void => {
    panelMode = mode;
    panel.style.display = 'block';
    panel.innerHTML = html;
    refreshTools();
  };

  // ---------------------------------------------------------- interwały
  const showTf = (): void => {
    const groups = [...new Set(INTERVALS.map((x) => x.group))];
    openPanel(
      'tf',
      groups
        .map(
          (g) =>
            `<div class="sm" style="margin:6px 0 4px;font-weight:700">${g}</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${INTERVALS.filter((x) => x.group === g)
              .map((x) => `<button class="chip${x.id === tf ? ' on' : ''}" data-iv="${x.id}" style="min-height:40px;justify-content:center${x.id === tf ? ';border-color:var(--p);color:var(--p)' : ''}">${x.label}</button>`)
              .join('')}</div>`,
        )
        .join('') +
        `<div class="sm" style="margin-top:8px">Sekundy, minuty i godziny pobierane są na żywo z Binance i odświeżane automatycznie (sekundy co 2 s, minuty co 10 s). Wykres zakresowy rysuje nową świecę dopiero, gdy cena przejdzie zadany zakres (N × najmniejszy krok ceny), niezależnie od czasu.</div>`,
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-iv]').forEach((b) => {
      b.onclick = () => {
        closePanel();
        setTf(b.dataset.iv as string);
      };
    });
  };
  (root.querySelector('[data-act=tf]') as HTMLButtonElement).onclick = () => (panelMode === 'tf' ? closePanel() : showTf());

  // ---------------------------------------------------------- wskaźniki
  let editUid = '';
  let editTab = 'arg';
  let query = '';
  let cvddMsg = '';
  const ensureExt = (force = false): void => {
    const need = inds.filter((a) => !a.hidden && indicatorDef(a.id)?.needs);
    if (!need.length) return;
    if (need.some((a) => indicatorDef(a.id)?.needs === 'btc')) {
      const btc = getData().closes.map(([t, v]) => ({ t, v }));
      engines.forEach((x, k) => k.startsWith('lab') && x.setExternal('btc', btc));
    }
    if (need.some((a) => a.id === 'cbbi'))
      void loadCbbi().then((r) => {
        const pts = (r?.pts ?? []).map(([t, v]) => ({ t, v }));
        engines.forEach((x, k) => k.startsWith('lab') && x.setExternal('cbbi', pts));
      });
    if (need.some((a) => !['btc', 'cbbi'].includes(indicatorDef(a.id)?.needs ?? '') && (a.id !== 'cvdd' || a.params.source !== 1)))
      void loadOnchain().then((r) => {
        cvddMsg = `Dane on-chain: ${r.rcap.length ? `${r.rcap.length} dni, ${r.note}` : r.note}`;
        engines.forEach((x, k) => {
          if (!k.startsWith('lab')) return;
          x.setExternal('rcap', r.rcap);
          x.setExternal('rprice', r.rprice);
        });
        if (panelMode === 'ind' && editUid) showInd();
      });
    if (need.some((a) => a.id === 'cvdd' && !a.params.source))
      void loadWooCvdd().then((r) => {
        if (r?.pts.length) cvddMsg = `CVDD: ${r.pts.length} dni od Willy’ego Woo (woocharts.com), ostatni ${new Date(r.pts[r.pts.length - 1][0]).toLocaleDateString('pl-PL')}.`;
        const pts = (r?.pts ?? []).map(([t, v]) => ({ t, v }));
        engines.forEach((x, k) => k.startsWith('lab') && x.setExternal('woo', pts));
        if (panelMode === 'ind' && editUid) showInd();
      });
    if (need.some((a) => a.id === 'cvdd' && a.params.source === 1))
      void loadCvdd(force).then((r) => {
        cvddMsg = r.error ?? `CVDD: ${r.pts.length} dni danych z Bitbo.`;
        engines.forEach((x, k) => k.startsWith('lab') && x.setExternal('cvdd', r.pts));
        if (panelMode === 'ind' && editUid) showInd();
      });
  };
  const saveInds = (): void => {
    save(IND_KEY, inds);
    engines.forEach((x, k) => k.startsWith('lab') && x.setIndicators(inds));
    ensureExt();
  };
  const row = (label: string, ctl: string): string =>
    `<label class="sm" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0">${label}${ctl}</label>`;
  const inputCss = 'min-height:36px;border:1px solid var(--b);border-radius:8px;background:var(--s,#111b2b);color:var(--t);padding:0 6px';
  const settingsForm = (a: ActiveIndicator, def: IndicatorDef, p: Record<string, number>, color: string): string => {
    const tabs = [
      ['arg', 'Argumenty'],
      ['style', 'Styl'],
      ['vis', 'Widoczność'],
    ]
      .map(([k, l]) => `<button class="chip" data-tab="${k}" style="min-height:36px;flex:1;justify-content:center${editTab === k ? ';border-color:var(--p);color:var(--p)' : ''}">${l}</button>`)
      .join('');
    let body = '';
    if (editTab === 'arg') {
      body =
        `<div class="sm" style="margin:6px 0">${esc(def.info)}</div>` +
        (def.needs && def.needs !== 'btc'
          ? `<div class="sm" style="margin:6px 0">${esc(cvddMsg)}</div>` + (def.needs !== 'cvdd' || p.source !== 1 ? '' : `<div style="margin:6px 0;padding:8px;border:1px dashed var(--b);border-radius:8px"><div class="sm" style="margin-bottom:6px">Klucz API Bitbo (zostaje tylko w telefonie)${getCvddKey() ? ': zapisany' : ''}. Dane tylko dla BTC/USD.</div><div style="display:flex;gap:6px"><input type="password" class="cl-cvddkey" placeholder="${getCvddKey() ? '••••••••' : 'Wklej klucz'}" autocomplete="off" style="flex:1;${inputCss}"><button class="chip cl-cvddsave" style="min-height:36px">Zapisz</button></div></div>`)
          : '') +
        def.params
          .map((x) => {
            if (x.type === 'bool') return row(esc(x.label), `<input type="checkbox" data-pk="${x.key}" ${p[x.key] ? 'checked' : ''} style="width:22px;height:22px;flex:none">`);
            if (x.type === 'select')
              return row(esc(x.label), `<select data-pk="${x.key}" style="${inputCss};max-width:60%">${(x.options ?? []).map(([v, l]) => `<option value="${v}" ${p[x.key] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
            return row(esc(x.label), `<input type="number" data-pk="${x.key}" value="${p[x.key]}" min="${x.min}" max="${x.max}" step="${x.step}" style="width:96px;${inputCss}">`);
          })
          .join('') || '<div class="sm">Ten wskaźnik nie ma argumentów.</div>';
    } else if (editTab === 'style') {
      const out = e.describeIndicator(a);
      const lines = out?.lines ?? [];
      const st = a.style ?? {};
      body =
        row('Kolor główny', `<input type="color" data-pc="1" value="${toHex(color)}" style="width:52px;height:32px;border:0;background:transparent">`) +
        lines
          .map((l, i) => {
            const s1 = st[String(i)] ?? {};
            const c = toHex(s1.color ?? (l.color || color));
            const w = s1.width ?? l.width ?? 1.3;
            return `<div style="display:flex;align-items:center;gap:6px;margin:6px 0"><input type="checkbox" data-lh="${i}" ${s1.hidden ? '' : 'checked'} style="width:22px;height:22px;flex:none"><span class="sm" style="flex:1;min-width:0">${esc(l.name)}</span><input type="color" data-lc="${i}" value="${c}" style="width:44px;height:30px;border:0;background:transparent"><select data-lw="${i}" style="${inputCss}">${[1, 1.5, 2, 3, 4].map((v) => `<option value="${v}" ${Math.abs(v - w) < 0.26 ? 'selected' : ''}>${v} px</option>`).join('')}</select></div>`;
          })
          .join('') +
        EXTRAS.filter(([k]) => out && out[k] && (!Array.isArray(out[k]) || (out[k] as unknown[]).length))
          .map(([k, l]) => row(l, `<input type="checkbox" data-ex="${String(k)}" ${(a.off ?? []).includes(String(k)) ? '' : 'checked'} style="width:22px;height:22px;flex:none">`))
          .join('');
    } else {
      body =
        '<div class="sm" style="margin:6px 0">Na jakich interwałach pokazywać ten wskaźnik.</div>' +
        VIS_GROUPS.map(([k, l]) => row(l, `<input type="checkbox" data-vg="${k}" ${(a.hideOn ?? []).includes(k) ? '' : 'checked'} style="width:22px;height:22px;flex:none">`)).join('');
    }
    return `<div style="padding:8px;border:1px solid var(--b);border-radius:10px;margin:4px 0 8px"><div style="display:flex;gap:6px">${tabs}</div>${body}
<div style="display:flex;gap:6px;margin-top:8px"><button class="chip" data-ok="1" style="min-height:38px">Gotowe</button><button class="chip" data-def="1" style="min-height:38px">Domyślne</button></div></div>`;
  };
  const showInd = (): void => {
    const active = inds
      .map((a) => {
        const def = indicatorDef(a.id) as IndicatorDef;
        const p = { ...defaultParams(def), ...a.params };
        const sum = def.params.map((x) => p[x.key]).join(', ');
        const color = a.color ?? def.color;
        const form = editUid === a.uid ? settingsForm(a, def, p, color) : '';
        return `<div style="display:flex;align-items:center;gap:6px;margin:4px 0">
<span style="width:10px;height:10px;border-radius:50%;background:${color};flex:none"></span>
<span style="flex:1;min-width:0;font-weight:600;font-size:13px;${a.hidden ? 'opacity:.5' : ''}">${esc(def.name)} <span class="sm">(${sum})</span></span>
<button class="chip" data-vis="${a.uid}" style="min-height:36px">${a.hidden ? 'WYŁ' : 'WŁ'}</button>
<button class="chip" data-edit="${a.uid}" style="min-height:36px" aria-label="Ustawienia">⚙</button>
<button class="chip" data-del="${a.uid}" style="min-height:36px;color:var(--er)" aria-label="Usuń">✕</button></div>${form}`;
      })
      .join('');
    const q = query.trim().toLowerCase();
    const list = INDICATORS.filter((d) => !q || d.name.toLowerCase().includes(q) || d.info.toLowerCase().includes(q));
    const kind: Record<string, string> = { overlay: 'na wykresie', pane: 'panel pod wykresem', profile: 'na wykresie' };
    openPanel(
      'ind',
      `<div style="font-weight:700;margin-bottom:4px">Aktywne wskaźniki</div>${active || '<div class="sm">Brak. Dodaj z listy poniżej.</div>'}
<div style="font-weight:700;margin:12px 0 4px">Dodaj wskaźnik</div>
<input class="cl-indq" placeholder="Szukaj: RSI, MACD, tęcza, Pi…" value="${esc(query)}" style="width:100%;min-height:40px;border:1px solid var(--b);border-radius:10px;background:transparent;color:var(--t);padding:0 10px;box-sizing:border-box">
<div class="cl-indlist">${list
        .map(
          (d) =>
            `<button class="src" data-add="${d.id}" style="width:100%;text-align:left"><span><b>${esc(d.name)}</b><br><span class="sm">${kind[d.kind]} · ${esc(d.info.split('. ')[0])}</span></span><span class="s ok">+</span></button>`,
        )
        .join('')}</div>
<div class="sm" style="margin-top:8px">Każdy wskaźnik możesz dodać kilka razy z innymi ustawieniami. Swoje wskaźniki z TradingView (Pine Script) wklej w czacie, a przeniosę je tutaj.</div>`,
    );
    const qEl = panel.querySelector<HTMLInputElement>('.cl-indq') as HTMLInputElement;
    qEl.oninput = () => {
      query = qEl.value;
      const pos = qEl.selectionStart;
      showInd();
      const n = panel.querySelector<HTMLInputElement>('.cl-indq') as HTMLInputElement;
      n.focus();
      if (pos != null) n.setSelectionRange(pos, pos);
    };
    panel.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((b) => {
      b.onclick = () => {
        const def = indicatorDef(b.dataset.add as string) as IndicatorDef;
        const a: ActiveIndicator = { uid: `${def.id}-${Date.now().toString(36)}`, id: def.id, params: defaultParams(def) };
        inds = [...inds, a];
        editUid = '';
        saveInds();
        window.__CM_TOAST__?.(`Dodano: ${def.name}`);
        showInd();
      };
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-vis]').forEach((b) => {
      b.onclick = () => {
        inds = inds.map((a) => (a.uid === b.dataset.vis ? { ...a, hidden: !a.hidden } : a));
        saveInds();
        showInd();
      };
    });
    const indLocked = (): boolean => {
      if (!load<boolean>(LOCKIND_KEY, false)) return false;
      window.__CM_TOAST__?.('Wskaźniki są zablokowane (Blokada ▾)');
      return true;
    };
    panel.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) => {
      b.onclick = () => {
        if (indLocked()) return;
        inds = inds.filter((a) => a.uid !== b.dataset.del);
        saveInds();
        showInd();
      };
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((b) => {
      b.onclick = () => {
        if (indLocked()) return;
        editUid = editUid === b.dataset.edit ? '' : (b.dataset.edit as string);
        editTab = 'arg';
        showInd();
      };
    });
    const cur = inds.find((a) => a.uid === editUid);
    if (cur) {
      const def = indicatorDef(cur.id) as IndicatorDef;
      panel.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
        b.onclick = () => {
          editTab = b.dataset.tab as string;
          showInd();
        };
      });
      panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-pk]').forEach((inp) => {
        inp.onchange = () => {
          const pd = def.params.find((x) => x.key === inp.dataset.pk) as ParamDef;
          let v = pd.type === 'bool' ? ((inp as HTMLInputElement).checked ? 1 : 0) : Number(inp.value.replace(',', '.'));
          if (!Number.isFinite(v)) v = pd.def;
          v = Math.min(pd.max, Math.max(pd.min, v));
          if (pd.type !== 'bool') inp.value = String(v);
          cur.params = { ...cur.params, [pd.key]: v };
          saveInds();
          if (pd.type === 'select') showInd();
        };
      });
      const ks = panel.querySelector<HTMLButtonElement>('.cl-cvddsave');
      if (ks)
        ks.onclick = () => {
          const v = (panel.querySelector('.cl-cvddkey') as HTMLInputElement).value;
          setCvddKey(v);
          cvddMsg = v.trim() ? 'Pobieranie CVDD…' : 'Klucz usunięty.';
          showInd();
          ensureExt(true);
        };
      const pc = panel.querySelector<HTMLInputElement>('[data-pc]');
      if (pc)
        pc.oninput = () => {
          cur.color = pc.value;
          saveInds();
        };
      const setStyle = (i: string, patch: LineStyle): void => {
        cur.style = { ...(cur.style ?? {}), [i]: { ...(cur.style?.[i] ?? {}), ...patch } };
        saveInds();
      };
      panel.querySelectorAll<HTMLInputElement>('[data-lc]').forEach((inp) => (inp.oninput = () => setStyle(inp.dataset.lc as string, { color: inp.value })));
      panel.querySelectorAll<HTMLSelectElement>('[data-lw]').forEach((sel) => (sel.onchange = () => setStyle(sel.dataset.lw as string, { width: Number(sel.value) })));
      panel.querySelectorAll<HTMLInputElement>('[data-lh]').forEach((inp) => (inp.onchange = () => setStyle(inp.dataset.lh as string, { hidden: !inp.checked })));
      panel.querySelectorAll<HTMLInputElement>('[data-ex]').forEach((inp) => {
        inp.onchange = () => {
          const k = inp.dataset.ex as string;
          const off = new Set(cur.off ?? []);
          if (inp.checked) off.delete(k);
          else off.add(k);
          cur.off = [...off];
          saveInds();
        };
      });
      panel.querySelectorAll<HTMLInputElement>('[data-vg]').forEach((inp) => {
        inp.onchange = () => {
          const k = inp.dataset.vg as string;
          const h = new Set(cur.hideOn ?? []);
          if (inp.checked) h.delete(k);
          else h.add(k);
          cur.hideOn = [...h];
          saveInds();
        };
      });
      const ok = panel.querySelector<HTMLButtonElement>('[data-ok]');
      if (ok)
        ok.onclick = () => {
          editUid = '';
          showInd();
        };
      const df = panel.querySelector<HTMLButtonElement>('[data-def]');
      if (df)
        df.onclick = () => {
          if (editTab === 'arg') cur.params = defaultParams(def);
          else if (editTab === 'style') {
            delete cur.color;
            delete cur.style;
            delete cur.off;
          } else delete cur.hideOn;
          saveInds();
          showInd();
        };
    }
  };
  (root.querySelector('[data-act=ind]') as HTMLButtonElement).onclick = () => (panelMode === 'ind' ? closePanel() : showInd());

  // ------------------------------------------------------------ warstwy
  const showLayers = (): void => {
    const L = layers();
    const names: [keyof LayerFlags, string][] = [
      ['bmsb', 'Wstęga wsparcia hossy BMSB (zielona)'],
      ['sma20', 'SMA 20 (niebieska)'],
      ['ema21', 'EMA 21 (pomarańczowa)'],
      ['sma50', 'SMA 50 (szara, kreskowana)'],
      ['sma150', 'SMA 150 (turkusowa, kropkowana): reżim Nasdaq i BTC'],
      ['sma200', 'SMA 200 (fioletowa)'],
    ];
    openPanel(
      'layers',
      names
        .map(([k, l]) => `<button class="src" style="width:100%" data-l="${k}">${l}<span class="s ${L[k] ? 'ok' : ''}">${L[k] ? 'WŁ' : 'WYŁ'}</span></button>`)
        .join('') +
        `<div class="sm" style="margin-top:6px">Przycisk „Znaczniki” chowa szczyty, dna i halvingi. Listę znaczników edytujesz w Raporty › Markery. Więcej narzędzi analizy znajdziesz pod „Wskaźniki”.</div>
<button class="sbtn cl-clear" style="margin-top:8px">Usuń wszystkie rysunki (zablokowane zostają)</button>`,
    );
    panel.querySelectorAll<HTMLButtonElement>('[data-l]').forEach((b) => {
      b.onclick = () => {
        const cur = layers();
        const k = b.dataset.l as keyof LayerFlags;
        cur[k] = !cur[k];
        save(LAYERS_KEY, cur);
        engines.forEach((x) => x.setLayers(cur));
        showLayers();
      };
    });
    const clr = panel.querySelector<HTMLButtonElement>('.cl-clear') as HTMLButtonElement;
    clr.onclick = () => {
      if (clr.dataset.sure !== '1') {
        clr.dataset.sure = '1';
        clr.textContent = 'Na pewno? Dotknij jeszcze raz';
        return;
      }
      e.clearAll();
      closePanel();
    };
  };
  (root.querySelector('[data-act=layers]') as HTMLButtonElement).onclick = () => (panelMode === 'layers' ? closePanel() : showLayers());

  const close = root.querySelector<HTMLButtonElement>('.cl-x');
  if (close)
    close.onclick = () => {
      clearInterval(timers.get(slot));
      onClose?.();
    };
  const full = root.querySelector<HTMLButtonElement>('.cl-full');
  if (full) full.onclick = () => openFullscreen();
  ensureExt();
  refreshTools();
}

function openFullscreen(): void {
  const fs = document.createElement('div');
  fs.className = 'fs';
  fs.style.display = 'flex';
  document.body.appendChild(fs);
  const inner = document.createElement('div');
  inner.style.cssText = 'flex:1;min-height:0';
  fs.appendChild(inner);
  mountLab(inner, true, () => {
    engines.get('lab-fs')?.destroy();
    engines.delete('lab-fs');
    fs.remove();
    const lab = document.getElementById('cl-root');
    if (lab) mountLab(lab);
  });
}
