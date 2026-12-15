import {
  fetchMarketSnapshot,
  fetchPrices,
  loadCachedSnapshot,
  saveCachedSnapshot,
  type MarketSnapshot,
} from './core/dataClient';
import { buildLiveModel, type LiveModel } from './core/liveModel';

declare global {
  interface Window {
    __CM__?: Partial<LiveModel>;
    __CM_APPLY__?: (data: Partial<LiveModel>, full?: boolean) => void;
  }
}

const FIRST_LOAD_WAIT_MS = 4000;
const PRICE_REFRESH_MS = 60_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

async function boot(): Promise<void> {
  const cached = loadCachedSnapshot();
  const network = fetchMarketSnapshot().then((snap) => {
    saveCachedSnapshot(snap);
    return snap;
  });

  // Instant-boot: czekamy krótko na sieć, potem startujemy z cache albo z danymi przykładowymi.
  const first = await withTimeout(network, FIRST_LOAD_WAIT_MS);
  if (first) window.__CM__ = buildLiveModel(first, 'live');
  else if (cached) window.__CM__ = buildLiveModel(cached, 'cache');
  else window.__CM__ = { live: false, src: 'demo', time: 'brak połączenia' };

  await import('./ui/shell.js');

  if (!first) {
    network
      .then((snap: MarketSnapshot) => window.__CM_APPLY__?.(buildLiveModel(snap, 'live'), true))
      .catch(() => undefined);
  }

  let snapshot = first ?? cached;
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
