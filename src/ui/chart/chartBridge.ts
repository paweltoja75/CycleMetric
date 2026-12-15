import { ChartEngine, type Bar, type ChartMarker, type Drawing, type LayerFlags, type ToolId } from './chartEngine';
import type { Kline } from '../../core/dataClient';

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
  engines.forEach((e) => e.setMarkers(active));
}

function activeMarkers(): ChartMarker[] {
  return getMarkers()
    .filter((m) => m.on)
    .map((m) => ({ t: m.t, label: m.label }));
}

function layers(): LayerFlags {
  return load<LayerFlags>(LAYERS_KEY, { sma20: true, ema21: false, sma50: true, sma200: true });
}

function mount(slot: string, create: () => ChartEngine): ChartEngine {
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

const PERIODS: [string, number][] = [
  ['1M', 30],
  ['3M', 91],
  ['6M', 182],
  ['1R', 365],
  ['5L', 1826],
  ['Max', 0],
];

export function mountAsset(root: HTMLElement | null, pair: string, readout: HTMLElement | null): void {
  if (!root) return;
  root.innerHTML = `<div class="as-host" style="height:230px;margin-top:8px"></div><div class="pills as-per" style="padding:6px 0 0">${PERIODS.map(
    ([l, d]) => `<button data-per="${d}" class="${l === '1R' ? 'on' : ''}">${l}</button>`,
  ).join('')}</div><div class="sm">Przesuń palcem, aby przewijać. Dwa palce: powiększenie. Przytrzymaj: kursor. Oś cen: przeciągnij, aby skalować.</div>`;
  const host = root.querySelector<HTMLElement>('.as-host') as HTMLElement;
  const bars = pair === 'BTC/USD' ? daily : [];
  const e = mount('asset', () =>
    new ChartEngine(host, {
      mode: 'line',
      tools: false,
      timeframe: '1D',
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
  const apply = (days: number): void => {
    if (!bars.length) return;
    if (days === 0) e.showAll();
    else e.setRangeByTime(bars[bars.length - 1].t - days * DAY);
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

const TOOLS: [ToolId, string][] = [
  ['cursor', 'Kursor'],
  ['trend', 'Trend'],
  ['hline', 'Pozioma'],
  ['measure', 'Pomiar'],
  ['zone', 'Strefa'],
];

export function mountLab(root: HTMLElement | null, fullscreen = false, onClose?: () => void): void {
  if (!root) return;
  const slot = fullscreen ? 'lab-fs' : 'lab';
  let tf = load<string>(TF_KEY, '1W');
  root.innerHTML = `
<div class="cl-top" style="display:flex;align-items:center;gap:6px;padding:${fullscreen ? '4px 8px' : '0 12px'};flex-wrap:wrap">
  ${fullscreen ? '<button class="ib cl-x" aria-label="Zamknij"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><b>BTC/USD</b>' : ''}
  <div class="pills" style="padding:0;gap:6px">
    <button data-tf="1D">1D</button><button data-tf="1W">1T</button><button data-log="1">Log</button>
  </div>
  ${fullscreen ? '' : '<button class="chip cl-full" style="min-height:36px;margin-left:auto">Pełny ekran</button>'}
</div>
<div class="cl-host" style="${fullscreen ? 'flex:1;min-height:0' : 'height:440px'};margin-top:6px"></div>
<div class="cl-sel" style="display:none;gap:6px;padding:8px;flex-wrap:wrap;justify-content:center"></div>
<div class="cl-panel" style="display:none;padding:8px 12px"></div>
<div class="tb8 cl-tools">${TOOLS.map(([id, l]) => `<button data-tool="${id}">${l}</button>`).join('')}<button data-act="layers">Warstwy</button><button data-act="eye">Oko</button><button data-act="undo">Cofnij</button></div>`;
  if (fullscreen) root.style.cssText += ';display:flex;flex-direction:column;height:100%';
  const host = root.querySelector<HTMLElement>('.cl-host') as HTMLElement;
  const selBox = root.querySelector<HTMLElement>('.cl-sel') as HTMLElement;
  const panel = root.querySelector<HTMLElement>('.cl-panel') as HTMLElement;

  const refreshTools = (): void => {
    root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === e.getTool()));
    root.querySelectorAll<HTMLButtonElement>('[data-tf]').forEach((b) => b.classList.toggle('on', b.dataset.tf === tf));
    (root.querySelector('[data-log]') as HTMLElement).classList.toggle('on', e.isLog());
    (root.querySelector('[data-act=eye]') as HTMLElement).classList.toggle('on', e.isHidden());
  };

  const showSel = (d: Drawing | null): void => {
    if (!d) {
      selBox.style.display = 'none';
      return;
    }
    const names: Record<string, string> = { trend: 'Linia trendu', hline: 'Linia pozioma', measure: 'Pomiar', zone: 'Strefa' };
    selBox.style.display = 'flex';
    selBox.innerHTML = `<span class="sm" style="align-self:center">${names[d.type]}</span>
<button class="chip" data-s="lock" style="min-height:40px">${d.locked ? 'Odblokuj' : 'Zablokuj'}</button>
<button class="chip" data-s="pin" style="min-height:40px">${d.pinned ? 'Tylko ten interwał' : 'Przypnij do wszystkich'}</button>
<button class="chip" data-s="color" style="min-height:40px">Kolor</button>
<button class="chip" data-s="del" style="min-height:40px;color:var(--er)">Usuń</button>`;
    selBox.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => {
      b.onclick = () => {
        const s = b.dataset.s;
        const cur = e.getSelected();
        if (!cur) return;
        if (s === 'lock') e.updateSelected({ locked: !cur.locked });
        else if (s === 'pin') e.updateSelected({ pinned: !cur.pinned });
        else if (s === 'color') e.cycleColor();
        else if (s === 'del') e.updateSelected('delete');
      };
    });
  };

  const e = mount(slot, () =>
    new ChartEngine(host, {
      mode: 'candles',
      tools: true,
      timeframe: tf,
      layers: layers(),
      markers: activeMarkers(),
      onSelect: showSel,
      onToolDone: () => refreshTools(),
    }),
  );
  const setTf = (next: string): void => {
    tf = next;
    save(TF_KEY, tf);
    e.setTimeframe(tf);
    e.setData(tf === '1D' ? daily : weekly);
    refreshTools();
  };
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
        refreshTools();
      }),
  );
  (root.querySelector('[data-act=eye]') as HTMLButtonElement).onclick = () => {
    e.setHidden(!e.isHidden());
    refreshTools();
  };
  (root.querySelector('[data-act=undo]') as HTMLButtonElement).onclick = () => e.undo();
  (root.querySelector('[data-act=layers]') as HTMLButtonElement).onclick = () => {
    if (panel.style.display === 'block') {
      panel.style.display = 'none';
      return;
    }
    const L = layers();
    const names: [keyof LayerFlags, string][] = [
      ['sma20', 'SMA 20 (niebieska)'],
      ['ema21', 'EMA 21 (pomarańczowa)'],
      ['sma50', 'SMA 50 (szara, kreskowana)'],
      ['sma200', 'SMA 200 (fioletowa)'],
    ];
    panel.style.display = 'block';
    panel.innerHTML =
      names
        .map(([k, l]) => `<button class="src" style="width:100%" data-l="${k}">${l}<span class="s ${L[k] ? 'ok' : ''}">${L[k] ? 'WŁ' : 'WYŁ'}</span></button>`)
        .join('') +
      `<div class="sm" style="margin-top:6px">Markery (halvingi, szczyty, wybory) włączasz w Raporty › Markery.</div>
<button class="sbtn cl-clear" style="margin-top:8px">Usuń wszystkie rysunki (zablokowane zostają)</button>`;
    panel.querySelectorAll<HTMLButtonElement>('[data-l]').forEach((b) => {
      b.onclick = () => {
        const cur = layers();
        const k = b.dataset.l as keyof LayerFlags;
        cur[k] = !cur[k];
        save(LAYERS_KEY, cur);
        engines.forEach((x) => x.setLayers(cur));
        panel.style.display = 'none';
        (root.querySelector('[data-act=layers]') as HTMLButtonElement).click();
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
      panel.style.display = 'none';
    };
  };

  const close = root.querySelector<HTMLButtonElement>('.cl-x');
  if (close) close.onclick = () => onClose?.();
  const full = root.querySelector<HTMLButtonElement>('.cl-full');
  if (full) full.onclick = () => openFullscreen();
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
