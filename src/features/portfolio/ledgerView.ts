import { getData } from '../../core/store';
import { entryKey, parseBinanceCsv, summarize, toCsv, valueHistory } from '../../math/ledger';
import { MultiChart } from '../../ui/chart/multiChart';
import { esc, fx, live, sgn, usd } from '../ui';
import { applyToHold, revertFromHold } from './holdAddView';
import { btcPrice, pxAll } from './holdStore';
import { isOpen } from './kulaGate';
import { DOTS, dotsChart, isPriv } from './kulaPriv';
import { openHoldEdit } from './kulaView';
import { pickFile } from '../../core/pickFile';
import { LEDGER_EVENT, loadLedger, saveLedger } from './ledgerStore';
import { lotsHtml } from './lotsView';

/**
 * Rejestr Kuli Śnieżnej: prawdziwe zakupy i sprzedaże z datą i ceną.
 * Średnia cena, wpłacony kapitał, zysk zrealizowany i niezrealizowany. Oddzielone od symulacji celu.
 */

const load = loadLedger;
const save = saveLedger;

declare global {
  interface Window {
    __CM_PX__?: () => Record<string, number>;
    __CM_TOAST__?: (t: string) => void;
  }
}

const price = (a: string): number | null => (a === 'BTC' ? btcPrice() : pxAll()[a] ?? null);

const today = (): string => new Date().toISOString().slice(0, 10);

async function shareCsv(csv: string): Promise<void> {
  const name = `cyclemetric-rejestr-${today()}.csv`;
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const r = await Filesystem.writeFile({ path: name, data: csv, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: 'Rejestr CycleMetric', url: r.uri });
      return;
    }
  } catch {
    /* web */
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
}

/** Wybór pliku wychodzi poza aplikację, więc Kula się wtedy zamyka. Wpisy zapisują się same, bez kwot na ekranie. */
async function importCsv(): Promise<void> {
  const f = await pickFile('.csv,text/csv,text/plain');
  if (!f) return;
  const { entries, skipped } = parseBinanceCsv(await f.text());
  const list = load();
  const have = new Set(list.map(entryKey));
  const fresh = entries.filter((e) => !have.has(entryKey(e)));
  save([...list, ...fresh]);
  fresh.forEach(applyToHold);
  window.__CM_TOAST__?.(entries.length || skipped ? `Dodano ${fresh.length} transakcji${entries.length - fresh.length ? `, ${entries.length - fresh.length} już było` : ''}${skipped ? `, pominięto ${skipped} (pary bez USD lub inny format)` : ''}.` : 'Nie rozpoznano pliku. Użyj eksportu „Historia transakcji spot” z Binance.');
}

/** Rejestr w trybie prywatnym: same przyciski, bez kwot, dat i ilości. */
const hiddenHtml = (): string => `<div class="card"><div class="row"><h2>Rejestr zakupów</h2><span class="chip">${DOTS}</span></div>${dotsChart()}
  <p class="sm">Tryb prywatny ukrywa zakupy, średnie ceny i wynik. Dodawać nowe wpisy możesz dalej.</p>
  <button class="sbtn" data-lg="add" style="margin-top:10px">+ Dodaj zakup lub sprzedaż</button>
  <button class="sbtn" data-lg="imp" style="margin-top:8px">Import CSV z Binance</button></div>`;

export function mountLedger(el: HTMLElement): void {
  if (!isOpen('kula')) return;
  let list = load();
  let chart: MultiChart | null = null;
  const draw = (): void => {
    list = load();
    chart?.destroy();
    chart = null;
    if (isPriv()) {
      el.innerHTML = hiddenHtml();
      el.querySelector<HTMLElement>('[data-lg=add]')!.onclick = () => openHoldEdit();
      el.querySelector<HTMLElement>('[data-lg=imp]')!.onclick = () => void importCsv();
      return;
    }
    const sums = summarize(list);
    const tot = sums.reduce(
      (s, x) => {
        const p = price(x.a);
        s.val += p != null ? x.qty * p : 0;
        s.cost += x.cost;
        s.real += x.realized;
        s.inv += x.invested;
        return s;
      },
      { val: 0, cost: 0, real: 0, inv: 0 },
    );
    const unreal = tot.val - tot.cost;
    el.innerHTML = `<div class="card"><div class="row"><h2>Rejestr zakupów</h2><span class="chip">${list.length} wpisów</span></div>
    <p class="sm">Prawdziwe transakcje z datą i ceną. Każdy wpis od razu zmienia ilość i średnią cenę w Kuli Śnieżnej.</p>
    ${list.length ? `<div class="grid" style="grid-template-columns:1fr 1fr;margin-top:8px"><div class="m"><span class="l">Wartość</span><b style="font-size:18px">${usd(tot.val)}</b><span class="sm">koszt ${usd(tot.cost)}</span></div><div class="m"><span class="l">Niezrealizowany</span><b style="font-size:18px" class="${unreal >= 0 ? 'ok' : 'er'}">${unreal >= 0 ? '+' : '−'}${usd(Math.abs(unreal))}</b><span class="sm">${tot.cost > 0 ? sgn((unreal / tot.cost) * 100, 1, '%') : '—'} · zrealiz. ${usd(tot.real)}</span></div></div>` : ''}
    ${sums
      .map((s) => {
        const p = price(s.a);
        const pnl = p != null && s.avg ? (p / s.avg - 1) * 100 : null;
        return `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span><b>${esc(s.a)}</b> ${fx(s.qty, s.qty < 10 ? 6 : 2)}<br><span class="sm">śr. cena ${s.avg ? usd(s.avg) : '—'} · ${s.buys} kup. / ${s.sells} sprz.</span></span><span style="text-align:right"><b>${p != null ? usd(s.qty * p) : 'brak wyceny'}</b><br><span class="sm ${pnl == null ? '' : pnl >= 0 ? 'ok' : 'er'}">${pnl == null ? '—' : sgn(pnl, 1, '%')}</span></span></div>`;
      })
      .join('')}
    ${(() => {
      const b = sums.find((x) => x.a === 'BTC' && x.avg);
      const rp = getData().onchain?.series['realized-price'];
      const rpv = rp && rp.length ? rp[rp.length - 1][1] : null;
      if (!b?.avg || rpv == null) return '';
      const d = (b.avg / rpv - 1) * 100;
      return `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Twoja średnia BTC a cena realizowana<br><span class="sm">${d <= 0 ? 'Kupujesz taniej niż przeciętny posiadacz w sieci.' : 'Twoja średnia jest nad kosztem bazowym sieci.'} Cena realizowana ${usd(rpv)} (BGeometrics).</span></span><b class="${d <= 0 ? 'ok' : ''}">${sgn(d, 0, '%')}</b></div>`;
    })()}
    ${lotsHtml(list, price)}
    <div data-lg-ch style="margin:8px -12px 0"></div>
    <button class="sbtn" data-lg="add" style="margin-top:10px">+ Dodaj zakup lub sprzedaż</button>
    <p class="sm">Zakupy wpisujesz w jednym miejscu: „Edytuj aktywa i cel”. Stamtąd trafiają tutaj i do sumy aktywów.</p>
    ${list.length ? `<details style="margin-top:10px"><summary>Wszystkie wpisy</summary>${[...list]
      .sort((x, y) => (x.d < y.d ? 1 : -1))
      .map((e) => `<div class="row sm" style="min-height:44px;border-top:1px solid var(--d)"><span>${esc(e.d)} · <b style="color:${e.side === 'buy' ? 'var(--ok,#22c55e)' : 'var(--er,#ef4444)'}">${e.side === 'buy' ? 'kupno' : 'sprzedaż'}</b> ${fx(e.q, 6)} ${esc(e.a)} po ${usd(e.p)}${e.note ? '<br>' + esc(e.note) : ''}</span><button class="ib" data-del="${esc(e.id)}" aria-label="Usuń wpis">✕</button></div>`)
      .join('')}</details>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px"><button class="sbtn" data-lg="csv">Eksport CSV</button></div>
    <p class="sm">Usunięcie wpisu cofa go też w Kuli Śnieżnej.</p>` : ''}
    <button class="sbtn" data-lg="imp" style="margin-top:8px">Import CSV z Binance</button>
    <p class="sm">Binance → Zlecenia → Historia transakcji spot → Eksport. Wczytujemy pary w USDT, USDC i FDUSD. Powtórzone wiersze są pomijane. Plik zostaje na telefonie.</p></div>`;

    const btc = valueHistory(list, 'BTC', getData().closes as Array<[number, number]>);
    const chEl = el.querySelector<HTMLElement>('[data-lg-ch]');
    if (chEl && btc.length > 1) {
      chart = new MultiChart(chEl, [
        { name: 'Wartość BTC', color: '#f59e0b', pts: btc.map((r) => [r[0], r[1]]), axis: 'R', fmt: (v) => usd(v) },
        { name: 'Wpłacony koszt', color: '#94a3b8', pts: btc.map((r) => [r[0], r[2]]), axis: 'R', dash: [5, 4], fmt: (v) => usd(v) },
      ], { height: 170, xMode: 'time', fmtR: (v) => usd(v) });
    }

    el.querySelector<HTMLElement>('[data-lg=add]')!.onclick = () => openHoldEdit();
    el.querySelectorAll<HTMLElement>('[data-del]').forEach(
      (b) =>
        (b.onclick = () => {
          if (b.dataset.sure !== '1') {
            b.dataset.sure = '1';
            b.textContent = 'Usuń?';
            return;
          }
          const gone = list.find((x) => x.id === b.dataset.del);
          list = list.filter((x) => x.id !== b.dataset.del);
          save(list);
          if (gone) revertFromHold(gone);
          draw();
        }),
    );
    const csv = el.querySelector<HTMLElement>('[data-lg=csv]');
    if (csv) csv.onclick = () => void shareCsv(toCsv(list));
    el.querySelector<HTMLElement>('[data-lg=imp]')!.onclick = () => void importCsv();
  };
  const onL = (): void => {
    if (!el.isConnected) return window.removeEventListener(LEDGER_EVENT, onL);
    draw();
  };
  window.addEventListener(LEDGER_EVENT, onL);
  live(el, () => {
    draw();
  });
}
