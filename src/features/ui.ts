/** Wspólne drobiazgi widoków: formatowanie, czas, etykiety statusu, montowanie modułów. */
import { subscribe } from '../core/store';

export const DAY = 86_400_000;

export const esc = (t: unknown): string =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const fx = (n: number | null | undefined, d = 2): string =>
  n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });

export const sgn = (n: number | null | undefined, d = 1, suf = ''): string =>
  n == null || !Number.isFinite(n) ? '—' : (n >= 0 ? '+' : '−') + fx(Math.abs(n), d) + suf;

export const usd = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '—' : Math.round(n).toLocaleString('pl-PL') + ' USD';

/** Kwota w mld USD w zapisie polskim (bln = 10^12, mld = 10^9). */
export const bnUsd = (mld: number | null | undefined, d = 2): string =>
  mld == null || !Number.isFinite(mld) ? '—' : Math.abs(mld) >= 1000 ? fx(mld / 1000, d) + ' bln USD' : fx(mld, 0) + ' mld USD';

export const dateStr = (t: number, withTime = false): string =>
  new Date(t).toLocaleString('pl-PL', withTime ? { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' });

export const dateUtc = (t: number): string =>
  new Date(t).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

export function countdown(t: number, now = Date.now()): string {
  const d = t - now;
  const a = Math.abs(d);
  const days = Math.floor(a / DAY), h = Math.floor((a % DAY) / 3600_000), m = Math.floor((a % 3600_000) / 60_000);
  const txt = days > 0 ? `${days} ${days === 1 ? 'dzień' : 'dni'}${days < 7 && h ? ` ${h} godz.` : ''}` : h > 0 ? `${h} godz. ${m} min` : `${m} min`;
  if (a < 60_000) return 'teraz';
  return d > 0 ? `za ${txt}` : `${txt} temu`;
}

export const daysBetween = (a: number, b: number): number => Math.round((b - a) / DAY);

/** Etykieta świeżości wg spec.: aktualne / z cache / brak danych. */
export function freshChip(fetchedAt: number | undefined, ok: boolean | undefined, lastObs?: number, maxLagDays = 10): string {
  if (!fetchedAt) return `<span class="chip">brak danych</span>`;
  if (!ok) return `<span class="chip wa">z cache · ${dateStr(fetchedAt)}</span>`;
  if (lastObs && Date.now() - lastObs > maxLagDays * DAY) return `<span class="chip wa">opóźnione</span>`;
  return `<span class="chip ok">aktualne</span>`;
}

export const bar = (frac: number, color = 'var(--p)'): string =>
  `<div style="height:8px;border-radius:5px;background:var(--d);margin:8px 0"><div style="width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%;height:100%;border-radius:5px;background:${color}"></div></div>`;

export const navAttr = (t: Record<string, unknown>): string => `data-nav='${esc(JSON.stringify(t))}'`;

/**
 * Montuje moduł w elemencie i odświeża go przy każdej zmianie danych (oraz co `tickMs`, np. odliczanie),
 * dopóki element jest w dokumencie.
 */
/**
 * Jedno zdanie zamiast ściany „—”, gdy FRED jeszcze nic nie dał (np. świeża instalacja bez cache albo FRED nie odpowiada).
 * Dane pokazują się same, gdy przyjdą.
 */
export const fredWait = (what: string): string =>
  `<p class="sm" style="margin:8px 0">Czekam na dane FRED (${what}). Pokażą się same, gdy przyjdą. Stan źródeł: Więcej → Ustawienia → Dane.</p>`;

export function live(el: HTMLElement, draw: () => void, tickMs = 0): void {
  draw();
  el.addEventListener('cm-redraw', draw);
  const unsub = subscribe(() => {
    if (!el.isConnected) return unsub();
    draw();
  });
  if (tickMs) {
    const id = window.setInterval(() => {
      if (!el.isConnected) { clearInterval(id); unsub(); return; }
      draw();
    }, tickMs);
  }
}

/**
 * Mini-wykres (sparkline) ostatnich `days` dni serii, do kafelków z liczbą.
 * Spokojna, cienka linia bez osi; kropka na końcu pokazuje dzisiejszy odczyt.
 */
export function spark(pts: Array<[number, number]> | undefined, days = 365, color = '#38bdf8', w = 64, h = 20): string {
  if (!pts || pts.length < 3) return '';
  const from = pts[pts.length - 1][0] - days * DAY;
  let s = pts.filter(([t]) => t >= from);
  if (s.length < 3) return '';
  if (s.length > 120) { const k = Math.ceil(s.length / 120); s = s.filter((_, i) => i % k === 0 || i === s.length - 1); }
  let lo = Infinity, hi = -Infinity;
  for (const [, v] of s) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo || 1;
  const t0 = s[0][0], t1 = s[s.length - 1][0] || t0 + 1;
  const X = (t: number) => (1 + ((t - t0) / (t1 - t0 || 1)) * (w - 4)).toFixed(1);
  const Y = (v: number) => (h - 2 - ((v - lo) / span) * (h - 4)).toFixed(1);
  const d = s.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t)},${Y(v)}`).join('');
  const [lt, lv] = s[s.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px;stroke:none;display:inline-block;vertical-align:middle;margin-right:6px" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-opacity=".55" stroke-width="1.2"/><circle cx="${X(lt)}" cy="${Y(lv)}" r="2" fill="${color}"/></svg>`;
}
