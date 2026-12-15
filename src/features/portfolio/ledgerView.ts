import { getData } from '../../core/store';
import { entryKey, parseBinanceCsv, summarize, toCsv, valueHistory, type LedgerEntry } from '../../math/ledger';
import { dcaStreak, dcaSuggestion, type DcaSuggestion } from '../../math/dcaPlan';
import { MultiChart } from '../../ui/chart/multiChart';
import { esc, fx, live, sgn, usd } from '../ui';

/**
 * Rejestr Kuli Śnieżnej: prawdziwe zakupy i sprzedaże z datą i ceną.
 * Średnia cena, wpłacony kapitał, zysk zrealizowany i niezrealizowany. Oddzielone od symulacji celu.
 */

const KEY = 'cm_ledger_v1';

function load(): LedgerEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as LedgerEntry[];
    return Array.isArray(v) ? v.filter((e) => e && typeof e.a === 'string' && e.q > 0) : [];
  } catch {
    return [];
  }
}

function save(list: LedgerEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    window.__CM_TOAST__?.('Brak miejsca w pamięci telefonu');
  }
}

declare global {
  interface Window {
    __CM_PX__?: () => Record<string, number>;
    __CM_TOAST__?: (t: string) => void;
  }
}

const price = (a: string): number | null => {
  if (a === 'BTC') {
    const c = getData().closes;
    const px = window.__CM_PX__?.().BTC;
    return px ?? (c.length ? c[c.length - 1][1] : null);
  }
  return window.__CM_PX__?.()[a] ?? null;
};

const num = (s: string): number => Number(String(s).replace(/\s/g, '').replace(',', '.'));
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

const lsNum = (k: string, d: number): number => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? 'null');
    return typeof v === 'number' && Number.isFinite(v) ? v : d;
  } catch {
    return d;
  }
};

function todaySuggestion(): DcaSuggestion | null {
  const r = getData().risk;
  const p = price('BTC');
  if (r == null || p == null) return null;
  let hold = 0;
  try {
    hold = (JSON.parse(localStorage.getItem('cm_hold') ?? '[]') as Array<{ t: string; a: number }>).find((h) => h.t === 'BTC')?.a ?? 0;
  } catch {
    /* brak */
  }
  return dcaSuggestion(r, p, { base: lsNum('cm_base', 100), sellBase: lsNum('cm_sb', 100), sellPct: lsNum('cm_sp', 0), hold });
}

export function mountLedger(el: HTMLElement): void {
  let list = load();
  let open = false;
  let pre: { side: 'buy' | 'sell'; q: string; note: string } | null = null;
  let chart: MultiChart | null = null;
  const draw = (): void => {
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
    const assets = [...new Set(['BTC', ...Object.keys(window.__CM_PX__?.() ?? {}), ...list.map((e) => e.a)])];
    el.innerHTML = `<div class="card"><div class="row"><h2>Rejestr zakupów</h2><span class="chip">${list.length} wpisów</span></div>
    <p class="sm">Prawdziwe transakcje z datą i ceną. Średnia cena i wynik liczą się same. Symulacja celu powyżej się z nimi nie miesza.</p>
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
    <div data-lg-ch style="margin:8px -12px 0"></div>
    ${(() => {
      const sg = todaySuggestion();
      const st = dcaStreak(list.filter((e) => e.side === 'buy' && e.a === 'BTC').map((e) => e.d));
      if (!sg) return '';
      return `<div style="margin-top:10px;padding:10px;border:1px solid var(--b);border-radius:12px"><div class="row"><b>Dynamic DCA dziś</b><span class="chip ${sg.side === 'buy' ? 'ok' : sg.side === 'sell' ? 'er' : ''}">${esc(sg.label)}</span></div>
        <div class="sm" style="margin-top:4px">${sg.side === 'hold' ? 'Ryzyko w strefie HOLD: według planu dziś nic nie robisz.' : `${sg.side === 'buy' ? 'Kupno' : 'Sprzedaż'} ok. ${usd(sg.usd)} = ${fx(sg.qty, 6)} BTC po ${usd(price('BTC'))}.`}</div>
        <div class="sm">Zakupy BTC w 90 dni: <b>${st.recent}</b>${st.sinceLast == null ? '' : ` · ostatni ${st.sinceLast} dni temu`}</div>
        ${sg.side === 'hold' ? '' : `<button class="sbtn" data-lg="pre" style="margin-top:8px">Wpisz sugestię do formularza</button>`}</div>`;
    })()}
    <button class="sbtn" data-lg="add" style="margin-top:10px">${open ? 'Zwiń formularz' : '+ Dodaj wpis'}</button>
    ${open ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
      <input class="fld" style="margin:0" type="date" data-f="d" value="${today()}" aria-label="Data">
      <select class="fld" style="margin:0" data-f="side" aria-label="Typ"><option value="buy">Kupno</option><option value="sell" ${pre?.side === 'sell' ? 'selected' : ''}>Sprzedaż</option></select>
      <select class="fld" style="margin:0" data-f="a" aria-label="Aktywo">${assets.map((a) => `<option>${esc(a)}</option>`).join('')}</select>
      <input class="fld" style="margin:0" inputmode="decimal" data-f="q" placeholder="Ilość" value="${pre ? pre.q : ''}" aria-label="Ilość">
      <input class="fld" style="margin:0" inputmode="decimal" data-f="p" placeholder="Cena USD" value="${price('BTC') ? Math.round(price('BTC') as number) : ''}" aria-label="Cena za sztukę w USD">
      <input class="fld" style="margin:0" inputmode="decimal" data-f="fee" placeholder="Opłata USD" aria-label="Opłata w USD">
      <input class="fld" style="margin:0;grid-column:1/3" data-f="note" placeholder="Notatka (opcjonalnie)" value="${pre ? esc(pre.note) : ''}" aria-label="Notatka">
      <button class="sbtn" data-lg="save" style="grid-column:1/3">Zapisz wpis</button></div>` : ''}
    ${list.length ? `<details style="margin-top:10px"><summary>Wszystkie wpisy</summary>${[...list]
      .sort((x, y) => (x.d < y.d ? 1 : -1))
      .map((e) => `<div class="row sm" style="min-height:44px;border-top:1px solid var(--d)"><span>${esc(e.d)} · <b style="color:${e.side === 'buy' ? 'var(--ok,#22c55e)' : 'var(--er,#ef4444)'}">${e.side === 'buy' ? 'kupno' : 'sprzedaż'}</b> ${fx(e.q, 6)} ${esc(e.a)} po ${usd(e.p)}${e.note ? '<br>' + esc(e.note) : ''}</span><button class="ib" data-del="${esc(e.id)}" aria-label="Usuń wpis">✕</button></div>`)
      .join('')}</details>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px"><button class="sbtn" data-lg="csv">Eksport CSV</button><button class="sbtn" data-lg="sync" style="grid-column:1/3">Ustaw w aktywach</button></div>
    <p class="sm">„Ustaw w aktywach” przepisuje ilości i średnie ceny z rejestru do Kuli Śnieżnej. Rejestr jest też w kopii zapasowej JSON.</p>` : ''}
    <button class="sbtn" data-lg="imp" style="margin-top:8px">Import CSV z Binance</button><input type="file" accept=".csv,text/csv,text/plain" data-lg="file" hidden>
    <p class="sm">Binance → Zlecenia → Historia transakcji spot → Eksport. Wczytujemy pary w USDT, USDC i FDUSD. Powtórzone wiersze są pomijane. Plik zostaje na telefonie.</p></div>`;

    const btc = valueHistory(list, 'BTC', getData().closes as Array<[number, number]>);
    const chEl = el.querySelector<HTMLElement>('[data-lg-ch]');
    if (chEl && btc.length > 1) {
      chart = new MultiChart(chEl, [
        { name: 'Wartość BTC', color: '#f59e0b', pts: btc.map((r) => [r[0], r[1]]), axis: 'R', fmt: (v) => usd(v) },
        { name: 'Wpłacony koszt', color: '#94a3b8', pts: btc.map((r) => [r[0], r[2]]), axis: 'R', dash: [5, 4], fmt: (v) => usd(v) },
      ], { height: 170, xMode: 'time', fmtR: (v) => usd(v) });
    } else chart = null;

    const preBtn = el.querySelector<HTMLElement>('[data-lg=pre]');
    if (preBtn)
      preBtn.onclick = () => {
        const sg = todaySuggestion();
        if (!sg || sg.side === 'hold') return;
        pre = { side: sg.side, q: sg.qty.toFixed(6), note: `Dynamic DCA ${sg.label.toLowerCase()} (ryzyko ${fx(getData().risk, 2)})` };
        open = true;
        draw();
      };
    el.querySelector<HTMLElement>('[data-lg=add]')!.onclick = () => {
      open = !open;
      if (!open) pre = null;
      draw();
    };
    const sv = el.querySelector<HTMLElement>('[data-lg=save]');
    if (sv)
      sv.onclick = () => {
        const f = (k: string) => (el.querySelector(`[data-f=${k}]`) as HTMLInputElement).value;
        const e: LedgerEntry = { id: Math.random().toString(36).slice(2, 10), d: f('d') || today(), a: f('a'), side: f('side') === 'sell' ? 'sell' : 'buy', q: num(f('q')), p: num(f('p')), fee: num(f('fee')) || 0, note: f('note').trim() || undefined };
        if (!(e.q > 0) || !(e.p > 0)) return window.__CM_TOAST__?.('Wpisz ilość i cenę większe od zera');
        list = [...list, e];
        save(list);
        open = false;
        pre = null;
        window.__CM_TOAST__?.('Wpis zapisany');
        draw();
      };
    el.querySelectorAll<HTMLElement>('[data-del]').forEach(
      (b) =>
        (b.onclick = () => {
          if (b.dataset.sure !== '1') {
            b.dataset.sure = '1';
            b.textContent = 'Usuń?';
            return;
          }
          list = list.filter((x) => x.id !== b.dataset.del);
          save(list);
          draw();
        }),
    );
    const csv = el.querySelector<HTMLElement>('[data-lg=csv]');
    if (csv) csv.onclick = () => void shareCsv(toCsv(list));
    const file = el.querySelector<HTMLInputElement>('[data-lg=file]');
    const imp = el.querySelector<HTMLElement>('[data-lg=imp]');
    if (imp && file) {
      imp.onclick = () => file.click();
      file.onchange = async () => {
        const f = file.files?.[0];
        if (!f) return;
        const { entries, skipped } = parseBinanceCsv(await f.text());
        const have = new Set(list.map(entryKey));
        const fresh = entries.filter((e) => !have.has(entryKey(e)));
        list = [...list, ...fresh];
        save(list);
        draw();
        window.__CM_TOAST__?.(entries.length || skipped ? `Dodano ${fresh.length} transakcji${entries.length - fresh.length ? `, ${entries.length - fresh.length} już było` : ''}${skipped ? `, pominięto ${skipped} (pary bez USD lub inny format)` : ''}.` : 'Nie rozpoznano pliku. Użyj eksportu „Historia transakcji spot” z Binance.');
      };
    }
    const sync = el.querySelector<HTMLElement>('[data-lg=sync]');
    if (sync)
      sync.onclick = () => {
        if (sync.dataset.sure !== '1') {
          sync.dataset.sure = '1';
          sync.textContent = 'Na pewno? Dotknij jeszcze raz';
          return;
        }
        let hold: Array<{ t: string; a: number; c?: number }> = [];
        try {
          hold = JSON.parse(localStorage.getItem('cm_hold') ?? '[]');
        } catch {
          hold = [];
        }
        for (const s of summarize(list)) {
          const h = hold.find((x) => x.t === s.a);
          if (h) {
            h.a = s.qty;
            h.c = s.avg ?? undefined;
          } else hold.push({ t: s.a, a: s.qty, c: s.avg ?? undefined });
        }
        localStorage.setItem('cm_hold', JSON.stringify(hold));
        window.__CM_TOAST__?.('Aktywa zaktualizowane. Odświeżam…');
        setTimeout(() => location.reload(), 700);
      };
  };
  live(el, () => {
    if (el.contains(document.activeElement) && open) return; // nie przerywaj wpisywania
    draw();
  });
  void chart;
}
