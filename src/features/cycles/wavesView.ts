import { BENNER, GROUPS, WAVES, average, convergences, countIn, inGroup, phase, waveValue, yearNow, type Group, type Wave } from '../../math/cycleWaves';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { clockTrail, PHASES } from '../../math/businessCycle';
import { getData } from '../../core/store';
import { esc, navAttr } from '../ui';

/** Modele obok żywych danych: faza zegara koniunktury teraz (sugestia #258.1). */
function regimeLink(): string {
  const M = getData().macro ?? {};
  const ur = M.UNRATE?.pts ?? [], cpi = M.CPIAUCSL?.pts ?? [];
  const n = ur.length && cpi.length ? clockTrail(ur, M.ICSA?.pts ?? [], cpi, 1, Date.now(), M.INDPRO?.pts ?? []).at(-1) : null;
  return n ? `<button ${navAttr({ page: 'analiza', feat: 'business' })} class="row" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;min-height:48px;padding:0"><span>Reżim gospodarki teraz (dane, nie model)<br><span class="sm">${esc(PHASES[n.phase].text)}</span></span><b>${PHASES[n.phase].name} ›</b></button>` : '';
}

/**
 * Fale cykli pogrupowane wg rodzaju (Saz, 18.12.2026): każdą grupę oglądamy osobno, a średnia
 * liczy się tylko z cykli jednej grupy. Mieszanie cyklu zapasów z cyklem hegemonii w jedną
 * średnią nie ma sensu, bo opisują inne rzeczy w innej skali czasu.
 */
const GROUP_KEY = 'cm_waves_group';
const OFF_KEY = 'cm_waves_off';
let group: Group = ((): Group => { const g = localStorage.getItem(GROUP_KEY) as Group | null; return GROUPS.some(([k]) => k === g) ? g! : 'koniunkturalne'; })();
let off: string[] = (() => { try { return JSON.parse(localStorage.getItem(OFF_KEY) || '[]') as string[]; } catch { return []; } })();

const pct = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100)) + '%';
const yr = (t: number) => String(Math.round(t));
const STARS = ['', 'słabe dowody', 'umiarkowane dowody', 'mocne dowody (dane)'];

/** Zakres osi dla grupy: krótkie cykle oglądamy z bliska, długie w stuleciach. */
const VIEW: Record<Group, [number, number]> = { btc: [2011, 2036], polityczne: [2010, 2036], koniunkturalne: [1990, 2040], dlugie: [1780, 2100], benner: [1985, 2045] };

function active(): Wave[] {
  return inGroup(group).filter((w) => !off.includes(w.id));
}

function lines(): LineSeries[] {
  const ws = active();
  const [a, b] = VIEW[group];
  const step = b - a > 100 ? 0.5 : 0.1;
  const out: LineSeries[] = ws.map((w) => {
    const pts: Array<[number, number]> = [];
    for (let t = a - 20; t <= b + 20; t += step) pts.push([t, waveValue(w.turns, t)]);
    return { name: w.name, color: w.color, axis: 'R', pts, width: ws.length > 1 ? 1.4 : 2.2, fmt: pct };
  });
  if (ws.length > 1) {
    const avg: Array<[number, number]> = [];
    for (let t = a - 20; t <= b + 20; t += step) avg.push([t, average(ws, t)]);
    out.push({ name: 'Średnia grupy', color: '#f8fafc', axis: 'R', pts: avg, width: 3, fmt: pct });
  }
  return out;
}

function vlines(now: number): Array<{ x: number; label: string; color?: string }> {
  const v: Array<{ x: number; label: string; color?: string }> = [{ x: now, label: 'dziś', color: '#facc15' }];
  if (group === 'benner') for (const y of BENNER.A) v.push({ x: y, label: 'A ' + y, color: 'rgba(239,68,68,.55)' });
  return v;
}

function cycleRow(w: Wave, now: number): string {
  const ph = phase(w, now);
  const dir = ph.dir > 0 ? '<span class="chip ok">rośnie</span>' : '<span class="chip er">spada</span>';
  const nxt = ph.next ? `${ph.next[1] > 0 ? 'szczyt' : 'dołek'} ok. ${yr(ph.next[0])}` : 'brak dalszych punktów';
  const isOff = off.includes(w.id);
  return `<details class="rw" style="border-top:1px solid var(--d)"><summary style="min-height:52px"><span style="display:flex;gap:8px;align-items:center"><i style="width:14px;height:4px;border-radius:2px;background:${w.color};display:inline-block"></i><span><b>${esc(w.name)}</b><br><span class="sm">${esc(w.period)} · ${nxt}</span></span></span>${dir}</summary>
    <p class="sm"><b>Co to jest.</b> ${esc(w.what)}</p><p class="sm"><b>Jak używać.</b> ${esc(w.use)}</p>
    <div class="row sm"><span>${STARS[w.evidence]}</span>${inGroup(w.group).length > 1 ? `<button class="chip" data-wv="${w.id}">${isOff ? 'Pokaż na wykresie' : 'Ukryj z wykresu'}</button>` : ''}</div></details>`;
}

export function mountWaves(el: HTMLElement): void {
  const now = yearNow();
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Fale cykli: hossy i bessy</h2><span class="chip wa">model</span></div>
  <div class="pills" data-wv-g style="padding:4px 12px 0;flex-wrap:wrap"></div><p class="sm" data-wv-gd style="padding:0 12px"></p>
  <div data-wv-ch style="padding:0 4px"></div><div class="sm" data-wv-ro style="padding:4px 12px"></div>
  <div style="padding:0 12px"><div data-wv-cv></div><div data-wv-list></div>
  <p class="sm">Szczyt fali = hossa (+100%), dołek = bessa (−100%). Daty punktów zwrotnych pochodzą z literatury i danych, a przyszłe to projekcja rytmu. Cykle są nieregularne i część jest kwestionowana, dlatego każdy ma opis siły dowodów. Dwa palce: powiększenie, podwójne dotknięcie: cały zakres.</p></div></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-wv-ch]')!, lines(), {
    height: 260, xMode: 'number', xLabel: (x) => String(Math.round(x)), fixedR: [-1.15, 1.15], fmtR: pct,
    hlinesR: [{ y: 0 }], vlines: vlines(now), view: VIEW[group], readoutAt: now, readout: el.querySelector<HTMLElement>('[data-wv-ro]'),
  });
  const draw = (redrawChart: boolean) => {
    el.querySelector<HTMLElement>('[data-wv-g]')!.innerHTML = GROUPS.map(([k, l]) => `<button data-wvg="${k}" class="${k === group ? 'on' : ''}">${esc(l)}</button>`).join('');
    el.querySelector<HTMLElement>('[data-wv-gd]')!.textContent = GROUPS.find(([k]) => k === group)![2];
    if (redrawChart) { chart.setSeries(lines(), false); chart.setVlines(vlines(now)); chart.setView(VIEW[group][0], VIEW[group][1]); }
    const ws = active();
    const cv = el.querySelector<HTMLElement>('[data-wv-cv]')!;
    if (ws.length > 1) {
      const c = convergences(ws, now, now + 40);
      const row = (e: [number, number], sg: 1 | -1) => `<div class="row sm" style="min-height:32px"><b>${yr(e[0])}</b><span>${pct(e[1])} · ${countIn(ws, e[0], sg)} z ${ws.length}</span></div>`;
      cv.innerHTML = `<div class="row" style="margin-top:8px"><span>Średnia grupy teraz</span><b>${pct(average(ws, now))} · rośnie ${countIn(ws, now, 1)}, spada ${countIn(ws, now, -1)} z ${ws.length}</b></div>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px"><div><div class="eb" style="color:var(--er)">Zbieżne dołki</div>${c.lows.map((e) => row(e, -1)).join('') || '<span class="sm">—</span>'}</div><div><div class="eb" style="color:var(--ok)">Zbieżne szczyty</div>${c.highs.map((e) => row(e, 1)).join('') || '<span class="sm">—</span>'}</div></div>`;
    } else if (group === 'benner') {
      const nextA = BENNER.A.find((y) => y > now), nextB = BENNER.B.find((y) => y > now - 1), nextC = BENNER.C.find((y) => y > now);
      cv.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:8px"><div><div class="eb" style="color:var(--er)">A panika</div><b>${nextA ?? '—'}</b></div><div><div class="eb" style="color:var(--ok)">B dobre czasy</div><b>${nextB ?? '—'}</b></div><div><div class="eb">C ciężkie czasy</div><b>${nextC ?? '—'}</b></div></div>`;
    } else cv.innerHTML = '';
    el.querySelector<HTMLElement>('[data-wv-list]')!.innerHTML = (group === 'koniunkturalne' ? regimeLink() : '') + inGroup(group).map((w) => cycleRow(w, now)).join('');
    el.querySelectorAll<HTMLElement>('[data-wvg]').forEach((b) => (b.onclick = () => { group = b.dataset.wvg as Group; localStorage.setItem(GROUP_KEY, group); draw(true); }));
    el.querySelectorAll<HTMLElement>('[data-wv]').forEach((b) => (b.onclick = (e) => {
      e.preventDefault();
      const id = b.dataset.wv!;
      off = off.includes(id) ? off.filter((x) => x !== id) : [...off, id];
      localStorage.setItem(OFF_KEY, JSON.stringify(off));
      draw(true);
    }));
  };
  draw(false);
}

/** Krótki opis fazy cyklu (do katalogu „Mapa cykli” w powłoce). */
export function phaseText(id: string, now = yearNow()): string {
  const w = WAVES.find((x) => x.id === id);
  if (!w) return '';
  const ph = phase(w, now);
  return `Model: ${ph.dir > 0 ? 'faza wzrostu' : 'faza spadku'}${ph.next ? `, ${ph.next[1] > 0 ? 'szczyt' : 'dołek'} ok. ${Math.round(ph.next[0])}` : ''}. Daty i opis: Fale cykli → ${GROUPS.find(([g]) => g === w.group)![1]}.`;
}
