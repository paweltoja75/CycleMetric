/**
 * Karta „Moje cele” w Kuli Śnieżnej: samochód, dom, spłata kredytu… z postępem,
 * kamieniami milowymi, serią miesięcy z zakupem i podpowiedziami.
 */
import { threeBuckets } from '../../math/cycleMetrics';
import { buyStreak, cheer, GOAL_PRESETS, goalProgress, MILESTONES, type LifeGoal } from '../../math/lifeGoals';
import { esc, fx, live, usd } from '../ui';
import { loadGoal, portfolioUsd } from './holdStore';
import { isOpen } from './kulaGate';
import { DOTS, isPriv, privField } from './kulaPriv';
import { LEDGER_EVENT, loadLedger } from './ledgerStore';

export const LGOALS_KEY = 'cm_lgoals_v1';
const toast = (t: string) => (window as unknown as { __CM_TOAST__?: (t: string) => void }).__CM_TOAST__?.(t);
const read = <T>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
export const loadGoals = (): LifeGoal[] => read<LifeGoal[]>(LGOALS_KEY, []).filter((g) => g && typeof g.name === 'string');
const saveGoals = (l: LifeGoal[]) => localStorage.setItem(LGOALS_KEY, JSON.stringify(l));

const STATUS: Record<string, [string, string]> = {
  done: ['osiągnięty', 'ok'], ontrack: ['zgodnie z planem', 'ok'], behind: ['poniżej planu', 'wa'], overdue: ['po terminie', 'er'], start: ['start', ''],
};

let bucketsOpen = false;
/** Trzy koszyki Marka Yusko (sugestie #150, #154; panel ITC 2026): płynność, „stay-rich”, „get-rich”. */
function bucketsHtml(total: number): string {
  const b = threeBuckets(total);
  const row = (n: string, pct: string, v: number, note: string): string => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${n} · ${pct}<br><span class="sm">${note}</span></span><b>${total > 0 ? usd(v) : '—'}</b></div>`;
  return `<details data-lg-bk style="margin-top:10px"${bucketsOpen ? ' open' : ''}><summary class="row" style="min-height:44px;cursor:pointer"><span><b>Trzy koszyki Yusko</b><br><span class="sm">płynność · zostać bogatym · stać się bogatym</span></span><span class="chip">ITC 2026</span></summary>
    ${row('Płynność', '10–15%', b.liquidity, 'życie i nagłe wydatki na 6–12 mies., bez ryzyka (konto, bony, lokaty)')}
    ${row('Stay-rich', '70–80%', b.stayRich, 'trzon majątku, szeroko rozłożony; im większa niepewność, tym szerzej')}
    ${row('Get-rich', '10–15%', b.getRich, 'koncentracja i ryzyko, które możesz w całości stracić')}
    <p class="sm">${total > 0 ? `Kwoty liczone od wartości portfela z Kuli Śnieżnej (${usd(total)}), środki przedziałów.` : 'Wpisz aktywa w Kuli Śnieżnej, a pokażę kwoty.'} Yusko: aktywa wielopokoleniowe to tylko złoto i BTC. To rama do przemyślenia, nie porada.</p></details>`;
}

export function mountLifeGoals(el: HTMLElement): void {
  if (!isOpen('kula')) return;
  let edit: LifeGoal | null = null;
  const draw = (): void => {
    const goals = loadGoals();
    const pf = portfolioUsd();
    const monthly = loadGoal().monthly;
    const streak = buyStreak(loadLedger());
    const shares = goals.reduce((s, g) => s + g.share, 0);
    // Istniejący cel w trybie prywatnym: puste pola „•••”; to, co wpiszesz, zastąpi starą wartość.
    const hid = isPriv() && !!edit && goals.some((g) => g.id === edit!.id);
    const today = new Date().toISOString().slice(0, 10);
    const form = edit ? `<div class="card" style="margin-top:10px;border-color:var(--p)">
      <div class="pills" style="flex-wrap:wrap">${GOAL_PRESETS.map((p) => `<button data-lg-pre="${esc(p.icon)}|${esc(p.name)}" class="${!hid && edit!.icon === p.icon ? 'on' : ''}">${p.icon} ${esc(p.name)}</button>`).join('')}</div>
      <label class="sm" for="lg-n">Nazwa</label><input class="fld" id="lg-n" maxlength="60" ${hid ? privField('') : `value="${esc(edit.name)}"`}>
      <label class="sm" for="lg-t">Kwota celu (USD)</label><input class="fld" id="lg-t" inputmode="decimal" ${hid ? privField('') : `value="${edit.target || ''}" placeholder="np. 20000"`}>
      <label class="sm" for="lg-d">Termin</label><input class="fld" id="lg-d" type="date" value="${hid ? '' : esc(edit.due)}">
      <label class="sm" for="lg-s">Część portfela na ten cel (%)</label><input class="fld" id="lg-s" inputmode="decimal" ${hid ? privField('') : `value="${edit.share}"`}>
      <p class="sm">Postęp to ta część bieżącej wartości portfela. Suma udziałów wszystkich celów nie powinna przekraczać 100%.</p>
      <div class="row"><button class="sbtn" data-lgo="cancel">Anuluj</button>${goals.some((g) => g.id === edit!.id) ? '<button class="sbtn" data-lgo="del">Usuń</button>' : ''}<button class="sbtn" data-lgo="save">Zapisz</button></div></div>` : '';
    el.innerHTML = `<div class="card"><div class="row"><h2>Moje cele</h2>${streak > 0 && !isPriv() ? `<span class="chip ok">🔥 ${streak} ${streak === 1 ? 'miesiąc' : streak < 5 ? 'miesiące' : 'miesięcy'} z zakupem</span>` : '<span class="chip">auto, dom, kredyt…</span>'}</div>
    ${!goals.length && !edit ? '<p class="sm">Zapisz, na co odkładasz: samochód, wkład na dom, spłatę kredytu. Pokażę postęp, kamienie milowe i ile odkładać miesięcznie, żeby zdążyć.</p>' : ''}
    ${isPriv() ? goals.map((g, i) => `<div class="row" style="border-top:1px solid var(--d);min-height:48px"><span>Cel ${i + 1} · ${DOTS}</span><button class="chip" data-lg-ed="${esc(g.id)}">Edytuj</button></div>`).join('') : goals.map((g) => {
      const p = goalProgress(g, pf.v, Date.now(), monthly);
      const [st, cls] = STATUS[p.status];
      return `<div style="border-top:1px solid var(--d);padding:10px 0">
        <div class="row"><b>${esc(g.icon)} ${esc(g.name)}</b><span class="chip ${cls}">${st}</span></div>
        <div style="position:relative;height:12px;border-radius:6px;background:var(--d);margin:8px 0"><div style="width:${p.pct.toFixed(1)}%;height:100%;border-radius:6px;background:${p.pct >= 100 ? 'var(--ok)' : 'var(--p)'}"></div>${MILESTONES.slice(0, -1).map((m) => `<span style="position:absolute;left:${m}%;top:-2px;bottom:-2px;width:2px;background:${p.pct >= m ? 'var(--ok)' : 'var(--mut,#64748b)'}"></span>`).join('')}</div>
        <div class="row sm"><span>${usd(p.current)} z ${usd(g.target)}</span><b style="color:var(--t)">${fx(p.pct, p.pct < 10 ? 1 : 0)}%</b></div>
        <div class="row sm"><span>${p.status === 'done' ? cheer(100) : `${cheer(p.pct)}${p.next ? ` Następny próg: ${p.next}%.` : ''}`}</span></div>
        ${p.left > 0 ? `<div class="row sm"><span>Termin: ${new Date(g.due).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}</span><b style="color:var(--t)">${p.monthsLeft >= 1 ? `${usd(p.monthlyNeeded)}/mies.` : `brakuje ${usd(p.left)}`}</b></div>` : ''}
        ${p.tips.length ? `<details><summary class="sm">Podpowiedź</summary>${p.tips.map((t) => `<p class="sm">${esc(t)}</p>`).join('')}</details>` : ''}
        <button class="chip" data-lg-ed="${esc(g.id)}" style="margin-top:4px">Edytuj</button></div>`;
    }).join('')}
    ${shares > 100 && !isPriv() ? `<p class="sm" style="color:var(--wa)">Cele zajmują razem ${fx(shares, 0)}% portfela. Zmniejsz udziały, żeby suma nie przekraczała 100%.</p>` : ''}
    ${form}
    ${!edit ? '<button class="sbtn" data-lgo="add" style="margin-top:8px">+ Dodaj cel</button>' : ''}
    ${isPriv() ? '' : bucketsHtml(pf.v)}
    <p class="sm">${isPriv() ? `Portfel teraz: ${DOTS}.` : pf.v > 0 ? `Portfel teraz: ${usd(pf.v)}${pf.live ? '' : ' (ceny niepełne)'}.` : 'Wpisz aktywa w Kuli Śnieżnej, żeby liczyć postęp.'} „Ile miesięcznie” zakłada, że ceny stoją w miejscu. Seria liczy miesiące z zakupem w rejestrze transakcji.</p></div>`;
    el.querySelector('[data-lg-bk]')?.addEventListener('toggle', (e) => { bucketsOpen = (e.currentTarget as HTMLDetailsElement).open; });
    const on = (sel: string, f: (b: HTMLElement) => void) => el.querySelectorAll<HTMLElement>(sel).forEach((b) => (b.onclick = () => f(b)));
    on('[data-lgo=add]', () => {
      const y = new Date(); y.setFullYear(y.getFullYear() + 3);
      edit = { id: 'g' + Date.now(), name: GOAL_PRESETS[0].name, icon: GOAL_PRESETS[0].icon, target: 0, due: y.toISOString().slice(0, 10), share: Math.max(0, Math.min(100, 100 - shares)), created: today };
      draw();
    });
    on('[data-lg-ed]', (b) => { edit = { ...goals.find((g) => g.id === b.dataset.lgEd)! }; draw(); });
    on('[data-lg-pre]', (b) => {
      const [icon, name] = b.dataset.lgPre!.split('|');
      const cur = el.querySelector<HTMLInputElement>('#lg-n')?.value ?? '';
      const wasPreset = !hid && (GOAL_PRESETS.some((p) => p.name === cur) || !cur);
      keep();
      edit!.icon = icon;
      if (wasPreset) edit!.name = name;
      draw();
    });
    const keep = () => {
      if (!edit) return;
      const v = (id: string) => el.querySelector<HTMLInputElement>('#' + id)?.value ?? '';
      const n = (id: string) => +v(id).replace(',', '.').replace(/\s/g, '') || 0;
      edit.name = v('lg-n').trim() || edit.name;
      if (!hid || v('lg-t').trim()) edit.target = n('lg-t');
      edit.due = v('lg-d') || edit.due;
      if (!hid || v('lg-s').trim()) edit.share = Math.max(0, Math.min(100, n('lg-s')));
    };
    on('[data-lgo=cancel]', () => { edit = null; draw(); });
    on('[data-lgo=del]', () => { saveGoals(goals.filter((g) => g.id !== edit!.id)); edit = null; draw(); toast('Usunięto cel'); });
    on('[data-lgo=save]', () => {
      keep();
      if (!(edit!.target > 0)) { toast('Podaj kwotę celu'); return; }
      const l = goals.filter((g) => g.id !== edit!.id).concat(edit!);
      l.sort((a, b) => (a.due < b.due ? -1 : 1));
      saveGoals(l);
      edit = null;
      draw();
      toast('Zapisano cel');
    });
  };
  live(el, () => { if (!edit) draw(); });
  const onL = (): void => {
    if (!el.isConnected) return window.removeEventListener(LEDGER_EVENT, onL);
    if (isPriv()) edit = null;
    if (!edit) draw();
  };
  window.addEventListener(LEDGER_EVENT, onL);
}
