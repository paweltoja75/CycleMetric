/**
 * Aktualne odczyty aplikacji w kilku linijkach tekstu. Analiza odcinka na telefonie dostaje je w prompcie,
 * żeby porównać liczby twórcy z naszymi i wskazać, jakich danych nam brakuje (Saz, 19.12.2026).
 */
import { summaryRisk } from '../math/compass';
import { chainRiskNow } from './chainRisk';
import { getData } from './store';

const n = (v: number | null | undefined, d = 2): string => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));

export function appSnapshotText(): string {
  const D = getData();
  const last = (id: string): number | null => { const s = D.onchain?.series[id]; return s?.length ? s[s.length - 1][1] : null; };
  const fng = D.ext?.fng?.value ?? null;
  const z = last('mvrv-zscore');
  const ch = chainRiskNow()?.total ?? null;
  const sum = summaryRisk(D.risk, z, fng, ch).total;
  const rows: Array<[string, string]> = [
    ['Cena BTC (USD)', n(D.price, 0)],
    ['Ryzyko cyklu 0–1 (model w stylu Cowena: ln(cena/SMA374) × czas)', n(D.risk)],
    ['Ryzyko łączne 0–1 (50% cena, 30% on-chain, 20% Fear & Greed)', n(sum)],
    ['Ryzyko on-chain 0–1 (MVRV Z, MVRV, NUPL, Puell, koszt STH)', n(ch)],
    ['MVRV Z-Score', n(z)],
    ['NUPL', n(last('nupl'))],
    ['Puell Multiple', n(last('puell-multiple'))],
    ['Cena realizowana (USD)', n(last('realized-price'), 0)],
    ['Koszt STH (USD)', n(last('sth-realized-price'), 0)],
    ['Koszt LTH (USD)', n(last('lth-realized-price'), 0)],
    ['Fear & Greed 0–100', fng == null ? '—' : String(fng)],
  ];
  const known = rows.filter(([, v]) => v !== '—');
  if (!known.length) return '';
  return `AKTUALNE ODCZYTY CYCLEMETRIC (${new Date().toISOString().slice(0, 10)}):\n` + known.map(([k, v]) => `- ${k}: ${v}`).join('\n');
}
