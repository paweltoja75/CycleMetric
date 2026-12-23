/**
 * Start → „Jastrząb czy gołąb”: licznik polityki Fed (pomysł i rysunek Saz, 23.12.2026).
 * Tarcza jak w indeksie strachu i chciwości: 0 jastrząb (zacieśnianie) – 100 gołąb (luzowanie).
 * Pod nią spływające dane (było, prognoza, jest, co to znaczy), następne terminy i historia licznika.
 * Liczenie: src/math/policyStance.ts, dane i terminy: src/features/macro/events.ts.
 */
import { loadForecasts } from '../../core/macroForecast';
import { getData } from '../../core/store';
import type { EventKind } from '../../data/macroSchedule';
import { pushLabel, releasePush, stanceAt, stanceZone, type Stance } from '../../math/policyStance';
import { allEvents, fmtReading, forecastOf, pubDates, reading, readingNum, rememberGdp, upcoming, type MacroEvent } from '../macro/events';
import { countdown, DAY, esc, fredWait, live, navAttr } from '../ui';

const at = (t: number): Stance | null => {
  const M = getData().macro;
  return M ? stanceAt((id) => M[id]?.pts, t, pubDates()) : null;
};

/** Zmiana licznika w punktach: co najmniej 4, żeby nie opisywać szumu. */
function direction(now: number, before: number | null): { text: string; cls: string } | null {
  if (before == null) return null;
  const d = now - before;
  if (Math.abs(d) < 4) return { text: 'Od miesiąca kierunek się nie zmienia.', cls: '' };
  return d < 0
    ? { text: `Polityka się zaostrza: ${-d} pkt w stronę jastrzębia od miesiąca.`, cls: 'er' }
    : { text: `Polityka się luzuje: ${d} pkt w stronę gołębia od miesiąca.`, cls: 'ok' };
}

/** Jedno zdanie do Memo dnia. */
export function policyLine(): string | null {
  const now = Date.now();
  const s = at(now);
  if (!s) return null;
  const dir = direction(s.score, at(now - 30 * DAY)?.score ?? null);
  return `${stanceZone(s.score).name} ${s.score}/100 (0 jastrząb, 100 gołąb). ${dir?.text ?? ''}`.trim();
}

const MEANING: Record<EventKind, [hawk: string, dove: string, flat: string]> = {
  fomc: ['Fed podniósł stopy: pieniądz jest droższy.', 'Fed obniżył stopy: pieniądz jest tańszy.', 'Fed zostawił stopy bez zmian.'],
  cpi: ['Inflacja wyżej: Fed ma mniej miejsca na obniżki stóp.', 'Inflacja niżej: Fed ma więcej miejsca na obniżki stóp.', 'Inflacja bez niespodzianki: nie zmienia planów Fed.'],
  pce: ['Inflacja wyżej: Fed ma mniej miejsca na obniżki stóp.', 'Inflacja niżej: Fed ma więcej miejsca na obniżki stóp.', 'Inflacja bez niespodzianki: nie zmienia planów Fed.'],
  ppi: ['Ceny producentów wyżej: inflacja może wrócić do sklepów.', 'Ceny producentów niżej: presja na inflację słabnie.', 'Ceny producentów bez niespodzianki.'],
  nfp: ['Rynek pracy mocniejszy: Fed nie musi pomagać gospodarce.', 'Rynek pracy słabszy: rosną szanse na obniżki stóp.', 'Rynek pracy bez niespodzianki.'],
  jolts: ['Więcej wolnych etatów: rynek pracy jest napięty.', 'Mniej wolnych etatów: rynek pracy się schładza.', 'Wolne etaty bez niespodzianki.'],
  gdp: ['Gospodarka mocniejsza: Fed może trzymać stopy wysoko.', 'Gospodarka słabsza: rosną szanse na obniżki stóp.', 'PKB bez niespodzianki.'],
};

const R = 104, CX = 160, CY = 126;
const pt = (score: number, r: number): string => {
  const a = Math.PI * (1 - score / 100);
  return `${(CX + r * Math.cos(a)).toFixed(1)} ${(CY - r * Math.sin(a)).toFixed(1)}`;
};

export function gaugeSvg(score: number): string {
  return `<svg viewBox="0 0 320 152" style="display:block;width:100%;max-width:380px;margin:4px auto 0" role="img" aria-label="${score}/100">
    <defs><linearGradient id="polGrad" x1="0" x2="1"><stop offset="0" stop-color="#ef4444"/><stop offset=".32" stop-color="#f59e0b"/><stop offset=".68" stop-color="#eab308"/><stop offset="1" stop-color="#22c55e"/></linearGradient></defs>
    <path d="M${pt(0, R)} A${R} ${R} 0 0 1 ${pt(100, R)}" fill="none" stroke="url(#polGrad)" stroke-width="10" stroke-linecap="round"/>
    <g transform="rotate(${(score * 1.8 - 90).toFixed(1)} ${CX} ${CY})"><path d="M${CX - 4} ${CY} L${CX} ${CY - R + 22} L${CX + 4} ${CY}Z" fill="var(--t2)"/></g>
    <circle cx="${CX}" cy="${CY}" r="7" fill="var(--t2)"/>
    <text x="28" y="${CY + 12}" font-size="38" text-anchor="middle">🦅</text>
    <text x="292" y="${CY + 12}" font-size="38" text-anchor="middle">🕊️</text>
  </svg>`;
}

const badge = (score: number, size: number): string => {
  const z = stanceZone(score);
  return `<span style="flex:none;display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:50%;background:${z.color};color:#0b0f16;font-weight:800;font-size:${Math.round(size * 0.4)}px">${score}</span>`;
};

const day = (t: number): string => new Date(t).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });
const time = (t: number): string => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });

function releaseRow(e: MacroEvent, now: number): string {
  const M = getData().macro;
  const n = readingNum(e, M, now), r = reading(e, M, now), f = forecastOf(e, M);
  const p = n.actual == null ? null : releasePush(e.kind, n.actual, n.prev, f?.value ?? null);
  const l = p == null ? null : pushLabel(p);
  const chip = l ? `<span class="chip ${l.cls}" style="white-space:nowrap">${l.text}</span>` : `<span class="chip wa" style="white-space:nowrap">${n.actual == null ? 'czeka na dane' : 'brak porównania'}</span>`;
  const why = p == null ? '' : `<div class="sm" style="margin-top:4px">${MEANING[e.kind][p >= 0.12 ? 0 : p <= -0.12 ? 1 : 2]}</div>`;
  return `<div class="ev"><div class="row"><span><b>${esc(e.title)}</b> <span class="sm">${day(e.t)}</span></span>${chip}</div>
    <div class="evg"><span>Było<b>${esc(r.prev)}</b></span><span>Prognoza<b>${f ? esc(fmtReading(e.kind, f.value)) : '—'}</b></span><span>Jest<b>${esc(r.actual ?? '—')}</b></span></div>${why}</div>`;
}

function nextRow(e: MacroEvent, now: number): string {
  const M = getData().macro;
  const f = forecastOf(e, M);
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d);gap:10px"><span style="flex:none;width:46px"><b>${day(e.t)}</b><br><span class="sm">${time(e.t)}</span></span>
    <span style="flex:1"><span>${esc(e.title)}</span><br><span class="sm"><span>Było</span> ${esc(reading(e, M, now).prev)}${f ? ` · <span>prognoza</span> ${esc(fmtReading(e.kind, f.value))}` : ''}</span></span><span class="sm" style="white-space:nowrap">${countdown(e.t, now)}</span></div>`;
}

function dataHtml(now: number): string {
  const past = allEvents().filter((e) => e.t <= now).slice(-3).reverse();
  const next = upcoming(4, now).filter((e) => e.t > now).slice(0, 4);
  return `<div class="eb" style="margin-top:10px">Ostatnie dane</div>${past.map((e) => releaseRow(e, now)).join('')}
    <div class="eb" style="margin:10px 0 6px">Następne dane</div>${next.map((e) => nextRow(e, now)).join('')}
    <button class="sbtn" ${navAttr({ page: 'analiza', feat: 'calendar' })} style="margin-top:10px;background:transparent">Cały kalendarz ›</button>`;
}

function histHtml(s: Stance, now: number): string {
  const rows: Array<[string, number]> = [['Tydzień temu', 7], ['Miesiąc temu', 30], ['Kwartał temu', 91], ['Pół roku temu', 182], ['Rok temu', 365]];
  const row = (name: string, v: number | null): string =>
    `<div class="row" style="min-height:56px;border-top:1px solid var(--d)"><span><span class="sm">${name}</span><br><b style="color:${v == null ? 'var(--t3)' : stanceZone(v).color}">${v == null ? 'brak danych' : stanceZone(v).name}</b></span>${v == null ? '' : badge(v, 38)}</div>`;
  return `<div style="margin-top:10px">${row('Aktualnie', s.score)}${rows.map(([n, d]) => row(n, at(now - d * DAY)?.score ?? null)).join('')}</div>
    <p class="sm">Każdy dzień liczy się tylko z danych, które były już opublikowane.</p>`;
}

function partsHtml(s: Stance): string {
  return `<div style="margin-top:10px">${s.parts.map((p) => {
    const l = p.push == null ? null : pushLabel(p.push);
    return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span><span>${p.name}</span> <span class="sm">${p.weight}%</span></span><b class="${l?.cls ?? ''}">${l ? (l.text === 'bez zmian' ? 'neutralnie' : l.text) : 'brak danych'}</b></div>`;
  }).join('')}</div>
    <p class="sm">Licznik patrzy na poziom i kierunek z 3 miesięcy. Etykieta przy pojedynczej publikacji porównuje ją z prognozą i poprzednim odczytem, więc może wskazywać w inną stronę niż cały licznik.</p>
    <p class="sm">Sprawdzone na danych od 2009 r.: przy wyniku poniżej 40 Fed w ciągu 6 miesięcy podniósł stopy w 39 z 67 miesięcy, a obniżył w 2. To opis, nie prognoza.</p>`;
}

type View = 'data' | 'hist' | 'parts';
const VIEWS: Array<[View, string]> = [['data', 'Dane'], ['hist', 'Historia'], ['parts', 'Z czego liczony']];
let view: View = 'data';

export function mountPolicy(el: HTMLElement): void {
  void loadForecasts().then((got) => got && el.dispatchEvent(new Event('cm-redraw')));
  live(el, () => {
    const now = Date.now();
    rememberGdp(getData().macro, now);
    const s = at(now);
    const head = '<div class="row"><h2>Jastrząb czy gołąb</h2><span class="chip">polityka Fed</span></div>';
    if (!s) { el.innerHTML = head + fredWait('stopy, inflacja, praca') + dataHtml(now); return; }
    const z = stanceZone(s.score);
    const dir = direction(s.score, at(now - 30 * DAY)?.score ?? null);
    el.innerHTML = `${head}
      <div class="row" style="margin-top:8px"><span><span class="sm">Aktualnie</span><br><b style="font-size:22px;color:${z.color}">${z.name}</b></span>${badge(s.score, 48)}</div>
      ${gaugeSvg(s.score)}
      <div class="row sm" style="margin-top:2px"><span>0 jastrząb: zacieśnianie</span><span>100 gołąb: luzowanie</span></div>
      ${dir ? `<p class="${dir.cls}" style="margin:8px 0 0">${dir.text}</p>` : ''}
      <div class="pills" style="padding:0;margin-top:10px">${VIEWS.map(([k, n]) => `<button data-pol="${k}" class="${k === view ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${view === 'data' ? dataHtml(now) : view === 'hist' ? histHtml(s, now) : partsHtml(s)}`;
    el.querySelectorAll<HTMLElement>('[data-pol]').forEach((b) => (b.onclick = () => { view = b.dataset.pol as View; el.dispatchEvent(new Event('cm-redraw')); }));
  }, 60_000);
}
