/**
 * Wyciąg danych do analizy (samodzielnej albo przez AI): jeden plik Markdown z czytelnym opisem
 * portfela, transakcji z kontekstem rynku w dniu zakupu, ustawień DCA, celu i notatek,
 * a na końcu te same dane jako JSON do wczytania przez program.
 * Tylko dane zapisane w aplikacji i realne odczyty rynku. Bez kluczy API.
 */
import { summarize, type LedgerEntry } from '../math/ledger';
import { valueAt, type Point } from '../math/stats';

export interface AiExportInput {
  now: Date;
  version: string;
  price?: number;
  riskModel: string;
  /** seria ryzyka 0–1 [t, v] wybranego modelu */
  risk: Point[];
  /** dzienne zamknięcia BTC [t, close] */
  closes: Point[];
  fng?: { value: number; label: string };
  onchain?: Record<string, Point[]>;
  hold: Array<{ t: string; a: number; c?: number }>;
  ledger: LedgerEntry[];
  goal?: { target: number; monthly: number; ret: number; infl: number };
  dca?: { baseUsd: number; sellBaseUsd: number; sellPct: number };
  notes: unknown[];
  markers: Array<{ t: number; label: string }>;
  lifeGoals?: Array<{ name: string; target: number; due: string; share: number; current: number; pct: number }>;
  profile?: { label: string; monthly: number; freq: string } | null;
}

const DAY = 86_400_000;
const n2 = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('pl-PL', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
const usd = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : n2(v, v >= 100 ? 0 : 2) + ' USD');
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const zone = (r: number | null) => (r == null ? '—' : r < 0.2 ? 'bardzo niskie' : r < 0.4 ? 'niskie' : r < 0.6 ? 'neutralne' : r < 0.8 ? 'wysokie' : 'bardzo wysokie');
const lastOf = (s?: Point[]) => (s && s.length ? s[s.length - 1] : null);
const pl = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');

/** Transakcje z ryzykiem i ceną BTC w dniu transakcji oraz zmianą do dziś (dla tego samego aktywa: tylko BTC). */
export function enrichLedger(i: AiExportInput) {
  return [...i.ledger]
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
    .map((e) => {
      const t = Date.parse(e.d + 'T23:59:59Z');
      const risk = valueAt(i.risk, t);
      const btc = valueAt(i.closes, t);
      const nowPx = e.a === 'BTC' ? i.price ?? lastOf(i.closes)?.[1] ?? null : null;
      return {
        date: e.d,
        asset: e.a,
        side: e.side,
        qty: e.q,
        priceUsd: e.p,
        valueUsd: +(e.q * e.p).toFixed(2),
        feeUsd: e.fee ?? 0,
        riskThatDay: risk == null ? null : +risk.toFixed(3),
        btcCloseThatDay: btc == null ? null : Math.round(btc),
        changeSinceToPct: nowPx && e.p > 0 ? +((nowPx / e.p - 1) * 100).toFixed(1) : null,
        note: e.note ?? '',
      };
    });
}

export function buildAiExport(i: AiExportInput): { markdown: string; json: Record<string, unknown> } {
  const riskNow = lastOf(i.risk)?.[1] ?? null;
  const px = i.price ?? lastOf(i.closes)?.[1] ?? null;
  const oc = (id: string) => lastOf(i.onchain?.[id])?.[1] ?? null;
  const tx = enrichLedger(i);
  const sum = summarize(i.ledger);
  const btcBuys = tx.filter((x) => x.asset === 'BTC' && x.side === 'buy' && x.riskThatDay != null);
  const wRisk = btcBuys.length ? btcBuys.reduce((s, x) => s + x.riskThatDay! * x.valueUsd, 0) / btcBuys.reduce((s, x) => s + x.valueUsd, 0) : null;
  const ago = (d: number) => valueAt(i.risk, i.now.getTime() - d * DAY);

  const market = {
    date: day(i.now.getTime()),
    btcPriceUsd: px == null ? null : Math.round(px),
    riskModel: i.riskModel,
    riskNow: riskNow == null ? null : +riskNow.toFixed(3),
    risk30dAgo: ago(30) == null ? null : +ago(30)!.toFixed(3),
    risk365dAgo: ago(365) == null ? null : +ago(365)!.toFixed(3),
    fearGreed: i.fng ?? null,
    mvrvZ: oc('mvrv-zscore'),
    nupl: oc('nupl'),
    realizedPriceUsd: oc('realized-price'),
    puell: oc('puell-multiple'),
    sthCostBasisUsd: oc('sth-realized-price'),
    lthCostBasisUsd: oc('lth-realized-price'),
  };
  const holdings = i.hold.filter((h) => h.a > 0).map((h) => ({ asset: h.t, qty: h.a, avgCostUsd: h.c ?? null, valueUsd: h.t === 'BTC' && px ? Math.round(h.a * px) : null }));

  const L: string[] = [];
  L.push(`# CycleMetric: wyciąg danych (${market.date})`);
  L.push('');
  L.push(`Wersja aplikacji ${i.version}. Dane z telefonu użytkownika i publicznych źródeł rynkowych. To nie jest porada inwestycyjna.`);
  L.push('');
  L.push('## Jak użyć z AI');
  L.push('Wklej ten plik do asystenta AI i poproś na przykład: „Oceń moje zakupy DCA względem ryzyka cyklu w dniu zakupu. Co robię dobrze, co poprawić, jak mogę rozłożyć kolejne zakupy i ewentualne sprzedaże?”');
  L.push('');
  L.push('Ryzyko to liczba od 0 (dno cyklu, tanio) do 1 (szczyt cyklu, drogo), liczona z historii ceny BTC od 2010 r.' + (i.riskModel === 'cowen' ? ' Model w stylu Benjamina Cowena: logarytm ceny do średniej 374 dni, skalowany czasem.' : i.riskModel === 'pl' ? ' Model Power Law.' : ' Średnia modelu Cowena i Power Law.'));
  L.push('');
  L.push('## Rynek dziś');
  L.push(`- Cena BTC: ${usd(market.btcPriceUsd)}`);
  L.push(`- Ryzyko: ${n2(market.riskNow, 3)} (${zone(riskNow)}), 30 dni temu ${n2(market.risk30dAgo, 3)}, rok temu ${n2(market.risk365dAgo, 3)}`);
  if (i.fng) L.push(`- Fear & Greed: ${i.fng.value}/100 (${i.fng.label})`);
  if (market.mvrvZ != null) L.push(`- MVRV Z-Score: ${n2(market.mvrvZ)}`);
  if (market.nupl != null) L.push(`- NUPL: ${n2(market.nupl, 3)}`);
  if (market.realizedPriceUsd != null) L.push(`- Cena realizowana: ${usd(market.realizedPriceUsd)}`);
  if (market.puell != null) L.push(`- Puell Multiple: ${n2(market.puell)}`);
  if (market.sthCostBasisUsd != null) L.push(`- Koszt krótkoterminowych holderów (STH): ${usd(market.sthCostBasisUsd)}${px ? `, cena ${n2(px / market.sthCostBasisUsd, 2)}× tego kosztu` : ''}`);
  if (market.lthCostBasisUsd != null) L.push(`- Koszt długoterminowych holderów (LTH): ${usd(market.lthCostBasisUsd)}`);
  L.push('');
  L.push('## Portfel (Kula Śnieżna)');
  if (!holdings.length) L.push('Brak wpisanych aktywów.');
  for (const h of holdings) L.push(`- ${h.asset}: ${n2(h.qty, 8)}${h.avgCostUsd ? `, średni koszt ${usd(h.avgCostUsd)}` : ''}${h.valueUsd != null ? `, wartość ${usd(h.valueUsd)}` : ''}`);
  L.push('');
  L.push('## Rejestr transakcji: podsumowanie');
  if (!sum.length) L.push('Brak transakcji w rejestrze.');
  for (const s of sum) L.push(`- ${s.a}: ${s.buys} ${pl(s.buys, 'zakup', 'zakupy', 'zakupów')}, ${s.sells} ${pl(s.sells, 'sprzedaż', 'sprzedaże', 'sprzedaży')} od ${s.first}. Ilość ${n2(s.qty, 8)}, średni koszt ${usd(s.avg)}, wpłacono ${usd(s.invested)}, zysk zrealizowany ${usd(s.realized)}`);
  if (wRisk != null) L.push(`- Średnie ryzyko w dniu zakupów BTC (ważone kwotą): ${n2(wRisk, 3)} (${zone(wRisk)})`);
  L.push('');
  if (tx.length) {
    L.push('## Transakcje z kontekstem rynku');
    L.push('| Data | Aktywo | Strona | Ilość | Cena USD | Kwota USD | Ryzyko w dniu | BTC w dniu | Zmiana do dziś |');
    L.push('|---|---|---|---|---|---|---|---|---|');
    for (const x of tx) L.push(`| ${x.date} | ${x.asset} | ${x.side === 'buy' ? 'kupno' : 'sprzedaż'} | ${n2(x.qty, 8)} | ${n2(x.priceUsd)} | ${n2(x.valueUsd)} | ${n2(x.riskThatDay, 3)} | ${n2(x.btcCloseThatDay, 0)} | ${x.changeSinceToPct == null ? '—' : n2(x.changeSinceToPct, 1) + '%'} |`);
    L.push('');
  }
  L.push('## Plan');
  if (i.dca) L.push(`- DCA: kwota bazowa ${usd(i.dca.baseUsd)} na zakup (mnożnik rośnie przy niskim ryzyku), sprzedaż przy wysokim ryzyku: ${i.dca.sellPct > 0 ? n2(i.dca.sellPct) + '% posiadanych BTC na krok' : 'baza ' + usd(i.dca.sellBaseUsd) + ' na krok'}`);
  if (i.goal) L.push(`- Cel: ${usd(i.goal.target)}, wpłata miesięczna ${usd(i.goal.monthly)}, zakładany zwrot ${n2(i.goal.ret)}% rocznie, inflacja ${n2(i.goal.infl)}%`);
  if (i.profile) L.push(`- Profil inwestora: ${i.profile.label}${i.profile.monthly ? `, ${usd(i.profile.monthly)} miesięcznie ${i.profile.freq === 'week' ? 'co tydzień' : 'raz w miesiącu'}` : ''}`);
  for (const g of i.lifeGoals ?? []) L.push(`- Cel „${cell(g.name)}”: ${usd(g.target)} do ${g.due}, ${n2(g.share, 0)}% portfela, teraz ${usd(g.current)} (${n2(g.pct, 0)}%)`);
  L.push('');
  const notes = (i.notes as unknown[][]).filter(Array.isArray).slice(0, 40);
  if (notes.length) {
    L.push('## Notatki (najnowsze)');
    for (const n of notes) L.push(`- ${cell(String(n[1] ?? ''))} · ${cell(String(n[0] ?? ''))}: ${cell(String(n[2] ?? '')).slice(0, 400)}`);
    L.push('');
  }
  if (i.markers.length) {
    L.push('## Własne markery');
    for (const m of i.markers) L.push(`- ${day(m.t)}: ${cell(m.label)}`);
    L.push('');
  }
  const json = { app: 'CycleMetric by SAZ', kind: 'ai-export', version: i.version, exportedAt: i.now.toISOString(), market, holdings, ledgerSummary: sum, transactions: tx, avgRiskOfBtcBuys: wRisk == null ? null : +wRisk.toFixed(3), dca: i.dca ?? null, goal: i.goal ?? null, profile: i.profile ?? null, lifeGoals: i.lifeGoals ?? [], notes: notes.map((n) => ({ date: n[1], title: n[0], text: n[2], tag: n[3] })), markers: i.markers.map((m) => ({ date: day(m.t), label: m.label })) };
  L.push('## Dane dla programu (JSON)');
  L.push('```json');
  L.push(JSON.stringify(json, null, 1));
  L.push('```');
  return { markdown: L.join('\n') + '\n', json };
}
