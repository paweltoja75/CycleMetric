import { addBuyToHolding, summarize, type LedgerEntry } from '../../math/ledger';
import { priceOnDate } from '../../core/historicPrice';
import { esc, fx } from '../ui';
import { LEDGER_EVENT, loadLedger, newId, saveLedger } from './ledgerStore';
import { lotsHtml } from './lotsView';

/**
 * Okno „Kula Śnieżna · aktywa”: dodanie zakupu (albo sprzedaży) z datą, ilością i ceną.
 * Każde dodanie trafia do rejestru zakupów i od razu zmienia ilość i średnią cenę w Kuli Śnieżnej.
 */

type Hold = { t: string; a: number; c?: number };

declare global {
  interface Window {
    __CM_HOLD_RELOAD__?: () => void;
    __CM_CFG_HOLD__?: () => void;
  }
}

const num = (s: string): number => Number(String(s).replace(/\s/g, '').replace(',', '.'));
const today = (): string => new Date().toISOString().slice(0, 10);
const pxOf = (t: string): number | null => window.__CM_PX__?.()[t] ?? null;

function loadHold(): Hold[] {
  try {
    const v = JSON.parse(localStorage.getItem('cm_hold') ?? '[]') as Hold[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Wpis z rejestru zmienia ilość (i przy kupnie średnią cenę) w Kuli Śnieżnej. */
export function applyToHold(e: LedgerEntry): void {
  const hs = loadHold();
  const h = hs.find((x) => x.t === e.a);
  if (e.side === 'buy') {
    const n = addBuyToHolding(h ?? { a: 0 }, e.q, e.p + (e.fee ?? 0) / e.q);
    if (h) {
      h.a = n.a;
      if (n.c) h.c = n.c;
      else delete h.c;
    } else hs.push({ t: e.a, a: n.a, ...(n.c ? { c: n.c } : {}) });
  } else if (h) h.a = Math.max(0, h.a - e.q);
  localStorage.setItem('cm_hold', JSON.stringify(hs));
}

/** Cofnięcie usuniętego wpisu w Kuli Śnieżnej (odwrotność applyToHold). */
export function revertFromHold(e: LedgerEntry): void {
  const hs = loadHold();
  const h = hs.find((x) => x.t === e.a);
  if (e.side === 'sell') {
    if (h) h.a += e.q;
    else hs.push({ t: e.a, a: e.q });
  } else if (h) {
    const left = Math.max(0, h.a - e.q);
    const pu = e.p + (e.fee ?? 0) / e.q;
    if (left <= 1e-12) delete h.c;
    else if (h.c && h.c > 0) {
      const c = (h.a * h.c - e.q * pu) / left;
      if (c > 0) h.c = c;
      else delete h.c;
    }
    h.a = left;
  }
  localStorage.setItem('cm_hold', JSON.stringify(hs));
}

type Pre = { side: 'buy' | 'sell'; a: string; q: string; note: string };
let pending: Pre | null = null;

/** Otwiera okno „Kula Śnieżna · aktywa” (jedyne miejsce wpisywania), opcjonalnie z podpowiedzią. */
export function openHoldSheet(pre?: Pre): void {
  pending = pre ?? null;
  window.__CM_CFG_HOLD__?.();
}

/** Ilość w Kuli Śnieżnej, której nie pokrywa rejestr (wpisana kiedyś bez daty i ceny). */
function untracked(hold: Hold[], list: LedgerEntry[]): Array<{ t: string; q: number }> {
  const sums = summarize(list);
  return hold
    .map((h) => ({ t: h.t, q: h.a - (sums.find((s) => s.a === h.t)?.qty ?? 0) }))
    .filter((x) => x.q > 1e-9);
}

export function mountHoldAdd(el: HTMLElement): void {
  const pre = pending;
  pending = null;
  let side: 'buy' | 'sell' = pre?.side ?? 'buy';
  let first0 = pre?.a;
  const draw = (): void => {
    const list = loadLedger();
    const hold = loadHold();
    const tickers = [...new Set([...hold.map((h) => h.t), ...Object.keys(window.__CM_PX__?.() ?? {})])];
    const first = first0 ?? hold[0]?.t ?? 'BTC';
    first0 = undefined;
    const p0 = pxOf(first);
    const un = untracked(hold, list);
    el.innerHTML = `<div class="eb" style="margin-top:14px">${side === 'buy' ? 'Dodaj zakup' : 'Dodaj sprzedaż'}</div>
      <div class="pills" style="margin-top:6px"><button data-ha="buy" class="${side === 'buy' ? 'on' : ''}">Kupno</button><button data-ha="sell" class="${side === 'sell' ? 'on' : ''}">Sprzedaż</button></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
        <label class="sm" style="display:flex;flex-direction:column;gap:4px">${side === 'buy' ? 'Co kupujesz (aktywo, np. BTC)' : 'Co sprzedajesz (aktywo, np. BTC)'}<input class="fld" style="margin:0;text-transform:uppercase" data-hf="t" list="tk2" value="${esc(first)}" placeholder="BTC" aria-label="Co (ticker)"></label>
        <label class="sm" style="display:flex;flex-direction:column;gap:4px">${side === 'buy' ? 'Kiedy (dzień zakupu)' : 'Kiedy (dzień sprzedaży)'}<input class="fld" style="margin:0" type="date" data-hf="d" value="${today()}" aria-label="Data"></label>
        <label class="sm" style="display:flex;flex-direction:column;gap:4px">Ile sztuk (np. 0,0018 BTC)<input class="fld" style="margin:0" inputmode="decimal" data-hf="q" value="${pre ? esc(pre.q) : ''}" placeholder="0,001" aria-label="Ilość"></label>
        <label class="sm" style="display:flex;flex-direction:column;gap:4px">Po ile za 1 sztukę (USD)<input class="fld" style="margin:0" inputmode="decimal" data-hf="p" placeholder="45000" value="${p0 != null ? String(+p0.toPrecision(6)).replace('.', ',') : ''}" aria-label="Cena za sztukę w USD"></label>
        <label class="sm" style="display:flex;flex-direction:column;gap:4px;grid-column:1/3">Notatka (nie musisz)<input class="fld" style="margin:0" data-hf="note" value="${pre ? esc(pre.note) : ''}" placeholder="" aria-label="Notatka"></label>
      </div>
      <div class="sm" data-hsrc style="min-height:18px"></div>
      <div class="row sm" style="min-height:28px"><span>${side === 'buy' ? 'Razem zapłacone (ile × po ile)' : 'Razem otrzymane (ile × po ile)'}</span><b data-hv style="color:var(--t)">—</b></div>
      <button class="sbtn" data-ha="save">${side === 'buy' ? '+ Dodaj zakup' : '− Dodaj sprzedaż'}</button>
      <datalist id="tk2">${tickers.map((k) => `<option value="${esc(k)}">`).join('')}</datalist>
      <p class="sm">Wybierz dzień, a cena ustawi się sama z historii (zamknięcie tego dnia). Jeśli pamiętasz, po ile kupiłeś, wpisz swoją cenę.</p>
      ${un.length ? `<p class="sm">Bez historii zakupu: ${un.map((x) => `${fx(x.q, x.q < 10 ? 6 : 2)} ${esc(x.t)}`).join(', ')}. To ilości wpisane wcześniej bez daty i ceny. Możesz je zostawić albo dopisać stare zakupy z datą i ceną (wtedy zmniejsz ilość powyżej o tyle samo).</p>` : ''}
      ${lotsHtml(list, pxOf, { limit: 8 })}`;

    const f = (k: string) => el.querySelector<HTMLInputElement>(`[data-hf=${k}]`)!;
    const val = el.querySelector<HTMLElement>('[data-hv]')!;
    const upd = (): void => {
      const v = num(f('q').value) * num(f('p').value);
      val.textContent = v > 0 ? v.toLocaleString('pl-PL', { maximumFractionDigits: 2 }) + ' USD' : '—';
    };
    f('q').oninput = upd;
    f('p').oninput = upd;
    const src = el.querySelector<HTMLElement>('[data-hsrc]')!;
    let touched = false;
    let seq = 0;
    f('p').addEventListener('input', () => {
      touched = true;
      src.textContent = 'Twoja cena.';
    });
    const autoPrice = async (): Promise<void> => {
      if (touched) return;
      const t = f('t').value.trim().toUpperCase();
      const d = f('d').value || today();
      if (!t) return;
      const my = ++seq;
      src.textContent = 'Szukam ceny z ' + d + '…';
      const r = await priceOnDate(t, d);
      if (my !== seq || touched || !el.isConnected) return;
      if (r) {
        f('p').value = String(+r.p.toPrecision(6)).replace('.', ',');
        src.textContent = `Cena ${t} z ${d}: ${fx(r.p, r.p < 10 ? 4 : 2)} USD (${r.src}). Możesz ją zmienić.`;
      } else src.textContent = `Nie mam ceny ${t} z ${d}. Wpisz ją sam.`;
      upd();
    };
    f('t').onchange = () => void autoPrice();
    f('d').onchange = () => void autoPrice();
    el.querySelectorAll<HTMLElement>('[data-ha=buy],[data-ha=sell]').forEach(
      (b) =>
        (b.onclick = () => {
          side = b.dataset.ha === 'sell' ? 'sell' : 'buy';
          draw();
        }),
    );
    el.querySelector<HTMLElement>('[data-ha=save]')!.onclick = () => {
      const t = f('t').value.trim().toUpperCase();
      const q = num(f('q').value);
      const p = num(f('p').value);
      if (!t || !(q > 0) || !(p > 0)) return window.__CM_TOAST__?.('Podaj co, ile i po ile');
      const h = loadHold().find((x) => x.t === t);
      if (side === 'sell' && !(h && h.a >= q - 1e-12)) return window.__CM_TOAST__?.(`Masz mniej ${t}, niż chcesz sprzedać`);
      const e: LedgerEntry = { id: newId(), d: f('d').value || today(), a: t, side, q, p, ...(f('note').value.trim() ? { note: f('note').value.trim() } : {}) };
      saveLedger([...loadLedger(), e]);
      applyToHold(e);
      window.__CM_TOAST__?.(side === 'buy' ? `Dodano zakup ${fx(q, 6)} ${t} po ${fx(p, 2)} USD` : `Zapisano sprzedaż ${fx(q, 6)} ${t}`);
      window.__CM_HOLD_RELOAD__?.();
    };
    upd();
  };
  draw();
  const onL = (): void => {
    if (!el.isConnected) return window.removeEventListener(LEDGER_EVENT, onL);
    if (!el.contains(document.activeElement)) draw();
  };
  window.addEventListener(LEDGER_EVENT, onL);
}
