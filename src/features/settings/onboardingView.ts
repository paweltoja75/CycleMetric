/**
 * Quiz przy pierwszym uruchomieniu: profil inwestora → startowa strategia.
 * Wszystko można później zmienić (Więcej → Strategia → Profil). Dane zostają tylko na telefonie.
 */
import { QUESTIONS, perBuy, scoreProfile, type ProfileResult } from '../../math/profile';
import { esc } from '../ui';

export const PROFILE_KEY = 'cm_profile_v1';
const SKIP_KEY = 'cm_onb_skip';

export interface SavedProfile { answers: Record<string, number>; monthly: number; freq: 'week' | 'month'; kind: string; label: string; at: string }

export function readProfile(): SavedProfile | null {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null') as SavedProfile | null;
  } catch {
    return null;
  }
}

const set = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const read = <T>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

function applyProfile(ans: Record<string, number>, monthly: number, freq: 'week' | 'month', r: ProfileResult): void {
  set(PROFILE_KEY, { answers: ans, monthly, freq, kind: r.kind, label: r.label, at: new Date().toISOString() } satisfies SavedProfile);
  set('cm_risk_smooth', r.smooth);
  set('cm_sp', r.sellPct);
  if (monthly > 0) {
    set('cm_base', perBuy(monthly, freq));
    set('cm_goal', { ...read('cm_goal', { target: 1000000, monthly: 250, ret: 15, infl: 3 }), monthly });
  }
  const meta = read<{ name?: string; author?: string; desc?: string }>('cm_strat_meta', {});
  set('cm_strat_meta', {
    name: `Profil ${r.label.toLowerCase()}`,
    author: meta.author ?? '',
    desc: [monthly > 0 ? `Inwestuję około ${monthly} USD miesięcznie, ${freq === 'week' ? 'co tydzień' : 'raz w miesiącu'}.` : '', ...r.plan].filter(Boolean).join('\n'),
  });
}

/** Otwiera quiz. `first` = pierwsze uruchomienie (jest przycisk „Później”). */
export function openOnboarding(first = false): void {
  if (document.querySelector('[data-onb]')) return;
  const prev = readProfile();
  const ans: Record<string, number> = { ...(prev?.answers ?? {}) };
  let monthly = prev?.monthly ?? 0;
  let freq: 'week' | 'month' = prev?.freq ?? 'week';
  let step = -1; // -1 wstęp, 0..n-1 pytania, n kwota, n+1 wynik
  const N = QUESTIONS.length;
  const box = document.createElement('div');
  box.dataset.onb = '1';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Profil inwestora');
  box.style.cssText = 'position:fixed;inset:0;z-index:9998;background:var(--bg,#0b1220);overflow:auto;display:flex;justify-content:center';
  const close = (skip: boolean) => { if (skip) localStorage.setItem(SKIP_KEY, '1'); box.remove(); };
  const btn = (label: string, attr: string, extra = '') => `<button class="m" ${attr} style="display:block;width:100%;text-align:left;font-size:15px;padding:14px 16px;margin:8px 0;${extra}">${label}</button>`;
  const draw = () => {
    const bar = step >= 0 ? `<div style="height:6px;border-radius:4px;background:var(--d);margin:4px 0 18px"><div style="height:100%;width:${Math.round((Math.min(step, N + 1) / (N + 1)) * 100)}%;background:var(--p);border-radius:4px"></div></div>` : '';
    const top = `<div class="row" style="min-height:44px">${step >= 0 ? '<button class="chip" data-o="back">← Wstecz</button>' : '<span></span>'}<button class="chip" data-o="x">${first ? 'Później' : 'Zamknij'}</button></div>`;
    let body = '';
    if (step === -1) {
      body = `<h2 style="font-size:24px;margin:12px 0">Ustalmy Twoją strategię</h2>
      <p>Każdy inwestuje inaczej. ${N + 1} krótkich pytań o Twój horyzont, sytuację i nastawienie do ryzyka. Na tej podstawie aplikacja ustawi startowy plan DCA, sprzedaż przy wysokim ryzyku i wygładzanie sygnałów.</p>
      <p class="sm">Wszystko możesz zmienić później w Więcej → Strategia. Odpowiedzi zostają tylko na Twoim telefonie. Nie pytamy o płeć, bo nie zmienia ona sytuacji finansowej. To materiał edukacyjny, nie porada inwestycyjna.</p>
      <button class="sbtn" data-o="next" style="margin-top:16px">Zaczynamy</button>`;
    } else if (step < N) {
      const q = QUESTIONS[step];
      body = `${bar}<div class="sm">Pytanie ${step + 1} z ${N + 1}</div><h2 style="font-size:21px;margin:8px 0">${esc(q.q)}</h2>${q.hint ? `<p class="sm">${esc(q.hint)}</p>` : ''}
      ${q.options.map((o, i) => btn(esc(o.label), `data-a="${i}"`, ans[q.id] === o.v ? 'border-color:var(--p);color:var(--p)' : '')).join('')}`;
    } else if (step === N) {
      body = `${bar}<div class="sm">Pytanie ${N + 1} z ${N + 1}</div><h2 style="font-size:21px;margin:8px 0">Ile chcesz inwestować miesięcznie?</h2>
      <p class="sm">Kwota, którą możesz odkładać bez ruszania poduszki i bieżących wydatków. W dolarach, bo w nich liczy aplikacja.</p>
      <input class="fld" id="onb-m" inputmode="decimal" placeholder="np. 200" value="${monthly || ''}">
      <div class="seg" style="margin-top:10px"><button data-f="week" class="${freq === 'week' ? 'on' : ''}">Co tydzień</button><button data-f="month" class="${freq === 'month' ? 'on' : ''}">Raz w miesiącu</button></div>
      <button class="sbtn" data-o="next" style="margin-top:16px">Pokaż mój profil</button>`;
    } else {
      const r = scoreProfile(ans);
      const pct = (x: number) => Math.round(x * 100);
      body = `${bar}<div class="sm">Twój profil</div><h2 style="font-size:26px;margin:6px 0;color:var(--p)">${r.label}</h2>
      <div class="sm">Możliwość ryzyka ${pct(r.cap)}/100 · skłonność do ryzyka ${pct(r.tol)}/100. Liczy się niższa z nich.</div>
      ${r.warnings.length ? `<div class="card" style="border-color:var(--wa);margin:12px 0">${r.warnings.map((w) => `<p class="sm" style="margin:4px 0">⚠ ${esc(w)}</p>`).join('')}</div>` : ''}
      <h3 style="margin:14px 0 6px">Startowy plan</h3><ul style="margin:0 0 0 18px;padding:0">${r.plan.map((p) => `<li style="margin:6px 0">${esc(p)}</li>`).join('')}
      ${monthly > 0 ? `<li style="margin:6px 0">Kwota bazowa DCA: ${perBuy(monthly, freq)} USD ${freq === 'week' ? 'tygodniowo' : 'miesięcznie'} (z ${monthly} USD na miesiąc).</li>` : ''}</ul>
      <p class="sm" style="margin-top:12px">Zapisanie ustawi: wygładzanie ryzyka, sprzedaż w % BTC, kwotę DCA i wpłatę miesięczną celu oraz opis w karcie Strategia. Portfel i transakcje się nie zmienią. To materiał edukacyjny, nie porada inwestycyjna.</p>
      <button class="sbtn" data-o="save" style="margin-top:12px">Zapisz i zacznij</button>`;
    }
    box.innerHTML = `<div style="width:100%;max-width:520px;padding:16px 18px 40px">${top}${body}</div>`;
    const on = (sel: string, f: (b: HTMLElement) => void) => box.querySelectorAll<HTMLElement>(sel).forEach((b) => (b.onclick = () => f(b)));
    on('[data-o=x]', () => close(first));
    on('[data-o=back]', () => { step--; draw(); });
    on('[data-o=next]', () => {
      if (step === N) {
        const v = +String((box.querySelector<HTMLInputElement>('#onb-m')?.value ?? '')).replace(',', '.').replace(/\s/g, '');
        monthly = Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
      }
      step++;
      draw();
    });
    on('[data-a]', (b) => { const q = QUESTIONS[step]; ans[q.id] = q.options[+b.dataset.a!].v; step++; draw(); });
    on('[data-f]', (b) => {
      const v = +String((box.querySelector<HTMLInputElement>('#onb-m')?.value ?? '')).replace(',', '.');
      if (v > 0) monthly = Math.round(v);
      freq = b.dataset.f as 'week' | 'month';
      draw();
    });
    on('[data-o=save]', () => {
      applyProfile(ans, monthly, freq, scoreProfile(ans));
      close(false);
      (window as unknown as { __CM_TOAST__?: (t: string) => void }).__CM_TOAST__?.('Zapisano profil. Uruchamiam ponownie…');
      setTimeout(() => location.reload(), 800);
    });
    box.scrollTop = 0;
  };
  draw();
  document.body.appendChild(box);
}

/** Pokazuje quiz raz, jeśli nie ma profilu i nie odłożono go na później. Zwraca true, gdy pokazano. */
export function showOnboardingOnce(): boolean {
  try {
    if (localStorage.getItem(PROFILE_KEY) || localStorage.getItem(SKIP_KEY)) return false;
  } catch {
    return false;
  }
  openOnboarding(true);
  return true;
}
