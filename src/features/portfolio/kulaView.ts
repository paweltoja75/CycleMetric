/**
 * Ekran „Kula Śnieżna”: wartość portfela, cel, „DCA dziś” z kwotą i oba arkusze edycji (aktywa i cel, ustawienia DCA).
 * To jedyne miejsce w aplikacji, gdzie widać prywatne kwoty. Wejścia pilnuje kulaGate.ts, a tryb prywatny kulaPriv.ts.
 */
import { snowCalc } from '../../math/snow';
import { dcaStreak } from '../../math/dcaPlan';
import { monthRange } from '../../math/monthly';
import { esc, fx, live, sgn, usd } from '../ui';
import { isOpen, vaultSheet } from './kulaGate';
import { isPriv, priv, privCls, privField, privPct } from './kulaPriv';
import { btcPrice, loadDca, loadGoal, loadHold, parseNum, portfolioUsd, pxAll, saveDca, saveGoal, saveHold, todaySuggestion } from './holdStore';
import { LEDGER_EVENT, loadLedger } from './ledgerStore';
import { getData } from '../../core/store';

const f0 = (n: number): string => Math.round(n).toLocaleString('pl-PL');
const dec = (n: number): string => String(n).replace('.', ',');

/** Odświeża kartę po zmianie aktywów, rejestru albo trybu prywatnego. */
function onChange(el: HTMLElement, draw: () => void): void {
  const f = (): void => {
    if (!el.isConnected) return window.removeEventListener(LEDGER_EVENT, f);
    draw();
  };
  window.addEventListener(LEDGER_EVENT, f);
}

export function mountSnow(el: HTMLElement): void {
  if (!isOpen('kula')) return;
  el.innerHTML = `<div class="card snowc"><div data-sn-main></div><div data-feat="snowchart"></div><div data-sn-goal></div>
    <button class="sbtn" data-sn-edit style="margin-top:10px">Edytuj aktywa i cel</button><p class="sm">Symulacja, nie prognoza. Wartość i postęp zmieniają się z cenami Twoich aktywów.</p></div>`;
  window.__CM_FEAT__?.(el);
  const main = el.querySelector<HTMLElement>('[data-sn-main]')!;
  const goalEl = el.querySelector<HTMLElement>('[data-sn-goal]')!;
  const draw = (): void => {
    const hold = loadHold(), px = pxAll(), goal = loadGoal();
    const k = snowCalc(hold, px, goal);
    const pc = Math.min(100, k.prog * 100);
    const cls = privCls(k.pnl >= 0 ? 'ok' : 'er');
    main.innerHTML = `<div class="row"><h2>Kula Śnieżna</h2>${k.pct == null ? '<span class="chip">dodaj cenę zakupu</span>' : `<span class="chip ${cls}">${priv(() => `${k.pnl >= 0 ? 'Zysk' : 'Strata'} ${sgn(k.pct, 1, '%')}`)}</span>`}</div>
      <div class="grid" style="grid-template-columns:1fr 1fr"><div class="m"><span class="l">Wartość portfela</span><b style="font-size:20px">${priv(() => f0(k.val))}</b><span class="sm">USD</span></div><div class="m"><span class="l">Wynik</span><b style="font-size:20px" class="${cls}">${k.pct == null ? '—' : priv(() => (k.pnl >= 0 ? '+' : '−') + f0(Math.abs(k.pnl)))}</b><span class="sm">USD${k.cost > 0 ? ' · koszt ' + priv(() => f0(k.cost)) : ''}</span></div></div>
      ${k.pct != null && (k.pnl > 0 || isPriv()) ? `<div class="row sm" style="margin-top:6px"><span>Po podatku Belki (19%) przy sprzedaży dziś</span><b style="color:var(--t)">${priv(() => `+${f0(k.pnl * 0.81)} USD · wartość netto ${f0(k.val - k.pnl * 0.19)}`)}</b></div>` : ''}
      ${hold.map((h) => {
        const p = px[h.t];
        const v = p ? h.a * p : null;
        const g = h.c && h.c > 0 && p ? (p / h.c - 1) * 100 : null;
        return `<div class="src sm"><span><b style="color:var(--t)">${esc(h.t)}</b> ${priv(() => h.a.toLocaleString('pl-PL', { maximumFractionDigits: 8 }))}</span><span class="s ${g == null ? '' : privCls(g >= 0 ? 'ok' : 'er')}">${v == null ? 'brak wyceny' : priv(() => `${f0(v)} USD${g == null ? '' : ' · ' + sgn(g, 1, '%')}`)}</span></div>`;
      }).join('') || '<p class="sm">Nie masz jeszcze wpisanych aktywów. Dodaj je przyciskiem niżej.</p>'}`;
    goalEl.innerHTML = `<div class="eb" style="margin-top:16px">Cel nominalny</div>
      <div class="row"><b class="big" style="font-size:22px">${priv(() => usd(goal.target))}</b><span class="sm">${priv(() => Math.round(pc) + '%')}</span></div>
      <div style="height:10px;border-radius:6px;background:var(--d);margin:8px 0"><div style="width:${privPct(pc)}%;height:100%;border-radius:6px;background:var(--p)"></div></div>
      <div class="row sm"><span>Brakuje</span><b style="color:var(--t)">${priv(() => usd(k.missing))}</b></div>
      <div class="row sm"><span>Przy ${priv(() => usd(goal.monthly))}/mies. i ${priv(() => goal.ret + '%')} rocznie</span><b style="color:var(--t)">${priv(() => (k.missing <= 0 ? 'cel osiągnięty' : k.when ? new Date(k.when).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' }) : 'powyżej 100 lat'))}</b></div>
      ${!isPriv() && k.when && k.missing > 0 ? `<div class="row sm"><span>Za</span><b style="color:var(--t)">${Math.floor(k.months / 12)} lat ${k.months % 12} mies.</b></div><div class="row sm"><span>Cel w dzisiejszych pieniądzach (inflacja ${goal.infl}%)</span><b style="color:var(--t)">≈ ${usd(k.realTarget)}</b></div>` : ''}`;
  };
  el.querySelector<HTMLElement>('[data-sn-edit]')!.onclick = () => openHoldEdit();
  live(el, draw, 15_000);
  onChange(el, draw);
}

/** „DCA dziś”: kwota według pasma ryzyka, wpis sugestii do rejestru i zakupy z ostatnich miesięcy. */
export function mountMyDca(el: HTMLElement): void {
  if (!isOpen('kula')) return;
  const draw = (): void => {
    const sg = todaySuggestion();
    const list = loadLedger().filter((e) => e.side === 'buy' && e.a === 'BTC');
    const st = dcaStreak(list.map((e) => e.d));
    const month = (off: number): string => {
      const r = monthRange(off);
      let n = 0, spent = 0, qty = 0;
      for (const e of list) {
        const t = Date.parse(e.d + 'T12:00:00Z');
        if (t > r.from && t <= r.to) { n++; spent += e.q * e.p; qty += e.q; }
      }
      return `<div class="row sm" style="min-height:44px;border-top:1px solid var(--d)"><span>Twoje zakupy BTC · ${esc(r.label)}<br>${n ? priv(() => `${fx(qty, 6)} BTC, śr. ${usd(spent / qty)}`) : 'z rejestru zakupów'}</span><b style="color:var(--t)">${n ? priv(() => `${n} × ${usd(spent)}`) : 'brak'}</b></div>`;
    };
    el.innerHTML = `<div class="card"><div class="row"><h2>DCA dziś</h2>${sg ? `<span class="chip ${sg.side === 'buy' ? 'ok' : sg.side === 'sell' ? 'er' : ''}">${esc(sg.side === 'hold' ? 'HOLD' : sg.label)}</span>` : ''}</div>
      ${!sg ? '<p class="sm">Czekam na cenę i ryzyko.</p>' : `<div class="big" style="font-size:22px;margin-top:6px">${sg.side === 'hold' ? 'Bez transakcji' : `${sg.side === 'buy' ? 'Kup' : 'Sprzedaj'} ${priv(() => usd(sg.usd))}`}</div>
      <div class="sm">${sg.side === 'hold' ? 'Ryzyko w strefie HOLD: według planu dziś nic nie robisz.' : `${priv(() => `${fx(sg.qty, 6)} BTC po ${usd(btcPrice())}`)}. To sugestia, nie zlecenie.`}</div>`}
      <div class="row sm" style="margin-top:6px"><span>Zakupy BTC w 90 dni</span><b style="color:var(--t)">${priv(() => `${st.recent}${st.sinceLast == null ? '' : ` · ostatni ${st.sinceLast} dni temu`}`)}</b></div>
      ${month(0)}${month(1)}
      ${sg && sg.side !== 'hold' ? '<button class="sbtn" data-md="pre" style="margin-top:8px">Wpisz sugestię</button>' : ''}
      <button class="sbtn" data-md="cfg" style="margin-top:8px;background:transparent">Ustawienia Dynamic DCA</button></div>`;
    const pre = el.querySelector<HTMLElement>('[data-md=pre]');
    if (pre) pre.onclick = () => {
      const s = todaySuggestion();
      if (!s || s.side === 'hold') return;
      openHoldEdit({ side: s.side, a: 'BTC', q: s.qty.toFixed(6), note: `Dynamic DCA ${s.label.toLowerCase()} (ryzyko ${fx(getData().risk, 2)})` });
    };
    el.querySelector<HTMLElement>('[data-md=cfg]')!.onclick = () => openDcaConfig();
  };
  live(el, draw);
  onChange(el, draw);
}

export type HoldPrefill = { side: 'buy' | 'sell'; a: string; q: string; note: string };
let prefill: HoldPrefill | null = null;
/** Podpowiedź dla okna dodawania zakupu; czytana raz. */
export const takePrefill = (): HoldPrefill | null => { const p = prefill; prefill = null; return p; };

/** Arkusz „Kula Śnieżna · aktywa”: ilości, średnie ceny, dodawanie zakupów i cel. */
export function openHoldEdit(pre?: HoldPrefill): void {
  prefill = pre ?? null;
  const hold = loadHold(), goal = loadGoal();
  const row = (id: string, label: string, v: number): string => `<label class="sm" for="${id}">${label}</label><input class="fld" id="${id}" inputmode="decimal" ${privField(dec(v))}>`;
  const b = vaultSheet('Kula Śnieżna · aktywa', `<p class="sm">Nowe zakupy dodawaj niżej: co, ile, po ile i kiedy. Trafiają do rejestru, a ilość i średnia cena poniżej liczą się same. Ręcznie możesz tu poprawić ilość i średnią cenę.</p>
    ${isPriv() ? '<p class="sm">Tryb prywatny: obecne wartości są ukryte. To, co wpiszesz, zastąpi starą wartość.</p>' : ''}
    <div class="row"><span class="sm">Razem</span><b class="big" data-hs-sum style="font-size:22px"></b></div><div class="eb" style="margin-top:12px">Masz teraz</div>
    ${hold.length ? '<div class="row sm" style="gap:8px;margin-top:6px;min-height:0"><span style="width:56px">Aktywo</span><span style="flex:1">Ilość (sztuk)</span><span style="flex:1">Średnia cena zakupu (USD)</span><span style="width:44px"></span></div>' : ''}
    ${hold.map((h, i) => `<div class="row" style="gap:8px;margin-top:8px"><b style="width:56px">${esc(h.t)}</b><input class="fld" style="margin:0" inputmode="decimal" data-h="${i}" ${privField(dec(h.a), 'Ilość')} aria-label="Ilość ${esc(h.t)}"><input class="fld" style="margin:0" inputmode="decimal" data-hc="${i}" ${privField(h.c ? dec(+h.c.toFixed(h.c < 10 ? 4 : 2)) : '', 'Śr. cena USD')} aria-label="Średnia cena zakupu ${esc(h.t)}"><button class="ib" data-del="${i}" aria-label="Usuń ${esc(h.t)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('')}
    <div data-feat="holdadd"></div>
    <div class="eb" style="margin-top:16px">Cel</div>${row('g-t', 'Cel nominalny (USD)', goal.target)}${row('g-m', 'Wpłata miesięczna (USD)', goal.monthly)}${row('g-r', 'Zakładany zwrot roczny (%)', goal.ret)}${row('g-i', 'Inflacja (%)', goal.infl)}`);
  if (!b) return;
  const sum = (): void => { b.querySelector<HTMLElement>('[data-hs-sum]')!.textContent = priv(() => usd(portfolioUsd().v)); };
  sum();
  // Puste pole w trybie prywatnym znaczy „bez zmian”, a nie zero.
  const typed = (i: HTMLInputElement): number | null => (i.value.trim() === '' && isPriv() ? null : parseNum(i.value));
  ([['g-t', 'target'], ['g-m', 'monthly'], ['g-r', 'ret'], ['g-i', 'infl']] as const).forEach(([id, key]) => {
    b.querySelector<HTMLInputElement>('#' + id)!.oninput = (e) => {
      const v = typed(e.target as HTMLInputElement);
      saveGoal({ ...loadGoal(), [key]: v ?? goal[key] });
    };
  });
  const edit = (attr: 'h' | 'hc', set: (i: number, v: number | null) => void): void =>
    b.querySelectorAll<HTMLInputElement>(`[data-${attr}]`).forEach((inp) => (inp.oninput = () => { set(Number(inp.dataset[attr]), typed(inp)); sum(); }));
  edit('h', (i, v) => { const l = loadHold(); if (l[i]) { l[i].a = v ?? hold[i].a; saveHold(l, true); } });
  edit('hc', (i, v) => { const l = loadHold(); if (l[i]) { l[i].c = v ?? hold[i].c; saveHold(l, true); } });
  b.querySelectorAll<HTMLElement>('[data-del]').forEach((d) => (d.onclick = () => {
    if (d.dataset.sure !== '1') { d.dataset.sure = '1'; d.textContent = 'Usuń?'; return; }
    saveHold(loadHold().filter((_, i) => i !== Number(d.dataset.del)));
    openHoldEdit();
  }));
}

/** Arkusz ustawień Dynamic DCA: kwota bazowa x, kwota y albo % posiadanych BTC. */
export function openDcaConfig(): void {
  const c = loadDca();
  const pc = c.sellPct > 0;
  const on = (v: boolean): string => (v && !isPriv() ? 'on' : '');
  const b = vaultSheet('Dynamic DCA · ustawienia', `<p class="sm">Pasma co ok. 0,09: po lewej kupno x do 5x, na środku HOLD (0,45–0,55), po prawej sprzedaż y do 5y. Parametry można dostroić.</p>
    <label class="sm" for="bu">Baza zakupu x (USD)</label><input class="fld" id="bu" inputmode="decimal" ${privField(dec(c.base))}><div class="pills">${[50, 100, 250, 500, 1000].map((v) => `<button data-bq="${v}">${v}</button>`).join('')}</div>
    <label class="sm" for="sb">Baza sprzedaży y (USD)</label><input class="fld" id="sb" inputmode="decimal" ${privField(dec(c.sellBase))}><div class="pills">${[100, 200, 500, 1000].map((v) => `<button data-sq="${v}">${v}</button>`).join('')}</div>
    <label class="sm">albo procent posiadanych BTC${pc ? ` (teraz ${priv(() => c.sellPct + '%')})` : ''}</label><div class="pills" style="flex-wrap:wrap">${[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => `<button data-sp="${v}" class="${on(c.sellPct === v)}">${v ? v + '%' : 'kwota w USD'}</button>`).join('')}</div>
    <p class="sm">Aplikacja nie wykonuje zleceń. To sugestia do Twojej decyzji.</p>`);
  if (!b) return;
  const done = (redraw: boolean): void => { window.dispatchEvent(new Event(LEDGER_EVENT)); if (redraw) openDcaConfig(); };
  b.querySelector<HTMLInputElement>('#bu')!.oninput = (e) => { saveDca({ base: parseNum((e.target as HTMLInputElement).value) }); done(false); };
  b.querySelector<HTMLInputElement>('#sb')!.oninput = (e) => { const v = parseNum((e.target as HTMLInputElement).value); if (v > 0) { saveDca({ sellBase: v, sellPct: 0 }); done(false); } };
  b.querySelectorAll<HTMLElement>('[data-bq]').forEach((x) => (x.onclick = () => { saveDca({ base: Number(x.dataset.bq) }); done(true); }));
  b.querySelectorAll<HTMLElement>('[data-sq]').forEach((x) => (x.onclick = () => { saveDca({ sellBase: Number(x.dataset.sq), sellPct: 0 }); done(true); }));
  b.querySelectorAll<HTMLElement>('[data-sp]').forEach((x) => (x.onclick = () => { saveDca({ sellPct: Number(x.dataset.sp) }); done(true); }));
}
