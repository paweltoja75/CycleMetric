import { BOT_SOURCES, BOT_TYPES, BotNotPublished, botBase, botSummary, botToken, cachedBot, dayT, loadBot, setBotSource, typeColor, type BotBundle, type BotDecision } from '../../core/botData';
import { MultiChart, type LineSeries } from '../../ui/chart/multiChart';
import { dateUtc, esc, fx, sgn, usd } from '../ui';
import { trendFilter } from '../../math/signals2212';
import { FEE_NOTE, sma100, sthLevel, trendRows } from '../risk/trendView';

/** Punkt odniesienia dla bota, liczony w aplikacji na tych samych świecach (sugestia #252.2). Bot go nie widzi i nie używa. */
function benchHtml(candles: Array<[number, number]>): string {
  if (candles.length < 60) return '';
  const from = candles[0][0], l = sthLevel();
  const sma = trendFilter(candles, sma100(), { from }), sth = l.length && l[0][0] <= from ? trendFilter(candles, l, { from }) : null;
  if (!sma && !sth) return '';
  return `<div class="card"><details><summary class="row" style="min-height:44px;cursor:pointer"><span><b>Prosty filtr trendu jako punkt odniesienia</b><br><span class="sm">liczy aplikacja, nie bot</span></span><span class="chip">porównaj</span></summary>${trendRows(sth, sma)}<p class="sm">Jednorazowy zakup na początku okresu bota, bez dopłat, więc procentów nie porównuj wprost z wynikiem bota z wpłatami. ${FEE_NOTE}</p></details></div>`;
}

/**
 * Podgląd bota CycleMetric (Raporty → Trening i bot). Tylko do oglądania: wykres BTC z kropkami decyzji bota
 * (kupno, dopłata, sprzedaż, czekanie), wynik, turniej strategii i kontrole zasad.
 * Bot korzysta z danych aplikacji, ale niczego w niej nie zmienia ani nie sugeruje (Saz, 18.12.2026).
 */

let src = 'symulacja';
let bundle: BotBundle | null = cachedBot();
let state: 'idle' | 'loading' | 'error' | 'unpublished' = 'idle';

const usdS = (v: number | null | undefined): string => (v == null ? '—' : usd(v));

function decisionRow(r: BotDecision): string {
  return `<details style="border-top:1px solid var(--d);padding:6px 0"><summary class="row" style="min-height:40px;cursor:pointer;gap:8px"><span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${typeColor(r.typ)};margin-right:6px"></span>${esc(dateUtc(dayT(r.data)))} · ${esc(r.typ)}<br><span class="sm">${esc(r.akcja)}</span></span><span class="sm" style="white-space:nowrap">${usdS(r.cena)}</span></summary>
    <p class="sm" style="margin:4px 0 0">${esc(r.uzasadnienie)}${r.zasady ? ` <span class="mut">(${esc(r.zasady)})</span>` : ''}${r.ryzyko != null ? ` · ryzyko ${fx(r.ryzyko, 2)}` : ''}${r.faza ? ` · faza: ${esc(r.faza)}` : ''}</p></details>`;
}

/** Źródło danych bota: adres i opcjonalny token tylko do odczytu (zostaje w telefonie, jak klucz FRED). */
function sourceHtml(): string {
  return `<details style="margin-top:6px"><summary class="sm">Źródło danych bota</summary>
    <label class="sm">Adres plików<input data-bot-base value="${esc(botBase())}" style="width:100%;margin:4px 0"></label>
    <label class="sm">Token tylko do odczytu (opcjonalnie, dla prywatnego źródła)<input data-bot-tok type="password" value="${esc(botToken())}" style="width:100%;margin:4px 0" autocomplete="off"></label>
    <button data-bot-save>Zapisz i pobierz</button><p class="sm">Token zostaje tylko w tym telefonie i nie trafia do kopii zapasowej.</p></details>`;
}

function emptyHtml(): string {
  const why = state === 'loading' ? 'Pobieram wyniki bota…'
    : state === 'error' ? 'Nie udało się pobrać wyników bota. Spróbuję ponownie przy następnym otwarciu.'
    : 'Bot jeszcze nie publikuje swoich wyników. Gdy powstanie publiczny plik z jego decyzjami, zobaczysz tu wykres z kropkami kupna, sprzedaży i czekania oraz jego wynik.';
  return `<div class="card"><div class="row"><h2>Bot CycleMetric</h2><span class="chip">tylko podgląd</span></div><p class="sm" style="margin-top:6px">${why}</p>
    <p class="sm">Bot działa osobno, korzysta z danych tej aplikacji (ryzyko, fazy cyklu) i niczego w niej nie zmienia ani nie podpowiada.</p>${sourceHtml()}</div>`;
}

export function mountBot(el: HTMLElement): void {
  let chart: MultiChart | null = null;
  const render = (): void => {
    const b = bundle;
    if (!b || !b.decisions.length) { chart?.destroy(); chart = null; el.innerHTML = emptyHtml(); return; }
    const have = BOT_SOURCES.filter(([k]) => b.decisions.some((d) => d.zrodlo === k));
    if (!have.some(([k]) => k === src)) src = have[0]?.[0] ?? 'symulacja';
    const sum = botSummary(b.decisions, src);
    const rows = b.decisions.filter((d) => d.zrodlo === src).sort((x, y) => dayT(x.data) - dayT(y.data));
    const meta = Object.fromEntries(b.rankingMeta.map((m) => [m.label, m.value]));
    const last = sum.last;
    el.innerHTML = `<div class="card"><div class="row"><h2>Bot CycleMetric</h2><span class="chip">tylko podgląd</span></div>
      <div class="pills" style="margin-top:6px">${have.map(([k, n]) => `<button data-bs="${k}" class="${k === src ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px;align-items:flex-end"><span><span class="sm">wartość</span><div class="big">${usdS(sum.value)}</div></span><span style="text-align:right"><span class="sm">wpłaty ${usdS(sum.paid)}</span><br><b class="${(sum.gainPct ?? 0) >= 0 ? 'ok' : 'er'}">${sgn(sum.gainPct, 1, '%')}</b></span></div>
      ${last ? `<p class="sm" style="margin:6px 0 0">Ostatnia decyzja ${esc(dateUtc(dayT(last.data)))}: <b>${esc(last.akcja || last.typ)}</b>. ${esc(last.uzasadnienie)}</p>` : ''}
      <p class="sm">Bot działa osobno i korzysta z danych tej aplikacji. Niczego w niej nie zmienia ani nie podpowiada. Dane z ${esc(dateUtc(b.fetchedAt))}.</p>${sourceHtml()}</div>
      <div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Decyzje na wykresie</h2><span class="chip">pinch-zoom</span></div>
      <div data-bot-ch style="padding:0 4px"></div><div class="sm" data-bot-ro style="padding:4px 12px"></div>
      <div class="sm" style="padding:2px 12px;display:flex;flex-wrap:wrap;gap:4px 12px">${BOT_TYPES.filter((t) => sum.counts[t.typ]).map((t) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${t.color};margin-right:4px;vertical-align:middle"></span>${esc(t.label)} (${sum.counts[t.typ]})</span>`).join('')}</div></div>
      ${b.ranking.length ? `<div class="card"><div class="row"><h2>Turniej strategii</h2><span class="chip">${esc(meta['Tygodnie turnieju'] ?? '0')} tyg.</span></div>
        ${b.ranking.map((r) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${r.miejsce}. ${esc(r.strategia)}<br><span class="sm">${r.transakcje} transakcji · koszty ${usdS(r.koszty)}</span></span><span style="text-align:right"><b>${usdS(r.wartosc)}</b><br><span class="sm">${fx(r.na_tle_dca_proc, 0)}% zwykłego DCA</span></span></div>`).join('')}
        ${meta['Zasada uczenia'] ? `<p class="sm">${esc(meta['Zasada uczenia'])}</p>` : ''}</div>` : ''}
      ${b.arena.length ? `<div class="card"><div class="row"><h2>Historia od 2019 (symulacja)</h2><span class="chip">te same wpłaty</span></div>
        ${b.arena.map((r) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${esc(r.bot)}<br><span class="sm">${r.transakcje} transakcji · koszty ${usdS(r.koszty)} · największy spadek ${fx(r.spadek_proc, 0)}%</span></span><span style="text-align:right"><b>${usdS(r.wartosc)}</b><br><span class="sm ${r.zysk >= 0 ? 'ok' : 'er'}">zysk ${usdS(r.zysk)}</span></span></div>`).join('')}</div>` : ''}
      ${benchHtml(b.candles.map((c) => [dayT(c.data), c.zamkniecie] as [number, number]))}
      ${b.checks.length ? `<div class="card"><h2>Kontrole zasad</h2>${b.checks.map((k) => `<div class="row" style="min-height:44px;border-top:1px solid var(--d);gap:8px"><span>${esc(k.kontrola)}<br><span class="sm">${esc(k.opis)}</span></span><span class="chip ${k.stan === 'ok' ? 'ok' : 'wa'}">${esc(k.stan)}</span></div>`).join('')}</div>` : ''}
      <div class="card"><h2>Ostatnie decyzje</h2>${rows.slice(-12).reverse().map(decisionRow).join('')}</div>`;
    el.querySelectorAll<HTMLElement>('[data-bs]').forEach((x) => (x.onclick = () => { src = x.dataset.bs!; render(); el.dispatchEvent(new Event('cm-bot-bind')); }));
    const host = el.querySelector<HTMLElement>('[data-bot-ch]')!;
    const price = b.candles.map((c) => [dayT(c.data), c.zamkniecie] as [number, number]);
    const ser: LineSeries[] = [{ name: 'BTC', color: '#7d8799', pts: price, axis: 'R', width: 1.2, fmt: (v) => usd(v) }];
    for (const t of BOT_TYPES) {
      const pts = rows.filter((r) => r.typ === t.typ && r.cena > 0).map((r) => [dayT(r.data), r.cena] as [number, number]);
      if (pts.length) ser.push({ name: t.label, color: t.color, pts, axis: 'R', colors: pts.map(() => t.color), dotR: t.typ === 'kupno' || t.typ === 'czekaj' ? 3 : 4.5, fmt: (v) => usd(v) });
    }
    chart = new MultiChart(host, ser, { height: 240, xMode: 'time', logR: true, fmtR: (v) => usd(v), readout: el.querySelector<HTMLElement>('[data-bot-ro]') });
  };
  const fetchNow = (force = false): void => {
    if (state === 'loading') return;
    state = 'loading';
    if (!bundle) render();
    loadBot(undefined, force).then((b) => { bundle = b ?? bundle; state = 'idle'; })
      .catch((e) => { state = e instanceof BotNotPublished ? 'unpublished' : 'error'; })
      .finally(() => { if (el.isConnected) { render(); bind(); } });
  };
  const bind = (): void => {
    const save = el.querySelector<HTMLElement>('[data-bot-save]');
    if (save) save.onclick = () => {
      setBotSource(el.querySelector<HTMLInputElement>('[data-bot-base]')!.value, el.querySelector<HTMLInputElement>('[data-bot-tok]')!.value);
      bundle = null; fetchNow(true);
    };
  };
  el.addEventListener('cm-bot-bind', bind);
  render(); bind();
  fetchNow();
}
