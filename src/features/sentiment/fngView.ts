import { fetchWithTimeout } from '../../core/dataClient';
import { getData } from '../../core/store';
import type { Point } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, esc, fx, usd } from '../ui';

/** Historia indeksu Fear & Greed (alternative.me) na tle ceny BTC. */

const KEY = 'cm_fng_v1';
const TTL = 3 * 3600 * 1000;

export async function loadFng(): Promise<{ at: number; pts: Point[] }> {
  try {
    const raw = localStorage.getItem(KEY);
    const c = raw ? (JSON.parse(raw) as { at: number; pts: Point[] }) : null;
    if (c && Date.now() - c.at < TTL) return c;
    try {
      const res = await fetchWithTimeout('https://api.alternative.me/fng/?limit=1100');
      const j = (await res.json()) as { data: Array<{ value: string; timestamp: string }> };
      const pts = j.data.map((x) => [Number(x.timestamp) * 1000, Number(x.value)] as Point).sort((a, b) => a[0] - b[0]);
      const out = { at: Date.now(), pts };
      localStorage.setItem(KEY, JSON.stringify(out));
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

export function mountFng(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Strach i chciwość w czasie</h2><span class="chip" data-fg-st>…</span></div><div data-fg-s style="padding:0 12px"></div><div data-fg-ch style="padding:0 4px"></div><div class="sm" data-fg-ro style="padding:4px 12px"></div>
  <p class="sm" style="padding:0 12px">Długie okresy strachu (poniżej 25) często pokrywały się z dołkami, a skrajna chciwość z lokalnymi szczytami. Indeks bywa jednak w strachu tygodniami, więc to kontekst, a nie sygnał. Źródło: alternative.me.</p></div>`;
  loadFng()
    .then((r) => {
      const now = Date.now();
      const last = r.pts[r.pts.length - 1];
      const m7 = mean(r.pts.filter((p) => p[0] > now - 7 * DAY));
      const m30 = mean(r.pts.filter((p) => p[0] > now - 30 * DAY));
      const m365 = mean(r.pts.filter((p) => p[0] > now - 365 * DAY));
      const fear = r.pts.filter((p) => p[0] > now - 365 * DAY && p[1] < 25).length;
      const age = Math.round((now - r.at) / 60000);
      el.querySelector<HTMLElement>('[data-fg-st]')!.textContent = age < 2 ? 'na żywo' : `${age} min temu`;
      el.querySelector<HTMLElement>('[data-fg-s]')!.innerHTML = [
        ['Dziś', last ? `${last[1]} · ${label(last[1])}` : '—'],
        ['Średnia 7 dni', m7 == null ? '—' : fx(m7, 0)],
        ['Średnia 30 dni', m30 == null ? '—' : fx(m30, 0)],
        ['Średnia roku', m365 == null ? '—' : fx(m365, 0)],
        ['Dni skrajnego strachu w roku', String(fear)],
      ]
        .map(([a, b]) => `<div class="row" style="min-height:40px;border-top:1px solid var(--d)"><span>${esc(a)}</span><b>${esc(b)}</b></div>`)
        .join('');
      new MultiChart(el.querySelector<HTMLElement>('[data-fg-ch]')!, [
        { name: 'F&G', color: '#a78bfa', pts: r.pts, axis: 'L', fmt: (v) => fx(v, 0) },
        { name: 'BTC', color: '#f59e0b', pts: getData().closes.filter((p) => p[0] >= r.pts[0][0]), axis: 'R', fmt: (v) => usd(v) },
      ], {
        height: 220,
        xMode: 'time',
        fixedL: [0, 100],
        logR: true,
        fmtL: (v) => fx(v, 0),
        hlinesL: [{ y: 25, color: 'rgba(239,68,68,.5)' }, { y: 75, color: 'rgba(34,197,94,.5)' }],
        readout: el.querySelector<HTMLElement>('[data-fg-ro]'),
        view: [now - 365 * DAY, now + 7 * DAY],
      });
    })
    .catch(() => {
      el.querySelector<HTMLElement>('[data-fg-st]')!.textContent = 'niedostępne';
      el.querySelector<HTMLElement>('[data-fg-s]')!.innerHTML = '<p class="sm">Nie udało się pobrać historii indeksu.</p>';
    });
}
