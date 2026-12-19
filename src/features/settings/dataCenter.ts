import { cachedCbbi, cachedWooCvdd } from '../../core/chainExtra';
import { APP_LABEL } from './changelogView';
import { Capacitor } from '@capacitor/core';
import { MACRO_SERIES } from '../../core/macroData';
import { getData } from '../../core/store';
import { allEvents } from '../macro/events';
import { esc } from '../ui';

/**
 * Centrum stanu danych: każde źródło z czasem pobrania, datą ostatniej obserwacji,
 * statusem i powodem opóźnienia, napisanym słowami (nie tylko kolorem).
 */

export type Status = 'ok' | 'stale' | 'cache' | 'off' | 'err';
export interface SourceRow { name: string; status: Status; detail: string; why: string }

const DAY = 86_400_000;
const LAG: Record<'D' | 'W' | 'M' | 'Q', number> = { D: 10, W: 16, M: 50, Q: 130 };
const d = (t?: number) => (t ? new Date(t).toLocaleDateString('pl-PL') : '—');
const dt = (t?: number) => (t ? new Date(t).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const cacheAt = (k: string): number | undefined => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null') as { at?: number } | null;
    return v?.at;
  } catch {
    return undefined;
  }
};

/** Status serii po dacie ostatniej obserwacji i tolerancji publikacji. */
export function lagStatus(lastObs: number | undefined, tolDays: number, now = Date.now()): Status {
  if (!lastObs) return 'err';
  return now - lastObs > tolDays * DAY ? 'stale' : 'ok';
}

export function sources(now = Date.now()): SourceRow[] {
  const D = getData();
  const out: SourceRow[] = [];
  const lastC = D.closes.length ? D.closes[D.closes.length - 1][0] : undefined;
  out.push({ name: 'Cena BTC · Binance', status: D.live ? lagStatus(lastC, 2, now) : D.closes.length ? 'cache' : 'err', detail: `ostatnia świeca ${d(lastC)}`, why: D.live ? 'Na żywo, bez klucza.' : 'Brak połączenia: pokazuję ostatni zapis z telefonu.' });
  const first = D.closes.length ? D.closes[0][0] : undefined;
  out.push({ name: 'Historia 2011–2017 · Bitstamp', status: first && first < Date.UTC(2012, 0, 1) ? 'ok' : 'err', detail: `od ${d(first)}`, why: 'Dzienne świece sprzed Binance, potrzebne do modeli i cykli.' });

  const m = D.macro ?? {};
  let ok = 0, stale = 0, miss = 0, cached = 0, fetched = 0;
  const staleNames: string[] = [];
  for (const s of MACRO_SERIES) {
    const x = m[s.id];
    if (!x || !x.pts.length) { miss++; continue; }
    fetched = Math.max(fetched, x.fetchedAt);
    if (!x.ok) cached++;
    if (lagStatus(x.pts[x.pts.length - 1][0], LAG[s.freq], now) === 'stale') { stale++; staleNames.push(s.name); } else ok++;
  }
  out.push({
    name: `Makro · FRED (${MACRO_SERIES.length} serii)`, status: miss === MACRO_SERIES.length ? 'err' : cached ? 'cache' : stale ? 'stale' : 'ok',
    detail: `${ok} aktualnych, ${stale} opóźnionych, ${miss} brak · pobrane ${dt(fetched || undefined)}`,
    why: stale ? `Opóźnione: ${staleNames.slice(0, 4).join(', ')}${staleNames.length > 4 ? '…' : ''}. FRED publikuje dzienne serie z 1–7 dniami opóźnienia, miesięczne po 2–6 tygodniach.` : 'Bez klucza (fredgraph.csv), odświeżane co 3 godziny.',
  });

  const oc = D.onchain;
  const ocLast = oc?.series['nupl']?.slice(-1)[0]?.[0];
  out.push({ name: 'On-chain i ETF · BGeometrics', status: !oc ? 'err' : !oc.ok ? 'cache' : lagStatus(ocLast, 4, now), detail: `pobrane ${dt(oc?.fetchedAt)} · ostatni dzień ${d(ocLast)}`, why: 'Darmowy plan: ok. 15 zapytań dziennie, dlatego zapis na dobę.' });

  const cm = cacheAt('cm_rcap_v2');
  let cmLast: number | undefined;
  try {
    const v = JSON.parse(localStorage.getItem('cm_rcap_v2') || 'null') as { rprice?: Array<{ t: number }>; note?: string } | null;
    cmLast = v?.rprice?.slice(-1)[0]?.t;
  } catch {
    /* brak */
  }
  out.push({ name: 'Cena realizowana · CoinMetrics', status: !cm ? 'off' : lagStatus(cmLast, 5, now), detail: cm ? `pobrane ${dt(cm)} · ostatni dzień ${d(cmLast)}` : 'pobiera się po włączeniu wskaźnika w Chart Lab', why: cmLast && now - cmLast > 5 * DAY ? 'API niedostępne, użyto archiwum CSV z GitHuba, które jest aktualizowane rzadko.' : 'Community API, od 2011 r., bez klucza.' });

  const X = D.ext;
  out.push({ name: 'Fear & Greed · alternative.me', status: X?.fng ? 'ok' : 'err', detail: X?.fng ? `${X.fng.value}/100 · ${X.fng.label}` : 'brak odczytu', why: 'Odświeżane raz dziennie przez dostawcę.' });
  out.push({ name: 'Sieć BTC · mempool.space', status: X?.chain ? 'ok' : 'err', detail: X?.chain ? `blok ${X.chain.height.toLocaleString('pl-PL')}` : 'brak odczytu', why: 'Wysokość bloku, hashrate i opłaty na żywo.' });
  out.push({ name: 'Dominacja · CoinGecko', status: X?.dom != null ? 'ok' : 'err', detail: X?.dom != null ? `${X.dom.toFixed(1).replace('.', ',')}%` : 'brak odczytu', why: 'Darmowe API daje tylko bieżącą wartość, bez historii.' });
  const lev = cacheAt('cm_lev_v1');
  out.push({ name: 'Dźwignia · Binance Futures', status: lev ? (now - lev < DAY ? 'ok' : 'cache') : 'off', detail: lev ? `pobrane ${dt(lev)}` : 'pobiera się po otwarciu Sentymentu albo Startu w trybie Dense', why: 'Finansowanie, otwarte pozycje, long/short. Zapis na 15 minut.' });
  const wiki = cacheAt('cm_wiki_v1');
  out.push({ name: 'Zainteresowanie · Wikipedia', status: wiki ? (now - wiki < 2 * DAY ? 'ok' : 'cache') : 'off', detail: wiki ? `pobrane ${dt(wiki)}` : 'pobiera się w trybie Dense', why: 'Wyświetlenia artykułu „Bitcoin”, publiczny zamiennik Google Trends.' });
  const lastEv = allEvents().slice(-1)[0]?.t;
  out.push({ name: 'Kalendarz makro', status: lastEv && lastEv - now > 60 * DAY ? 'ok' : 'stale', detail: `terminy do ${d(lastEv)}`, why: lastEv && lastEv - now > 60 * DAY ? 'Oficjalne terminy Fed, BLS i BEA wpisane w aplikację.' : 'Kończą się wpisane terminy: dodaj klucz FRED albo zaktualizuj aplikację.' });
  const woo = cachedWooCvdd();
  const wooLast = woo?.pts.at(-1)?.[0];
  out.push({ name: 'CVDD · Willy Woo (woocharts.com)', status: !woo ? 'off' : lagStatus(wooLast, 5, now), detail: woo ? `pobrane ${dt(woo.at)} · ostatni dzień ${d(wooLast)}` : 'pobiera się po otwarciu Obserwacji dna albo Memo dnia', why: 'Gotowe CVDD od autora wskaźnika, darmowy otwarty plik (czyta go też indeks CBBI). Zapas: przybliżenie z CoinMetrics.' });
  const cb = cachedCbbi();
  const cbLast = cb?.pts.at(-1)?.[0];
  out.push({ name: 'CBBI · colintalkscrypto.com', status: !cb ? 'off' : lagStatus(cbLast, 4, now), detail: cb ? `${Math.round(cb.pts.at(-1)![1])}/100 · ostatni dzień ${d(cbLast)}` : 'pobiera się po otwarciu Obserwacji dna albo Memo dnia', why: 'Indeks 9 wskaźników szczytu z pełną historią, darmowy plik twórców CBBI.' });
  if (localStorage.getItem('cm_bitbo_key')) out.push({ name: 'Bitbo CVDD (opcjonalnie)', status: 'ok', detail: 'klucz zapisany w telefonie', why: 'Płatny klucz, niepotrzebny: darmowe CVDD daje Willy Woo.' });
  out.push({ name: 'Widgety i powiadomienia', status: Capacitor.isNativePlatform() ? 'ok' : 'off', detail: Capacitor.isNativePlatform() ? 'Android' : 'tylko w aplikacji na telefonie', why: 'Widgety same odświeżają cenę co 30 min, reszta przy otwarciu aplikacji.' });
  return out;
}

const LABEL: Record<Status, [string, string]> = { ok: ['Aktualne', 'ok'], stale: ['Opóźnione', 'wa'], cache: ['Z zapisu', 'wa'], off: ['Wyłączone', ''], err: ['Brak danych', 'er'] };

export function mountDataCenter(el: HTMLElement): void {
  const rows = sources();
  const bad = rows.filter((r) => r.status === 'err' || r.status === 'stale').length;
  el.innerHTML = `<p class="sm">${bad ? `${bad} źródeł wymaga uwagi.` : 'Wszystkie włączone źródła działają.'} Dotknij źródła, żeby zobaczyć powód.</p>` +
    rows.map((r) => `<details class="rw" style="border-top:1px solid var(--d)"><summary style="min-height:52px"><span><b>${esc(r.name)}</b><br><span class="sm">${esc(r.detail)}</span></span><span class="chip ${LABEL[r.status][1]}">${LABEL[r.status][0]}</span></summary><p class="sm">${esc(r.why)}</p></details>`).join('') +
    `<p class="sm" style="margin-top:8px">Wersja aplikacji: <b>${esc(APP_LABEL)}</b>. Lista zmian: Więcej → Co nowego.</p>`;
}
