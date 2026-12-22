/**
 * Aktualizacje protokołu Bitcoina: status wybranych BIP-ów (soft forki, ochrona przed komputerami kwantowymi)
 * z repozytorium bitcoin/bips i ostatnie wydanie Bitcoin Core. Publiczne pliki GitHuba, bez klucza, raz na dobę.
 */
import { fetchWithTimeout } from './dataClient';

const KEY = 'cm_proto_v1';
const TTL = 24 * 3600_000;
const README = 'https://raw.githubusercontent.com/bitcoin/bips/master/README.mediawiki';
const RELEASES = 'https://api.github.com/repos/bitcoin/bitcoin/releases/latest';

/** Śledzone propozycje: numer, co zmienia, czy dotyczy ryzyka kwantowego. */
export const TRACKED_BIPS: Array<{ n: number; what: string; quantum?: boolean }> = [
  { n: 360, what: 'nowy typ adresu, który nie ujawnia klucza publicznego', quantum: true },
  { n: 361, what: 'plan przejścia na podpisy odporne na komputery kwantowe', quantum: true },
  { n: 54, what: 'porządki w zasadach konsensusu (stare błędy)' },
  { n: 119, what: 'CTV: z góry ustalone wydatki, skarbce' },
  { n: 347, what: 'OP_CAT: bogatsze skrypty' },
  { n: 348, what: 'CSFS: podpis pod dowolną wiadomością' },
  { n: 110, what: 'tymczasowe ograniczenie danych w transakcjach' },
];

/**
 * Udział podaży BTC z ujawnionym kluczem publicznym (sugestie #263.6, #263.7). Pomiary Glassnode cytowane w prasie
 * 26.11.2026; darmowego API nie ma, więc wartości wpisane na stałe i datowane.
 */
export const EXPOSED: Array<{ label: string; pct: number }> = [{ label: 'początek 2021', pct: 24.8 }, { label: 'maj 2026', pct: 30.2 }, { label: '10.11.2026', pct: 35.4 }];
export const EXPOSED_BTC = 7.12e6;
/** Najstarsze adresy (P2PK, m.in. z czasów Satoshiego): klucz widoczny od początku. */
export const EXPOSED_P2PK = 1.71e6;

const STATUS: Record<string, string> = {
  Draft: 'szkic', Complete: 'gotowa propozycja', Deployed: 'wdrożona', Closed: 'zamknięta',
  Proposed: 'gotowa propozycja', Final: 'wdrożona', Active: 'wdrożona', Rejected: 'odrzucona', Withdrawn: 'wycofana', Deferred: 'odłożona',
};
export const statusPl = (s: string): string => STATUS[s] ?? s;

export interface Bip { n: number; title: string; status: string }
export interface Protocol { at: number; bips: Bip[]; core: { tag: string; t: number } | null }

/** Tabela z README bitcoin/bips: każdy wiersz zaczyna się od „|-”, komórki od „| ”. */
export function parseBips(text: string): Bip[] {
  const out: Bip[] = [];
  for (const row of text.split(/^\|-/m)) {
    const cells = row.split('\n').filter((l) => l.startsWith('| ')).map((l) => l.slice(2).trim());
    const n = Number(cells[0]?.match(/^\[\[bip-(\d+)\./)?.[1]);
    if (!n || cells.length < 6 || !TRACKED_BIPS.some((b) => b.n === n)) continue;
    out.push({ n, title: cells[2], status: cells[5] });
  }
  return out;
}

export function cachedProtocol(): Protocol | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Protocol | null; } catch { return null; }
}

let inflight: Promise<Protocol | null> | null = null;
export function loadProtocol(): Promise<Protocol | null> {
  const c = cachedProtocol();
  if (c && Date.now() - c.at < TTL) return Promise.resolve(c);
  inflight ??= (async () => {
    const [bips, core] = await Promise.all([
      fetchWithTimeout(README, 15000).then((r) => r.text()).then(parseBips).catch(() => [] as Bip[]),
      fetchWithTimeout(RELEASES, 10000).then((r) => r.json()).then((j: { tag_name?: string; published_at?: string }) => (j.tag_name && j.published_at ? { tag: j.tag_name, t: Date.parse(j.published_at) } : null)).catch(() => null),
    ]);
    if (!bips.length) return c;
    const out: Protocol = { at: Date.now(), bips, core: core ?? c?.core ?? null };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca */ }
    return out;
  })().finally(() => { inflight = null; });
  return inflight;
}
