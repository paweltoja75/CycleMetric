import { getData } from '../../core/store';
import { liquidityRisk } from '../../math/compass';
import { percentileRank } from '../../math/compass';
import { liqInput } from '../compass/compassView';
import { esc, fx, live } from '../ui';

/**
 * Cykle cywilizacyjne i długie (Analiza → Macro → Mapa cykli → Cywilizacyjne).
 * Każdy cykl ma jawną siłę dowodów. Faza (−1 przeciw ryzyku, 0 przejściowo, +1 sprzyja) wchodzi
 * do „zgodności długich cykli” tylko wtedy, gdy cykl ma określony okres albo da się go zmierzyć danymi.
 * Cykle bez podstaw empirycznych są wymienione osobno, z powodem, i nie wpływają na wynik.
 */

type Phase = -1 | 0 | 1;
export interface LongCycle {
  name: string;
  author: string;
  period: string;
  evidence: 1 | 2 | 3; // 1 słabe, 2 umiarkowane, 3 mocne
  status: 'Dane' | 'Hipoteza' | 'Idea' | 'Historyczny';
  phase: () => { p: Phase | null; text: string };
  what: string;
  investor: string;
}

const MPT = (id: string) => getData().macro?.[id]?.pts ?? [];
const fixed = (p: Phase, text: string) => () => ({ p, text });

export const CYCLES: LongCycle[] = [
  {
    name: 'Rewolucje technologiczno-ekonomiczne', author: 'Carlota Perez', period: '40–60 lat', evidence: 2, status: 'Hipoteza',
    what: 'Każda wielka technologia przechodzi przez instalację (kapitał spekulacyjny, bańka w liderach), punkt zwrotny (krach i regulacje) i wdrożenie (szeroki „złoty wiek”). Pięć fal od 1771 r.: przemysł, kolej, stal i elektryczność, ropa i auta, informatyka.',
    investor: 'W instalacji wygrywają liderzy i rośnie koncentracja indeksów. Punkt zwrotny bywa bolesny dla liderów, a wdrożenie podnosi resztę gospodarki.',
    phase: fixed(0, 'Fala informatyczna (od 1971) jest w wdrożeniu. AI wygląda na początek nowej instalacji: inwestycje pięciu gigantów ponad 800 mld USD w 2026 r. i wąska szerokość rynku. Między fazami.'),
  },
  {
    name: 'Cykle sekularne (strukturalno-demograficzne)', author: 'Peter Turchin, kliodynamika', period: '200–300 lat, w nich fale niepokoju ok. 50 lat', evidence: 2, status: 'Hipoteza',
    what: 'Wzrost populacji obniża płace realne, rośnie nadprodukcja elit (więcej chętnych niż stanowisk władzy i majątku), państwo popada w kłopoty fiskalne. Model testowany na bazie danych historycznych Seshat.',
    investor: 'Faza dezintegracji to większa zmienność polityczna, populizm, wyższe deficyty. Sprzyja aktywom twardym i rozproszeniu ryzyka.',
    phase: fixed(-1, 'Turchin w 2010 r. przewidział szczyt niestabilności w USA ok. 2020 r. i jego wysoki poziom w latach 20. Wskaźniki: polaryzacja, długi, rozwarstwienie.'),
  },
  {
    name: 'Cykl kredytowy Minsky’ego', author: 'Hyman Minsky', period: 'bez stałego okresu, zwykle 8–10 lat', evidence: 3, status: 'Dane',
    what: 'Stabilność rodzi niestabilność: po latach spokoju finansowanie przechodzi od bezpiecznego (hedge) do spekulacyjnego i „Ponzi”. Kończy się „momentem Minsky’ego”, czyli wymuszoną wyprzedażą.',
    investor: 'Bardzo wąskie spready kredytowe to zadowolenie z siebie i późna faza. Bardzo szerokie, po krachu, to historycznie okazje.',
    phase: () => {
      const hy = MPT('BAMLH0A0HYM2');
      if (!hy.length) return { p: null, text: 'Czekam na spread HY z FRED.' };
      const v = hy[hy.length - 1][1];
      const pr = percentileRank(hy, v, 25);
      if (pr == null) return { p: null, text: `Spread HY ${fx(v, 2)} pp.` };
      const p: Phase = pr < 0.25 ? -1 : pr > 0.7 ? 1 : 0;
      return { p, text: `Spread HY ${fx(v, 2)} pp, ${Math.round(pr * 100)}. percentyl z 25 lat. ${p === -1 ? 'Wąsko: faza spekulacyjna, mało premii za ryzyko.' : p === 1 ? 'Szeroko: stres, historycznie okazja.' : 'Środek zakresu.'}` };
    },
  },
  {
    name: 'Cykl płynności globalnej', author: 'Michael Howell', period: 'ok. 5–6 lat (ok. 65 mies.)', evidence: 2, status: 'Dane',
    what: 'Płynność (bilanse banków centralnych, kredyt, refinansowanie długu) faluje w rytmie ok. 5–6 lat. BTC jest jednym z najbardziej wrażliwych na nią aktywów.',
    investor: 'Rosnąca płynność sprzyja BTC i akcjom wzrostowym, malejąca złotu i gotówce.',
    phase: () => {
      const r = liquidityRisk(liqInput()).total;
      if (r == null) return { p: null, text: 'Czekam na dane FRED.' };
      return { p: r < 0.45 ? 1 : r > 0.6 ? -1 : 0, text: `Ryzyko płynności z Kompasu: ${fx(r, 2)} (0 luźno, 1 ciasno).` };
    },
  },
  {
    name: 'Krótki cykl zadłużenia', author: 'Ray Dalio', period: '5–8 lat', evidence: 3, status: 'Dane',
    what: 'Bank centralny obniża stopy, kredyt rośnie, gospodarka się rozgrzewa, rosną stopy, kredyt hamuje. To w praktyce cykl biznesowy.',
    investor: 'Podwyżki stóp w późnym cyklu ciążą aktywom długiego trwania, a pierwsze obniżki po kryzysie otwierają hossy.',
    phase: () => {
      const f = MPT('DFEDTARU');
      if (f.length < 260) return { p: null, text: 'Czekam na stopę Fed z FRED.' };
      const ch = f[f.length - 1][1] - f[f.length - 260][1];
      return { p: ch > 0.2 ? -1 : ch < -0.2 ? 1 : 0, text: `Stopa Fed: ${fx(f[f.length - 1][1], 2)}%, zmiana r/r ${ch >= 0 ? '+' : ''}${fx(ch, 2)} pp. ${ch > 0.2 ? 'Zacieśnianie.' : ch < -0.2 ? 'Luzowanie.' : 'Bez wyraźnej zmiany.'}` };
    },
  },
  {
    name: 'Fale Kondratiewa', author: 'Nikołaj Kondratiew, Joseph Schumpeter', period: '40–60 lat', evidence: 1, status: 'Hipoteza',
    what: 'Długie fale cen i produkcji związane z innowacjami. Statystycznie słabo potwierdzone (mało pełnych cykli w danych).',
    investor: 'Tło na dekady, nie sygnał na lata.',
    phase: fixed(-1, 'Zwolennicy opisują szczyt cyklu surowcowego jako bliski, po nim trudniejsze lata.'),
  },
  {
    name: 'Cykl pokoleń (Czwarty Zwrot)', author: 'Strauss i Howe', period: '80–100 lat', evidence: 1, status: 'Hipoteza',
    what: 'Cztery „zwroty” po ok. 20 lat. Ostatni, kryzysowy, od ok. 2008 do ok. 2030 r.',
    investor: 'Hipoteza społeczna, nie model rynkowy. Pomaga rozumieć narracje.',
    phase: fixed(-1, 'Według autorów trwa faza kryzysu (ok. 2008–2030).'),
  },
  {
    name: 'Nieruchomości 18-letni', author: 'Homer Hoyt, Fred Harrison', period: 'ok. 18 lat', evidence: 2, status: 'Hipoteza',
    what: 'Szczyty cen ziemi i kredytu hipotecznego co ok. 18 lat (1990, 2007). Działa przez kredyt i spekulację gruntami.',
    investor: 'Szczyt nieruchomości poprzedzał kryzysy bankowe.',
    phase: fixed(-1, 'Zwolennicy wskazują szczyt ok. 2024–2026.'),
  },
  {
    name: 'Karta Bennera', author: 'Samuel Benner (1875)', period: 'naprzemienne 8–9–10 lat', evidence: 1, status: 'Hipoteza',
    what: 'XIX-wieczna karta lat paniki, dobrych i trudnych czasów, oparta na cenach surówki, świń i zboża.',
    investor: 'Ciekawostka z zaskakująco trafnymi datami, ale bez mechanizmu.',
    phase: fixed(-1, '2026 to rok „dobrych czasów”, czyli wg karty sprzedaży.'),
  },
  {
    name: 'Asabijja', author: 'Ibn Chaldun (XIV w.)', period: 'ok. 3–4 pokolenia (ok. 120 lat)', evidence: 1, status: 'Idea',
    what: 'Spójność grupy (asabijja) pozwala zdobyć władzę, a dobrobyt i luksus ją rozpuszczają w 3–4 pokoleniach. Prekursor kliodynamiki.',
    investor: 'Rama jakościowa: jak rozpad zaufania społecznego przekłada się na ryzyko polityczne.',
    phase: () => ({ p: null, text: 'Brak daty do policzenia, tylko rama myślowa.' }),
  },
  {
    name: 'Corsi e ricorsi', author: 'Giambattista Vico (1725)', period: 'bez okresu', evidence: 1, status: 'Idea',
    what: 'Spirala cywilizacji: wiek bogów, herosów i ludzi, potem upadek i powrót na wyższym poziomie.',
    investor: 'Filozofia historii, bez dat. Nie wchodzi do wyniku.',
    phase: () => ({ p: null, text: 'Rama myślowa bez pomiaru.' }),
  },
  {
    name: 'Cykle maltuzjańskie', author: 'Thomas Malthus (1798)', period: 'stulecia (przed rewolucją przemysłową)', evidence: 2, status: 'Historyczny',
    what: 'Ludność rośnie szybciej niż żywność, płace spadają, przychodzi głód lub zaraza. Dobrze widoczne do XIX w., potem przerwane przez wzrost wydajności.',
    investor: 'Dziś działa pośrednio przez ceny żywności i energii oraz w modelu Turchina.',
    phase: () => ({ p: null, text: 'Nie dotyczy współczesnych bogatych gospodarek.' }),
  },
  {
    name: 'Katalog okresowości', author: 'Edward R. Dewey, Fundacja Badań Cykli (1941)', period: 'np. 9,2; 18,2; 54 lata', evidence: 1, status: 'Hipoteza',
    what: 'Dewey zebrał setki okresowości z gospodarki i przyrody. Część pokrywa się z Juglarem, cyklem 18-letnim i Kondratiewem, ale wiele nie przetrwało testów poza próbą.',
    investor: 'Dobre źródło pomysłów do sprawdzenia, nie gotowe sygnały.',
    phase: () => ({ p: null, text: 'Każdą okresowość trzeba testować osobno.' }),
  },
];

const REJECTED: Array<[string, string]> = [
  ['Siedem lat obfitości i głodu (Józef, Biblia)', 'Opowieść o śnie faraona, a nie zapis pomiarów. Nie znaleziono 14-letniej okresowości w danych o wylewach Nilu ani zbiorach.'],
  ['14-letni cykl Egiptu', 'Wylewy Nilu są dobrze zapisane (nilometry od VII w.), ale ich zmienność wiąże się z monsunem i El Niño, bez stałego okresu 14 lat.'],
  ['12-letni cykl rolniczy Chin (Ji Ran, Jowisz)', 'Opisany w „Zapiskach historyka” jako 6 lat urodzaju i 6 nieurodzaju w rytmie obiegu Jowisza. Brak mechanizmu i brak potwierdzenia w danych o plonach.'],
  ['Cykl sześcienny i prawo wibracji (Gann)', 'Brak sprawdzalnej definicji: nie da się go policzyć tak, żeby inna osoba dostała ten sam wynik.'],
  ['Plamy słoneczne (Jevons, 11 lat)', 'Związek z cenami zbóż i kryzysami nie przetrwał testów na dłuższych danych.'],
  ['Fale Elliotta', 'To struktura ceny, a nie cykl czasowy. Są w Chart Lab jako narzędzie rysunkowe (grupa formacji).'],
  ['Cykl „niemiecki” i „włoski”', 'Nie znalazłem źródła z definicją i okresem. Jeśli masz link albo autora, sprawdzę i dodam.'],
];

const EVI = ['', 'słabe', 'umiarkowane', 'mocne'];
const phaseTxt = (p: Phase | null) => (p == null ? 'poza wynikiem' : p < 0 ? 'przeciw ryzyku' : p > 0 ? 'sprzyja' : 'przejściowo');
const phaseCls = (p: Phase | null) => (p == null ? '' : p < 0 ? 'er' : p > 0 ? 'ok' : 'wa');

export function longConsensus(): { score: number | null; n: number; neg: number; pos: number } {
  const ph = CYCLES.map((c) => ({ p: c.phase().p, w: c.evidence })).filter((x) => x.p != null) as Array<{ p: Phase; w: number }>;
  if (!ph.length) return { score: null, n: 0, neg: 0, pos: 0 };
  const w = ph.reduce((a, x) => a + x.w, 0);
  return { score: ph.reduce((a, x) => a + x.p * x.w, 0) / w, n: ph.length, neg: ph.filter((x) => x.p < 0).length, pos: ph.filter((x) => x.p > 0).length };
}

export function mountLongCycles(el: HTMLElement): void {
  live(el, () => {
    const c = longConsensus();
    const pos = c.score == null ? 50 : Math.round((1 - (c.score + 1) / 2) * 100);
    el.innerHTML = `<div class="card"><div class="row"><h2>Zgodność długich cykli</h2><span class="chip">${c.n} cykli w wyniku</span></div>
      <div style="margin-top:6px" class="big ${c.score == null ? '' : c.score < -0.2 ? 'er' : c.score > 0.2 ? 'ok' : 'wa'}">${c.score == null ? '—' : (c.score > 0 ? '+' : '') + fx(c.score, 2)}</div>
      <div class="scale"><div class="mk" style="left:${pos}%"></div></div><div class="row sm"><span>sprzyjają</span><span>przeciw ryzyku</span></div>
      <p class="sm">${c.neg} przeciw, ${c.pos} sprzyja, reszta przejściowo. Średnia ważona siłą dowodów (mocne ×3, umiarkowane ×2, słabe ×1). To tło na lata, nie sygnał na teraz: długie cykle nie mówią, w którym miesiącu kupić.</p></div>
      ${CYCLES.map((x) => {
        const ph = x.phase();
        return `<details class="card rw" style="padding:0 16px"><summary style="min-height:56px"><span><b>${esc(x.name)}</b><br><span class="sm">${esc(x.author)} · ${esc(x.period)}</span></span><span class="chip ${phaseCls(ph.p)}">${phaseTxt(ph.p)}</span></summary>
          <p class="sm"><b>Na czym polega:</b> ${esc(x.what)}</p><p class="sm"><b>Teraz:</b> ${esc(ph.text)}</p><p class="sm"><b>Dla inwestora:</b> ${esc(x.investor)}</p>
          <p class="sm">Status: ${x.status} · siła dowodów: <b>${EVI[x.evidence]}</b></p></details>`;
      }).join('')}
      <div class="card"><h2>Sprawdzone i pominięte</h2><p class="sm">Te cykle sprawdziłem. Nie mają mechanizmu albo potwierdzenia w danych, więc nie wpływają na wyniki aplikacji.</p>
      ${REJECTED.map(([n, why]) => `<div style="border-top:1px solid var(--d);padding:8px 0"><b>${esc(n)}</b><br><span class="sm">${esc(why)}</span></div>`).join('')}</div>`;
  });
}
