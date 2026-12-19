/**
 * Start → kafelek „Agregat rynku” w rzędzie metryk (przegląd 19.12.2026, „jeden głos”).
 * Zastępuje Indeks syntezy: jedna liczba nagłówkowa + zgodność filarów, bo średnia ukrywa rozjazd.
 * Dotknięcie przełącza Start na widok „Agregat rynku”.
 */
import { aggregateVerdict, pillarAgreement, pillarShort } from '../../math/marketAggregate';
import { zoneCls } from '../../math/riskZones';
import { aggregateNowValue } from './aggregateView';
import { esc, fx, live } from '../ui';

export function mountAggTile(el: HTMLElement): void {
  const draw = (): void => {
    const a = aggregateNowValue();
    const v = aggregateVerdict(a.total);
    const ag = pillarAgreement(a.now);
    const tag = a.total == null ? '<span class="tag">czekam na dane</span>'
      : ag?.split ? `<span class="tag wa">Rozjazd</span>` : `<span class="tag ${zoneCls(a.total)}">${ag ? 'Filary zgodne' : esc(v?.title ?? '')}</span>`;
    const why = a.total != null && ag?.split ? `<span class="sm"><span>${esc(pillarShort(ag.cold))}</span> ▼ · <span>${esc(pillarShort(ag.hot))}</span> ▲</span>` : '';
    el.innerHTML = `<button class="m" data-nav='{"page":"start","sheet":"agg"}' style="text-align:left;color:inherit;font:inherit;width:100%">
      <span class="l">Agregat rynku</span><b>${a.total == null ? '—' : fx(a.total, 2)}</b>${tag}${why}</button>`;
  };
  live(el, draw);
}
