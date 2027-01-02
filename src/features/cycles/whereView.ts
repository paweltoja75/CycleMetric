import { getData } from '../../core/store';
import { zoneColor, zoneName } from '../../math/riskZones';
import { DAY, bennerPosition, detectCycles, lastCompletedStats, monthStats, nextHalvingEta, presidentialPosition, HALVINGS } from '../../math/cycleStats';
import { netLiquidity } from '../../math/liquidity';
import { flatYears, realSeries } from '../../math/signals0201';
import { belowByBear } from '../../math/signals2212';
import { realizedHistory } from '../../core/realized';
import { changeOver } from '../../math/stats';
import { lateCycle } from '../../math/macroStress';
import { riskColor } from '../risk/riskChartView';
import { upcoming } from '../macro/events';
import { REGIME_COLORS } from '../../math/signals2212';
import { ensureRealized } from '../../core/realized';
import { regimeNow } from '../risk/regimeNow';
import { quantumNow } from '../risk/trendView';
import { loadProtocol } from '../../core/protocolData';
import { capMedian, capWeeks } from '../../math/signals2412';
import { SPLIT } from '../sentiment/crowdSignals';
import { bar, countdown, dateStr, dateUtc, esc, fx, live, navAttr, sgn } from '../ui';

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

interface Clock { title: string; value: string; sub: string; frac?: number; color?: string; nav: Record<string, unknown>; tag: string }

export function clocks(now = Date.now()): Clock[] {
  const D = getData();
  const closes = D.closes;
  const price = D.price ?? (closes.length ? closes[closes.length - 1][1] : NaN);
  const out: Clock[] = [];
  const H = HALVINGS[HALVINGS.length - 1].t;
  const eta = nextHalvingEta(D.ext?.chain?.height, now);
  const dH = Math.floor((now - H) / DAY);
  out.push({
    title: 'Cykl halvingowy', tag: 'obliczone', value: `dzień ${dH}`, frac: (now - H) / (eta - H),
    sub: `Halving 20.04.2024. Następny ok. ${dateStr(eta)} (${countdown(eta, now)})${D.ext?.chain?.height ? `, brakuje ${(1_050_000 - D.ext.chain.height).toLocaleString('pl-PL')} bloków` : ', szacunek bez wysokości bloku'}.`,
    nav: { page: 'analiza', an: 'macro', mc: 4 },
  });
  const cycles = detectCycles(closes, now);
  const cur = cycles[cycles.length - 1];
  const st = lastCompletedStats(cycles);
  if (cur?.top && Number.isFinite(price)) {
    const since = Math.floor((now - cur.top.t) / DAY);
    const lo = Math.min(...st.topToBottom), hi = Math.max(...st.topToBottom);
    const win = Number.isFinite(lo) ? `Dna poprzednich cykli: ${lo}–${hi} dni po szczycie, czyli okno ${dateStr(cur.top.t + lo * DAY)} – ${dateStr(cur.top.t + hi * DAY)}.` : '';
    const state = !Number.isFinite(lo) ? '' : since < lo ? ` Do okna dna: ${lo - since} dni.` : since <= hi ? ' Jesteśmy w historycznym oknie dna.' : ' Okno dna z poprzednich cykli minęło.';
    out.push({
      title: 'Zegar od szczytu cyklu', tag: 'obliczone', value: `${since} dni`, frac: Number.isFinite(hi) ? since / hi : undefined, color: 'var(--wa)',
      sub: `Szczyt ${dateUtc(cur.top.t)} przy ${Math.round(cur.top.p).toLocaleString('pl-PL')} USD (zamknięcie dnia), cena teraz ${sgn((price / cur.top.p - 1) * 100, 1, '%')}. ${win}${state} To okno, nie data.`,
      nav: { page: 'analiza', an: 'macro', mc: 4 },
    });
  }
  // sugestia #325.1: od ilu lat BTC po odjęciu inflacji stoi w miejscu
  const fl = flatYears(realSeries(closes, D.macro?.CPIAUCNS?.pts ?? []));
  if (fl) out.push({
    title: 'Stracone lata BTC', tag: 'obliczone', value: `${fx(fl.years, 1)} roku`, frac: Math.min(1, fl.years / 10), color: fl.years >= 4 ? 'var(--er)' : fl.years >= 2 ? 'var(--wa)' : 'var(--ok)',
    sub: `Dzisiejsza cena po odjęciu inflacji była już ${dateUtc(fl.since)}. Od realnego szczytu (${dateUtc(fl.peakT)}) jest ${sgn(fl.offPeak, 0, '%')}. Pełny pasek to 10 lat, czyli utracona dekada.`,
    nav: { page: 'analiza', feat: 'cycles' },
  });
  // sugestia #331.8: ile dni ta bessa spędziła pod ceną realizowaną na tle poprzednich
  const bears = belowByBear(closes, realizedHistory(), cycles.filter((c) => c.top).map((c) => c.top!.t)), nowB = bears.find((b) => b.current), past = bears.filter((b) => !b.current && b.days > 0);
  if (nowB && past.length) {
    const avg = past.reduce((a, b) => a + b.days, 0) / past.length;
    out.push({
      title: 'Dni pod ceną realizowaną', tag: 'obliczone', value: `${nowB.days} dni`, frac: Math.min(1, nowB.days / avg), color: 'var(--ok)',
      sub: `Średnio w bessie ${Math.round(avg)} dni (${past.map((b) => `${b.year}: ${b.days}`).join(', ')}). ${nowB.days ? `Najgłębiej teraz ${sgn(nowB.deepest, 0, '%')} pod średnim kosztem wszystkich monet.` : `W tym cyklu cena jeszcze tam nie zeszła; wcześniej zeszła w ${past.length} z ${bears.length - 1} bess.`}`,
      nav: { page: 'analiza', feat: 'onchain' },
    });
  }
  const pr = presidentialPosition(now);
  out.push({
    title: 'Cykl prezydencki USA', tag: 'kalendarz', value: `rok ${pr.year} z 4`, frac: pr.progress, color: 'var(--t2)',
    sub: `${['Rok po wyborach', 'Rok wyborów połówkowych (midterm)', 'Rok przedwyborczy', 'Rok wyborczy'][pr.year - 1]}. Następne wybory ${dateUtc(pr.nextElection)} (${countdown(pr.nextElection, now)}).`,
    nav: { page: 'analiza', an: 'macro', mc: 5, mf: 2 },
  });
  const ev = upcoming(4, now);
  const fomc = upcoming(1, now, ['fomc'])[0];
  if (fomc) out.push({ title: 'Najbliższa decyzja Fed', tag: 'kalendarz', value: countdown(fomc.t, now), sub: `${dateStr(fomc.t, true)}. ${esc(ev.filter((e) => e.kind !== 'fomc').slice(0, 3).map((e) => `${e.short} ${countdown(e.t, now)}`).join(' · '))}`, nav: { page: 'analiza', an: 'macro', mc: 1 } });
  const m = D.macro;
  if (m?.WALCL?.pts.length) {
    const net = netLiquidity(m.WALCL.pts, m.WTREGEN?.pts ?? [], m.RRPONTSYD?.pts ?? []);
    const ch = changeOver(net, 91);
    out.push({ title: 'Płynność netto Fed (13 tyg.)', tag: 'dane FRED', value: ch == null ? '—' : sgn(ch, 0, ' mld USD'), sub: ch == null ? 'Brak danych' : ch > 0 ? 'Płynność rośnie. Historycznie sprzyjało to aktywom ryzykownym, z opóźnieniem.' : 'Płynność maleje. Wiatr w oczy dla aktywów ryzykownych.', nav: { page: 'analiza', an: 'macro', mc: 2 } });
  }
  if (m) {
    const lc = lateCycle((id) => m[id]?.pts);
    if (lc.score != null) out.push({ title: 'Kruchość późnego cyklu', tag: 'dane FRED', value: fx(lc.score, 2), frac: lc.score, color: riskColor(lc.score), sub: `${esc(lc.label)}. Inflacja (CPI, bazowa, energia) i rynek pracy (zasiłki, bezrobocie) z memo Cowena. ${lc.trap ? 'Fed ma związane ręce: obniżki trudniejsze mimo słabszej pracy.' : 'Szczegóły w panelu stresu.'}`, nav: { page: 'analiza', feat: 'stress' } });
  }
  const mon = new Date(now).getUTCMonth();
  const ms = monthStats(closes, mon);
  if (ms) out.push({ title: `Sezonowość: ${MONTHS[mon]}`, tag: 'dane BTC', value: `śr. ${sgn(ms.avg, 1, '%')}`, sub: `Mediana ${sgn(ms.median, 1, '%')}, wzrost w ${ms.up} z ${ms.n} lat. Słaba statystycznie, to kontekst.`, nav: { page: 'analiza', an: 'terminal', find: 'Kontekst sezonowy' } });
  const y = new Date(now).getFullYear();
  const bn = bennerPosition(y);
  out.push({ title: 'Cykl Bennera', tag: 'hipoteza', value: String(y), sub: `${bn.now}. Kolejne wg karty: „dobre czasy” ${bn.nextGood}, „trudne czasy” ${bn.nextHard}, panika ${bn.nextPanic}. Karta z 1875 r., nie model.`, nav: { page: 'analiza', an: 'macro', mc: 5, mf: 6, find: 'Benner' } });
  if (D.risk != null) out.push({ title: 'Ryzyko cyklu', tag: 'obliczone', value: fx(D.risk, 2), frac: D.risk, color: zoneColor(D.risk), sub: `Strefa: ${zoneName(D.risk)}. Wybrany model ryzyka (Ustawienia). 0 = dna cykli, 1 = szczyty.`, nav: { page: 'analiza', an: 'risk', rk: 0 } });
  const rg = regimeNow();
  if (rg) {
    const o = rg.odds.find((x) => x.level === rg.level)!;
    out.push({ title: 'Reżim cyklu', tag: 'obliczone', value: `${rg.level} · ${fx(rg.now, 2)}`, frac: rg.now, color: REGIME_COLORS[rg.level], sub: `Z ryzyka ceny, luki do ceny realizowanej i kompresji zmienności. ${o.up365 == null ? 'Za mało historii na statystykę.' : `Po takim reżimie BTC był wyżej po roku w ${fx(o.up365, 0)}% tygodni, po 90 dniach w ${fx(o.up90, 0)}%.`}`, nav: { page: 'analiza', feat: 'riskchart' } });
  }
  // sugestie #268.3, #268.6: tydzień z dużym wolumenem i długim dolnym knotem; pokazujemy go tylko świeżo po fakcie
  const cw = capWeeks(D.weekly, now, SPLIT), lw = cw[cw.length - 1];
  if (lw && now - lw.t < 91 * DAY) {
    const r = capMedian(cw, 'r12');
    out.push({ title: 'Tydzień kapitulacji', tag: 'dane BTC', value: countdown(lw.t + 7 * DAY, now), sub: `Tydzień od ${dateUtc(lw.t)}: wolumen ${fx(lw.ratio, 1)}× średniej i długi dolny knot${r.med == null ? '' : `<br>Mediana BTC po 12 tygodniach: ${sgn(r.med, 0, '%')} (${r.n})`}`, nav: { page: 'analiza', feat: 'watch', find: 'Kapitulacje i dryf' } });
  }
  const q = quantumNow();
  out.push({ title: 'Faza ryzyka kryptograficznego', tag: 'dane sieci', value: q ? `${q.phase} · ${fx(q.index, 0)}/100` : '—', sub: `${q ? q.text : 'Pobieram status ochrony.'}<br>Ile monet ma widoczny klucz i jak daleko jest ochrona.`, nav: { page: 'analiza', feat: 'hashribbons' } });
  return out;
}

export function mountWhere(el: HTMLElement): void {
  ensureRealized(el);
  void loadProtocol().then(() => el.dispatchEvent(new Event('cm-redraw')));
  live(
    el,
    () => {
      const cs = clocks();
      el.innerHTML = `<div class="card"><div class="row"><h2>Gdzie jesteśmy</h2><span class="chip ok">na żywo</span></div>
      ${cs.map((c) => `<button class="wh" ${navAttr(c.nav)} style="display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--d);color:inherit;padding:10px 0">
        <div class="row"><span><b>${esc(c.title)}</b> <span class="chip" style="margin-left:4px">${c.tag}</span></span><b>${esc(c.value)}</b></div>
        ${c.frac != null ? bar(c.frac, c.color) : ''}<div class="sm">${c.sub}</div></button>`).join('')}
      <p class="sm">Każdy wiersz prowadzi do szczegółów. Zegary przeliczają się co minutę.</p></div>`;
    },
    60_000,
  );
}
