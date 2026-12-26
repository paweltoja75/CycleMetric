/** Dodatki do trybu „Święta” w karcie midterm (sugestie #314.1, #314.2): szansa na dno przed Świętami i to samo okno dla altcoinów. */
import { altDaily, HOLIDAY_ALTS, loadAltDaily } from '../../core/altHoliday';
import { calculateChristmasWindow, computeDenseMedian, type ChristmasWindowSeries, type ChristmasWindowSummary } from '../../math/christmasWindow';
import { altWindow, bottomOdds, midtermBottoms } from '../../math/signals2612';
import type { Point } from '../../math/stats';
import { dateUtc, fx, sgn } from '../ui';

export type XmasAsset = 'BTC' | 'ALT' | (typeof HOLIDAY_ALTS)[number];
let asset: XmasAsset = 'BTC';
const syms = (a: XmasAsset): readonly string[] => (a === 'ALT' ? HOLIDAY_ALTS : a === 'BTC' ? [] : [a]);
const failed = new Set<XmasAsset>();

/** Okno świąteczne wybranego aktywa. Pusta lista serii = dane jeszcze się pobierają. */
export function xmasWindow(btc: Point[], redraw: () => void): ChristmasWindowSummary {
  if (asset === 'BTC') return calculateChristmasWindow(btc);
  const series = altSeries(redraw), all = computeDenseMedian(series), mid = computeDenseMedian(series.filter((s) => s.isMidterm));
  return { series, medianAll: all, medianMidterm: mid, denseMedianAll: all, denseMedianMidterm: mid };
}
function altSeries(redraw: () => void): ChristmasWindowSeries[] {
  const a = asset, need = syms(a), missing = need.filter((s) => !altDaily(s).length);
  if (missing.length === need.length && !failed.has(a)) {
    void Promise.all(missing.map(loadAltDaily)).then(() => { if (need.every((s) => !altDaily(s).length)) failed.add(a); redraw(); });
    return [];
  }
  const one = need.filter((s) => altDaily(s).length).map((s) => calculateChristmasWindow(altDaily(s)).series);
  return a === 'ALT' ? altWindow(one) : one[0] ?? [];
}
export const xmasWait = (): string => (asset === 'BTC' ? 'Czekam na historię BTC…' : failed.has(asset) ? 'Binance nie odpowiada. Wybierz tę pozycję jeszcze raz za chwilę.' : 'Pobieram historię altcoinów z Binance…');

export const xmasPills = (): string => `<div class="pills" style="padding:4px 0">${(['BTC', 'ALT', ...HOLIDAY_ALTS] as XmasAsset[]).map((k) => `<button data-xa="${k}" class="${k === asset ? 'on' : ''}">${k === 'ALT' ? 'Alty razem' : k}</button>`).join('')}</div>`;
export function bindXmasPills(el: HTMLElement, redraw: () => void): void {
  el.querySelectorAll<HTMLElement>('[data-xa]').forEach((b) => (b.onclick = () => { asset = b.dataset.xa as XmasAsset; failed.delete(asset); redraw(); }));
}
export const xmasNote = (): string => (asset === 'BTC' ? '' : `<p class="sm">${asset === 'ALT' ? `Alty razem: mediana ${HOLIDAY_ALTS.length} dużych monet (${HOLIDAY_ALTS.join(', ')}), dzień liczy się od 3 monet z notowaniami. To monety, które przetrwały, więc wynik jest lepszy niż dla przeciętnego altcoina. ` : ''}Historia z Binance zaczyna się w 2017 r. lub później, więc lat midterm jest mniej niż dla BTC.</p>`);

/** Tabela den i zdanie z szansą. Trzy zakończone cykle to mało, dlatego podajemy „2 z 3”, a nie sam procent. */
export function bottomHtml(closes: Point[]): string {
  if (asset !== 'BTC') return '';
  const r = midtermBottoms(closes), o = bottomOdds(r);
  if (!o.n) return '';
  const cur = r.find((x) => !x.complete);
  return `<div style="border-top:1px solid var(--d);margin-top:6px;padding-top:6px"><div class="row"><span>Dno było już przed 25 grudnia<br><span class="sm">zakończone lata midterm; na ich podstawie ok. ${fx(((o.hit + 1) / (o.n + 2)) * 100, 0)}% (ostrożnie, bo prób jest mało)</span></span><b>${o.hit} z ${o.n}</b></div>
  <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Rok</th><th style="text-align:right">Dno</th><th style="text-align:right">Spadku za nami</th><th style="text-align:right">Potem niżej o</th></tr>${r.map((x) => `<tr style="border-top:1px solid var(--d)"><td style="padding:5px 2px"><b>${x.year}</b>${x.complete ? '' : ' <span class="sm">trwa</span>'}</td><td style="text-align:right">${dateUtc(x.bottomT)}</td><td style="text-align:right">${fx(x.donePct, 0)}%</td><td style="text-align:right">${x.furtherPct < 0 ? sgn(x.furtherPct, 0, '%') : '0%'}</td></tr>`).join('')}</table>
  <p class="sm">„Spadku za nami”: jaka część drogi od szczytu do dna była już za rynkiem 25 grudnia (zwykle ${o.donePct == null ? '—' : fx(o.donePct, 0) + '%'}). „Potem niżej o”: ile jeszcze spadły najniższe zamknięcia w kolejnym roku.${cur ? ` W ${cur.year} dno jest na razie najniższym dotychczasowym zamknięciem i może się jeszcze przesunąć.` : ''}</p></div>`;
}
