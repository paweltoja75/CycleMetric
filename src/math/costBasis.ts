/**
 * Koszt nabycia grup holderów (podejście Jamesa Checka, Checkonchain):
 *  - STH (krótkoterminowi, monety < 155 dni): ich średni koszt to granica hossy i bessy.
 *    Cena nad nim = nowi kupujący w zysku, trend wspierany. Pod nim = presja sprzedaży.
 *  - LTH (długoterminowi): ich koszt i cena realizowana historycznie wyznaczały strefy den.
 * Stosunek ceny do kosztu STH (STH-MVRV) pokazuje przegrzanie (> 1,3) albo kapitulację nowych (< 0,85).
 */
export interface CostBasisIn { price: number; sth?: number | null; lth?: number | null; realized?: number | null }
export interface CostBasisState {
  regime: 'bull' | 'bear' | 'deep' | 'unknown';
  label: string;
  cls: 'ok' | 'wa' | 'er';
  sthRatio: number | null;
  text: string;
}

export function costBasisState(i: CostBasisIn): CostBasisState {
  const r = i.sth ? i.price / i.sth : null;
  const floor = Math.max(i.lth ?? 0, i.realized ?? 0) || null;
  if (floor && i.price <= floor * 1.05) {
    return { regime: 'deep', label: 'strefa den', cls: 'ok', sthRatio: r, text: 'Cena przy koszcie długoterminowych holderów albo cenie realizowanej. W historii takie miejsca były najlepszymi okazjami na lata, choć mogły trwać miesiącami.' };
  }
  if (r == null) return { regime: 'unknown', label: 'brak danych', cls: 'wa', sthRatio: null, text: 'Czekam na dane o koszcie holderów.' };
  if (r >= 1) {
    const hot = r > 1.3;
    return { regime: 'bull', label: hot ? 'hossa, przegrzanie' : 'nad kosztem nowych', cls: hot ? 'er' : 'ok', sthRatio: r, text: hot ? 'Cena ponad 30% nad kosztem krótkoterminowych holderów. Nowi kupujący mają duże papierowe zyski, co w historii kończyło się realizacją zysków i korektą.' : 'Cena nad średnim kosztem krótkoterminowych holderów: nowi kupujący są w zysku i zwykle bronią tego poziomu. To struktura hossy.' };
  }
  return { regime: 'bear', label: r < 0.85 ? 'kapitulacja nowych' : 'pod kosztem nowych', cls: r < 0.85 ? 'ok' : 'wa', sthRatio: r, text: r < 0.85 ? 'Cena ponad 15% pod kosztem krótkoterminowych holderów. Nowi kupujący kapitulują ze stratą. Historycznie to końcówki spadków, ale nie gwarancja dna.' : 'Cena pod średnim kosztem krótkoterminowych holderów: nowi kupujący są na stracie i sprzedają przy powrotach do kosztu. Ten poziom staje się oporem. To struktura bessy.' };
}

/** Saylor (Bitcoin 2024): 20/29/37% rocznie od ok. 67 000 USD (26.07.2024) do 3 / 13 / 49 mln USD w 2045. */
export const BTC24 = { t0: Date.UTC(2024, 6, 26), p0: 67_000, bear: 0.2, base: 0.29, bull: 0.37 };
export function btc24Path(t: number, rate: number): number {
  return BTC24.p0 * Math.pow(1 + rate, (t - BTC24.t0) / (365.25 * 86_400_000));
}
