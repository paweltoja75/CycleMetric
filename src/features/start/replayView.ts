import { getData } from '../../core/store';
import { evaluatePowerLawRisk } from '../../math/powerLaw';
import { HALVINGS, DAY } from '../../math/cycleStats';
import { dateUtc, fx, sgn } from '../ui';

/** Market Replay na prawdziwej historii: liczymy tylko z danych dostępnych w wybranym tygodniu. */
export function mountReplay(el: HTMLElement): void {
  const wk = getData().weekly.map((k) => [k[0], k[4]] as [number, number]);
  if (wk.length < 60) { el.innerHTML = '<div class="card"><h2>Market Replay</h2><p class="sm">Czekam na historię cen.</p></div>'; return; }
  const BIN = Date.UTC(2017, 7, 14);
  el.innerHTML = `<div class="card"><div class="row"><h2>Market Replay</h2><span class="chip">dane dostępne wtedy</span></div>
  <div class="big" data-rd style="margin-top:8px"></div><input type="range" data-rr min="52" max="${wk.length - 1}" value="${wk.length - 1}" aria-label="Tydzień" style="width:100%">
  <div class="grid"><div class="m"><span class="l">Cena</span><b data-rp></b></div><div class="m"><span class="l">Ryzyko PL</span><b data-rk></b></div><div class="m"><span class="l">Dzień cyklu</span><b data-rc></b></div><div class="m"><span class="l">Od ATH</span><b data-ra></b></div><div class="m"><span class="l">200W SMA</span><b data-rs></b></div><div class="m"><span class="l">Za rok</span><b data-rf></b></div></div>
  <p class="sm">Przesuń suwak, żeby zobaczyć, jak wyglądał rynek w danym tygodniu. Ryzyko liczone tylko z historii dostępnej do tego dnia (bez zaglądania w przyszłość). „Za rok” pokazuje, co stało się później, do nauki.</p></div>`;
  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const upd = (i: number) => {
    const [t, p] = wk[i];
    const hist = wk.slice(0, i + 1);
    const pl = evaluatePowerLawRisk(hist.filter(([x]) => x >= BIN));
    const h = [...HALVINGS].reverse().find((x) => x.t <= t);
    const ath = Math.max(...hist.map((x) => x[1]));
    const s200 = i >= 199 ? hist.slice(-200).reduce((a, x) => a + x[1], 0) / 200 : null;
    const fut = wk[i + 52];
    q('[data-rd]').textContent = dateUtc(t);
    q('[data-rp]').textContent = Math.round(p).toLocaleString('pl-PL') + ' USD';
    q('[data-rk]').textContent = pl ? fx(pl.risk, 2) : '—';
    q('[data-rc]').textContent = h ? String(Math.round((t - h.t) / DAY)) : 'przed 1. halv.';
    q('[data-ra]').textContent = sgn((p / ath - 1) * 100, 0, '%');
    q('[data-rs]').textContent = s200 ? fx(p / s200, 2) + '×' : '—';
    q('[data-rf]').textContent = fut ? sgn((fut[1] / p - 1) * 100, 0, '%') : '—';
  };
  const r = q<HTMLInputElement>('[data-rr]');
  r.oninput = () => upd(+r.value);
  upd(+r.value);
}
