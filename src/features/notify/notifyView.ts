import { bottomChange } from '../../math/riskTools';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { KIND_META, MINOR_KINDS, type EventKind } from '../../data/macroSchedule';
import { allEvents } from '../macro/events';
import { dcaBand } from '../widgets/widgetSync';
import { esc } from '../ui';
import { BOTTOM_ID, DCA_ID, DEFAULT_NOTIFY, LEV_ID, LINE_ID0, crossedLevels, lineLevels, MACRO_ID0, ZONE_ID, ZONES, levChange, planDca, planMacro, zoneChange, type NotifySettings, type PlannedNote } from './notifyPlan';

/**
 * Powiadomienia lokalne (Capacitor Local Notifications). Planowane na telefonie, bez serwera:
 * działają, nawet gdy aplikacja jest zamknięta. Zmianę strefy ryzyka sprawdzamy przy odświeżeniu danych.
 */

const KEY = 'cm_ntf_v1';
const ZONE_KEY = 'cm_ntf_zone';
const native = () => Capacitor.isNativePlatform();

export function getNotify(): NotifySettings {
  try {
    return { ...DEFAULT_NOTIFY, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<NotifySettings>) };
  } catch {
    return { ...DEFAULT_NOTIFY };
  }
}

function setNotify(s: NotifySettings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

const num = (k: string, d: number): number => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? 'null');
    return typeof v === 'number' ? v : d;
  } catch {
    return d;
  }
};

async function allowed(ask: boolean): Promise<boolean> {
  if (!native()) return false;
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted' && ask) p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}

const toNative = (n: PlannedNote) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  schedule: n.weekly ? { on: n.weekly, allowWhileIdle: true } : { at: new Date(n.at!), allowWhileIdle: true },
});

let lastRisk: number | null = null;

/** Przelicza i planuje od nowa wszystkie powiadomienia makro i DCA. */
export async function rescheduleNotifications(ask = false): Promise<string> {
  if (!native()) return 'Powiadomienia działają w aplikacji na telefonie.';
  try {
    if (!(await allowed(ask))) return 'Brak zgody na powiadomienia. Włącz je w ustawieniach Androida.';
    const s = getNotify();
    const pending = await LocalNotifications.getPending();
    const mine = pending.notifications.filter((n) => (n.id >= MACRO_ID0 && n.id < MACRO_ID0 + 1000) || n.id === DCA_ID);
    if (mine.length) await LocalNotifications.cancel({ notifications: mine.map((n) => ({ id: n.id })) });
    const band = lastRisk == null ? null : dcaBand(lastRisk);
    const mult = band == null ? '' : band > 0 ? `kupno ${band}x` : band < 0 ? `sprzedaż ${-band}y` : 'trzymaj';
    const plan = [...planMacro(allEvents(), s), ...planDca(s, num('cm_base', 100), mult)];
    if (plan.length) await LocalNotifications.schedule({ notifications: plan.map(toNative) });
    return plan.length ? `Zaplanowano ${plan.length} powiadomień.` : 'Nic do zaplanowania.';
  } catch (e) {
    console.error(e);
    return 'Nie udało się zaplanować powiadomień.';
  }
}

/** Wołane po każdym odświeżeniu modelu: zmiana strefy ryzyka i odświeżenie planu raz na dobę. */
export async function onRiskUpdate(risk: number): Promise<void> {
  lastRisk = risk;
  if (!native()) return;
  const s = getNotify();
  const prevRaw = localStorage.getItem(ZONE_KEY);
  const ch = zoneChange(prevRaw == null ? null : Number(prevRaw), risk);
  if (ch) {
    localStorage.setItem(ZONE_KEY, String(ch.zone));
    if (ch.note && s.zone && (await allowed(false))) await LocalNotifications.schedule({ notifications: [toNative({ ...ch.note, id: ZONE_ID })] });
  }
  const last = num('cm_ntf_sched', 0);
  if (Date.now() - last > 20 * 3600_000) {
    localStorage.setItem('cm_ntf_sched', String(Date.now()));
    await rescheduleNotifications(false);
  }
}

/** Wołane po pobraniu danych z rynku terminowego (napięcie dźwigni 0–100). */
export async function onLevUpdate(score: number | null): Promise<void> {
  if (score == null) return;
  const raw = localStorage.getItem('cm_ntf_lev');
  const ch = levChange(raw == null ? null : raw === '1', score);
  if (!ch) return;
  localStorage.setItem('cm_ntf_lev', ch.hot ? '1' : '0');
  if (ch.note && native() && getNotify().lev && (await allowed(false))) await LocalNotifications.schedule({ notifications: [toNative({ ...ch.note, id: LEV_ID })] });
}

/** Wołane po pobraniu danych on-chain: alert, gdy łączne ryzyko on-chain zejdzie pod 0,10 (strefa dna). */
export async function onChainRiskUpdate(risk: number | null | undefined): Promise<void> {
  if (risk == null) return;
  const raw = localStorage.getItem('cm_ntf_bottom');
  const ch = bottomChange(raw == null ? null : raw === '1', risk);
  if (!ch) return;
  localStorage.setItem('cm_ntf_bottom', ch.inZone ? '1' : '0');
  if (!ch.enter || !getNotify().bottom) return;
  const v = risk.toFixed(2).replace('.', ',');
  window.__CM_TOAST__?.(`Ryzyko on-chain ${v}: strefa dna (poniżej 0,10)`);
  if (native() && (await allowed(false)))
    await LocalNotifications.schedule({ notifications: [toNative({ id: BOTTOM_ID, title: `Ryzyko on-chain ${v}: strefa dna`, body: 'Łączne ryzyko on-chain spadło poniżej 0,10. Historycznie takie odczyty były blisko dołków cyklu. To kontekst, nie gwarancja.', at: Date.now() + 2000 })] });
}

/** Wołane przy każdym odświeżeniu ceny BTC: czy cena przecięła linię poziomą z Chart Lab. */
let lastPx: number | null = null;
let lineSeq = 0;
export async function onPriceUpdate(price: number): Promise<void> {
  const prev = lastPx;
  lastPx = price;
  if (prev == null || !getNotify().lines) return;
  let levels: number[] = [];
  try {
    levels = lineLevels(JSON.parse(localStorage.getItem('cm_drawings_v1') || '[]'));
  } catch {
    return;
  }
  const hit = crossedLevels(prev, price, levels);
  if (!hit.length) return;
  const fmt = (v: number): string => Math.round(v).toLocaleString('pl-PL') + ' USD';
  const msg = hit.map((h) => `${h.up ? 'w górę' : 'w dół'} przez ${fmt(h.level)}`).join(', ');
  window.__CM_TOAST__?.(`BTC przeciął linię: ${msg}`);
  if (native() && (await allowed(false)))
    await LocalNotifications.schedule({ notifications: [toNative({ id: LINE_ID0 + (lineSeq++ % 100), title: `BTC ${fmt(price)}`, body: `Cena przecięła Twoją linię z Chart Lab: ${msg}.`, at: Date.now() + 1000 })] });
}

const DAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

export function mountNotify(el: HTMLElement): void {
  let status = native() ? '' : 'W przeglądarce powiadomienia są wyłączone. Działają w aplikacji na Androidzie.';
  const render = () => {
    const s = getNotify();
    const tog = (k: keyof NotifySettings, label: string, sub: string) =>
      `<label class="row" style="min-height:48px;gap:10px"><span style="flex:1"><b>${label}</b><br><span class="sm">${sub}</span></span><input type="checkbox" data-nt="${k}" ${s[k] ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--p)"></label>`;
    const kinds = (Object.keys(KIND_META) as EventKind[]).filter((k) => !MINOR_KINDS.includes(k)).map((k) => `<button data-nk="${k}" class="${s.kinds.includes(k) ? 'on' : ''}">${esc(KIND_META[k].short)}</button>`).join('');
    const leads = [15, 60, 180, 1440].map((m) => `<button data-nl="${m}" class="${s.leadMin === m ? 'on' : ''}">${m < 60 ? m + ' min' : m < 1440 ? m / 60 + ' godz.' : '1 dzień'}</button>`).join('');
    const days = [2, 3, 4, 5, 6, 7, 1].map((d) => `<button data-nd="${d}" class="${s.dcaWeekday === d ? 'on' : ''}">${DAYS[d - 1].slice(0, 3)}</button>`).join('');
    const hours = [7, 9, 12, 18, 21].map((h) => `<button data-nh="${h}" class="${s.dcaHour === h ? 'on' : ''}">${h}:00</button>`).join('');
    el.innerHTML = `<div class="card"><div class="row"><h2>Powiadomienia</h2><span class="chip">${native() ? 'na telefonie' : 'tylko Android'}</span></div>
      ${tog('macro', 'Wydarzenia makro', 'Przypomnienie przed publikacją danych z USA.')}
      <div class="pills" style="flex-wrap:wrap">${kinds}</div>
      <div class="sm">Ile wcześniej:</div><div class="pills">${leads}</div>
      ${tog('dca', 'Dzień DCA', `Co tydzień: ${DAYS[s.dcaWeekday - 1]}, ${s.dcaHour}:00.`)}
      <div class="pills">${days}</div><div class="pills">${hours}</div>
      ${tog('zone', 'Zmiana strefy ryzyka', `Strefy: ${ZONES.join(', ')}. Sprawdzane przy każdym odświeżeniu danych w aplikacji.`)}
      ${tog('lines', 'Cena przy Twoich liniach', 'Gdy BTC przetnie linię poziomą narysowaną w Chart Lab na BTC/USD. Sprawdzane przy każdym odświeżeniu ceny, gdy aplikacja jest otwarta.')}
      ${tog('bottom', 'Strefa dna on-chain', 'Gdy łączne ryzyko on-chain (MVRV Z, MVRV, NUPL, Puell, koszt STH) spadnie poniżej 0,10. Sprawdzane po pobraniu danych on-chain, raz na kilka godzin.')}
      ${tog('lev', 'Przegrzana dźwignia', 'Gdy napięcie dźwigni z rynku terminowego przekroczy 70/100 (finansowanie, otwarte pozycje, long/short).')}
      <button class="sbtn" data-ntest style="margin-top:8px">Zapisz i zaplanuj</button>
      <p class="sm" data-nst>${esc(status)}</p></div>`;
    const save = (p: Partial<NotifySettings>) => { setNotify({ ...getNotify(), ...p }); render(); };
    el.querySelectorAll<HTMLInputElement>('[data-nt]').forEach((i) => (i.onchange = () => save({ [i.dataset.nt!]: i.checked } as Partial<NotifySettings>)));
    el.querySelectorAll<HTMLButtonElement>('[data-nk]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.nk as EventKind;
      const cur = getNotify().kinds;
      save({ kinds: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
    }));
    el.querySelectorAll<HTMLButtonElement>('[data-nl]').forEach((b) => (b.onclick = () => save({ leadMin: Number(b.dataset.nl) })));
    el.querySelectorAll<HTMLButtonElement>('[data-nd]').forEach((b) => (b.onclick = () => save({ dcaWeekday: Number(b.dataset.nd) })));
    el.querySelectorAll<HTMLButtonElement>('[data-nh]').forEach((b) => (b.onclick = () => save({ dcaHour: Number(b.dataset.nh) })));
    el.querySelector<HTMLButtonElement>('[data-ntest]')!.onclick = async () => {
      status = 'Planuję…';
      el.querySelector('[data-nst]')!.textContent = status;
      status = await rescheduleNotifications(true);
      render();
    };
  };
  render();
}
