import { fetchWithTimeout } from '../../core/dataClient';
import { getData } from '../../core/store';
import { valueAt, type Point } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { daysBelow } from '../../math/cycleMetrics';
import { detectCycles } from '../../math/cycleStats';
import { etfSentiment, fearEpisodes } from '../../math/signals2212';
import { DAY, dateUtc, esc, fx, navAttr, sgn, usd } from '../ui';

/** Wejścia F&G w ≤ 5 i zmiana BTC po 90 i 180 dniach (sugestie #251.3, #251.5). */
function fearTable(f: Point[]): string {
  const ep = fearEpisodes(f, getData().closes);
  if (!ep.length) return '';
  const c = (v: number | null): string => (v == null ? 'w toku' : sgn(v, 0, '%'));
  return `<details style="border-top:1px solid var(--d)"><summary class="row" style="min-height:44px;cursor:pointer"><span>Rekordowy strach (F&amp;G 5 i mniej)</span><b>${ep.length}×</b></summary>
  <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Początek</th><th style="text-align:right">najniżej</th><th style="text-align:right">BTC po 90 d</th><th style="text-align:right">po 180 d</th></tr>${ep.slice(-8).reverse().map((e) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 0">${dateUtc(e.t)}</td><td style="text-align:right">${e.value}</td><td style="text-align:right">${c(e.r90)}</td><td style="text-align:right">${c(e.r180)}</td></tr>`).join('')}</table>
  <p class="sm">Tylko ${ep.length} takich epizodów od 2018 r., więc to opis przypadków, nie reguła.</p></details>`;
}

/** Udział napływów do ETF w 14 dni i skrót do ryzyka kwantowego (sugestie #256.8, #250.1). */
function moodExtras(etf: Point[]): string {
  const v = etf[etf.length - 1]?.[1];
  return (v == null ? '' : `<button ${navAttr({ page: 'analiza', feat: 'etf' })} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:48px;padding:0"><span>Nastrój ETF (14 dni)<br><span class="sm">udział napływów w ruchu funduszy; ${v >= 50 ? 'instytucje kupują' : 'instytucje wypłacają'}</span></span><b class="${v >= 50 ? 'ok' : 'er'}">${fx(v, 0)}% ›</b></button>`)
    + `<button ${navAttr({ page: 'analiza', feat: 'hashribbons' })} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:44px;padding:0"><span>Strach przed komputerem kwantowym<br><span class="sm">sprawdź, co naprawdę dzieje się w protokole</span></span><b>›</b></button>`;
}

/** Historia indeksu Fear & Greed (alternative.me) na tle ceny BTC. */

const KEY = 'cm_fng_v1';
const TTL = 3 * 3600 * 1000;

export async function loadFng(): Promise<{ at: number; pts: Point[] }> {
  try {
    const raw = localStorage.getItem(KEY);
    const c = raw ? (JSON.parse(raw) as { at: number; pts: Point[] }) : null;
    if (c && Date.now() - c.at < TTL) return c;
    try {
      const res = await fetchWithTimeout('https://api.alternative.me/fng/?limit=0');
      const j = (await res.json()) as { data: Array<{ value: string; timestamp: string }> };
      const pts = j.data.map((x) => [Number(x.timestamp) * 1000, Number(x.value)] as Point).sort((a, b) => a[0] - b[0]);
      const out = { at: Date.now(), pts };
      try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca: karta działa bez zapisu */ }
      return out;
    } catch (e) {
      if (c) return c;
      throw e;
    }
  } catch (e) {
    throw e;
  }
}

const label = (v: number): string => (v < 25 ? 'skrajny strach' : v < 45 ? 'strach' : v <= 55 ? 'neutralnie' : v <= 75 ? 'chciwość' : 'skrajna chciwość');
const mean = (p: Point[]): number | null => (p.length ? p.reduce((s, x) => s + x[1], 0) / p.length : null);

/** Epizody F&G ≤ 10 (nowy epizod po 30 dniach przerwy) i mediana zmiany BTC po 180 dniach od wejścia. */
export function extremeFear(f: Point[], closes: Point[], lvl = 10): { last: number | null; n: number; med180: number | null } {
  const starts: number[] = [];
  let prev = -Infinity;
  for (const [t, v] of f) if (v <= lvl) { if (t - prev > 30 * DAY) starts.push(t); prev = t; }
  const rets: number[] = [];
  for (const t of starts) {
    const a = valueAt(closes, t), b = t + 180 * DAY <= Date.now() ? valueAt(closes, t + 180 * DAY) : null;
    if (a && b) rets.push((b / a - 1) * 100);
  }
  rets.sort((x, y) => x - y);
  const med = rets.length ? (rets.length % 2 ? rets[(rets.length - 1) / 2] : (rets[rets.length / 2 - 1] + rets[rets.length / 2]) / 2) : null;
  return { last: prev > -Infinity ? prev : null, n: rets.length, med180: med };
}

/**
 * Dni jednocyfrowego strachu (F&G poniżej 10) w kolejnych bessach (sugestia #190, odcinek „Dangerous Pattern”):
 * od szczytu cyklu do 90 dni po dnie; bieżąca bessa od szczytu do dziś. Historia indeksu od lutego 2018.
 */
export function singleDigitByBear(f: Point[], closes: Point[], now = Date.now()): Array<{ label: string; days: number; current: boolean }> {
  if (!f.length) return [];
  const start = f[0][0];
  return detectCycles(closes, now).filter((c) => c.top && c.top.t >= start - 60 * DAY).map((c) => {
    const current = !c.complete || !c.bottomAfter;
    const to = current ? now : c.bottomAfter!.t + 90 * DAY;
    return { label: `bessa po szczycie ${new Date(c.top!.t).getUTCFullYear()}`, days: daysBelow(f, 10, c.top!.t - 60 * DAY, to), current };
  });
}

export function mountFng(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Strach i chciwość w czasie</h2><span class="chip" data-fg-st>…</span></div><div data-fg-s style="padding:0 12px"></div><div data-fg-ch style="padding:0 4px"></div><div class="sm" data-fg-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Długie okresy strachu (poniżej 25) często pokrywały się z dołkami, a skrajna chciwość z lokalnymi szczytami. Zielona linia 10 i zielone punkty: strefa ≤ 10, rzadka kapitulacja nastrojów, którą Cowen nazywa oknem największej okazji do akumulacji. Wiersz „BTC 180 dni po” pokazuje, jak to wyglądało w liczbach: dno często przychodziło dopiero później. Indeks bywa jednak w strachu tygodniami, więc to kontekst, a nie sygnał. Źródło: alternative.me.</p></div>`;
  loadFng()
    .then((r) => {
      const now = Date.now();
      const last = r.pts[r.pts.length - 1];
      const m7 = mean(r.pts.filter((p) => p[0] > now - 7 * DAY));
      const m30 = mean(r.pts.filter((p) => p[0] > now - 30 * DAY));
      const m365 = mean(r.pts.filter((p) => p[0] > now - 365 * DAY));
      const fear = r.pts.filter((p) => p[0] > now - 365 * DAY && p[1] < 25).length;
      const ex = extremeFear(r.pts, getData().closes);
      const etf = etfSentiment(getData().onchain?.series['etf-flow-btc'] ?? []);
      const age = Math.round((now - r.at) / 60000);
      el.querySelector<HTMLElement>('[data-fg-st]')!.textContent = age < 2 ? 'na żywo' : `${age} min temu`;
      el.querySelector<HTMLElement>('[data-fg-s]')!.innerHTML = [
        ['Dziś', last ? `${last[1]} · ${label(last[1])}` : '—'],
        ['Średnia 7 dni', m7 == null ? '—' : fx(m7, 0)],
        ['Średnia 30 dni', m30 == null ? '—' : fx(m30, 0)],
        ['Średnia roku', m365 == null ? '—' : fx(m365, 0)],
        ['Dni skrajnego strachu w roku', String(fear)],
        ['Strefa ≤ 10 (okno okazji)', ex.last ? `ostatnio ${new Date(ex.last).toLocaleDateString('pl-PL')}` : 'jeszcze nie było'],
        ...singleDigitByBear(r.pts, getData().closes).map((b) => [`Dni F&G poniżej 10: ${b.label}${b.current ? ' (trwa)' : ''}`, `${b.days} dni`]),
        ['BTC 180 dni po wejściu w ≤ 10', ex.med180 == null ? '—' : `mediana ${sgn(ex.med180, 0)}% · ${ex.n}×`],
      ]
        .map(([a, b]) => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>${esc(a)}</span><b>${esc(b)}</b></div>`)
        .join('') + fearTable(r.pts) + moodExtras(etf);
      new MultiChart(el.querySelector<HTMLElement>('[data-fg-ch]')!, [
        { name: 'F&G', color: '#a78bfa', pts: r.pts, axis: 'L', fmt: (v) => fx(v, 0) },
        ...(() => { const z = r.pts.filter((p) => p[1] <= 10); return z.length ? [{ name: 'F&G ≤ 10', color: '#22c55e', pts: z, axis: 'L' as const, fmt: (v: number) => fx(v, 0), colors: z.map(() => '#22c55e') }] : []; })(),
        ...(etf.length ? [{ name: 'ETF 14 dni', color: '#38bdf8', pts: etf, axis: 'L' as const, dash: [4, 3], fmt: (v: number) => fx(v, 0) + '%' }] : []),
        { name: 'BTC', color: '#f59e0b', pts: getData().closes.filter((p) => p[0] >= r.pts[0][0]), axis: 'R', fmt: (v) => usd(v) },
      ], {
        height: 220,
        xMode: 'time',
        fixedL: [0, 100],
        logR: true,
        fmtL: (v) => fx(v, 0),
        hlinesL: [{ y: 10, color: 'rgba(34,197,94,.8)' }, { y: 25, color: 'rgba(239,68,68,.5)' }, { y: 75, color: 'rgba(34,197,94,.5)' }],
        readout: el.querySelector<HTMLElement>('[data-fg-ro]'),
        view: [now - 365 * DAY, now + 7 * DAY],
      });
    })
    .catch(() => {
      el.querySelector<HTMLElement>('[data-fg-st]')!.textContent = 'niedostępne';
      el.querySelector<HTMLElement>('[data-fg-s]')!.innerHTML = '<p class="sm">Nie udało się pobrać historii indeksu.</p>';
    });
}

/** Historia F&G z pamięci telefonu, bez pobierania (dla migawki JARVISA). */
export function cachedFng(): { at: number; pts: Point[] } | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; pts: Point[] } | null; } catch { return null; }
}
