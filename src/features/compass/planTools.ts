import { getData } from '../../core/store';
import { cachedMetcalfe, loadMetcalfe } from '../../core/metcalfeData';
import { arrSummary, horizonPick, metcalfeFit, rollingCagr } from '../../math/cycleMetrics';
import { cachedStableYield, loadStableYield } from '../../core/stableYield';
import { billVsStable } from '../../math/signals2212';
import { dateUtc, esc, fx, live, sgn, usd } from '../ui';

/**
 * Dodatki do kart Kompasu rysowanych przez powłokę: horyzont w Szybkim kalkulatorze (#201)
 * i pasmo Metcalfe'a w Poziomach do obserwacji (#151). Montowane jako zagnieżdżone `data-feat`.
 */

const HORIZONS: Array<[number, string]> = [[2, 'do 4 mies.'], [24, '4 mies.–4 lata'], [60, 'ponad 4 lata']];
let months = 60;

/** Bon USA a stablecoin (sugestia #263.1): kwota i własna stawka giełdy, zapamiętane w telefonie. */
const SV_KEY = 'cm_stable_calc';
let sv: { amount: string; rate: string } = { amount: '1000', rate: '' };
try { sv = { ...sv, ...(JSON.parse(localStorage.getItem(SV_KEY) || '{}') as object) }; } catch { /* domyślne */ }
let svOpen = false, svTried = false;
const num = (s: string): number => Number(s.replace(/\s/g, '').replace(',', '.'));

function stableResult(): string {
  const bill = getData().macro?.DGS3MO?.pts.at(-1)?.[1], aave = cachedStableYield().USDC?.at(-1)?.[1];
  const amount = num(sv.amount), rate = sv.rate.trim() ? num(sv.rate) : aave;
  if (bill == null) return '<p class="sm">Czekam na rentowność bonu 3M (FRED).</p>';
  if (rate == null) return '<p class="sm">Wpisz stawkę ze swojej giełdy. Stawki z Aave jeszcze nie mam.</p>';
  if (!(amount > 0) || !(rate >= 0 && rate < 1000)) return '<p class="sm">Wpisz kwotę i stawkę jako liczby.</p>';
  const r = billVsStable(amount, bill, rate);
  const line = (n: string, p: number, v: number): string => `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>${n}<br><span class="sm">${fx(p, 2)}% rocznie</span></span><b>+${fx(v, 2)} USD</b></div>`;
  return line('Bon skarbowy USA 3M', bill, r.bill) + line(sv.rate.trim() ? 'Stablecoin (Twoja stawka)' : 'USDC w Aave (średnia 7 dni)', rate, r.stable)
    + `<p class="sm">${r.premium <= 0 ? '<b>Bon płaci tyle samo lub więcej</b>, a nie ma ryzyka emitenta, giełdy ani kodu.' : `<b>Premia ${sgn(r.premium, 2, ' pp')}</b>, czyli ${fx(r.stable - r.bill, 2)} USD rocznie. Pokrywa ryzyko tylko wtedy, gdy szansa utraty całości w ciągu roku jest niższa niż ${fx(r.breakEven, 1)}%.`}</p>`;
}

function stableCalcHtml(): string {
  return `<details data-sv${svOpen ? ' open' : ''} style="border-top:1px solid var(--d);margin-top:8px"><summary class="row" style="min-height:48px;cursor:pointer"><span>Bon USA czy stablecoin?<br><span class="sm">ile dostajesz za dodatkowe ryzyko</span></span><span class="chip">12 mies.</span></summary>
    <label class="sm" for="sva">Kwota (USD)</label><input class="fld" id="sva" inputmode="decimal" value="${esc(sv.amount)}">
    <label class="sm" for="svr">Stawka Twojej giełdy, % rocznie</label><input class="fld" id="svr" inputmode="decimal" placeholder="puste = USDC w Aave" value="${esc(sv.rate)}">
    <div data-sv-r>${stableResult()}</div>
    <p class="sm">Bez podatku i kosztów wymiany. Oba warianty są w dolarze, więc kurs USD/PLN działa na nie tak samo. Giełdy nie podają stawek w publicznym API, dlatego swoją wpisujesz ręcznie.</p></details>`;
}

function wireStable(el: HTMLElement): void {
  el.querySelector('[data-sv]')?.addEventListener('toggle', (e) => { svOpen = (e.currentTarget as HTMLDetailsElement).open; });
  const on = (id: string, k: 'amount' | 'rate'): void => {
    const i = el.querySelector<HTMLInputElement>('#' + id);
    if (i) i.oninput = () => {
      sv[k] = i.value;
      try { localStorage.setItem(SV_KEY, JSON.stringify(sv)); } catch { /* brak miejsca */ }
      el.querySelector<HTMLElement>('[data-sv-r]')!.innerHTML = stableResult();
    };
  };
  on('sva', 'amount'); on('svr', 'rate');
}

/** Rama Saylora (ITC 2026): pieniądz, kredyt, kapitał. Ile czasu dajesz tym pieniądzom, tak dobierasz narzędzie. */
export function mountHorizon(el: HTMLElement): void {
  if (!svTried) { svTried = true; void loadStableYield().then(() => el.dispatchEvent(new Event('cm-redraw'))); }
  live(el, () => {
    if (el.contains(document.activeElement) && document.activeElement?.id.startsWith('sv')) return; // nie przerywaj wpisywania
    const M = getData().macro ?? {};
    const y3m = M.DGS3MO?.pts.at(-1)?.[1], y2 = M.DGS2?.pts.at(-1)?.[1];
    const btc = arrSummary(rollingCagr(getData().closes, 4), 2.4);
    const kind = horizonPick(months);
    const txt = kind === 'pieniądz'
      ? `Pieniądz na wydatki: konto, lokata albo bony skarbowe. Bon 3M płaci dziś ok. ${y3m == null ? '—' : fx(y3m, 2) + '%'} rocznie. BTC w kilka miesięcy potrafi spaść o połowę, więc te pieniądze nie powinny w nim leżeć.`
      : kind === 'kredyt'
        ? `Kredyt, czyli papiery z odsetkami: obligacje i lokaty na 1–4 lata. Rentowność 2Y ok. ${y2 == null ? '—' : fx(y2, 2) + '%'}. W 1–3 lata BTC bywał na dużym minusie, więc tylko część, którą możesz przeczekać.`
        : `Kapitał: horyzont, w którym BTC w historii wygrywał. Najgorsze 4-letnie okno dało ${btc.min == null ? '—' : sgn(btc.min, 1, '%')} rocznie, ${btc.shareAbove == null ? '' : Math.round(btc.shareAbove * 100) + '% okien biło próg 2,4%'}. Nadal kupuj w krokach (DCA).`;
    el.innerHTML = `<div style="border-top:1px solid var(--d);margin-top:8px;padding-top:8px"><div class="row"><b>Horyzont</b><span class="chip">${esc(kind)}</span></div>
      <div class="pills" style="padding:4px 0">${HORIZONS.map(([m, l]) => `<button data-hz="${m}" class="${horizonPick(m) === kind ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="sm">${txt}</p><p class="sm">Rama Michaela Saylora z ITC 2026: pieniądz do 4 mies., kredyt 4 mies.–4 lata, kapitał ponad 4 lata.</p></div>` + stableCalcHtml();
    wireStable(el);
    el.querySelectorAll<HTMLButtonElement>('[data-hz]').forEach((b) => (b.onclick = () => { months = Number(b.dataset.hz); el.dispatchEvent(new Event('cm-redraw')); }));
  });
}

let mcTried = false;
let mcRows = cachedMetcalfe();

/** Pasmo wartości sieci z prawa Metcalfe'a (Yusko na ITC 2026): gdzie jest cena względem „wartości godziwej” z liczby użytkowników. */
export function mountMetcalfe(el: HTMLElement): void {
  if (!mcTried) { mcTried = true; loadMetcalfe().then((r) => { mcRows = r; el.dispatchEvent(new Event('cm-redraw')); }).catch(() => undefined); }
  live(el, () => {
    const f = metcalfeFit(mcRows);
    const price = getData().price ?? getData().closes.at(-1)?.[1];
    if (!f || !price) { el.innerHTML = `<p class="sm">Pasmo Metcalfe’a: ${mcTried && !mcRows.length ? 'CoinMetrics nie odpowiada, spróbuję później.' : 'pobieram aktywne adresy (CoinMetrics)…'}</p>`; return; }
    const pos = price < f.low ? 'pod pasmem: cena poniżej wartości wynikającej z liczby użytkowników' : price > f.high ? 'nad pasmem: cena wyprzedza wzrost sieci' : 'w paśmie wartości godziwej';
    el.innerHTML = `<div class="row" style="min-height:52px;border-top:1px solid var(--d)"><span>Pasmo Metcalfe’a<br><span class="sm">${usd(f.low)} – ${usd(f.high)} · środek ${usd(f.fair)} · ${pos} (${sgn(f.z, 1)} σ) · dane ${dateUtc(f.at)}</span></span><b>${sgn((price / f.fair - 1) * 100, 0, '%')}</b></div>
      <p class="sm">Wartość sieci z aktywnych adresów (średnia 30 dni, CoinMetrics Community): log kapitalizacji dopasowany do log adresów, wykładnik ${fx(f.b, 2)} (klasyczny Metcalfe zakłada 2). Pasmo = ±1 odchylenie od dopasowania. Adresy to nie ludzie (giełdy, ETF-y i warstwa 2 zaniżają liczbę), więc to tło, nie cel.</p>`;
  });
}
