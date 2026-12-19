/**
 * Jedna skala stref ryzyka 0–1 dla całej aplikacji (przegląd 19.12.2026).
 * Wcześniej te same liczby miały trzy różne progi (0,3/0,6, 0,35/0,65 i 0,2/0,4/0,6/0,8).
 * Teraz każda karta, Memo, „Rano w 30 s”, powiadomienia i powłoka biorą nazwę i kolor stąd.
 * Pasma Dynamic DCA (mnożnik kupna/sprzedaży) to osobna rzecz: reguła strategii, nie nazwa strefy.
 */
export const ZONE_EDGES = [0.2, 0.4, 0.6, 0.8] as const;
export const ZONES_PL = ['głęboka akumulacja', 'akumulacja', 'neutralnie', 'podwyższone', 'wysokie'] as const;
export const ZONES_EN = ['deep accumulation', 'accumulation', 'neutral', 'elevated', 'high'] as const;
/** Klasa koloru (ok = zielony, wa = żółty, er = czerwony) dla każdej strefy. */
const CLS = ['ok', 'ok', 'wa', 'er', 'er'] as const;

/** Numer strefy 0–4. */
export const zoneOf = (r: number): number => Math.max(0, Math.min(4, Math.floor(r / 0.2 + 1e-9)));
/** Nazwa strefy małą literą, np. „akumulacja”. */
export const zoneName = (r: number, lang: 'pl' | 'en' = 'pl'): string => (lang === 'en' ? ZONES_EN : ZONES_PL)[zoneOf(r)];
/** Nazwa strefy wielką literą do etykiet, np. „Akumulacja”. */
export const zoneLabel = (r: number): string => {
  const n = zoneName(r);
  return n.charAt(0).toUpperCase() + n.slice(1);
};
/** Klasa CSS: ok / wa / er. */
export const zoneCls = (r: number): 'ok' | 'wa' | 'er' => CLS[zoneOf(r)];
/** Kolor CSS strefy. */
export const zoneColor = (r: number): string => `var(--${zoneCls(r)})`;
