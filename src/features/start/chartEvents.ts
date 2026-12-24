/**
 * Znaczniki zdarzeń na wykresach (Start i Chart Lab), jak w TradingView:
 *  ⚡ najnowsze wiadomości o kryptowalutach (src/core/newsData.ts),
 *  kółko z liczbą = dane makro USA z kalendarza (src/features/macro/events.ts), z odczytem, prognozą i poprzednim.
 * Dotknięcie znacznika otwiera okienko. Lista sama się odświeża: nowe wiadomości co kilka minut,
 * odczyty makro, gdy FRED poda nowe dane.
 */
import type { ChartEngine, ChartEvent } from '../../ui/chart/chartEngine';
import { cachedNews, loadNews, type NewsItem } from '../../core/newsData';
import { getData, subscribe } from '../../core/store';
import type { MacroBundle } from '../../core/macroData';
import { allEvents, fmtReading, forecastOf, forecasts, reading, type MacroEvent } from '../macro/events';
import { esc, navAttr } from '../ui';

const DAY = 86_400_000;
/** ile dni wstecz i naprzód pokazujemy dane makro */
const BACK_DAYS = 120;
const AHEAD_DAYS = 45;
const NEWS_EVERY = 5 * 60_000;

const MON = ['Sty', 'Lut', 'Mar', 'Kwi', 'Maj', 'Cze', 'Lip', 'Sie', 'Wrz', 'Paź', 'Lis', 'Gru'];

/** Początek dnia w czasie lokalnym telefonu. */
const localDay = (t: number): number => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

export function evDate(t: number): string {
  const d = new Date(t);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MON[d.getMonth()]} '${String(d.getFullYear()).slice(2)} · ${hh}:${mm}`;
}

export function ago(t: number, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  if (m < 1) return 'przed chwilą';
  if (m < 60) return `${m} min temu`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'godzinę temu' : `${h} ${h % 10 >= 2 && h % 10 <= 4 && (h < 10 || h > 20) ? 'godziny' : 'godzin'} temu`;
  const d = Math.round(h / 24);
  return d === 1 ? 'wczoraj' : `${d} dni temu`;
}

export interface MacroGroup {
  id: string;
  day: number;
  events: MacroEvent[];
}

/** Wydarzenia makro pogrupowane po dniu (czas lokalny), od BACK_DAYS wstecz do AHEAD_DAYS naprzód. */
export function macroGroups(events: MacroEvent[], now = Date.now()): MacroGroup[] {
  const from = now - BACK_DAYS * DAY;
  const to = now + AHEAD_DAYS * DAY;
  const by = new Map<number, MacroEvent[]>();
  for (const e of events) {
    if (e.t < from || e.t > to) continue;
    const d = localDay(e.t);
    by.set(d, [...(by.get(d) ?? []), e]);
  }
  return [...by.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, evs]) => ({ id: `m-${day}`, day, events: evs.sort((a, b) => a.t - b.t) }));
}

/** Lista znaczników dla silnika wykresu. */
export function buildChartEvents(news: NewsItem[], groups: MacroGroup[], now = Date.now()): ChartEvent[] {
  const out: ChartEvent[] = groups.map((g) => ({
    id: g.id,
    t: g.events[0].t,
    kind: 'macro',
    count: g.events.length,
    past: g.events.every((e) => e.t <= now),
  }));
  if (news.length) out.push({ id: 'news', t: news[0].t, kind: 'news' });
  return out;
}

const FLAG = '🇺🇸';

export function macroPopHtml(g: MacroGroup, m: MacroBundle | undefined, now = Date.now()): string {
  const fc = forecasts();
  const rows = g.events
    .map((e) => {
      const r = reading(e, m, now);
      const f = forecastOf(e, m);
      const cell = (label: string, v: string) => `<span><span class="sm">${label}</span><b>${esc(v)}</b></span>`;
      return `<div class="ce-row"><div class="sm">${evDate(e.t)}</div><b class="ce-tt">${FLAG} ${esc(e.title)}</b>
<div class="ce-g">${cell('Rzeczywiste', r.actual ?? '–')}${cell('Prognoza', fc[e.id] || (f ? fmtReading(e.kind, f.value) : '–'))}${cell('Poprzednio', r.prev)}</div>${r.extra ? `<div class="sm">${esc(r.extra)}</div>` : ''}</div>`;
    })
    .join('');
  return `<div class="ce-h">Wydarzenia ekonomiczne</div>${rows}<button class="ce-all" ${navAttr({ page: 'analiza', feat: 'calendar' })}>Zobacz wszystkie wydarzenia ekonomiczne</button>`;
}

export function newsPopHtml(items: NewsItem[], now = Date.now()): string {
  const n = items[0];
  if (!n) return '';
  return `<div class="ce-h"><span class="ce-bolt">⚡</span> Najnowsze aktualizacje</div>
<div class="sm">${ago(n.t, now)} · ${esc(n.src)}</div>
<a class="ce-news" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>
<button class="ce-all" data-ce-news>Zobacz wszystko ›</button>`;
}

export function newsListHtml(items: NewsItem[], now = Date.now()): string {
  if (!items.length) return '<p class="sm">Brak świeżych wiadomości. Sprawdzę ponownie za kilka minut.</p>';
  return (
    items
      .map(
        (n) =>
          `<a class="src" href="${esc(n.url)}" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:inherit;padding:10px 0"><span class="sm">${ago(n.t, now)} · ${esc(n.src)}</span><br><b style="font-weight:600">${esc(n.title)}</b></a>`,
      )
      .join('') + '<p class="sm" style="margin-top:10px">Źródła: GDELT (prasa światowa) i kanały RSS serwisów kryptowalutowych. Nagłówki prowadzą do oryginalnych artykułów.</p>'
  );
}

/**
 * Podpina znaczniki i okienko do silnika wykresu.
 * `wrap` to element z position:relative, w którym leży płótno wykresu.
 * Zwraca funkcję wyłączającą (np. przy przełączniku „Znaczniki”).
 */
export function attachChartEvents(engine: ChartEngine, wrap: HTMLElement): { refresh: () => void; detach: () => void; onTap: (ev: ChartEvent | null) => void } {
  let open: string | null = null;
  let alive = true;
  let groups: MacroGroup[] = [];
  let news: NewsItem[] = cachedNews()?.items ?? [];
  const pop = document.createElement('div');
  pop.className = 'ce-pop';
  pop.style.display = 'none';
  wrap.appendChild(pop);

  const place = (): void => {
    if (!open) return;
    const p = engine.eventPos(open);
    if (!p) return close();
    const canvas = wrap.querySelector('canvas');
    const cr = canvas?.getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    const ox = cr ? cr.left - wr.left : 0;
    const oy = cr ? cr.top - wr.top : 0;
    pop.style.display = 'block';
    const w = Math.min(300, wr.width - 16);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(8, Math.min(wr.width - w - 8, ox + p.x - w / 2))}px`;
    // okienko nad znacznikiem; gdy brak miejsca, przewija się w środku
    pop.style.bottom = `${wr.height - (oy + p.y) + 16}px`;
    // może wyjść ponad wykres (karta nie przycina), ale nie wyżej niż ekran
    pop.style.maxHeight = `${Math.max(140, Math.min(360, wr.top + oy + p.y - 70))}px`;
    pop.style.borderLeftColor = open === 'news' ? '#b05ce0' : 'var(--er)';
  };

  let lastHtml = '';
  const paint = (): void => {
    if (!open) return;
    const now = Date.now();
    let html: string;
    if (open === 'news') html = newsPopHtml(news, now);
    else {
      const g = groups.find((k) => k.id === open);
      if (!g) return close();
      html = macroPopHtml(g, getData().macro, now);
    }
    // nie przerysowuj bez zmian (zostaje przewinięcie listy)
    if (html !== lastHtml) pop.innerHTML = lastHtml = html;
    place();
  };

  function close(): void {
    open = null;
    lastHtml = '';
    pop.style.display = 'none';
  }

  const refresh = (): void => {
    if (!alive) return;
    const now = Date.now();
    groups = macroGroups(allEvents().filter((e) => e.kind !== 'claims'), now);
    engine.setEvents(buildChartEvents(news, groups, now));
    paint();
  };

  pop.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-ce-news]')) {
      window.__CM_SHEET2__?.('Najnowsze wiadomości', newsListHtml(news));
      close();
    } else if (t.closest('[data-nav]')) close();
  });

  const pull = (force = false): void => {
    void loadNews(force).then((c) => {
      if (!alive || !c) return;
      news = c.items;
      refresh();
    });
  };

  refresh();
  pull();
  const tick = window.setInterval(() => {
    if (!wrap.isConnected) return detach();
    pull();
    refresh();
  }, NEWS_EVERY);
  const unsub = subscribe(() => {
    if (!wrap.isConnected) return detach();
    refresh();
  });

  function detach(): void {
    if (!alive) return;
    alive = false;
    clearInterval(tick);
    unsub();
    pop.remove();
    engine.setEvents(undefined);
  }

  return {
    refresh,
    detach,
    onTap: (ev) => {
      if (!ev || ev.id === open) return close();
      open = ev.id;
      paint();
    },
  };
}

declare global {
  interface Window {
    __CM_SHEET2__?: (title: string, html: string) => void;
  }
}
