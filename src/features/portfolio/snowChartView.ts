import { klinesPaged } from '../../core/pairData';
import { getData } from '../../core/store';
import { portfolioHistory, valueBand } from '../../math/ledger';
import { MultiChart, compactNum } from '../../ui/chart/multiChart';
import { live, usd } from '../ui';
import { LEDGER_EVENT, loadLedger } from './ledgerStore';
import { isOpen } from './kulaGate';
import { dotsChart, isPriv } from './kulaPriv';

/**
 * Kula Śnieżna: wykres wartości całego portfela w czasie (z rejestru zakupów),
 * wpłacony kapitał i opcjonalnie średnia krocząca z pasem. Pinch-zoom jak w innych wykresach.
 */

const DAY = 86_400_000;
const STABLE = ['USDT', 'USDC', 'FDUSD', 'DAI', 'USD', 'BUSD', 'TUSD'];
const TTL = 12 * 3600_000;
const AVG_KEY = 'cm_snow_avg';
const LOG_KEY = 'cm_snow_log';
const WINS = [0, 30, 90, 200];

const mem: Record<string, Array<[number, number]>> = {};
const pending = new Set<string>();

function cached(a: string): Array<[number, number]> | null {
  if (mem[a]) return mem[a];
  try {
    const v = JSON.parse(localStorage.getItem('cm_snowpx_' + a) ?? 'null') as { at: number; pts: Array<[number, number]> } | null;
    if (v && Date.now() - v.at < TTL) return (mem[a] = v.pts);
  } catch {
    /* brak */
  }
  return null;
}

async function fetchAsset(a: string, from: number): Promise<void> {
  if (pending.has(a)) return;
  pending.add(a);
  try {
    const pages = Math.min(6, Math.ceil((Date.now() - from) / DAY / 1000) + 1);
    const rows = await klinesPaged(encodeURIComponent(a) + 'USDT', '1d', pages);
    const pts = rows.map((k) => [k[0], k[4]] as [number, number]);
    mem[a] = pts;
    try {
      localStorage.setItem('cm_snowpx_' + a, JSON.stringify({ at: Date.now(), pts }));
    } catch {
      /* brak miejsca: zostaje w pamięci */
    }
  } catch {
    mem[a] = [];
  } finally {
    pending.delete(a);
    window.dispatchEvent(new Event(LEDGER_EVENT));
  }
}

const lsGet = (k: string, d: number): number => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? 'null');
    return typeof v === 'number' ? v : d;
  } catch {
    return d;
  }
};

export function mountSnowChart(el: HTMLElement): void {
  if (!isOpen('kula')) return;
  let chart: MultiChart | null = null;
  let sig = '';
  let win = lsGet(AVG_KEY, 90);
  let log = lsGet(LOG_KEY, 0) === 1;
  const draw = (force = false): void => {
    if (isPriv()) {
      chart?.destroy();
      chart = null;
      sig = '';
      el.innerHTML = dotsChart(200);
      return;
    }
    const list = loadLedger();
    if (!list.length) {
      chart?.destroy();
      chart = null;
      sig = '';
      el.innerHTML = `<p class="sm" style="margin-top:8px">Wykres wartości portfela pojawi się, gdy dodasz zakupy z datą (Edytuj aktywa i cel → Dodaj zakup).</p>`;
      return;
    }
    const first = Date.parse([...list].sort((x, y) => (x.d < y.d ? -1 : 1))[0].d + 'T00:00:00Z');
    const assets = [...new Set(list.map((e) => e.a))];
    const closes: Record<string, Array<[number, number]>> = {};
    let loading = false;
    for (const a of assets) {
      if (STABLE.includes(a)) closes[a] = [[first, 1]];
      else if (a === 'BTC' && getData().closes.length) closes[a] = getData().closes as Array<[number, number]>;
      else {
        const c = cached(a);
        if (c) closes[a] = c;
        else {
          loading = true;
          void fetchAsset(a, first);
        }
      }
    }
    const px = window.__CM_PX__?.() ?? {};
    const h = portfolioHistory(list, closes);
    // Dzisiejszy punkt po cenie na żywo, żeby koniec linii zgadzał się z wartością wyżej.
    if (h.length) {
      const lastE = h[h.length - 1];
      const q: Record<string, number> = {};
      for (const e of list) q[e.a] = Math.max(0, (q[e.a] ?? 0) + (e.side === 'buy' ? e.q : -e.q));
      if (Object.keys(q).every((a) => px[a] || STABLE.includes(a))) lastE[1] = Object.entries(q).reduce((s, [a, n]) => s + n * (STABLE.includes(a) ? 1 : px[a]), 0);
    }
    const nsig = `${list.length}|${h.length}|${win}|${log}|${Object.keys(closes).join(',')}`;
    const val = h.map((r) => [r[0], r[1]] as [number, number]);
    const inv = h.map((r) => [r[0], r[2]] as [number, number]);
    const series = [
      { name: 'Wartość portfela', color: '#38bdf8', pts: val, axis: 'R' as const, width: 2, fmt: (v: number) => usd(v) },
      { name: 'Wpłacony kapitał', color: '#94a3b8', pts: inv, axis: 'R' as const, dash: [5, 4], fmt: (v: number) => usd(v) },
    ];
    if (win > 0 && val.length > 7) {
      const b = valueBand(val, win);
      series.push(
        { name: `Średnia ${win} dni`, color: '#f59e0b', pts: b.mid, axis: 'R', width: 1.5, fmt: (v: number) => usd(v) },
        { name: 'Pas górny', color: 'rgba(245,158,11,.45)', pts: b.hi, axis: 'R', dash: [2, 3], fmt: (v: number) => usd(v) },
        { name: 'Pas dolny', color: 'rgba(245,158,11,.45)', pts: b.lo, axis: 'R', dash: [2, 3], fmt: (v: number) => usd(v) },
      );
    }
    const last = h[h.length - 1];
    const gain = last ? last[1] - last[2] : 0;
    const gainHtml = last ? (gain >= 0 ? '+' : '−') + usd(Math.abs(gain)) + ' ponad wpłaty' : '';
    if (!force && nsig === sig && chart) {
      chart.setSeries(series, true);
      const g = el.querySelector<HTMLElement>('[data-sc-g]');
      if (g) {
        g.className = gain >= 0 ? 'ok' : 'er';
        g.textContent = gainHtml;
      }
      return;
    }
    sig = nsig;
    el.innerHTML = `<div class="row sm" style="margin-top:10px;min-height:0"><span>Wartość portfela w czasie</span><span data-sc-g class="${gain >= 0 ? 'ok' : 'er'}">${gainHtml}</span></div>
      <div data-sc-ro class="sm" style="min-height:18px"></div>
      <div data-sc-ch style="margin:0 -12px"></div>
      <div class="pills" style="margin-top:6px;flex-wrap:wrap">${WINS.map((w) => `<button data-sw="${w}" class="${w === win ? 'on' : ''}">${w ? `Średnia ${w} dni` : 'Bez średniej'}</button>`).join('')}<button data-slog class="${log ? 'on' : ''}">LOG</button></div>
      <p class="sm">Niebieska linia: ile był wart portfel każdego dnia. Szara przerywana: ile w sumie wpłaciłeś. Pomarańczowa: średnia wartości z pasem (± jedno odchylenie), widać, czy portfel jest nad, czy pod swoją średnią. Dwa palce: przybliżanie, dwa razy dotknij: cały okres.${loading ? ' Pobieram historię cen pozostałych aktywów…' : ''}</p>`;
    chart?.destroy();
    chart = new MultiChart(el.querySelector<HTMLElement>('[data-sc-ch]')!, series, { height: 200, xMode: 'time', logR: log, fmtR: compactNum, readout: el.querySelector<HTMLElement>('[data-sc-ro]') });
    el.querySelectorAll<HTMLElement>('[data-sw]').forEach(
      (b) =>
        (b.onclick = () => {
          win = Number(b.dataset.sw);
          localStorage.setItem(AVG_KEY, String(win));
          draw(true);
        }),
    );
    el.querySelector<HTMLElement>('[data-slog]')!.onclick = () => {
      log = !log;
      localStorage.setItem(LOG_KEY, log ? '1' : '0');
      draw(true);
    };
  };
  const onL = (): void => {
    if (!el.isConnected) return window.removeEventListener(LEDGER_EVENT, onL);
    draw(true);
  };
  window.addEventListener(LEDGER_EVENT, onL);
  live(el, () => draw());
}
