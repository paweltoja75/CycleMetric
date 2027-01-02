import { hashVolSeries } from '../../math/cycleMetrics';
import { stableDominance, stableDomSignal } from '../../math/stablecoins';
import { getData } from '../../core/store';
import { difficultyState } from '../../math/signals0201';
import { cachedDifficulty, cachedHashrate, cachedStables, loadHashrate, loadStables } from '../../core/chainExtra';
import { hashRibbons } from '../../math/hashRibbons';
import { pctOver, type Point } from '../../math/stats';
import { MultiChart } from '../../ui/chart/multiChart';
import { DAY, dateUtc, fx, live, sgn, usd } from '../ui';
import { loadProtocol } from '../../core/protocolData';
import { protocolHtml } from './trendView';
import { blockSubsidy, breakEvenSeries } from '../../math/signals2412';
import { HALVINGS } from '../../math/cycleStats';

let protoOpen = false;

/** Hash Ribbons (mempool.space) i podaż stablecoinów (DefiLlama) w zakładce On-chain. */
/** Zmienność hashrate 30 dni i jej miejsce w historii (sugestia #162). Skoki zmienności = niepewność górników. */
function volRow(pts: Point[]): string {
  const v = hashVolSeries(pts);
  if (v.length < 60) return '';
  const now = v[v.length - 1][1];
  const pct = v.filter((p) => p[1] < now).length / v.length;
  return `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Zmienność hashrate (30 dni)<br><span class="sm">wyżej niż w ${Math.round(pct * 100)}% historii · ${pct >= 0.8 ? 'górnicy pod presją albo zmiana trudności: dokłada się do ryzyka kapitulacji' : 'spokojna sieć'} · darmowy zamiennik wskaźnika CryptoQuant</span></span><b>${fx(now, 1)}%</b></div>`;
}

/** Próg opłacalności kopania na samym prądzie (sugestie #160, #169): darmowy odpowiednik „Miner Cost Impact”. */
function powerRow(pts: Point[]): string {
  const kwh = getData().macro?.APU000072610?.pts ?? [], H = HALVINGS.map((h) => h.t);
  const s = breakEvenSeries(getData().closes, pts, kwh, H), l = s[s.length - 1], e = kwh[kwh.length - 1];
  if (!l || !e) return '';
  const yr = pctOver(kwh, 365), be = pctOver(s, 365);
  return `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Próg opłacalności koparek (prąd)<br><span class="sm">Przy domowej cenie prądu w USA (${fx(e[1], 3)} USD/kWh) nagroda ${fx(blockSubsidy(H, Date.now()), 3)} BTC pokrywa rachunek koparce, która zużywa najwyżej ${fx(l[1], 1)} J/TH.${yr == null || be == null ? '' : `<br>Rok do roku: prąd ${sgn(yr, 0, '%')}, próg ${sgn(be, 0, '%')}.`}<br>Im niżej, tym więcej maszyn traci. Przy prądzie dwa razy tańszym próg jest dwa razy wyższy. Teksas (ERCOT) nie ma darmowych danych, stąd średnia USA.</span></span><b style="white-space:nowrap">${fx(l[1], 1)} J/TH</b></div>`;
}

/** Trudność wydobycia (sugestie #333.1, #339): korekta co ok. 2 tygodnie, duże spadki = kopacze wyłączają maszyny. */
let hrMode: 'hash' | 'diff' = 'hash';
function diffRow(): string {
  const s = difficultyState(cachedDifficulty()?.pts ?? []);
  if (!s) return '';
  const l = s.drops[s.drops.length - 1];
  return `<div class="row" style="min-height:48px;border-top:1px solid var(--d)"><span>Trudność wydobycia<br><span class="sm">ostatnia korekta ${sgn(s.lastCh, 1, '%')} (${dateUtc(s.lastAt)})${s.yoy == null ? '' : ` · rok ${sgn(s.yoy, 0, '%')}`}. ${l ? `Spadki o 5% i więcej w 3 latach: ${s.drops.length}, ostatni ${dateUtc(l[0])} (${sgn(l[1], 1, '%')}).` : 'W 3 latach bez spadku o 5% i więcej.'} ${s.lastCh <= -5 ? 'Kopacze wyłączają maszyny: presja na sprzedaż, zwykle bliżej dna niż szczytu.' : s.yoy != null && s.yoy < 0 ? 'Niżej niż rok temu, co zdarza się rzadko: kopacze są pod presją.' : 'Kopacze nie uciekają z sieci.'}</span></span><b style="white-space:nowrap">${fx(s.now, 0)} T</b></div>`;
}

export function mountHashRibbons(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Hash Ribbons</h2><span class="chip">mempool.space</span></div>
  <div class="pills" style="padding:0 12px">${([['hash', 'Moc sieci'], ['diff', 'Trudność']] as const).map(([k, l]) => `<button data-hrm="${k}" class="${k === hrMode ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div data-hr-t style="padding:0 12px"></div><div data-hr-ch style="padding:0 4px"></div><div class="sm" data-hr-ro style="padding:4px 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak czytać</summary><p class="sm">Średnia 30-dniowa hashrate pod 60-dniową oznacza kapitulację górników: wyłączają maszyny i sprzedają BTC. Powrót 30D nad 60D kończy kapitulację. W przeszłości takie odbicia wypadały blisko dołków (np. 01.2019, 08.2022, 01.2023). Koncepcja publiczna (Charles Edwards), liczona tu z danych mempool.space. Kontekst, nie sygnał.</p></details><div data-hr-proto style="padding:0 12px"></div></div>`;
  const proto = el.querySelector<HTMLElement>('[data-hr-proto]')!;
  void loadProtocol().then(() => {
    proto.innerHTML = protocolHtml(protoOpen);
    proto.querySelector('[data-hr-p]')?.addEventListener('toggle', (e) => { protoOpen = (e.currentTarget as HTMLDetailsElement).open; });
  });
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-hr-ch]')!, [], { height: 200, xMode: 'time', fmtL: (v) => fx(v, 0) + ' EH/s', readout: el.querySelector<HTMLElement>('[data-hr-ro]'), view: [Date.now() - 3 * 365 * DAY, Date.now() + 20 * DAY] });
  let pts: Point[] = cachedHashrate()?.pts ?? [];
  const draw = (): void => {
    const r = pts.length ? hashRibbons(pts) : null;
    const t = el.querySelector<HTMLElement>('[data-hr-t]')!;
    if (!r) {
      t.innerHTML = '<p class="sm">Pobieram historię hashrate…</p>';
      return;
    }
    const f = r.fast[r.fast.length - 1][1], s = r.slow[r.slow.length - 1][1];
    const lab = r.state === 'capitulation' ? ['Kapitulacja górników', 'wa'] : r.state === 'recovery' ? ['Odbicie po kapitulacji', 'ok'] : ['Normalnie', ''];
    t.innerHTML = `<div class="row" style="min-height:44px"><span>Stan<br><span class="sm">30D ${fx(f, 0)} / 60D ${fx(s, 0)} EH/s</span></span><span class="chip ${lab[1]}">${lab[0]}</span></div>
    <div class="sm">${r.since ? `Ostatnia zmiana: ${dateUtc(r.since)}.` : ''}${r.lastBuy ? ` Ostatnie odbicie 30D nad 60D: ${dateUtc(r.lastBuy)}.` : ''}</div>${diffRow()}${volRow(pts)}${powerRow(pts)}`;
    chart.setOptions({ fmtL: (v) => fx(v, 0) + (hrMode === 'diff' ? ' T' : ' EH/s') });
    const df = cachedDifficulty()?.pts ?? [];
    if (hrMode === 'diff') chart.setSeries([{ name: 'Trudność', color: '#38bdf8', pts: df, axis: 'L', width: 2, fmt: (v) => fx(v, 1) + ' T' }, { name: 'BTC', color: '#f59e0b', pts: df.length ? getData().closes.filter((p) => p[0] >= df[0][0]) : [], axis: 'R', fmt: (v) => usd(v) }]);
    else chart.setSeries([
      { name: '30D', color: '#38bdf8', pts: r.fast, axis: 'L', width: 2, fmt: (v) => fx(v, 0) + ' EH/s' },
      { name: '60D', color: '#f59e0b', pts: r.slow, axis: 'L', fmt: (v) => fx(v, 0) + ' EH/s' },
    ]);
  };
  el.querySelectorAll<HTMLElement>('[data-hrm]').forEach((b) => (b.onclick = () => { hrMode = b.dataset.hrm as typeof hrMode; el.querySelectorAll('[data-hrm]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  void loadHashrate().then((d) => {
    if (d) pts = d.pts;
    else el.querySelector<HTMLElement>('[data-hr-t]')!.innerHTML = '<p class="sm">mempool.space nie odpowiada. Spróbuję przy następnym otwarciu.</p>';
    if (d) draw();
  });
  live(el, draw);
}

export function mountStables(el: HTMLElement): void {
  el.innerHTML = `<div class="card cc" style="padding:12px 0"><div class="row" style="padding:0 12px"><h2>Podaż stablecoinów</h2><span class="chip">DefiLlama</span></div>
  <div data-st-t style="padding:0 12px"></div><div data-st-ch style="padding:0 4px"></div><div class="sm" data-st-ro style="padding:4px 12px"></div>
  <details style="padding:0 12px"><summary class="sm">Jak czytać</summary><p class="sm">Stablecoiny (USDT, USDC i inne) to dolary już wpuszczone do świata krypto: „sucha amunicja” na zakupy. Rosnąca podaż to płynność napływająca do rynku, malejąca to odpływ. SSR = kapitalizacja BTC / podaż stablecoinów: niski SSR oznacza dużą siłę nabywczą względem BTC. Źródło: DefiLlama, bez klucza.</p></details></div>`;
  const chart = new MultiChart(el.querySelector<HTMLElement>('[data-st-ch]')!, [], { height: 200, xMode: 'time', logR: true, fmtL: (v) => fx(v, 0) + ' mld', readout: el.querySelector<HTMLElement>('[data-st-ro]'), view: [Date.now() - 5 * 365 * DAY, Date.now() + 20 * DAY] });
  let pts: Point[] = cachedStables()?.pts ?? [];
  const draw = (): void => {
    const t = el.querySelector<HTMLElement>('[data-st-t]')!;
    if (!pts.length) {
      t.innerHTML = '<p class="sm">Pobieram dane z DefiLlama…</p>';
      return;
    }
    const D = getData();
    const now = pts[pts.length - 1][1];
    const c30 = pctOver(pts, 30), c90 = pctOver(pts, 90);
    const h = D.ext?.chain?.height;
    const btcSupply = h ? (() => { let s = 0, r = 50, left = h; while (left > 0) { const n = Math.min(210000, left); s += n * r; left -= n; r /= 2; } return s; })() : 19.9e6;
    const ssr = D.price ? (D.price * btcSupply) / (now * 1e9) : null;
    t.innerHTML = `<div class="row" style="min-height:44px"><span>Łącznie<br><span class="sm">30 dni ${c30 == null ? '—' : sgn(c30, 1, '%')} · 90 dni ${c90 == null ? '—' : sgn(c90, 1, '%')}</span></span><b>${fx(now, 0)} mld USD</b></div>
    <div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>SSR (BTC / stablecoiny)<br><span class="sm">niżej = więcej siły nabywczej</span></span><b>${ssr == null ? '—' : fx(ssr, 1)}</b></div>
    ${(() => { const sg = stableDomSignal(stableDominance(pts, D.closes)); return sg ? `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Dominacja stablecoinów vs BTC<br><span class="sm">przybliżenie USDT.D · zakres 90 dni ${fx(sg.lo, 2)}–${fx(sg.hi, 2)}%. ${sg.state === 'riskoff' ? '<b>Wybicie ponad maksimum 90 dni: kapitał ucieka do „gotówki krypto”, sygnał ostrożności.</b>' : sg.state === 'riskon' ? '<b>Spadek pod minimum 90 dni: kapitał wraca do BTC, apetyt na ryzyko.</b>' : 'W zakresie: poziomem unieważnienia jest wybicie ponad maksimum (ucieczka od ryzyka).'}</span></span><b>${fx(sg.now, 2)}%</b></div>` : ''; })()}
    <p class="sm" style="margin:4px 0">${c90 == null ? '' : c90 > 3 ? 'Podaż rośnie: płynność napływa do krypto.' : c90 < -1 ? 'Podaż maleje: płynność odpływa z krypto.' : 'Podaż stoi w miejscu.'}</p>`;
    const btc = D.closes.filter((p) => p[0] >= pts[0][0]);
    chart.setSeries([
      { name: 'Stablecoiny', color: '#22c55e', pts, axis: 'L', width: 2, fmt: (v) => fx(v, 0) + ' mld' },
      { name: 'BTC', color: '#f59e0b', pts: btc, axis: 'R', fmt: (v) => usd(v) },
    ]);
  };
  void loadStables().then((d) => {
    if (d) { pts = d.pts; draw(); }
    else if (!pts.length) el.querySelector<HTMLElement>('[data-st-t]')!.innerHTML = '<p class="sm">DefiLlama nie odpowiada. Spróbuję przy następnym otwarciu.</p>';
  });
  live(el, draw);
}
