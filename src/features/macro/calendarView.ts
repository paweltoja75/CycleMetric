import { KIND_META, type EventKind } from '../../data/macroSchedule';
import { getData } from '../../core/store';
import { allEvents, fmtReading, forecastOf, forecasts, reading, readingNum, FC_KEY, type MacroEvent } from './events';
import { pushLabel, releasePush } from '../../math/policyStance';
import { CRYPTO_REGS, regDays } from '../../data/cryptoRegs';
import { aroundDates, usTaxDates } from '../../math/signals0201';
import { countdown, dateStr, esc, live, sgn } from '../ui';

const FILTERS: Array<[string, EventKind[] | null]> = [
  ['Wszystkie', null],
  ['Fed', ['fomc']],
  ['Inflacja', ['cpi', 'ccpi', 'ppi', 'pce']],
  ['Praca', ['nfp', 'unrate', 'wages', 'jolts', 'claims', 'eci']],
  ['Gospodarka', ['gdp', 'retail']],
];
const REGS = FILTERS.length; // ostatnia pigułka: Harmonogram regulacji krypto (sugestie #263.2, #263.4)
let filter = 0;
let showPast = false;

function row(e: MacroEvent, now: number): string {
  const r = reading(e, getData().macro, now);
  const fc = forecasts()[e.id] ?? '';
  const auto = fc ? null : forecastOf(e, getData().macro);
  const n = readingNum(e, getData().macro, now);
  const push = n.actual == null ? null : releasePush(e.kind, n.actual, n.prev, forecastOf(e, getData().macro)?.value ?? null);
  const lab = push == null ? null : pushLabel(push);
  const past = e.t <= now;
  const status = past ? (r.actual ? '<span class="chip ok">Opublikowany</span>' : '<span class="chip wa">Czeka na dane</span>') : '<span class="chip">Oczekiwany</span>';
  const refTxt = e.ref ? ` · za ${e.ref.replace('-Q', ' Q').replace(/^(\d{4})-(\d{2})-(\d{2})$/, 'tydzień do $3.$2').replace(/^(\d{4})-(\d{2})$/, '$2.$1')}` : '';
  return `<div class="ev" data-ev="${e.id}"><div class="row"><b>${esc(e.title)} <span class="sm">USA</span></b>${status}</div>
  <div class="sm">${dateStr(e.t, true)} (Twój czas)${refTxt} · <b>${countdown(e.t, now)}</b></div>
  <div class="evg"><span>Poprzedni<b>${esc(r.prev)}</b></span><span>Prognoza<input class="fc" data-fc="${e.id}" value="${esc(fc)}" placeholder="${auto ? esc(fmtReading(e.kind, auto.value)) : 'wpisz'}" aria-label="Twoja prognoza" style="width:100%;background:transparent;border:0;border-bottom:1px dashed var(--t3);color:var(--t2);font-style:italic;font:inherit;font-weight:600;padding:2px 0"></span><span>Odczyt<b>${r.actual ?? '—'}</b></span></div>
  ${r.extra ? `<div class="sm">${esc(r.extra)}</div>` : ''}${lab ? `<div class="sm">Dla polityki Fed: <b class="${lab.cls}">${lab.text}</b></div>` : ''}</div>`;
}

/** Zaliczki podatkowe w USA (sugestia #335.5) i jak BTC zachowywał się wokół tych samych terminów wcześniej. */
function taxHtml(now: number): string {
  const c = getData().closes, next = usTaxDates(now, 4);
  const stat = (t: number): string => {
    const m = new Date(t).getUTCMonth(), y = new Date(t).getUTCFullYear(), past = c.length ? usTaxDates(c[0][0], (y - new Date(c[0][0]).getUTCFullYear() + 1) * 4).filter((d) => d < now && new Date(d).getUTCMonth() === m) : [], a = aroundDates(c, past);
    return a.n >= 5 ? `BTC zwykle: 14 dni przed ${sgn(a.before, 0, '%')}, 14 dni po ${sgn(a.after, 0, '%')} (mediana z ${a.n} lat)` : '';
  };
  return `<details class="rw"><summary><span>Zaliczki podatkowe w USA</span><span class="sm">${dateStr(next[0])} · ${countdown(next[0], now)}</span></summary>
    ${next.map((t) => `<div class="row sm" style="min-height:34px"><span>${dateStr(t)}</span><span style="text-align:right">${stat(t)}</span></div>`).join('')}
    <p class="sm">Cztery razy w roku firmy i osoby w USA płacą zaliczki (15 IV także roczne rozliczenie). Pieniądze trafiają na konto rządu w Fed, więc płynność na chwilę spada, a część osób sprzedaje BTC na podatek. Kilkanaście lat to mała próba, wynik traktuj jako ciekawostkę.</p></details>`;
}

function regsHtml(now: number): string {
  const r = CRYPTO_REGS.map((x) => ({ x, d: regDays(x, now) })), next = r.find((e) => e.d >= 0);
  return `<div class="card"><div class="row"><h2>Harmonogram regulacji krypto</h2><span class="chip">${next ? `za ${next.d} dni` : 'wszystkie w mocy'}</span></div>
  ${r.map(({ x, d }) => `<div class="ev"><div class="row"><b>${esc(x.title)} <span class="sm">${esc(x.region)}</span></b><span class="chip ${d < 0 ? 'ok' : d <= 30 ? 'wa' : ''}" style="white-space:nowrap">${d < 0 ? 'obowiązuje' : d === 0 ? 'dziś' : `za ${d} dni`}</span></div>
  <div class="sm">${dateStr(Date.parse(x.date + 'T12:00:00Z'))}</div><p class="sm">${esc(x.what)} <b>Dla Ciebie:</b> ${esc(x.you)}</p></div>`).join('')}
  <p class="sm">Daty z ustaw i komunikatów urzędów (stan 22.12.2026), mogą zostać przesunięte. To opis, nie porada prawna. Termin bliższy niż 30 dni pojawia się też w Memo dnia.</p></div>`;
}

export function mountCalendar(el: HTMLElement): void {
  live(
    el,
    () => {
      if (el.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.fc) return; // nie przerywaj wpisywania
      const now = Date.now();
      const kinds = FILTERS[filter]?.[1] ?? null;
      const evs = allEvents().filter((e) => !kinds || kinds.includes(e.kind));
      const next = evs.filter((e) => e.t > now - 3600_000 && (e.kind !== 'claims' || e.t < now + 8.5 * 86_400_000)).slice(0, 12);
      const past = evs.filter((e) => e.t <= now && (e.kind !== 'claims' || e.t > now - 8.5 * 86_400_000)).slice(-12).reverse();
      const m = getData().macro;
      const fresh = m && Object.values(m).some((s) => s.ok);
      el.innerHTML = `<div class="pills">${[...FILTERS.map((f) => f[0]), 'Regulacje krypto'].map((f, i) => `<button data-calf="${i}" class="${i === filter ? 'on' : ''}">${f}</button>`).join('')}</div>
      ${filter === REGS ? regsHtml(now) : `<div class="card"><div class="row"><h2>Najbliższe publikacje</h2><span class="chip ${fresh ? 'ok' : 'wa'}">${fresh ? 'odczyty FRED' : 'odczyty z cache'}</span></div>
      ${next.map((e) => row(e, now)).join('') || '<p class="sm">Brak zaplanowanych publikacji w harmonogramie. Dodaj klucz FRED w Centrum danych, żeby dociągnąć kolejne terminy.</p>'}
      ${kinds ? '' : taxHtml(now)}
      <p class="sm">Godziny w Twojej strefie czasowej. Prognoza to konsensus rynku (dla pierwszego odczytu PKB model GDPNow), możesz wpisać własną. Odczyt to dane z FRED. Terminy: Fed, BLS, BEA, Census (stan 23.12.2026).</p></div>
      <div class="card"><button class="row" data-calp style="width:100%;background:none;border:0;color:inherit;padding:0;min-height:44px"><h2>Ostatnie odczyty</h2><span class="mut">${showPast ? '▴' : '▾'}</span></button>
      ${showPast ? past.map((e) => row(e, now)).join('') : ''}</div>
      <div class="card"><h2>Co to znaczy dla BTC</h2>${Object.values(KIND_META).map((k) => `<details class="rw"><summary><span>${k.title}</span><span class="sm">${k.source}</span></summary><p class="sm">${k.why}</p></details>`).join('')}</div>`}`;
      el.querySelectorAll<HTMLElement>('[data-calf]').forEach((b) => (b.onclick = () => { filter = +b.dataset.calf!; el.dispatchEvent(new Event('cm-redraw')); }));
      const p = el.querySelector<HTMLElement>('[data-calp]');
      if (p) p.onclick = () => { showPast = !showPast; el.dispatchEvent(new Event('cm-redraw')); };
      el.querySelectorAll<HTMLInputElement>('[data-fc]').forEach((i) => (i.onchange = () => {
        const f = forecasts();
        if (i.value.trim()) f[i.dataset.fc!] = i.value.trim(); else delete f[i.dataset.fc!];
        localStorage.setItem(FC_KEY, JSON.stringify(f));
      }));
    },
    30_000,
  );
}
