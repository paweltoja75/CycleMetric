/**
 * Diagnostyka ryzyka ceny na prawdziwych danych (CI): pobiera historię jak aplikacja
 * (Bitstamp 2011–2017 + Binance dziennie) i wypisuje stan modeli Cowena i Power Law.
 * Użycie: npx vite-node scripts/smoke/riskCheck.ts
 */
import { fetchDailyHistory } from '../../src/core/dataClient';
import { fetchEarlyDaily, mergeDaily, weeklyFromDaily } from '../../src/core/history';
import { cowenRiskSeries } from '../../src/math/cowenRisk';
import { powerLawRiskSeries } from '../../src/math/powerLaw';

const d = (t: number) => new Date(t).toISOString().slice(0, 10);
const daily = await fetchDailyHistory();
let early: Awaited<ReturnType<typeof fetchEarlyDaily>> = [];
try { early = await fetchEarlyDaily(daily[0][0]); } catch (e) { console.log('Bitstamp: błąd', String(e)); }
const all = mergeDaily(early, daily);
console.log(`świece: Bitstamp ${early.length} (od ${early[0] ? d(early[0][0]) : '—'}), Binance ${daily.length} (od ${d(daily[0][0])}), razem ${all.length}`);
const closes = all.map((k) => [k[0], k[4]] as [number, number]);
const cw = cowenRiskSeries(closes);
if (!cw) console.log('Cowen: brak (za krótka historia)');
else {
  const s = cw.series;
  const minI = s.reduce((m, p, i) => (p[1] < s[m][1] ? i : m), 0);
  console.log(`Cowen: teraz ${cw.last.toFixed(3)} · cena ${closes.at(-1)![1].toFixed(0)} · SMA374 ${cw.ma.toFixed(0)} · min/max x ${cw.mn.toFixed(2)}/${cw.mx.toFixed(2)} · najniżej ${s[minI][1].toFixed(3)} (${d(s[minI][0])})`);
  for (const y of [2015, 2019, 2022, 2025, 2026]) { const p = s.find(([t]) => t >= Date.UTC(y, 0, 1)); if (p) console.log(`  ${d(p[0])}: ${p[1].toFixed(3)}`); }
  console.log('  ostatnie 10 dni:', s.slice(-10).map((p) => p[1].toFixed(3)).join(' '));
}
const wk = weeklyFromDaily(all).map((k) => [k[0] + 7 * 86_400_000, k[4]] as [number, number]);
const pl = powerLawRiskSeries(wk);
console.log(`Power Law: teraz ${pl.at(-1)?.[1].toFixed(3)} · tydzień ${pl.at(-1) ? d(pl.at(-1)![0]) : '—'}`);
