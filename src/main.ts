import {
  fetchExtras,
  fetchMarketSnapshot,
  fetchPrices,
  loadCachedSnapshot,
  saveCachedSnapshot,
  type ExtraData,
  type MarketSnapshot,
} from './core/dataClient';
import { buildLiveModel, type LiveModel } from './core/liveModel';
import { zoneCls, zoneLabel } from './math/riskZones';
import { syncWidgets } from './features/widgets/widgetSync';
import { onChainRiskUpdate, onPriceUpdate, onRiskUpdate } from './features/notify/notifyView';
import { chainRiskNow } from './core/chainRisk';
import { initPrivacy } from './features/settings/privacy';
import { SCREENS } from './core/jarvisCards';
import { initJarvisSync } from './core/jarvisSync';
import { initJarvisView } from './core/jarvisView';
import { initKula } from './features/portfolio/kulaGate';
import { APP_LABEL, showWhatsNewOnce } from './features/settings/changelogView';
import { showOnboardingOnce } from './features/settings/onboardingView';
import { mergeDaily, mergeWeekly } from './core/history';
import { cachedMacro, failedSeries, loadMacro } from './core/macroData';
import { cachedOnchain, loadOnchain } from './core/onchainData';
import { setData } from './core/store';
import { initFeatures } from './features';
import { LAYOUT, resolveNav } from './features/layout';
import { initSheets } from './ui/sheetGestures';
import { initPullRefresh } from './ui/pullRefresh';
import { initI18n, mountLangPicker } from './i18n/i18n';
import { loadReleaseDates } from './features/macro/events';
import { getMarkers, mountAsset, mountLab, setMarkers, setSeries, type MarkerEntry, allPairs, pairQuote, startList } from './ui/chart/chartBridge';

type ShellModel = Partial<LiveModel> & { ext?: ExtraData; fredKey?: string; rpLive?: number; rpDate?: string };

declare global {
  interface Window {
    __CM__?: ShellModel;
    __CM_LAYOUT__?: { LAYOUT: typeof LAYOUT; SCREENS: typeof SCREENS; resolve: typeof resolveNav };
    __CM_APPLY__?: (data: ShellModel, full?: boolean) => void;
    __CM_REFRESH__?: () => void;
    __CM_CHART__?: {
      asset: (root: HTMLElement | null, pair: string, readout: HTMLElement | null) => void;
      lab: (root: HTMLElement | null) => void;
      markers: () => MarkerEntry[];
      setMarkers: (list: MarkerEntry[]) => void;
      pairs: () => string[];
      start: () => Array<[string, string]>;
      quote: (pair: string, onReady?: () => void) => { v: number; ch: number; dec: number; unit: string } | null;
    };
  }
}

const FIRST_LOAD_WAIT_MS = 5000;
const PRICE_REFRESH_MS = 60_000;
const EXTRA_REFRESH_MS = 5 * 60_000;
const MACRO_REFRESH_MS = 30 * 60_000;

/** Przekazuje świece do wykresów i do wspólnego magazynu modułów. */
function publishSeries(snap: MarketSnapshot | null | undefined, model?: ShellModel): void {
  if (!snap) return;
  const daily = mergeDaily(snap.early, snap.daily);
  const weekly = mergeWeekly(snap.early, snap.weekly);
  setSeries(daily, weekly);
  setData({ daily, weekly, price: snap.prices?.BTC, live: model?.live ?? false, ...(model?.risk != null ? { risk: model.risk } : {}) });
}

let macroRetry: ReturnType<typeof setTimeout> | undefined;
async function loadMacroData(force = false, tries = 3): Promise<void> {
  const key = readLocal('cm_fred_key');
  const macro = await loadMacro(key, force);
  setData({ macro });
  // brakujące serie dociągamy po przerwie; udane są już w pamięci i nie są pobierane drugi raz
  clearTimeout(macroRetry);
  if (tries > 0 && failedSeries(macro).length) macroRetry = setTimeout(() => void loadMacroData(false, tries - 1), 75_000);
  void loadReleaseDates(key).then(() => setData({}));
}
const EXTRA_KEY = 'cm_extra_cache_v1';

function readLocal(key: string, fallback = ''): string {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as string) : fallback;
  } catch {
    return fallback;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

function cachedExtras(): ExtraData | undefined {
  try {
    const raw = localStorage.getItem(EXTRA_KEY);
    return raw ? (JSON.parse(raw) as ExtraData) : undefined;
  } catch {
    return undefined;
  }
}

async function loadExtras(full: boolean): Promise<void> {
  const ext = await fetchExtras(readLocal('cm_fred_key'), readLocal('cm_etf_manual'));
  try {
    localStorage.setItem(EXTRA_KEY, JSON.stringify(ext));
  } catch {
    /* brak miejsca */
  }
  setData({ ext });
  window.__CM_APPLY__?.({ ext, fredKey: readLocal('cm_fred_key') }, full);
}

async function boot(): Promise<void> {
  window.__CM_CHART__ = { asset: mountAsset, lab: (r) => mountLab(r), markers: getMarkers, setMarkers, pairs: allPairs, quote: pairQuote, start: startList };

  const cached = loadCachedSnapshot();
  const network = fetchMarketSnapshot(cached?.early).then((snap) => {
    saveCachedSnapshot(snap);
    return snap;
  });

  // Instant-boot: czekamy krótko na sieć, potem startujemy z cache albo z danymi przykładowymi.
  const first = await withTimeout(network, FIRST_LOAD_WAIT_MS);
  const base = first ?? cached;
  let model: ShellModel;
  if (first) model = buildLiveModel(first, 'live');
  else if (cached) model = buildLiveModel(cached, 'cache');
  else model = { live: false, src: 'demo', time: 'brak połączenia' };
  model.ext = cachedExtras();
  model.fredKey = readLocal('cm_fred_key');
  window.__CM__ = model;
  if (first || cached) setTimeout(() => { syncWidgets(model as LiveModel); if (first) void onRiskUpdate((model as LiveModel).risk); }, 1500);
  setData({ ext: model.ext, macro: cachedMacro(), onchain: cachedOnchain() });
  if (base) publishSeries(base, model);
  else setSeries(undefined, undefined);

  (window as unknown as { __CM_VER__?: string }).__CM_VER__ = APP_LABEL;
  window.__CM_LAYOUT__ = { LAYOUT, SCREENS, resolve: resolveNav };
  (window as unknown as { __CM_ZONE__?: unknown }).__CM_ZONE__ = { label: zoneLabel, cls: zoneCls };
  initKula();
  await import('./ui/shell.js');
  { const lp = document.getElementById('langPick'); if (lp) mountLangPicker(lp); }
  void initI18n();
  initFeatures();
  initSheets();
  initPrivacy();
  initJarvisSync();
  initJarvisView();
  setTimeout(() => { if (!showOnboardingOnce()) showWhatsNewOnce(); }, 1200);
  window.__CM_FEAT__?.(document);

  void loadExtras(false);
  void loadMacroData();
  const applyOnchain = (onchain: Awaited<ReturnType<typeof loadOnchain>>) => {
    if (!onchain) return;
    setData({ onchain });
    void onChainRiskUpdate(chainRiskNow()?.total);
    const rp = onchain.series['realized-price'];
    const l = rp?.[rp.length - 1];
    if (l) window.__CM_APPLY__?.({ rpLive: l[1], rpDate: new Date(l[0]).toLocaleDateString('pl-PL') } as ShellModel, false);
  };
  void loadOnchain().then(applyOnchain);
  void import('@capacitor/app')
    .then(({ App }) =>
      App.addListener('backButton', () => {
        const handled = (window as unknown as { __CM_BACK__?: () => boolean }).__CM_BACK__?.();
        if (!handled) void App.exitApp();
      }),
    )
    .catch(() => undefined);
  let snapshot = base;
  window.__CM_REFRESH__ = () => {
    void loadExtras(true);
    void loadMacroData(true);
  };
  // Pełne odświeżenie (przeciągnięcie w dół): rynek, dodatkowe dane, makro i on-chain (on-chain z limitem dziennym, więc z cache, gdy świeże).
  const refreshAll = async (): Promise<void> => {
    const market = fetchMarketSnapshot(snapshot?.early).then((snap) => {
      saveCachedSnapshot(snap);
      snapshot = snap;
      const m = buildLiveModel(snap, 'live');
      publishSeries(snap, m);
      window.__CM_APPLY__?.(m, true);
      syncWidgets(m);
    });
    const res = await Promise.allSettled([market, loadExtras(true), loadMacroData(true), loadOnchain().then(applyOnchain)]);
    const ok = res[0].status === 'fulfilled';
    window.__CM_TOAST__?.(ok ? 'Dane odświeżone' : 'Brak połączenia: zostają ostatnie dane');
  };
  initPullRefresh(refreshAll);
  setInterval(() => void loadExtras(false), EXTRA_REFRESH_MS);
  setInterval(() => void loadMacroData(), MACRO_REFRESH_MS);
  setInterval(() => void loadOnchain().then(applyOnchain), 3 * 3600_000);

  if (!first) {
    network
      .then((snap: MarketSnapshot) => {
        const m = buildLiveModel(snap, 'live');
        publishSeries(snap, m);
        window.__CM_APPLY__?.(m, true);
        syncWidgets(m);
        void onRiskUpdate(m.risk);
      })
      .catch(() => undefined);
  }

  void network.then((s) => (snapshot = s)).catch(() => undefined);
  setInterval(async () => {
    if (!snapshot) return;
    try {
      const p = await fetchPrices();
      snapshot = { ...snapshot, prices: p.prices, change24hPct: p.change24hPct, fetchedAt: Date.now() };
      const time = new Date().toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
      setData({ price: p.prices.BTC });
      void onPriceUpdate(p.prices.BTC);
      window.__CM_APPLY__?.({ prices: p.prices, chg: p.change24hPct, live: true, src: 'live', time });
    } catch {
      /* zostają ostatnie ceny, status pokazuje czas odczytu */
    }
  }, PRICE_REFRESH_MS);
}

void boot();
