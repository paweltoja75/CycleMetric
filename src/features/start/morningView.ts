import { summaryNow } from '../risk/summaryNow';
/**
 * Start → „Rano w 30 s”: kilka zdań o rynku z przyciskiem „Posłuchaj”.
 * Ten sam tekst trafia do widgetu „Rano w 30 s”; stuknięcie widgetu otwiera aplikację tutaj i od razu czyta.
 */
import { Capacitor } from '@capacitor/core';
import { cachedAlt } from '../../core/altData';
import { cachedDvol } from '../../core/deribit';
import { CmWidgets } from '../../core/native';
import { canSpeak, isSpeaking, speak, stopSpeaking } from '../../core/speech';
import { getData } from '../../core/store';
import { currentLang } from '../../i18n/i18n';
import { tideBoat, liquidityRisk } from '../../math/compass';
import { dcaSuggestion } from '../../math/dcaPlan';
import { morningLines, morningSpeech, type MorningInput, type MorningLang } from '../../math/morning';
import { liqInput } from '../compass/compassView';
import { upcoming } from '../macro/events';
import { hist } from './memoView';
import { esc, live, navAttr } from '../ui';
import { openLife } from './lifeView';

const lsNum = (k: string, d: number): number => {
  try {
    const v = Number(JSON.parse(localStorage.getItem(k) ?? 'null'));
    return Number.isFinite(v) && v > 0 ? v : d;
  } catch {
    return d;
  }
};

export const morningLang = (): MorningLang => (currentLang().id === 'en' ? 'en' : 'pl');

/** Zbiera liczby z aplikacji. Brakujące dane zostają null i zdanie jest pomijane. */
export function morningInput(now = Date.now()): MorningInput {
  const D = getData();
  const price = D.price ?? null;
  const risk = D.risk ?? null;
  const fng = D.ext?.fng?.value ?? null;
  let sum: number | null = null;
  let liq: number | null = null;
  try {
    sum = summaryNow(now).total;
    liq = liquidityRisk(liqInput()).total;
  } catch {
    /* brak danych */
  }
  const today = new Date(now).toISOString().slice(0, 10);
  const h = hist();
  const prevKey = Object.keys(h).filter((k) => k < today).sort().pop();
  const riskPrev = prevKey ? h[prevKey].risk : null;
  let chg24: number | null = (window as unknown as { __CM__?: { chg?: number } }).__CM__?.chg ?? null;
  if (chg24 == null && price && D.closes.length > 1) chg24 = (price / D.closes[D.closes.length - 2][1] - 1) * 100;
  let hold = 0;
  try {
    hold = (JSON.parse(localStorage.getItem('cm_hold') ?? '[]') as Array<{ t: string; a: number }>).find((x) => x.t === 'BTC')?.a ?? 0;
  } catch {
    /* brak */
  }
  let sp = 0;
  try { sp = Number(JSON.parse(localStorage.getItem('cm_sp') ?? '0')) || 0; } catch { /* brak */ }
  const sg = risk != null && price ? dcaSuggestion(risk, price, { base: lsNum('cm_base', 100), sellBase: lsNum('cm_sb', 100), sellPct: sp, hold }) : null;
  const ev = upcoming(3, now).find((e) => e.t > now);
  const tb = morningLang() === 'pl' ? tideBoat(liq, sum) : null;
  const dv = cachedDvol();
  const alt = cachedAlt();
  return {
    now,
    price,
    chg24,
    risk,
    riskPrev,
    sum,
    fng,
    dca: sg ? { side: sg.side, band: sg.band, usd: sg.usd } : null,
    tide: tb ? tb.title : null,
    event: ev ? { short: ev.short, t: ev.t } : null,
    dvol: dv && now - dv.at < 3 * 86_400_000 && dv.pts.length ? dv.pts[dv.pts.length - 1][1] : null,
    alt: alt && now - alt.at < 3 * 86_400_000 ? alt.index : null,
  };
}

export const currentMorning = (now = Date.now()): string[] => morningLines(morningInput(now), morningLang());

let wantPlay = false;

function play(btn: HTMLElement | null): void {
  if (isSpeaking()) {
    stopSpeaking();
    if (btn) btn.textContent = '▶ Posłuchaj';
    return;
  }
  const lines = currentMorning();
  const lang = morningLang();
  void speak(morningSpeech(lines, Date.now(), lang), lang, () => {
    const b = document.querySelector<HTMLElement>('[data-mo-play]');
    if (b) b.textContent = '▶ Posłuchaj';
  }).then((ok) => {
    if (!ok) window.__CM_TOAST__?.('Ten telefon nie ma syntezatora mowy. Zainstaluj „Usługi mowy Google”.');
    else if (btn) btn.textContent = '■ Zatrzymaj';
  });
}

export function mountMorning(el: HTMLElement): void {
  live(el, () => {
    const lines = currentMorning();
    const playing = isSpeaking();
    el.innerHTML = `<div class="row"><h2>Rano w 30 s</h2><span style="display:flex;gap:6px;flex-shrink:0">${canSpeak() ? `<button class="chip" data-mo-play style="min-height:40px">${playing ? '■ Zatrzymaj' : '▶ Posłuchaj'}</button>` : ''}<button class="chip" data-mo-more style="min-height:40px">Więcej ›</button></span></div>
    ${lines.length ? `<ul class="sm" style="margin:8px 0 0;padding-left:18px;color:var(--t);font-size:14px;line-height:1.45">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="sm">Czekam na cenę i ryzyko.</p>'}
    <p class="sm" style="margin:8px 0 0">Krótki skrót do odsłuchania rano. Dodaj widget „Rano w 30 s” na ekran główny: stuknięcie otwiera aplikację i od razu czyta.</p>
    <button class="sbtn" ${navAttr({ page: 'analiza', feat: 'memo' })} style="margin-top:10px;background:transparent">Pełne Memo dnia ›</button>`;
    const b = el.querySelector<HTMLElement>('[data-mo-play]');
    if (b) b.onclick = () => play(b);
    const more = el.querySelector<HTMLElement>('[data-mo-more]');
    if (more) more.onclick = () => { if (b) b.textContent = '▶ Posłuchaj'; openLife(); };
    if (wantPlay && lines.length && getData().price) {
      wantPlay = false;
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      play(b);
    }
  });
}

/** Otwarcie z widgetu: przejdź na Start i przeczytaj, gdy są dane (najwyżej 20 s czekania). */
function openMorning(): void {
  window.__CM_NAV__?.({ page: 'start' });
  wantPlay = true;
  const t0 = Date.now();
  const tick = (): void => {
    const el = document.querySelector<HTMLElement>('[data-feat="morning"]');
    if (!wantPlay) return;
    if (el && getData().price) {
      el.dispatchEvent(new Event('cm-redraw'));
      return;
    }
    if (Date.now() - t0 < 20000) setTimeout(tick, 500);
    else wantPlay = false;
  };
  setTimeout(tick, 300);
}

export function initMorningOpen(): void {
  if (!Capacitor.isNativePlatform()) {
    if (location.hash === '#rano') openMorning();
    return;
  }
  const handle = (d: { open?: string }): void => {
    if (d?.open === 'morning') openMorning();
  };
  void CmWidgets.addListener('open', handle).catch(() => undefined);
  void CmWidgets.takeOpen().then(handle).catch(() => undefined);
}
