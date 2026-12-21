import { activeRisk } from '../../core/riskSelect';
import { getData } from '../../core/store';
import { backtestRiskDca, DEFAULT_TIERS, riskMult, type DcaRun } from '../../math/riskTools';
import { fx, live, sgn, usd } from '../ui';
import { cashflowBuffer } from '../../math/cycleMetrics';
import { riskColor } from './riskChartView';

/**
 * Kalkulator „DCA ważone ryzykiem” (sugestia z odcinka Cowena, zgłoszenie #13):
 * większa transza, gdy ryzyko schodzi poniżej 0,30 / 0,25 / 0,20, i porównanie ze zwykłym DCA na historii.
 */
const FROM: Array<[string, number]> = [['od 2015', Date.UTC(2015, 0, 1)], ['od 2018', Date.UTC(2018, 0, 1)], ['od 2021', Date.UTC(2021, 0, 1)], ['jeden cykl (4 lata)', Date.now() - 4 * 365.25 * 86_400_000]];

/** Małe kwoty na start (sugestie #78, #109, #62: „Kawa DCA”, Gen Z, „Start Small”): [etykieta, USD na tydzień]. */
const PRESETS: Array<[string, number]> = [['Kawa: 5 USD dziennie', 35], ['Student: 10 USD tygodniowo', 10], ['20 USD tygodniowo', 20]];

export function mountRiskDca(el: HTMLElement): void {
  let base = Number(localStorage.getItem('cm_base') ?? 100) || 100;
  let from = FROM[1][1];
  let stopAbove = 0.7;
  el.innerHTML = `<div class="card"><div class="row"><h2>DCA ważone ryzykiem</h2><span class="chip" data-rd-now>…</span></div>
  <div class="sm">Stała kwota co tydzień, a gdy ryzyko jest niskie, większa transza. Progi z odcinka Cowena „The Bottoming Process”.</div>
  <label class="row" style="min-height:44px;gap:8px"><span>Kwota bazowa na tydzień (USD)</span><input data-rd-base type="number" inputmode="decimal" min="1" value="${base}" style="width:96px"></label>
  <div class="pills" data-rd-pre style="padding:2px 0">${PRESETS.map(([l, v]) => `<button data-rdp="${v}">${l}</button>`).join('')}</div>
  <div data-rd-tiers></div>
  <div class="pills" data-rd-stop style="padding:4px 0"></div>
  <div class="pills" data-rd-from style="padding:4px 0"></div>
  <div data-rd-out></div>
  <details data-rd-cf style="margin-top:8px"><summary class="row" style="min-height:44px;cursor:pointer"><span><b>Przepływ gotówki</b><br><span class="sm">ile miesięcy bez sprzedaży BTC i ile BTC kupi dochód pasywny</span></span><span class="chip">Cardone</span></summary>
  <label class="row" style="min-height:44px;gap:8px"><span>Koszty życia miesięcznie (USD)</span><input data-cf="cost" type="number" inputmode="decimal" min="0" style="width:96px"></label>
  <label class="row" style="min-height:44px;gap:8px"><span>Dochód pasywny miesięcznie (najem, dywidendy, USD)</span><input data-cf="pass" type="number" inputmode="decimal" min="0" style="width:96px"></label>
  <label class="row" style="min-height:44px;gap:8px"><span>Poduszka poza krypto (USD)</span><input data-cf="cush" type="number" inputmode="decimal" min="0" style="width:96px"></label>
  <label class="row" style="min-height:44px;gap:8px"><span>Część dochodu pasywnego na BTC (%)</span><input data-cf="share" type="number" inputmode="decimal" min="0" max="100" style="width:96px"></label>
  <div data-cf-out></div>
  <p class="sm">Grant Cardone (ITC 2026): BTC nie płaci czynszu, więc bez przepływu gotówki łatwo sprzedać go na dołku. Bufor = poduszka / (koszty − dochód pasywny). Bessy BTC trwały ok. 12–14 mies., więc bufor krótszy niż rok to ryzyko wymuszonej sprzedaży. Saylor po krypto zimie trzyma w Strategy bufor na 3,5–4 lata zobowiązań (model fortecy, sugestia #216). Symulacja kupuje co miesiąc wybraną część dochodu pasywnego przez ostatnie 4 lata (zwykłe DCA, bez mnożnika ryzyka). Dane zostają w telefonie.</p></details>
  <details style="margin-top:6px"><summary class="sm">Jak czytać</summary><p class="sm">Co 7 dni kupujemy kwotę bazową razy mnożnik z ryzyka tego dnia (model ryzyka z Ustawień). Poniżej 0,20 trzy razy więcej, poniżej 0,25 dwa razy, poniżej 0,30 półtora raza, wyżej zwykła kwota, a od wybranego progu nie kupujemy wcale. Obok liczymy zwykłe DCA tą samą kwotą co tydzień. Wynik pokazuje historię, nie gwarantuje przyszłości. Nic nie kupuje się samo. Przyciski małych kwot (np. „Kawa: 5 USD dziennie”) liczą jeden pełny cykl, 4 lata wstecz: tak wygląda budowanie majątku z kwot, których nie odczuwasz w budżecie (Randi Hipper, ITC 2026).</p></details></div>`;
  const runHtml = (title: string, r: DcaRun): string => `<div style="flex:1;border:1px solid var(--b);border-radius:10px;padding:8px"><b>${title}</b>
    <div class="sm">wpłacone ${usd(r.invested)} · ${r.buys} zakupów</div><div class="sm">BTC ${fx(r.btc, 4)} · śr. cena ${usd(r.avg)}</div>
    <div>wartość <b>${usd(r.value)}</b> <span class="${r.roi >= 0 ? 'ok' : 'er'}">${sgn(r.roi, 0, '%')}</span></div></div>`;
  const draw = (): void => {
    const D = getData();
    const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
    el.querySelector<HTMLElement>('[data-rd-tiers]')!.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap">${[...DEFAULT_TIERS].sort((a, b) => a.below - b.below).map((t) => `<span class="chip" style="border-left:4px solid ${riskColor(t.below - 0.03)}">&lt; ${fx(t.below, 2)} → ${fx(t.mult, 1)}× (${usd(base * t.mult)})</span>`).join('')}<span class="chip">wyżej → 1×</span><span class="chip">od ${fx(stopAbove, 1)} → 0</span></div>`;
    el.querySelector<HTMLElement>('[data-rd-stop]')!.innerHTML = '<span class="sm" style="align-self:center;flex:none">Nie kupuj od:</span>' + [0.6, 0.7, 0.8, 1.01].map((v) => `<button data-rds="${v}" class="${v === stopAbove ? 'on' : ''}">${v > 1 ? 'nigdy' : fx(v, 1)}</button>`).join('');
    el.querySelector<HTMLElement>('[data-rd-from]')!.innerHTML = FROM.map(([l, t]) => `<button data-rdf="${t}" class="${t === from ? 'on' : ''}">${l}</button>`).join('');
    const out = el.querySelector<HTMLElement>('[data-rd-out]')!;
    if (!ar) { out.innerHTML = '<p class="sm">Czekam na pełną historię BTC…</p>'; return; }
    const m = riskMult(ar.last, DEFAULT_TIERS, stopAbove);
    el.querySelector<HTMLElement>('[data-rd-now]')!.textContent = `dziś ${m ? `${fx(m, 1)}× = ${usd(base * m)}` : 'nie kupuj'}`;
    const b = backtestRiskDca(ar.series, D.closes, from, base, 7, DEFAULT_TIERS, stopAbove);
    if (!b) { out.innerHTML = '<p class="sm">Za mało danych w tym okresie.</p>'; return; }
    const better = b.weighted.btc > 0 && b.flat.btc > 0 ? (b.flat.avg / b.weighted.avg - 1) * 100 : null;
    out.innerHTML = `<div class="sm" style="margin:6px 0">Ryzyko teraz ${fx(ar.last, 2)}. Okres ${new Date(b.from).toLocaleDateString('pl-PL')} – ${new Date(b.to).toLocaleDateString('pl-PL')}.</div>
    <div style="display:flex;gap:6px">${runHtml('Zwykłe DCA', b.flat)}${runHtml('Ważone ryzykiem', b.weighted)}</div>
    ${better == null ? '' : `<p class="sm" style="margin-top:6px">Średnia cena zakupu w wersji ważonej jest ${better >= 0 ? 'niższa' : 'wyższa'} o ${fx(Math.abs(better), 1)}%.</p>`}`;
    el.querySelectorAll<HTMLButtonElement>('[data-rds]').forEach((x) => (x.onclick = () => { stopAbove = Number(x.dataset.rds); draw(); }));
    el.querySelectorAll<HTMLButtonElement>('[data-rdf]').forEach((x) => (x.onclick = () => { from = Number(x.dataset.rdf); draw(); }));
  };
  const CF_KEY = 'cm_cashflow_v1';
  const cf = { cost: 3000, pass: 1000, cush: 20000, share: 50, ...(() => { try { return JSON.parse(localStorage.getItem(CF_KEY) || '{}') as Record<string, number>; } catch { return {}; } })() };
  const cfDraw = (): void => {
    const months = cashflowBuffer(cf.cush, cf.cost, cf.pass);
    const closes = getData().closes;
    const monthly = (cf.pass * cf.share) / 100;
    let btc = 0, paid = 0;
    const start = Date.now() - 4 * 365.25 * 86_400_000;
    for (let t = start; t <= Date.now(); t += 30.44 * 86_400_000) {
      const p = closes.find((c) => c[0] >= t)?.[1];
      if (p && monthly > 0) { btc += monthly / p; paid += monthly; }
    }
    const price = getData().price ?? closes.at(-1)?.[1] ?? 0;
    el.querySelector<HTMLElement>('[data-cf-out]')!.innerHTML = `<div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>Bufor bez sprzedaży BTC<br><span class="sm">${months === Infinity ? 'dochód pasywny pokrywa koszty: BTC nie musi nic finansować' : months < 12 ? 'krócej niż typowa bessa BTC' : 'przetrwa typową bessę'}</span></span><b class="${months === Infinity || months >= 12 ? 'ok' : 'er'}">${months === Infinity ? '∞' : fx(months, 1) + ' mies.'}</b></div>
      <div class="row" style="min-height:44px;border-top:1px solid var(--d)"><span>DCA z dochodu pasywnego (4 lata)<br><span class="sm">${usd(monthly)}/mies. · wpłacone ${usd(paid)}</span></span><b>${fx(btc, 4)} BTC · ${usd(btc * price)}</b></div>`;
  };
  el.querySelectorAll<HTMLInputElement>('[data-cf]').forEach((x) => {
    const k = x.dataset.cf as keyof typeof cf;
    x.value = String(cf[k]);
    x.onchange = () => { const v = Number(x.value); if (v >= 0) { cf[k] = v; localStorage.setItem(CF_KEY, JSON.stringify(cf)); cfDraw(); } };
  });
  const inp = el.querySelector<HTMLInputElement>('[data-rd-base]')!;
  inp.onchange = () => { const v = Number(inp.value); if (v > 0) { base = v; draw(); } };
  el.querySelectorAll<HTMLButtonElement>('[data-rdp]').forEach((b) => (b.onclick = () => {
    base = Number(b.dataset.rdp);
    inp.value = String(base);
    from = FROM[3][1];
    el.querySelectorAll('[data-rdp]').forEach((x) => x.classList.toggle('on', x === b));
    draw();
  }));
  live(el, () => { draw(); cfDraw(); });
}
