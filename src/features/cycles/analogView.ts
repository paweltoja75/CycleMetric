import { getData } from '../../core/store';
import { globalSeries, loadGlobalRows } from '../../core/globalHistory';
import { activeRisk } from '../../core/riskSelect';
import { findAnalogs, macroContext, type AnalogResult, type MacroContext } from '../../math/analog';
import { valueAt } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, dateStr, esc, fx, live, sgn, usd } from '../ui';
import { calcPostCrashRetest } from '../../math/postCrashRetest';

/**
 * „Dziś przypomina…” (Cykle → Gdzie jesteśmy). Ostatnie pół roku BTC nałożone na najbliższe okresy
 * z historii: przesuwając palcem po wykresie widać obie daty i obie ceny naraz, a za linią „dziś”
 * to, co działo się po tamtej dacie.
 */

const COLORS = ['#60a5fa', '#a78bfa', '#34d399'];
let memo: { key: string; res: AnalogResult | null } | null = null;
let pick = 0;

/** Analogie liczone raz na nową świecę dzienną. */
export function analogsNow(): AnalogResult | null {
  const D = getData();
  const key = `${D.closes.length}|${D.closes.at(-1)?.[1]}|${D.daily.length}`;
  if (memo?.key === key) return memo.res;
  const risk = D.daily.length ? activeRisk(D.daily, D.weekly, D.price)?.series ?? [] : [];
  const res = D.closes.length > 1500 ? findAnalogs(D.closes, risk, { from: Date.UTC(2011, 6, 1) }) : null;
  memo = { key, res };
  return res;
}

const monthYear = (t: number): string => new Date(t).toLocaleDateString('pl-PL', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Jedno zdanie do Memo dnia. */
export function analogLine(): string | null {
  const r = analogsNow();
  const a = r?.list[0];
  if (!r || !a) return null;
  const nxt = a.after.d90;
  return `Dziś przypomina ${monthYear(a.t)} (podobieństwo ${a.sim}%)${nxt == null ? '' : `; wtedy po 90 dniach BTC ${sgn(nxt, 0, '%')}`}. To jedna z dróg, nie prognoza.`;
}

const dayLbl = (x: number): string => (Math.round(x) === 0 ? 'dziś' : `${x > 0 ? '+' : '−'}${Math.abs(Math.round(x))} d`);

export function mountAnalog(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Dziś przypomina…</h2><span class="chip" data-an-st>…</span></div>
    <p class="sm" style="padding:0 12px;margin:4px 0">Ostatnie pół roku BTC nałożone na najbardziej podobne okresy z historii. Przesuń palcem po wykresie: zobaczysz dzień dziś i ten sam dzień wtedy, z datami i cenami. Za linią „dziś” jest to, co działo się dalej po tamtej dacie.</p>
    <div data-an-pk style="display:flex;gap:6px;flex-wrap:wrap;padding:4px 12px"></div>
    <div data-an-ch style="padding:0 4px"></div><div class="sm" data-an-ro style="padding:4px 12px;min-height:34px"></div>
    <div data-an-b style="padding:0 12px"></div></div>`;
  const ro = el.querySelector<HTMLElement>('[data-an-ro]');
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-an-ch]')!, [], {
    height: 240, xMode: 'number', xLabel: dayLbl, fmtR: (v) => sgn(v, 0, '%'), readout: ro, readoutAt: 0, view: [-180, 365],
  });
  let lastKey = '';
  const draw = (): void => {
    const D = getData();
    const r = analogsNow();
    const st = el.querySelector<HTMLElement>('[data-an-st]')!;
    const body = el.querySelector<HTMLElement>('[data-an-b]')!;
    const pk = el.querySelector<HTMLElement>('[data-an-pk]')!;
    if (!r || !r.list.length) { st.textContent = 'czekam'; body.innerHTML = '<p class="sm">Czekam na pełną historię dziennych zamknięć BTC…</p>'; return; }
    pick = Math.min(pick, r.list.length - 1);
    const a = r.list[pick];
    st.textContent = `${a.sim}% podobne`;
    pk.innerHTML = r.list.map((x, i) => `<button class="chip${i === pick ? ' on' : ''}" data-an-i="${i}" style="min-height:36px;border:1px solid ${i === pick ? COLORS[i] : 'var(--b)'}"><i style="display:inline-block;width:10px;height:3px;background:${COLORS[i]};vertical-align:middle;margin-right:4px"></i>${dateStr(x.t)} · ${x.sim}%</button>`).join('');
    pk.querySelectorAll<HTMLElement>('[data-an-i]').forEach((b) => b.addEventListener('click', () => { pick = Number(b.dataset.anI); lastKey = ''; draw(); }));
    const key = `${r.now}|${pick}|${r.list.length}`;
    if (key !== lastKey) {
      lastKey = key;
      const closes = D.closes;
      chart.setSeries([
        { name: `Wtedy (${dateStr(a.t)})`, color: COLORS[pick], pts: a.path, axis: 'R', width: 1.6 },
        { name: 'Teraz', color: '#f59e0b', pts: r.path, axis: 'R', width: 2.6 },
      ], false);
      chart.setOptions({
        vlines: [{ x: 0, label: 'dziś', color: '#f59e0b' }],
        hlinesR: [{ y: 0, color: 'rgba(148,163,184,.35)' }],
        xReadout: (x) => {
          const d = Math.round(x);
          const tn = r.now + d * DAY, tt = a.t + d * DAY;
          const pn = d <= 0 ? valueAt(closes, tn) : null, pt = valueAt(closes, tt);
          return `<b>${dayLbl(d)}</b> · teraz ${d <= 0 ? `${dateStr(tn)} ${pn ? usd(pn) : ''}` : 'jeszcze nie było'} · wtedy ${dateStr(tt)} ${pt ? usd(pt) : ''}`;
        },
      });
    }
    const aft = (v: number | null) => (v == null ? '—' : `<b class="${v >= 0 ? 'ok' : 'er'}">${sgn(v, 0, '%')}</b>`);
    const rate = D.macro?.DFEDTARU?.pts ?? [], walcl = D.macro?.WALCL?.pts ?? [];
    const dom = globalSeries('BTC.D').map((k) => [k[0], k[4]] as [number, number]);
    const [mNow, mThen] = [Date.now(), a.t].map((t) => macroContext(t, rate, walcl, dom));
    const fed = (m: MacroContext): string => (m.cuts == null ? '—' : `${m.cuts} / ${m.hikes}`);
    const row = (l: string, now: string, then: string) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px">${l}</td><td style="text-align:right;padding:5px 2px"><b>${now}</b></td><td style="text-align:right;padding:5px 2px">${then}</td></tr>`;
    const ups = r.list.filter((x) => x.after.d90 != null && x.after.d90 > 0).length;
    const known = r.list.filter((x) => x.after.d90 != null).length;
    body.innerHTML = `<p style="margin:6px 0">Po ${dateStr(a.t)} BTC: 30 d ${aft(a.after.d30)} · 90 d ${aft(a.after.d90)} · 180 d ${aft(a.after.d180)} · rok ${aft(a.after.d365)}</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left;padding:3px 2px">Porównanie</th><th style="text-align:right;padding:3px 2px">teraz</th><th style="text-align:right;padding:3px 2px">wtedy</th></tr>
      ${row(`Zmiana ceny w ${r.win} dni`, sgn(r.chgNow, 0, '%'), sgn(a.chgThen, 0, '%'))}
      ${row('Obsunięcie od szczytu', sgn(r.ddNow, 0, '%'), sgn(a.ddThen, 0, '%'))}
      ${row('Ryzyko ceny', r.riskNow == null ? '—' : fx(r.riskNow, 2), a.riskThen == null ? '—' : fx(a.riskThen, 2))}
      ${row('Dni od halvingu', r.halvNow == null ? '—' : String(r.halvNow), a.halvThen == null ? '—' : String(a.halvThen))}
      ${row('Stopy Fed w rok: obniżki / podwyżki', fed(mNow), fed(mThen))}
      ${row('Bilans Fed w rok', mNow.balance == null ? '—' : sgn(mNow.balance, 0, '%'), mThen.balance == null ? '—' : sgn(mThen.balance, 0, '%'))}
      ${row('Dominacja BTC', mNow.dom == null ? '—' : `${fx(mNow.dom, 0)}%`, mThen.dom == null ? '—' : `${fx(mThen.dom, 0)}%`)}
      ${row('Zgodność kształtu ceny', '', `${fx(a.corr * 100, 0)}%`)}</table>
      <p class="sm" style="margin:8px 0">Wszystkie ${r.list.length} analogie: po 90 dniach BTC wyżej w ${ups} z ${known}. ${r.list.map((x) => `${esc(monthYear(x.t))}: rok później ${x.after.d365 == null ? '—' : sgn(x.after.d365, 0, '%')}`).join(' · ')}.</p>
      ${(() => {
        const pc = calcPostCrashRetest(D.closes);
        return pc.total > 0 ? `<p class="sm" style="margin:6px 0"><b>Zachowanie po kapitulacji (>25% w 3 dni):</b> w historii ${pc.total} zakończonych epizodów, pogłębienie dołka w 90 dni wystąpiło w ${pc.pct}% przypadków.</p>` : '';
      })()}
      <details><summary class="sm">Jak to liczymy</summary><p class="sm">Porównujemy kształt ceny z ostatnich ${r.win} dni (skala logarytmiczna, 40% wagi), skalę ruchu, obsunięcie od szczytu, ryzyko ceny i dni od halvingu (po 15%). Stopy, bilans Fed i dominacja BTC to tylko tło: nie wpływają na wybór okresu. Dane Fed mamy od 2015 r. Każda data z historii jest oceniana tylko danymi do tego dnia. Ostatni rok jest pominięty, a analogie dzieli co najmniej 8 miesięcy, żeby nie pokazać trzy razy tego samego okresu. Linia „wtedy” za dniem 0 to jedna z dróg, którą rynek już kiedyś poszedł, nie prognoza. Trzy analogie to mało dowodu.</p></details>`;
  };
  live(el, draw);
  if (!globalSeries('BTC.D').length) void loadGlobalRows().then(() => { if (el.isConnected) draw(); }).catch(() => undefined);
}
