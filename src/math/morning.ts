/**
 * „Rano w 30 s”: kilka krótkich zdań o rynku do przeczytania albo odsłuchania rano.
 * Czysta funkcja bez DOM: dostaje gotowe liczby z aplikacji i składa z nich tekst (PL albo EN).
 * Liczby zapisane słownie-przyjaźnie (np. „dolarów”, „procent”), żeby syntezator mowy czytał je naturalnie.
 */

export interface MorningInput {
  now: number;
  price: number | null;
  chg24: number | null;
  risk: number | null;
  /** Ryzyko z poprzedniego dnia (dzienna migawka), do „od wczoraj”. */
  riskPrev: number | null;
  sum: number | null;
  fng: number | null;
  dca: { side: 'buy' | 'sell' | 'hold'; band: number; usd: number } | null;
  /** Werdykt przypływ/łódka z Kompasu, np. „Przypływ i łódka sprzyjają”. */
  tide: string | null;
  event: { short: string; t: number } | null;
  /** Indeks zmienności opcji Deribit (DVOL), jeśli pobrany. */
  dvol: number | null;
  /** Indeks sezonu altów 0–100, jeśli policzony. */
  alt: number | null;
}

export type MorningLang = 'pl' | 'en';

const DAY = 86_400_000;

const num = (v: number, d: number, lang: MorningLang): string =>
  v.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

const signed = (v: number, d: number, lang: MorningLang): string =>
  (v >= 0 ? (lang === 'pl' ? 'plus ' : 'up ') : lang === 'pl' ? 'minus ' : 'down ') + num(Math.abs(v), d, lang);

export function riskZone(r: number, lang: MorningLang = 'pl'): string {
  const pl = ['głęboka akumulacja', 'akumulacja', 'neutralnie', 'podwyższone', 'wysokie'];
  const en = ['deep accumulation', 'accumulation', 'neutral', 'elevated', 'high'];
  const i = r < 0.2 ? 0 : r < 0.4 ? 1 : r < 0.6 ? 2 : r < 0.8 ? 3 : 4;
  return (lang === 'pl' ? pl : en)[i];
}

export function fngWord(v: number, lang: MorningLang = 'pl'): string {
  const pl = ['skrajny strach', 'strach', 'neutralnie', 'chciwość', 'skrajna chciwość'];
  const en = ['extreme fear', 'fear', 'neutral', 'greed', 'extreme greed'];
  const i = v < 25 ? 0 : v < 45 ? 1 : v <= 55 ? 2 : v <= 75 ? 3 : 4;
  return (lang === 'pl' ? pl : en)[i];
}

/** Kiedy jest wydarzenie, słowami: „dziś o 14:30”, „jutro o 20:00”, „w piątek 19 grudnia”. */
export function whenWords(t: number, now: number, lang: MorningLang = 'pl'): string {
  const loc = lang === 'pl' ? 'pl-PL' : 'en-US';
  const d0 = new Date(now);
  const start = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
  const dd = Math.floor((t - start) / DAY);
  const hm = new Date(t).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  if (dd <= 0) return lang === 'pl' ? `dziś o ${hm}` : `today at ${hm}`;
  if (dd === 1) return lang === 'pl' ? `jutro o ${hm}` : `tomorrow at ${hm}`;
  const day = new Date(t).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
  return lang === 'pl' ? `w ${day}`.replace(/^w (wtorek)/, 'we $1') : `on ${day}`;
}

export function greeting(now: number, lang: MorningLang = 'pl'): string {
  const h = new Date(now).getHours();
  if (lang === 'en') return h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
  return h < 18 ? 'Dzień dobry.' : 'Dobry wieczór.';
}

/** Zdania skrótu. Pomija to, czego nie ma w danych (nic nie zmyślamy). */
export function morningLines(i: MorningInput, lang: MorningLang = 'pl'): string[] {
  const pl = lang === 'pl';
  const out: string[] = [];
  if (i.price != null && i.price > 0) {
    const p = Math.round(i.price).toLocaleString(pl ? 'pl-PL' : 'en-US');
    const c = i.chg24 == null ? '' : pl ? `, ${signed(i.chg24, 1, lang)} procent w dobę` : `, ${signed(i.chg24, 1, lang)} percent in 24 hours`;
    out.push(pl ? `Bitcoin kosztuje ${p} dolarów${c}.` : `Bitcoin is at ${p} dollars${c}.`);
  }
  if (i.risk != null) {
    let s = pl ? `Ryzyko cyklu ${num(i.risk, 2, lang)}, ${riskZone(i.risk, lang)}` : `Cycle risk ${num(i.risk, 2, lang)}, ${riskZone(i.risk, lang)}`;
    if (i.riskPrev != null) {
      const d = i.risk - i.riskPrev;
      s += Math.abs(d) < 0.005 ? (pl ? ', bez zmian od wczoraj' : ', unchanged since yesterday') : pl ? `, ${signed(d, 2, lang)} od wczoraj` : `, ${signed(d, 2, lang)} since yesterday`;
    }
    if (i.sum != null) s += pl ? `. Ryzyko łączne ${num(i.sum, 2, lang)}` : `. Summary risk ${num(i.sum, 2, lang)}`;
    out.push(s + '.');
  }
  if (i.tide) out.push(i.tide.replace(/\.?$/, '.'));
  if (i.fng != null) out.push(pl ? `Strach i chciwość: ${i.fng}, ${fngWord(i.fng, lang)}.` : `Fear and greed: ${i.fng}, ${fngWord(i.fng, lang)}.`);
  if (i.dvol != null) {
    const w = i.dvol < 40 ? (pl ? 'spokojnie' : 'calm') : i.dvol < 60 ? (pl ? 'normalnie' : 'normal') : pl ? 'nerwowo' : 'nervous';
    out.push(pl ? `Zmienność opcji DVOL ${Math.round(i.dvol)}, ${w}.` : `Options volatility DVOL ${Math.round(i.dvol)}, ${w}.`);
  }
  if (i.alt != null) {
    const w = i.alt >= 75 ? (pl ? 'sezon altów' : 'altcoin season') : i.alt <= 25 ? (pl ? 'sezon bitcoina' : 'bitcoin season') : pl ? 'bez wyraźnego sezonu' : 'no clear season';
    out.push(pl ? `Indeks altów ${Math.round(i.alt)} na 100, ${w}.` : `Altcoin index ${Math.round(i.alt)} of 100, ${w}.`);
  }
  if (i.dca) {
    const u = Math.round(i.dca.usd).toLocaleString(pl ? 'pl-PL' : 'en-US');
    out.push(
      i.dca.side === 'buy'
        ? pl ? `Plan DCA na dziś: kup ${i.dca.band} razy, czyli ${u} dolarów.` : `DCA plan today: buy ${i.dca.band} times, that is ${u} dollars.`
        : i.dca.side === 'sell'
          ? pl ? `Plan DCA na dziś: sprzedaj ${-i.dca.band} razy, około ${u} dolarów.` : `DCA plan today: sell ${-i.dca.band} times, about ${u} dollars.`
          : pl ? 'Plan DCA na dziś: nic nie rób.' : 'DCA plan today: do nothing.',
    );
  }
  if (i.event && i.event.t > i.now && i.event.t - i.now < 7 * DAY) {
    out.push(pl ? `Najbliżej z makro: ${i.event.short} ${whenWords(i.event.t, i.now, lang)}.` : `Next macro event: ${i.event.short} ${whenWords(i.event.t, i.now, lang)}.`);
  }
  return out;
}

/** Cały tekst do odsłuchania: powitanie, zdania i krótkie zastrzeżenie. */
export function morningSpeech(lines: string[], now: number, lang: MorningLang = 'pl'): string {
  if (!lines.length) return lang === 'pl' ? 'Brak danych. Otwórz aplikację z internetem.' : 'No data yet. Open the app with internet.';
  return [greeting(now, lang), ...lines, lang === 'pl' ? 'To nie jest porada inwestycyjna.' : 'This is not investment advice.'].join(' ');
}
