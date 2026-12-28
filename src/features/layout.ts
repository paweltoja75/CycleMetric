/**
 * Mapa układu aplikacji: jedno miejsce, które mówi, gdzie żyje każdy moduł.
 *
 * Zasada (Saz, 17.12.2026): „delikatna, ale z silnikiem odrzutowca”. Nowy wskaźnik nie dostaje
 * nowej strony. Trafia do istniejącej grupy: jako kolejna pozycja przełącznika (`sw`), seria na
 * istniejącym wykresie albo wiersz istniejącej karty. Test `layout.test.ts` pilnuje limitów
 * i tego, że każdy moduł ma dokładnie jedno miejsce. Gdy limit pęka, najpierw przegrupuj.
 */

/** Przełącznik: kilka powiązanych widoków w jednym miejscu, widać jeden naraz. */
export interface SwitchBlock {
  sw: string;
  title: string;
  /** [etykieta, klucz modułu albo kilka kluczy pokazanych razem] */
  items: Array<[string, string | string[]]>;
}
export type Block = string | SwitchBlock;
export interface Sub { id: string; label: string; blocks: Block[] }
export interface Tab { page: 'analiza' | 'raporty' | 'wiecej' | 'kula'; id: string; label: string; subs: Sub[] }

export const LIMITS = {
  /** zakładek w Analizie */
  tabs: 5,
  /** podzakładek w jednej zakładce */
  subs: 4,
  /** bloków na jednym ekranie (przełącznik liczy się jako jeden) */
  blocks: 4,
  /** pozycji w jednym przełączniku */
  items: 6,
};

/** Bloki rysowane przez powłokę (shell.js), a nie przez moduły TypeScript. */
export const SHELL_KEYS = [
  'wycena', 'poziomy', 'kalkulator', 'chartlab', 'markers', 'risknow', 'mapa', 'season',
  'workspace', 'kulabtn', 'datacard', 'helpcard',
];

/** Moduły, które żyją poza tą mapą: karty Startu, arkusze i moduły zagnieżdżone w innych. */
export const OUTSIDE = ['aggregate', 'update', 'alerts', 'morning', 'fng-gauge', 'quick', 'policy', 'datacenter', 'backup', 'longcycles', 'capit', 'holdadd', 'snowchart', 'horizon', 'metcalfe', 'sthregime', 'cyclelevels', 'jarvis'];

export const LAYOUT: Tab[] = [
  { page: 'analiza', id: 'kompas', label: 'Kompas', subs: [
    { id: 'teraz', label: 'Teraz', blocks: [
      'compass', 'memo',
      { sw: 'kp-detail', title: 'Szczegóły', items: [['Wycena', 'wycena'], ['Poziomy', 'poziomy'], ['Kalkulator', 'kalkulator']] },
    ] },
    { id: 'dno', label: 'Dno i szczyt', blocks: ['watch'] },
    { id: 'akademia', label: 'Akademia', blocks: [
      { sw: 'kp-learn', title: 'Nauka', items: [['Lekcje', 'academy'], ['Wnioski z ITC 2026', 'know']] },
    ] },
  ] },
  { page: 'analiza', id: 'chart', label: 'Chart Lab', subs: [
    { id: 'lab', label: 'Chart Lab', blocks: ['chartlab', 'markers'] },
  ] },
  { page: 'analiza', id: 'risk', label: 'Ryzyko', subs: [
    { id: 'ryzyko', label: 'Ryzyko', blocks: [
      'risknow',
      { sw: 'rk-time', title: 'Ryzyko w czasie', items: [
        ['Wykres', 'riskchart'], ['Łączne', 'sumhist'], ['Historia i średnie', 'riskhist'],
        ['Kwantyle', 'quantfan'], ['Pasma', 'riskbands'], ['Mapa cieplna', 'heatmap'],
      ] },
      'riskdca',
    ] },
    { id: 'sentyment', label: 'Sentyment', blocks: [
      { sw: 'rk-mood', title: 'Nastroje', items: [
        ['Strach i chciwość', 'fng'], ['Uwaga i apatia', 'interest'], ['Ulica', 'street'],
      ] },
      { sw: 'rk-deriv', title: 'Dźwignia i opcje', items: [['Dźwignia', 'leverage'], ['Zmienność DVOL', 'dvol'], ['Wygasania', 'expiries']] },
    ] },
    { id: 'onchain', label: 'On-chain i ETF', blocks: [
      'onchainrisk',
      { sw: 'rk-chain', title: 'Szczegóły on-chain', items: [
        ['MVRV', 'onchain'], ['Koszt holderów', 'costbasis'], ['Hash Ribbons', 'hashribbons'],
        ['Stablecoiny', 'stables'], ['ETF', 'etf'],
      ] },
    ] },
    { id: 'alty', label: 'Altcoiny', blocks: ['altseason', 'altrisk'] },
  ] },
  { page: 'analiza', id: 'macro', label: 'Makro', subs: [
    { id: 'plynnosc', label: 'Płynność', blocks: [
      'liquidity',
      { sw: 'mc-rates', title: 'Stopy i stres', items: [['Stopy i spready', 'rates'], ['Krzywa rentowności', 'curve'], ['Stres i recesja', 'stress']] },
    ] },
    { id: 'kalendarz', label: 'Kalendarz i koniunktura', blocks: ['calendar', 'business'] },
    { id: 'rynki', label: 'Rynki', blocks: [
      { sw: 'mc-mkt', title: 'BTC na tle rynków', items: [
        ['Powiązania', 'correlation'], ['Złoto', 'gold'], ['Surowce', 'commodities'], ['Kolejność dołków', 'bottomorder'],
      ] },
    ] },
  ] },
  { page: 'analiza', id: 'cycles', label: 'Cykle', subs: [
    { id: 'gdzie', label: 'Gdzie jesteśmy', blocks: ['where', 'analog', 'cycleclock'] },
    { id: 'btc', label: 'Cykle BTC', blocks: [
      { sw: 'cy-btc', title: 'Cykle BTC', items: [
        ['Porównywarka', 'cycles'], ['Obsunięcie', 'drawdown'], ['Rytm Loukasa', 'loukas'],
        ['Midterm i sezon', ['midterm', 'midtermmonths', 'season']],
      ] },
    ] },
    { id: 'mapa', label: 'Mapa cykli', blocks: ['waves', 'mapa'] },
  ] },
  { page: 'raporty', id: 'raporty', label: 'Raporty', subs: [
    { id: 'notatki', label: 'Notatki', blocks: [
      { sw: 'rp-notes', title: 'Notatki', items: [['BRIEF', 'brief'], ['Raport miesięczny', 'monthly'], ['Scenariusze', 'scenarios']] },
    ] },
    { id: 'trening', label: 'Trening i bot', blocks: [
      { sw: 'rp-train', title: 'Trening i bot', items: [['Decyzja w ciemno', 'replaygame'], ['Market Replay', 'replay'], ['Bot', 'bot']] },
    ] },
  ] },
  { page: 'wiecej', id: 'wiecej', label: 'Więcej', subs: [
    { id: 'all', label: 'Więcej', blocks: [
      'kulabtn',
      { sw: 'wq-set', title: 'Ustawienia', items: [
        ['Strategia', 'strategy'], ['Powiadomienia', 'notify'], ['Pulpit', 'workspace'], ['Dane', 'datacard'], ['Co nowego', 'changelog'],
      ] },
      'helpcard',
    ] },
  ] },
  // Osobny ekran za zgodą Saz (27.12.2026): jedyne miejsce z prywatnymi kwotami. Wejście tylko przez kulaGate.ts.
  { page: 'kula', id: 'kula', label: 'Kula Śnieżna', subs: [
    { id: 'all', label: 'Kula Śnieżna', blocks: [
      'snow', 'mydca',
      { sw: 'wq-plan', title: 'Plan i zakupy', items: [['Rejestr zakupów', 'ledger'], ['Moje cele', 'lifegoals'], ['Cele 5/10/20 lat', 'goals']] },
    ] },
  ] },
];

export const keysOf = (b: Block): string[] => typeof b === 'string' ? [b] : b.items.flatMap((i) => (Array.isArray(i[1]) ? i[1] : [i[1]]));
const itemKeys = (i: [string, string | string[]]): string[] => (Array.isArray(i[1]) ? i[1] : [i[1]]);

export interface Place { page: Tab['page']; an?: string; sub: string; picks: Record<string, number> }

/** Gdzie leży moduł: zakładka, podzakładka i pozycja przełącznika. */
export function locate(key: string): Place | null {
  for (const t of LAYOUT) for (const s of t.subs) for (const b of s.blocks) {
    if (typeof b === 'string') { if (b === key) return place(t, s, {}); continue; }
    const i = b.items.findIndex((it) => itemKeys(it).includes(key));
    if (i >= 0) return place(t, s, { [b.sw]: i });
  }
  return null;
}
const place = (t: Tab, s: Sub, picks: Record<string, number>): Place => ({ page: t.page, an: t.page === 'analiza' ? t.id : undefined, sub: s.id, picks });

/** Stare adresy (indeksy podzakładek sprzed porządków) na klucze modułów. */
const LEGACY = {
  rk: ['risknow', 'fng', 'onchainrisk', 'etf', 'dvol', 'altseason'],
  mc: ['where', 'calendar', 'liquidity', 'correlation', 'cycles', 'waves', 'commodities'],
  rp: ['brief', 'markers', 'scenarios', 'replaygame', 'know'],
  an: { terminal: 'wycena', kompas: 'compass', chart: 'chartlab', risk: 'risknow', macro: 'where' } as Record<string, string>,
};
/** Stare wyszukiwania tekstu, które teraz siedzą w przełączniku. */
const LEGACY_FIND: Array<[RegExp, string]> = [
  [/likwidac|Dźwignia/i, 'leverage'], [/Nastrój ulicy/i, 'street'], [/Wygasania/i, 'expiries'], [/^Koszt/i, 'costbasis'],
  [/Ryzyko altcoin/i, 'altrisk'], [/Szybki kalkulator/i, 'kalkulator'], [/Poziomy do obs/i, 'poziomy'],
  [/Kontekst sezon/i, 'season'], [/^Zegar/i, 'cycleclock'], [/Fale cykli/i, 'waves'],
];

export interface NavLike {
  page: string; an?: string; sub?: string; feat?: string; rk?: number; mc?: number; rp?: number; mf?: number;
  picks?: Record<string, number>; find?: string; sheet?: string;
}
export interface Resolved { page: string; an?: string; sub?: string; picks: Record<string, number>; mf?: number; find?: string; sheet?: string }

/** Zamienia dowolny adres (nowy z `feat`, nowy z `sub`, stary z indeksami) na stan powłoki. */
export function resolveNav(t: NavLike): Resolved {
  let feat = t.feat;
  if (!feat && !t.sub) {
    if (t.page === 'raporty' && t.rp != null) feat = LEGACY.rp[t.rp];
    else if (t.an === 'risk' && t.rk != null) feat = LEGACY.rk[t.rk];
    else if (t.an === 'macro' && t.mc != null) feat = LEGACY.mc[t.mc];
    else if (t.an && LEGACY.an[t.an] && t.page === 'analiza') feat = LEGACY.an[t.an];
    if (feat && t.find && feat !== 'waves') {
      const hit = LEGACY_FIND.find(([re]) => re.test(t.find!));
      if (hit) feat = hit[1];
    }
  }
  const base = { find: t.find, sheet: t.sheet, mf: t.mf };
  if (feat) {
    const p = locate(feat);
    if (p) return { ...base, page: p.page, an: p.an, sub: p.sub, picks: { ...p.picks, ...(t.picks ?? {}) } };
  }
  return { ...base, page: t.page, an: t.an && LAYOUT.some((x) => x.id === t.an) ? t.an : undefined, sub: t.sub, picks: { ...(t.picks ?? {}) } };
}

/** Ścieżka do pokazania w wyszukiwarce, np. „Analiza · Ryzyko · On-chain i ETF · ETF”. */
export function pathLabel(t: NavLike): string {
  const r = resolveNav(t);
  if (r.page === 'start') return 'Start';
  const tab = LAYOUT.find((x) => (r.page === 'analiza' ? x.id === r.an : x.page === r.page));
  if (!tab) return r.page;
  const sub = tab.subs.find((s) => s.id === r.sub) ?? tab.subs[0];
  const parts = [r.page === 'analiza' ? 'Analiza' : tab.label];
  if (r.page === 'analiza') parts.push(tab.label);
  if (tab.subs.length > 1) parts.push(sub.label);
  for (const b of sub.blocks) if (typeof b !== 'string' && r.picks[b.sw] != null && r.picks[b.sw] > 0) parts.push(b.items[r.picks[b.sw]][0]);
  return parts.join(' · ');
}

/** Wszystkie ekrany i pozycje przełączników (do budowy indeksu wyszukiwarki). Bez Kuli Śnieżnej: jej treści nikt nie indeksuje. */
export function allScreens(): NavLike[] {
  const out: NavLike[] = [];
  for (const t of LAYOUT) if (t.page !== 'kula') for (const s of t.subs) {
    const base = { page: t.page, an: t.page === 'analiza' ? t.id : undefined, sub: s.id };
    const sws = s.blocks.filter((b): b is SwitchBlock => typeof b !== 'string');
    const zero = Object.fromEntries(sws.map((b) => [b.sw, 0]));
    out.push({ ...base, picks: zero });
    for (const b of sws) for (let i = 1; i < b.items.length; i++) out.push({ ...base, picks: { ...zero, [b.sw]: i } });
  }
  return out;
}

/** Sprawdza limity i to, że każdy moduł ma jedno miejsce. Pusta lista = porządek. */
export function auditLayout(registry: string[]): string[] {
  const err: string[] = [];
  const seen = new Map<string, string>();
  const tabs = LAYOUT.filter((t) => t.page === 'analiza');
  if (tabs.length > LIMITS.tabs) err.push(`Analiza ma ${tabs.length} zakładek (limit ${LIMITS.tabs}). Połącz zakładki.`);
  for (const t of LAYOUT) {
    if (t.subs.length > LIMITS.subs) err.push(`${t.label}: ${t.subs.length} podzakładek (limit ${LIMITS.subs}). Przenieś coś do przełącznika.`);
    for (const s of t.subs) {
      if (s.blocks.length > LIMITS.blocks) err.push(`${t.label} › ${s.label}: ${s.blocks.length} bloków (limit ${LIMITS.blocks}). Zgrupuj w przełącznik.`);
      for (const b of s.blocks) {
        if (typeof b !== 'string' && b.items.length > LIMITS.items) err.push(`Przełącznik „${b.title}”: ${b.items.length} pozycji (limit ${LIMITS.items}). Scal podobne.`);
        for (const k of keysOf(b)) {
          const at = `${t.label} › ${s.label}`;
          if (seen.has(k)) err.push(`Moduł „${k}” jest w dwóch miejscach: ${seen.get(k)} i ${at}.`);
          seen.set(k, at);
          if (!registry.includes(k) && !SHELL_KEYS.includes(k)) err.push(`Moduł „${k}” nie istnieje w rejestrze.`);
        }
      }
    }
  }
  for (const k of registry) if (!seen.has(k) && !OUTSIDE.includes(k)) err.push(`Moduł „${k}” nie ma miejsca w układzie. Dodaj go do istniejącej grupy.`);
  return err;
}
