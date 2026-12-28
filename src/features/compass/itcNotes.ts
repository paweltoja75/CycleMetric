import { esc, navAttr } from '../ui';

/**
 * Wnioski z ITC 2026 (Kompas → Akademia → Wnioski z ITC 2026). Wcześniej żyły w shell.js.
 * Każda notatka: teza własnymi słowami i miejsce w aplikacji, gdzie widać ją na danych.
 * Sugestie #93–#98, #108 (notatki z wystąpień) oraz kontekst #72, #77, #80, #88, #112.
 */
interface Note { title: string; who: string; text: string; app: string; nav?: Record<string, unknown> }

const NOTES: Note[] = [
  // wystąpienia z sugestiami (grudzień 2026)
  {
    title: 'Dno bessy to proces, nie punkt', who: 'James Check · „Rethinking Bear Markets”',
    text: 'Dno buduje się w dwóch kapitulacjach: cenowej (panika i straty nowych kupujących) i czasowej (miesiące marazmu, które łamią cierpliwych). Klasyczna cena realizowana jest zaniżona przez monety uśpione od ponad 10 lat, dlatego lepszą „wartością godziwą” jest True Market Mean, czyli koszt tylko aktywnych inwestorów. Mean Reversion Index z 9 kotwic ceny w dolnym decylu (Q10) to statystyczne wyprzedanie, w którym cena rzadko zostawała dłużej niż tydzień. Wyczerpanie sprzedających widać, gdy ok. 25% kapitału sieci skupia się w wąskim paśmie przy 200W SMA (tego wskaźnika nie ma w darmowych danych).',
    app: 'Koszt holderów (True Market Mean), Wykres ryzyka → Mean Reversion, Dno i szczyt (warunek Q10 i TMM).', nav: { page: 'analiza', feat: 'costbasis' },
  },
  {
    title: 'Pieniądz to nie waluta', who: 'Mark Yusko · „The Three M’s of Macro”',
    text: 'Pieniądz to aktywo bez zobowiązania drugiej strony (złoto, BTC), a waluta to nośnik wymiany oparty na długu. Z 775 historycznych walut papierowych 79% skończyło na zerze. Dolar od powstania Fed w 1913 r. stracił ok. 97% siły nabywczej, a status waluty rezerwowej trwa zwykle 80–110 lat (Portugalia, Hiszpania, Holandia, Francja, Wielka Brytania, USA). Najwyższy stosunek zapasu do nowej podaży (stock-to-flow) ma dziś BTC. Hierarchia ryzyka: gotówka gwarantuje realną stratę, więc ryzyko trzeba wybierać, a nie go unikać.',
    app: 'Złoto → Po inflacji (siła nabywcza dolara), Mapa cykli → Hegemonia i waluta rezerwowa.', nav: { page: 'analiza', feat: 'gold' },
  },
  {
    title: 'Wielka rewersja do średniej', who: 'Mike McGlone · „The Great Reversion”',
    text: 'Teza deflacyjna: po skoku inflacji i wycen z lat 2020–2022 przychodzi powrót do średnich. Obligacje płacące 5% wysysają kapitał z aktywów bez odsetek (złoto, BTC). Wycena akcji USA do PKB jest najwyżej od 1929 r. Tanieją diesel i metale, PPI może zejść pod zero. Zmienność złota ponad 2× wyższa niż akcji to rzadki sygnał przesilenia płynności, a BTC pod opadającą 50W SMA często prowadzi inne rynki w dół. To skrajnie ostrożny głos: warto go znać, nie trzeba się z nim zgadzać.',
    app: 'Stres i recesja (wskaźnik Buffetta), Surowce (diesel, destrukcja popytu, kaskada), Złoto (zmienność), Stopy (obligacje a BTC), Zegar koniunktury (PPI a PCE).', nav: { page: 'analiza', feat: 'stress' },
  },
  {
    title: 'Trzy transakcje pokoleniowe', who: 'Jason Pizzino · „Three Generational Trades”',
    text: 'Cykl nieruchomości i gospodarki trwa ok. 18 lat: ok. 14 lat wzrostu i 4 lata spadku, w 7 fazach (odbicie, ekspansja, spowolnienie w połowie cyklu, boom, klątwa zwycięzcy, krach, kac). Wystarczą trzy decyzje: kupić na dnie pokoleniowym, dokupić po panice w połowie cyklu, chronić kapitał w klątwie zwycięzcy. Akcje deweloperów szczytują 1–2 lata przed cenami domów, a ceny domów po inflacji (Case-Shiller) szczytowały już w 2022 r. Według Pizzino jesteśmy w klątwie zwycięzcy, a kryzys 2026–2027 może zaburzyć 4-letni cykl BTC.',
    app: 'Zegar koniunktury (faza cyklu 18-letniego, budowy, ceny domów po inflacji), Mapa cykli → Kuznets.', nav: { page: 'analiza', feat: 'business' },
  },
  {
    title: 'Liczy się, ile zatrzymasz', who: 'Rob Wolff · „It’s Not How Much You Make”',
    text: 'Majątek ma dwie fazy: zarobić i obronić przed kradzieżą i podatkiem. Kradzieże z portfeli sprzętowych zdarzają się przez złośliwe oprogramowanie, podrobione urządzenia i socjotechnikę. Synchronizacja Google Authenticator w chmurze to jedna furtka do wszystkich giełd. Fałszywa „weryfikacja reCAPTCHA”, która każe nacisnąć Win+R i wkleić polecenie, instaluje szpiega. Obrona: różne portfele, różne marki, część w regulowanych ETF-ach. Strategie podatkowe z wystąpienia (odpisy na nieruchomościach, Portoryko) dotyczą USA; w Polsce zysk z krypto to 19% podatku Belki.',
    app: 'Akademia → Poziom 0 → Bezpieczne przechowywanie (lista kontrolna), Kula Śnieżna → wartość po podatku.', nav: { page: 'analiza', feat: 'academy' },
  },
  {
    title: 'Gospodarka maszyn płaci stablecoinami', who: 'Guy Turner · „Machine-to-Machine Economy”',
    text: 'Ponad połowa ruchu w sieci to boty i agenci AI. Stary układ (treść za ruch z wyszukiwarki i reklamy) się sypie: na jednego odesłanego czytelnika Google skanuje ok. 5 stron, a czatboty setki i tysiące. Odpowiedź to standard HTTP 402 „Payment Required” z 1997 r., ożywiony jako mikropłatności w stablecoinach (x402 na sieci Base): ludzie czytają za darmo, maszyny płacą ułamki centa za zapytanie. Dla krypto oznacza to popyt na stablecoiny i tanie sieci L2 jako szyny płatnicze AI.',
    app: 'On-chain → Stablecoiny (podaż, SSR i dominacja). Wolumen płatności x402 nie ma darmowego źródła bez klucza, więc go nie pokazujemy.', nav: { page: 'analiza', feat: 'stables' },
  },
  {
    title: 'Bitcoin jako drabina', who: 'Randi Hipper · „Money For A New Generation”',
    text: 'Młodzi stoją przed ścianą: drogie mieszkania, wysokie stopy, inflacja i brak edukacji finansowej (uczy jej się ok. 13% uczniów w USA). Bitcoin to drabina: działa 24/7, ma twardy limit 21 mln, nie ma bramkarzy ani godzin otwarcia i każdego traktuje tak samo. Ścieżka dla początkującego: najpierw nauka, potem start od kwot wielkości kawy, na końcu własny portfel i własne klucze.',
    app: 'Akademia → Poziom 0, DCA ważone ryzykiem → „Kawa: 5 USD dziennie”.', nav: { page: 'analiza', feat: 'riskdca' },
  },
  // wcześniejsze notatki z keynote'ów i paneli
  // sugestie 19.12.2026: #185, #189 (Cardone), #154 (panel Karsan, Yusko, Cowen), #201 (Saylor)
  {
    title: 'Nieruchomości płacą rachunki, BTC rośnie', who: 'Grant Cardone · „Real Estate Bitcoin Hybrid”',
    text: 'Cardone (Cardone Capital, ok. 6 mld USD w mieszkaniach na wynajem) łączy w jednym funduszu budynek kupiony poniżej kosztu odtworzenia z pakietem BTC, np. 160 mln USD w nieruchomość i 60 mln USD w 1000 BTC. Najem daje stały przepływ gotówki na życie, podatki i odsetki, więc nikt nie musi sprzedawać BTC na dołku. Sześć dróg wyjścia: sprzedać budynek, refinansować go, sprzedać część BTC, pożyczyć pod BTC (najwyżej 20% LTV), finansowanie łączone albo wejście na giełdę. Ryzyko trzyma niskim długiem (50–60% LTV na budynku). Złoto odrzuca, altcoiny też. Kryzys refinansowania 3 bln USD długu komercyjnego w latach 2024–2028 daje okazje 30–40% poniżej kosztu budowy. Podejście private equity: najpierw przepływ gotówki, potem akumulacja BTC.',
    app: 'Ryzyko → DCA ważone ryzykiem → Przepływ gotówki (ile miesięcy wytrzymasz bez sprzedaży BTC i ile BTC kupi dochód pasywny), Złoto → Zwrot i Sharpe (REIT na tle BTC).', nav: { page: 'analiza', feat: 'riskdca' },
  },
  {
    title: 'Przekonanie i elastyczność', who: 'Cem Karsan, Mark Yusko, Ben Cowen · panel',
    text: 'Karsan patrzy na rozkład możliwych wyników zamiast jednej prognozy i ostrzega przed pułapką kosztów utopionych: gdy fakty się zmieniają, zmienia się pozycję. Cowen pokazał to na sobie: zrewidował prognozę na IV kwartał po danych o dominacji BTC i cyklu midterm. Yusko dzieli kapitał na trzy koszyki: płynność 10–15% (życie, bez ryzyka), „stay-rich” 70–80% (zdywersyfikowany, im większa niepewność, tym szerzej) i „get-rich” 10–15% (koncentracja, można stracić). Aktywa wielopokoleniowe to według niego tylko złoto i BTC. Najlepsze decyzje zapadały w największym dyskomforcie.',
    app: 'Kula Śnieżna → Moje cele → Trzy koszyki Yusko, Cykle → Miesiące w latach midterm (faza cyklu wyborczego).', nav: { page: 'kula', feat: 'lifegoals' },
  },
  {
    title: 'Pieniądz, kredyt, kapitał', who: 'Michael Saylor · keynote zamykający',
    text: 'Saylor dzieli narzędzia według horyzontu: pieniądz na wydatki do ok. 4 miesięcy, kredyt i papiery z odsetkami na 4 miesiące do 4 lat, kapitał (BTC) na ponad 4 lata. W żadnym 4-letnim oknie BTC nie dał straty, a cena przez ok. 91% historii była wyżej nad 200-tygodniową średnią niż przy ostatnich odczytach. M2 rośnie ok. 6–7% rocznie, więc kapitał musi rosnąć szybciej, żeby nie tracić.',
    app: 'Kompas → Kalkulator → Horyzont, Cykle → Porównywarka → Zwrot 4-letni, Ryzyko → Historia i średnie (premia do 200W SMA).', nav: { page: 'analiza', feat: 'cycles' },
  },
  // sugestie 21.12.2026: #235, #241.5 (Saylor × Cowen, rozmowa zamykająca), #232, #234
  {
    title: 'Model fortecy i cyfrowy kredyt', who: 'Michael Saylor × Benjamin Cowen · rozmowa zamykająca',
    text: 'Saylor przyznał, że kiedyś Strategy była ustawiona jak pozycja 125% long: dużo BTC, dług i prawie zero gotówki, co w krypto zimie groziło kaskadą. Dziś zasady fortecy: poduszka gotówki na 3,5–4 lata dywidend i odsetek, zero długu z terminem zapadalności, zero pożyczek pod zastaw BTC i dźwigni marżowej. Cyfrowy kredyt (STRC) płaci ok. 12% przy zmienności ok. 8%, a firma potrzebuje tylko 2,4% rocznego wzrostu BTC w 4-letnim oknie, żeby pokryć dywidendy (próg zysku 10,5%, podłoga −16%). Jedyna kotwica techniczna to 200-tygodniowa średnia: przy 3× tej średniej rynek robi się przegrzany. Wniosek dla nas: bufor gotówki, który pozwala nie sprzedawać BTC w dołku, jest ważniejszy niż idealne wejście.',
    app: 'Ryzyko → Historia i średnie (mnożnik 200W SMA i linia 3×), Cykle → Porównywarka → Zwrot 4-letni (progi 2,4% i 10,5%), Ryzyko → DCA ważone ryzykiem (bufor gotówki: na ile miesięcy wystarczy).', nav: { page: 'analiza', feat: 'riskhist' },
  },
  {
    title: 'Cykle, nie proste linie', who: 'Benjamin Cowen · keynote',
    text: 'M2 na rekordzie i akcje blisko szczytu, a BTC ok. 50% pod ATH. Związek płynności z ceną nie jest linią prostą.',
    app: 'Makro → Płynność: płynność netto, globalna i M2 obok ceny BTC.', nav: { page: 'analiza', feat: 'liquidity' },
  },
  {
    title: 'Szczyt apatyczny', who: 'Cowen · panel o cyklu 4-letnim',
    text: 'Gdy detal nie kupuje szczytu, kapitulacja dna też jest wolniejsza, więc rosną fałszywe wybicia (2015, 2019/20).',
    app: 'Sentyment → Uwaga i apatia; Chart Lab: wybicie potwierdza dopiero zamknięcie świecy.', nav: { page: 'analiza', feat: 'interest' },
  },
  {
    title: 'Dno to okno, nie data', who: 'Cowen · panel o cyklu 4-letnim',
    text: 'Bessy trwały ok. 52–59 tygodni. Nie ma dokładnej daty.',
    app: 'Dno i szczyt: okno dna z poprzednich cykli.', nav: { page: 'analiza', feat: 'watch' },
  },
  {
    title: 'Q4 i akcje', who: 'Cowen · panel o cyklu 4-letnim',
    text: 'BTC to aktywo risk-on. Korekta Nasdaq w IV kwartale często łączyła się z dnem cyklu.',
    app: 'Makro → Rynki → Kolejność dołków i Korelacje.', nav: { page: 'analiza', feat: 'bottomorder' },
  },
  {
    title: 'Poziomy on-chain jako strefy resetu', who: 'Panel techniczny',
    text: 'Cena realizowana (średnia cena wejścia posiadaczy) bywa celem „resetu”. Terminal price to poziom teoretyczny.',
    app: 'On-chain → MVRV i Koszt holderów.', nav: { page: 'analiza', feat: 'onchain' },
  },
  {
    title: '10Y dyskontuje wszystko', who: 'Cowen · keynote',
    text: 'Wzrost rentowności długich obligacji to wiatr w twarz dla BTC. Rentowność 2Y często prowadzi Fed.',
    app: 'Makro → Stopy i spready, Krzywa rentowności.', nav: { page: 'analiza', feat: 'rates' },
  },
  {
    title: 'Własny wskaźnik płynności', who: 'Cowen · keynote',
    text: 'Dolar, globalna płynność netto i spready kredytowe w jednym wskaźniku. Wyżej oznacza cięższe warunki.',
    app: 'Kompas: ryzyko płynności (przypływ).', nav: { page: 'analiza', feat: 'compass' },
  },
  {
    title: 'Cykle długie', who: 'Panel makro',
    text: 'Benner, Kondratiew (surowce 20–30 lat), cykl 18-letni i biznesowy bywają wskazywane razem. To hipoteza, nie pewnik.',
    app: 'Cykle → Mapa cykli: fale w grupach.', nav: { page: 'analiza', feat: 'waves' },
  },
];

export function mountKnow(el: HTMLElement): void {
  el.innerHTML = NOTES.map((n) => `<div class="card nt"><div class="row"><span class="chip">${esc(n.who)}</span></div><h3 style="margin-top:8px">${esc(n.title)}</h3><p>${esc(n.text)}</p>
  <p class="sm"><b style="color:var(--p)">W aplikacji:</b> ${esc(n.app)}</p>${n.nav ? `<div class="pills"><button ${navAttr(n.nav)}>Pokaż w aplikacji</button></div>` : ''}</div>`).join('') +
    '<p class="sm">Streszczenia własnymi słowami z wystąpień i notatek z konferencji. Nie są rekomendacją inwestycyjną.</p>';
}

export const ITC_NOTE_COUNT = NOTES.length;
