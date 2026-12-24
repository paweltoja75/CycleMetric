/**
 * Tezy ekspertów do BRIEF-u: najważniejsze tezy z przeanalizowanych filmów (docs/cowen/feed.json,
 * kanały automatu i analizy z telefonu) i artykułów analityków (docs/artykuly/feed.json).
 * Bez nowych danych: składamy to, co automaty już zapisały, w jedną listę i jedną „temperaturę” opinii.
 */
import { type Episode } from '../core/cowenFeed';
import { parseScenarios, type ExpertScenario } from './expertScenarios';

export type Mood = 'byczy' | 'niedzwiedzi' | 'neutralny' | 'mieszany';
export const MOODS: Mood[] = ['byczy', 'niedzwiedzi', 'mieszany', 'neutralny'];
export const MOOD_LABEL: Record<Mood, string> = { byczy: '🟢 byczo', niedzwiedzi: '🔴 niedźwiedzio', mieszany: '🟡 mieszanie', neutralny: '⚪ neutralnie' };

export interface ExpertThesis {
  id: string;
  /** kto mówi: kanał YouTube albo autor artykułu */
  who: string;
  /** film, artykuł analityka albo dzienny przegląd newsów */
  src: 'film' | 'art' | 'digest';
  date: string;
  /** milisekundy, do sortowania i okna czasu */
  t: number;
  title: string;
  teza: string;
  mood?: Mood;
  horizon?: string;
  points: string[];
  /** film albo artykuł */
  url?: string;
  /** pełna notatka automatu na GitHubie */
  note?: string;
  /** scenariusze z mierzalnymi warunkami (puste u starszych wpisów) */
  scen: ExpertScenario[];
}

const moodOf = (s?: string): Mood | undefined => {
  const x = (s ?? '').toLowerCase().replace('ź', 'z');
  return x.startsWith('bycz') ? 'byczy' : x.startsWith('niedz') ? 'niedzwiedzi' : x.startsWith('miesz') ? 'mieszany' : x.startsWith('neutr') ? 'neutralny' : undefined;
};

// Film z linku bez znanej daty publikacji może być stary, więc nie udaje świeżej opinii.
const when = (e: Episode): number => (e.bezDaty ? 0 : Date.parse(e.pub || e.date + 'T12:00:00Z') || 0);
const https = (u?: string): string | undefined => (u && /^https:\/\//.test(u) ? u : undefined);

/** Jedna lista tez z filmów i artykułów, od najnowszej. Pomija filmy jeszcze w analizie i wpisy bez tezy. */
export function expertTheses(videos: Episode[], articles: Episode[]): ExpertThesis[] {
  const out: ExpertThesis[] = [];
  const seen = new Set<string>();
  for (const e of [...videos, ...articles]) {
    const teza = (e.teza ?? '').trim();
    if (e.pending || !teza || seen.has(e.id)) continue;
    seen.add(e.id);
    const src: ExpertThesis['src'] = e.kind === 'digest' ? 'digest' : e.kind === 'art' ? 'art' : 'film';
    out.push({
      id: e.id,
      who: (e.ch || (src === 'film' ? 'Benjamin Cowen' : 'Analityk')).trim(),
      src,
      date: e.date,
      t: when(e),
      title: e.title,
      teza,
      mood: moodOf(e.nastawienie),
      horizon: e.horyzont?.trim() || undefined,
      points: (e.punkty ?? []).filter((p) => typeof p === 'string' && p.trim()).slice(0, 4),
      url: https(e.url),
      note: https(e.note),
      scen: parseScenarios(e.scen),
    });
  }
  return out.sort((a, b) => b.t - a.t || a.who.localeCompare(b.who));
}

export interface Consensus {
  /** ile tez w oknie (bez przeglądów newsów, bo to nie opinia jednego eksperta) */
  n: number;
  counts: Record<Mood, number>;
  /** ilu różnych ekspertów */
  voices: number;
  /** przewaga: >0 byczo, <0 niedźwiedzio, od -1 do 1 */
  tilt: number;
  label: string;
}

/** „Temperatura” opinii ekspertów z ostatnich `days` dni: ile byczych, niedźwiedzich, mieszanych. */
export function expertConsensus(list: ExpertThesis[], days = 30, now = Date.now()): Consensus {
  const from = now - days * 86_400_000;
  const xs = list.filter((x) => x.src !== 'digest' && x.t >= from);
  const counts: Record<Mood, number> = { byczy: 0, niedzwiedzi: 0, mieszany: 0, neutralny: 0 };
  xs.forEach((x) => { if (x.mood) counts[x.mood]++; });
  const voices = new Set(xs.map((x) => x.who)).size;
  const tilt = xs.length ? (counts.byczy - counts.niedzwiedzi) / xs.length : 0;
  const label = !xs.length ? 'Brak tez z ostatnich tygodni'
    : tilt >= 0.25 ? 'Przewaga byczych głosów'
      : tilt <= -0.25 ? 'Przewaga niedźwiedzich głosów'
        : 'Eksperci podzieleni';
  return { n: xs.length, counts, voices, tilt, label };
}

/** Krótkie zdanie do Memo dnia: „Eksperci (30 dni): przewaga byczych głosów, 5 byczo / 3 niedźwiedzio z 9 tez, 2 autorów.” */
export function consensusSentence(c: Consensus, days = 30, withLabel = true): string {
  if (!c.n) return 'Brak nowych tez ekspertów z ostatnich tygodni.';
  const parts = MOODS.filter((m) => c.counts[m]).map((m) => `${c.counts[m]} ${MOOD_LABEL[m].split(' ')[1]}`);
  const tail = `${parts.join(', ')} z ${c.n} tez, ${c.voices} ${c.voices === 1 ? 'autor' : 'autorów'}.`;
  return withLabel ? `${c.label} (${days} dni): ${tail}` : tail.charAt(0).toUpperCase() + tail.slice(1);
}

/** Tag autora do tez śledzonych w BRIEF-ie, np. „Benjamin Cowen” → „benjamincowen”. */
export function whoTag(who: string): string {
  return who.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]/g, '').slice(0, 24) || 'ekspert';
}

/** Domyślny termin oceny tezy eksperta (miesiące) z jego horyzontu: tygodnie → 3, miesiące → 6, cykl/lata → 12. */
export function reviewMonths(h?: string): 3 | 6 | 12 {
  const x = (h ?? '').toLowerCase();
  if (/cykl|lata|lat\b|wielolet|generac/.test(x)) return 12;
  if (/tydz|tygod|dni|krótk/.test(x)) return 3;
  return 6;
}
