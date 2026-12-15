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
import { getMarkers, mountAsset, mountLab, setMarkers, setSeries, type MarkerEntry } from './ui/chart/chartBridge';

type ShellModel = Partial<LiveModel> & { ext?: ExtraData; fredKey?: string };

declare global {
  interface Window {
    __CM__?: ShellModel;
    __CM_APPLY__?: (data: ShellModel, full?: boolean) => void;
    __CM_REFRESH__?: () => void;
    __CM_CHART__?: {
      asset: (root: HTMLElement | null, pair: string, readout: HTMLElement | null) => void;
      lab: (root: HTMLElement | null) => void;
      markers: () => MarkerEntry[];
      setMarkers: (list: MarkerEntry[]) => void;
    };
  }
}

const FIRST_LOAD_WAIT_MS = 5000;
const PRICE_REFRESH_MS = 60_000;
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
  window.__CM_APPLY__?.({ ext, fredKey: readLocal('cm_fred_key') }, full);
}

async function boot(): Promise<void> {
  window.__CM_CHART__ = { asset: mountAsset, lab: (r) => mountLab(r), markers: getMarkers, setMarkers };

  const cached = loadCachedSnapshot();
  const network = fetchMarketSnapshot().then((snap) => {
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
  setSeries(base?.daily, base?.weekly);

  await import('./ui/shell.js');

  void loadExtras(false);
  window.__CM_REFRESH__ = () => void loadExtras(true);

  if (!first) {
    network
      .then((snap: MarketSnapshot) => {
        setSeries(snap.daily, snap.weekly);
        window.__CM_APPLY__?.(buildLiveModel(snap, 'live'), true);
      })
      .catch(() => undefined);
  }

  let snapshot = base;
  void network.then((s) => (snapshot = s)).catch(() => undefined);
  setInterval(async () => {
    if (!snapshot) return;
    try {
      const p = await fetchPrices();
      snapshot = { ...snapshot, prices: p.prices, change24hPct: p.change24hPct, fetchedAt: Date.now() };
      const time = new Date().toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
      window.__CM_APPLY__?.({ prices: p.prices, chg: p.change24hPct, live: true, src: 'live', time });
    } catch {
      /* zostają ostatnie ceny, status pokazuje czas odczytu */
    }
  }, PRICE_REFRESH_MS);
}

void boot();
