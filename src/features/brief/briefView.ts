import { fetchWithTimeout } from '../../core/dataClient';
import { getData } from '../../core/store';
import { VERDICTS, ensureMeta, filterNotes, hitRate, isDue, normalizeProbs, parseTags, type NoteFilter, type NoteMeta, type NoteRow, type Scenario, type ScenarioSet, type Snap } from '../../math/brief';
import { dcaSuggestion } from '../../math/dcaPlan';
import { esc, fx, navAttr, sgn, usd } from '../ui';
import { cachedCowen, loadCowen } from '../../core/cowenFeed';
import { cachedArticles, loadArticles } from '../../core/articleFeed';
import { closeness, condText, outlook, scenarioState, stateLabel } from '../../math/expertScenarios';
import { metricValues } from './scenarioValues';
import { MOOD_LABEL, MOODS, consensusSentence, expertConsensus, expertTheses, reviewMonths, whoTag, type ExpertThesis } from '../../math/expertTheses';
import { buildAimsPrompt } from '../../math/aims';
import { mountOdds } from './oddsView';

/**
 * Raporty → Notatki (BRIEF) i Scenariusze.
 * Notatki: tagi, para, filtr, archiwum zamiast kasowania, migawka (cena, ryzyko, DCA, BTC w złocie).
 * Tezy: termin oceny (3/6/12 mies.), potem ocena trafiona/częściowo/chybiona i skuteczność.
 * Eksperci: tezy z przeanalizowanych filmów i artykułów (te same automaty co Wiadomości), z „temperaturą”
 * opinii z 30 dni; każdą można śledzić jako własną tezę z oceną, co daje skuteczność każdego eksperta.
 */

declare global {
  interface Window { __CM_NOTES__?: NoteRow[] }
}

const KEY = 'cm_notes';
const CATS = ['DCA', 'MAKRO', 'STRUKTURA', 'CYKL', 'ON-CHAIN', 'MIGAWKA'];
const DAY = 86_400_000;

function rows(): NoteRow[] {
  if (!window.__CM_NOTES__) {
    try {
      window.__CM_NOTES__ = JSON.parse(localStorage.getItem(KEY) || '[]') as NoteRow[];
    } catch {
      window.__CM_NOTES__ = [];
    }
  }
  const r = window.__CM_NOTES__;
  r.forEach((n, i) => ensureMeta(n, i));
  return r;
}

function persist(): void {
  localStorage.setItem(KEY, JSON.stringify(rows()));
}

async function goldOz(): Promise<number | undefined> {
  try {
    const j = (await fetchWithTimeout('https://api.binance.com/api/v3/ticker/price?symbol=PAXGUSDT', 5000).then((r) => r.json())) as { price?: string };
    const g = Number(j.price);
    const p = getData().price;
    return g > 0 && p ? p / g : undefined;
  } catch {
    return undefined;
  }
}

export async function makeSnap(): Promise<Snap | null> {
  const D = getData();
  if (!D.price || D.risk == null) return null;
  const sg = dcaSuggestion(D.risk, D.price, { base: 100, sellBase: 100, sellPct: 0, hold: 0 });
  return { r: fx(D.risk, 2), d: sg.label, p: Math.round(D.price).toLocaleString('pl-PL'), pr: D.price, rk: D.risk, g: await goldOz() };
}

let filter: NoteFilter = { view: 'all' };
let editing = false;

function noteCard(n: NoteRow): string {
  const m = n[6] as NoteMeta;
  const s = n[5];
  const now = Date.now();
  const P = getData().price;
  const since = s?.pr && P ? (P / s.pr - 1) * 100 : null;
  const due = isDue(m, now);
  const thesis = m.kind === 'thesis';
  return `<div class="card nt" data-id="${esc(m.id)}"><div class="row"><span class="sm">${esc(n[1])} · ${esc(m.pair)}</span><span><span class="chip">${esc(thesis ? 'TEZA' : n[3])}</span></span></div>
    <h3 style="margin-top:6px">${n[4] ? '📌 ' : ''}${esc(n[0])}</h3><p>${esc(n[2])}</p>
    ${m.tags.length ? `<div class="pills" style="padding:0">${m.tags.map((t) => `<button data-tag="${esc(t)}" style="min-height:32px">#${esc(t)}</button>`).join('')}</div>` : ''}
    ${s ? `<details class="rw"><summary><span class="sm">Migawka stanu${since == null ? '' : ` · od tego czasu ${sgn(since, 1, '%')}`}</span></summary><div class="evg"><span>Cena<b>${esc(s.p)}</b></span><span>Ryzyko<b>${esc(s.r)}</b></span><span>DCA<b>${esc(s.d)}</b></span></div>${s.g ? `<p class="sm">BTC w złocie: ${fx(s.g, 1)} oz</p>` : ''}</details>` : ''}
    ${m.alt ? `<p class="sm"><b>Kiedy zmienię zdanie:</b> ${esc(m.alt)}</p>` : ''}
    ${thesis ? (m.verdict
      ? `<p class="sm">Ocena ${m.vt ? new Date(m.vt).toLocaleDateString('pl-PL') : ''}: <b class="${m.verdict === 'hit' ? 'ok' : m.verdict === 'miss' ? 'er' : 'wa'}">${VERDICTS[m.verdict]}</b>${m.vnote ? ' · ' + esc(m.vnote) : ''}</p>`
      : due
        ? `<div style="margin-top:6px;padding:8px;border:1px solid var(--wa);border-radius:12px"><b class="wa">Czas ocenić tezę</b><input class="fld" data-vn placeholder="Co się stało? (opcjonalnie)" style="margin:6px 0"><div class="pills" style="padding:0">${(Object.keys(VERDICTS) as Array<keyof typeof VERDICTS>).map((v) => `<button data-verdict="${v}">${VERDICTS[v]}</button>`).join('')}</div></div>`
        : `<p class="sm">Ocena tezy: ${m.review ? new Date(m.review).toLocaleDateString('pl-PL') : '—'} (za ${m.review ? Math.max(0, Math.ceil((m.review - now) / DAY)) : '—'} dni)</p>`) : ''}
    <div class="row" style="gap:6px;margin-top:6px;justify-content:flex-end"><button class="chip" data-pin style="min-height:36px">${n[4] ? 'Odepnij' : 'Przypnij'}</button>
    <button class="chip" data-arch style="min-height:36px">${m.arch ? 'Przywróć' : 'Archiwizuj'}</button>${m.arch ? '<button class="chip er" data-del style="min-height:36px">Usuń</button>' : ''}</div></div>`;
}

function formHtml(): string {
  const pairs = ['BTC/USD', 'BTC/złoto', 'ETH/BTC', 'Makro', 'Portfel'];
  return `<div class="card"><h2>Nowy wpis</h2>
    <div class="pills"><button data-nkind="note" class="on">Notatka</button><button data-nkind="thesis">Teza z oceną</button></div>
    <input class="fld" id="b-t" placeholder="Tytuł">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><select class="fld" id="b-c" style="margin:0">${CATS.map((c) => `<option>${c}</option>`).join('')}</select>
    <input class="fld" id="b-p" list="b-pl" value="BTC/USD" style="margin:0" aria-label="Para"><datalist id="b-pl">${pairs.map((p) => `<option value="${p}">`).join('')}</datalist></div>
    <textarea class="fld" id="b-b" rows="4" style="padding:10px;margin-top:8px" placeholder="Obserwacja albo teza: co ma się stać i dlaczego"></textarea>
    <details class="rw" style="margin-top:8px"><summary><span class="sm">Szablon promptowania AIMS (Actor, Input, Mission, Shape)</span></summary>
      <div style="margin-top:6px;display:flex;flex-direction:column;gap:6px">
        <input class="fld" id="aims-a" placeholder="Actor (rola, np. Analityk On-Chain)" style="margin:0">
        <input class="fld" id="aims-i" placeholder="Input (dane wejściowe, np. wskaźnik ryzyka, SOPR)" style="margin:0">
        <input class="fld" id="aims-m" placeholder="Mission (zadanie dla AI, np. oceń prawdopodobieństwo szczytu)" style="margin:0">
        <input class="fld" id="aims-s" placeholder="Shape (format wyniku, np. 3 wnioski i rekomendacja)" style="margin:0">
        <button class="chip" data-aims-insert style="min-height:36px;margin-top:4px">Wstaw AIMS do treści</button>
      </div>
    </details>
    <input class="fld" id="b-g" placeholder="Tagi, np. fed, cpi, dno">
    <div data-rev style="display:none"><div class="sm">Oceń tezę za:</div><div class="pills">${[3, 6, 12].map((x, i) => `<button data-rv="${x}" class="${i === 2 ? 'on' : ''}">${x} mies.</button>`).join('')}</div><textarea class="fld" id="b-alt" rows="2" style="padding:10px;margin-top:8px" placeholder="Kiedy zmienię zdanie: jaki sygnał obali tezę i co wtedy"></textarea></div>
    <label class="row" style="min-height:48px"><span>Dołącz migawkę stanu (cena, ryzyko, DCA, BTC w złocie)</span><input type="checkbox" id="b-s" checked style="width:22px;height:22px;accent-color:var(--p)"></label>
    <div class="row" style="gap:8px"><button class="sbtn" data-bcancel style="background:transparent">Anuluj</button><button class="sbtn" data-bsave>Zapisz</button></div></div>`;
}

// ------------------------------------------------------------------ tezy ekspertów

const MKEY = 'cm_brief_mode';
let who: string | undefined;

export function allExperts(): ExpertThesis[] {
  return expertTheses(cachedCowen()?.episodes ?? [], cachedArticles()?.items ?? []);
}

const SRC_LABEL: Record<ExpertThesis['src'], string> = { film: 'film', art: 'artykuł', digest: 'przegląd newsów' };

function expertCard(x: ExpertThesis, tracked: NoteRow | undefined): string {
  const tm = tracked?.[6];
  const st = tm ? (tm.verdict ? `oceniona: ${VERDICTS[tm.verdict]}` : `śledzisz, ocena ${tm.review ? new Date(tm.review).toLocaleDateString('pl-PL') : ''}`) : '';
  return `<div class="card nt" data-xid="${esc(x.id)}"><div class="row"><span class="sm">${esc(x.who)} · ${esc(x.date)} · ${esc(SRC_LABEL[x.src])}</span>${x.mood ? `<span class="chip">${esc(MOOD_LABEL[x.mood])}</span>` : ''}</div>
    <p style="margin-top:6px"><b>${esc(x.teza)}</b></p>
    ${x.horizon ? `<p class="sm">Horyzont: ${esc(x.horizon)}</p>` : ''}
    ${x.points.length ? `<details class="rw"><summary><span class="sm">Najważniejsze punkty · ${esc(x.title)}</span></summary><ul class="cw-ul">${x.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}
    <div class="row" style="gap:6px;margin-top:6px;justify-content:flex-end;flex-wrap:wrap">
      ${x.url && x.src !== 'digest' ? `<a class="chip" href="${esc(x.url)}" target="_blank" rel="noopener" style="min-height:36px;display:inline-flex;align-items:center">Źródło</a>` : ''}
      ${x.note ? `<a class="chip" href="${esc(x.note)}" target="_blank" rel="noopener" style="min-height:36px;display:inline-flex;align-items:center">Pełna notatka</a>` : ''}
      ${x.src === 'digest' ? '' : tm ? `<span class="sm">${esc(st)}</span>` : '<button class="chip" data-xfollow style="min-height:36px">Śledź tezę</button>'}
    </div></div>`;
}

function expertsHtml(list: ExpertThesis[], notes: NoteRow[]): string {
  const c = expertConsensus(list);
  const names = [...new Set(list.map((x) => x.who))];
  const shown = who ? list.filter((x) => x.who === who) : list;
  const followed = notes.filter((n) => n[6]?.who);
  const rates = [...new Set(followed.map((n) => n[6]!.who!))].map((w) => ({ w, ...hitRate(followed.filter((n) => n[6]!.who === w)) })).filter((r) => r.n);
  const bar = c.n ? `<div style="display:flex;height:8px;border-radius:4px;overflow:hidden;margin:8px 0 4px">${MOODS.filter((m) => c.counts[m]).map((m) => `<span style="flex:${c.counts[m]};background:var(--${m === 'byczy' ? 'ok' : m === 'niedzwiedzi' ? 'er' : m === 'mieszany' ? 'wa' : 't3'})"></span>`).join('')}</div>` : '';
  return `<div class="card"><div class="row"><h2>Głos ekspertów</h2><span class="chip">30 dni</span></div>
      <div class="big" style="font-size:18px;margin-top:4px">${esc(c.label)}</div>${bar}
      <p class="sm">${esc(consensusSentence(c, 30, false))} Tezy zbierają automaty z filmów i artykułów (te same co w Wiadomościach). „Śledź tezę” zapisze ją w Moich notatkach z terminem oceny, żeby po czasie sprawdzić, kto miał rację.</p>
      ${rates.length ? `<p class="sm">Skuteczność śledzonych: ${rates.map((r) => `${esc(r.w)} <b>${Math.round((r.rate ?? 0) * 100)}%</b> (${r.n})`).join(', ')}.</p>` : ''}</div>
    <div class="card"><details class="rw"><summary><b>Szablon promptowania AIMS</b> (Actor, Input, Mission, Shape)</summary>
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">
        <input class="fld" id="ex-aims-a" placeholder="Actor (np. Starszy Analityk Cyklu)" style="margin:0">
        <input class="fld" id="ex-aims-i" placeholder="Input (np. Tezy ekspertów i dane on-chain)" style="margin:0">
        <input class="fld" id="ex-aims-m" placeholder="Mission (np. Porównaj tezy z danymi i wskaż sprzeczności)" style="margin:0">
        <input class="fld" id="ex-aims-s" placeholder="Shape (np. Tabela z oceną wiarygodności)" style="margin:0">
        <div class="row" style="gap:8px;margin-top:4px"><button class="chip" data-ex-copy style="min-height:36px">Kopiuj prompt AIMS</button><button class="chip" data-ex-save style="min-height:36px">Zapisz jako notatkę</button></div>
      </div>
    </details></div>
    ${names.length > 1 ? `<div class="pills">${names.map((n) => `<button data-xwho="${esc(n)}" class="${who === n ? 'on' : ''}" style="min-height:36px">${esc(n)}</button>`).join('')}</div>` : ''}
    ${shown.length ? shown.slice(0, 40).map((x) => expertCard(x, notes.find((n) => n[6]?.src === x.id))).join('') : '<div class="card"><p class="sm">Czekam na tezy z filmów i artykułów. Lista ładuje się z tych samych automatów co Wiadomości.</p></div>'}`;
}

function followExpert(x: ExpertThesis): number {
  const now = Date.now();
  const months = reviewMonths(x.horizon);
  const meta: NoteMeta = { id: 'n' + now.toString(36), t: now, tags: ['ekspert', whoTag(x.who)], pair: 'BTC/USD', kind: 'thesis', review: now + months * 30.4 * DAY, src: x.id, who: x.who };
  const body = `${x.teza}${x.horizon ? `\nHoryzont: ${x.horizon}.` : ''}\nŹródło: ${x.title} (${x.date})${x.url ? ' ' + x.url : ''}`;
  rows().unshift([`${x.who}: teza`, new Date(now).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }), body, 'CYKL', 0, null, meta]);
  persist();
  return months;
}

export function mountBrief(el: HTMLElement): void {
  let kind: 'note' | 'thesis' = 'note';
  let rv = 12;
  let mode: 'experts' | 'mine' = (localStorage.getItem(MKEY) as 'experts' | 'mine' | null) ?? (rows().some((n) => !n[6]!.arch && !n[6]!.who) ? 'mine' : 'experts');
  let fetched = false;
  const modeBar = () => `<div class="pills" style="margin-top:4px"><button data-bmode="experts" class="${mode === 'experts' ? 'on' : ''}">Eksperci</button><button data-bmode="mine" class="${mode === 'mine' ? 'on' : ''}">Moje notatki</button></div>`;
  const bindMode = () => el.querySelectorAll<HTMLElement>('[data-bmode]').forEach((b) => (b.onclick = () => {
    mode = b.dataset.bmode as 'experts' | 'mine';
    localStorage.setItem(MKEY, mode);
    render();
  }));
  const renderExperts = () => {
    el.innerHTML = modeBar() + expertsHtml(allExperts(), rows());
    bindMode();
    el.querySelectorAll<HTMLElement>('[data-xwho]').forEach((b) => (b.onclick = () => { who = who === b.dataset.xwho ? undefined : b.dataset.xwho; render(); }));
    el.querySelectorAll<HTMLElement>('[data-xid]').forEach((card) => {
      const btn = card.querySelector<HTMLElement>('[data-xfollow]');
      const x = allExperts().find((e) => e.id === card.dataset.xid);
      if (btn && x) btn.onclick = () => { const m = followExpert(x); window.__CM_TOAST__?.(`Śledzisz tezę. Ocena za ${m} mies. w Moich notatkach.`); render(); };
    });
    const exCopy = el.querySelector<HTMLElement>('[data-ex-copy]');
    if (exCopy) exCopy.onclick = () => {
      const a = (el.querySelector('#ex-aims-a') as HTMLInputElement)?.value || '';
      const i = (el.querySelector('#ex-aims-i') as HTMLInputElement)?.value || '';
      const m = (el.querySelector('#ex-aims-m') as HTMLInputElement)?.value || '';
      const s = (el.querySelector('#ex-aims-s') as HTMLInputElement)?.value || '';
      const prompt = buildAimsPrompt({ actor: a, input: i, mission: m, shape: s });
      void navigator.clipboard?.writeText(prompt);
      window.__CM_TOAST__?.('Skopiowano prompt AIMS do schowka');
    };
    const exSave = el.querySelector<HTMLElement>('[data-ex-save]');
    if (exSave) exSave.onclick = () => {
      const a = (el.querySelector('#ex-aims-a') as HTMLInputElement)?.value || '';
      const i = (el.querySelector('#ex-aims-i') as HTMLInputElement)?.value || '';
      const m = (el.querySelector('#ex-aims-m') as HTMLInputElement)?.value || '';
      const s = (el.querySelector('#ex-aims-s') as HTMLInputElement)?.value || '';
      const prompt = buildAimsPrompt({ actor: a, input: i, mission: m, shape: s });
      const now = Date.now();
      const meta: NoteMeta = { id: 'n' + now.toString(36), t: now, tags: ['aims', 'prompt'], pair: 'BTC/USD', kind: 'note' };
      rows().unshift(['Szablon AIMS', new Date(now).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }), prompt, 'CYKL', 0, null, meta]);
      persist();
      window.__CM_TOAST__?.('Zapisano szablon AIMS jako notatkę');
      mode = 'mine';
      render();
    };
    if (!fetched) {
      fetched = true;
      void Promise.allSettled([loadCowen(), loadArticles()]).then(() => { if (el.isConnected && mode === 'experts') render(); });
    }
  };
  const render = () => {
    if (mode === 'experts') return renderExperts();
    const all = rows();
    const tags = [...new Set(all.filter((n) => !n[6]!.arch).flatMap((n) => n[6]!.tags))].sort();
    const pairs = [...new Set(all.map((n) => n[6]!.pair))];
    const list = filterNotes(all, filter).sort((a, b) => b[4] - a[4] || b[6]!.t - a[6]!.t);
    const due = all.filter((n) => isDue(n[6]!)).length;
    const hr = hitRate(all);
    const views: Array<[NoteFilter['view'], string]> = [['all', 'Wszystkie'], ['thesis', 'Tezy'], ['due', `Do oceny${due ? ` (${due})` : ''}`], ['arch', 'Archiwum']];
    el.innerHTML = modeBar() + (editing ? formHtml() : `<button class="sbtn" data-bnew style="margin-top:4px">+ Dodaj notatkę albo tezę</button>`) +
      `<div class="pills" style="margin-top:10px">${views.map(([v, l]) => `<button data-bview="${v}" class="${filter.view === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${tags.length ? `<div class="pills">${tags.map((t) => `<button data-ftag="${esc(t)}" class="${filter.tag === t ? 'on' : ''}" style="min-height:36px">#${esc(t)}</button>`).join('')}</div>` : ''}
      ${pairs.length > 1 ? `<div class="pills">${pairs.map((p) => `<button data-fpair="${esc(p)}" class="${filter.pair === p ? 'on' : ''}" style="min-height:36px">${esc(p)}</button>`).join('')}</div>` : ''}
      ${hr.n ? `<p class="sm">Skuteczność ocenionych tez: <b>${Math.round((hr.rate ?? 0) * 100)}%</b> z ${hr.n}.</p>` : ''}
      ${list.length ? list.map(noteCard).join('') : `<div class="card"><p class="sm">${filter.view === 'arch' ? 'Archiwum jest puste.' : 'Brak wpisów w tym widoku. Zapisz obserwację albo tezę z terminem oceny, żeby po czasie sprawdzić, czy miałeś rację.'}</p></div>`}`;

    bindMode();
    const q = <T extends HTMLElement>(s: string) => el.querySelectorAll<T>(s);
    q('[data-bnew]').forEach((b) => (b.onclick = () => { editing = true; render(); }));
    q('[data-aims-insert]').forEach((b) => (b.onclick = () => {
      const a = (el.querySelector('#aims-a') as HTMLInputElement).value;
      const i = (el.querySelector('#aims-i') as HTMLInputElement).value;
      const m = (el.querySelector('#aims-m') as HTMLInputElement).value;
      const s = (el.querySelector('#aims-s') as HTMLInputElement).value;
      const prompt = buildAimsPrompt({ actor: a, input: i, mission: m, shape: s });
      const ta = el.querySelector('#b-b') as HTMLTextAreaElement;
      ta.value = ta.value ? ta.value + '\n\n' + prompt : prompt;
      window.__CM_TOAST__?.('Wstawiono szablon AIMS');
    }));
    q('[data-bcancel]').forEach((b) => (b.onclick = () => { editing = false; render(); }));
    q('[data-nkind]').forEach((b) => (b.onclick = () => {
      kind = b.dataset.nkind as 'note' | 'thesis';
      q('[data-nkind]').forEach((x) => x.classList.toggle('on', x === b));
      (el.querySelector('[data-rev]') as HTMLElement).style.display = kind === 'thesis' ? '' : 'none';
    }));
    q('[data-rv]').forEach((b) => (b.onclick = () => { rv = Number(b.dataset.rv); q('[data-rv]').forEach((x) => x.classList.toggle('on', x === b)); }));
    q('[data-bsave]').forEach((b) => (b.onclick = async () => {
      const v = (id: string) => (el.querySelector('#' + id) as HTMLInputElement).value.trim();
      if (!v('b-t') && !v('b-b')) return window.__CM_TOAST__?.('Wpisz tytuł albo treść');
      b.textContent = 'Zapisuję…';
      const snap = (el.querySelector('#b-s') as HTMLInputElement).checked ? await makeSnap() : null;
      const now = Date.now();
      const meta: NoteMeta = { id: 'n' + now.toString(36), t: now, tags: parseTags(v('b-g')), pair: v('b-p') || 'BTC/USD', kind, review: kind === 'thesis' ? now + rv * 30.4 * DAY : undefined, alt: (kind === 'thesis' && v('b-alt')) || undefined };
      rows().unshift([v('b-t') || (kind === 'thesis' ? 'Teza' : 'Notatka'), new Date(now).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }), v('b-b'), v('b-c'), 0, snap, meta]);
      persist();
      editing = false;
      kind = 'note';
      window.__CM_TOAST__?.(meta.kind === 'thesis' ? `Teza zapisana. Ocena za ${rv} mies.` : 'Notatka zapisana');
      render();
    }));
    q('[data-bview]').forEach((b) => (b.onclick = () => { filter = { ...filter, view: b.dataset.bview as NoteFilter['view'] }; render(); }));
    q('[data-ftag],[data-tag]').forEach((b) => (b.onclick = () => { const t = b.dataset.ftag ?? b.dataset.tag; filter = { ...filter, tag: filter.tag === t ? undefined : t }; render(); }));
    q('[data-fpair]').forEach((b) => (b.onclick = () => { filter = { ...filter, pair: filter.pair === b.dataset.fpair ? undefined : b.dataset.fpair }; render(); }));
    q<HTMLElement>('.nt[data-id]').forEach((card) => {
      const n = rows().find((r) => r[6]!.id === card.dataset.id)!;
      const m = n[6]!;
      card.querySelector<HTMLElement>('[data-pin]')!.onclick = () => { n[4] = n[4] ? 0 : 1; persist(); render(); };
      card.querySelector<HTMLElement>('[data-arch]')!.onclick = () => { m.arch = !m.arch; persist(); render(); };
      const del = card.querySelector<HTMLElement>('[data-del]');
      if (del) del.onclick = () => {
        if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'Na pewno?'; return; }
        const all = rows();
        all.splice(all.indexOf(n), 1);
        persist();
        render();
      };
      card.querySelectorAll<HTMLElement>('[data-verdict]').forEach((b) => (b.onclick = () => {
        m.verdict = b.dataset.verdict as NoteMeta['verdict'];
        m.vnote = (card.querySelector('[data-vn]') as HTMLInputElement | null)?.value.trim() || undefined;
        m.vt = Date.now();
        persist();
        render();
      }));
    });
  };
  render();
}

// ------------------------------------------------------------------ scenariusze

const SKEY = 'cm_scen_v1';
const loadSets = (): ScenarioSet[] => {
  try {
    return JSON.parse(localStorage.getItem(SKEY) || '[]') as ScenarioSet[];
  } catch {
    return [];
  }
};

const EMPTY: Scenario[] = [
  { name: 'Scenariusz bazowy', prob: 60, trigger: '' },
  { name: 'Scenariusz pesymistyczny', prob: 25, trigger: '' },
  { name: 'Scenariusz optymistyczny', prob: 15, trigger: '' },
];

/** Scenariusze ekspertów z warunkami liczonymi na danych aplikacji (90 dni wstecz, najwyżej 12). */
export function expertScenarioRows(now = Date.now()) {
  const vNow = metricValues(0, now), vPrev = metricValues(30, now);
  const items = allExperts().filter((x) => x.src !== 'digest' && now - x.t < 90 * DAY)
    .flatMap((x) => x.scen.filter((s) => s.mierniki.length).map((s) => ({ x, s, st: scenarioState(s, vNow, vPrev) })));
  return { items, vNow, out: outlook(items) };
}

function expertScenariosHtml(): string {
  const { items, vNow, out } = expertScenarioRows();
  const shown = items.filter((i) => i.st).sort((a, b) => b.st!.score - a.st!.score).slice(0, 12);
  const pct = out.share == null ? null : Math.round(out.share * 100);
  const row = ({ x, s, st }: (typeof items)[number]) => {
    const tr = st!.trend == null || st!.met === st!.total || Math.abs(st!.trend) < 0.03 ? '' : st!.trend > 0 ? ' · <span class="wa">zbliża się</span>' : ' · <span class="sm">oddala się</span>';
    return `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row"><span class="sm">${esc(x.who)} · ${esc(x.date)}</span><span class="chip">${s.kierunek === 'byczy' ? '🟢' : s.kierunek === 'niedzwiedzi' ? '🔴' : '⚪'} ${Math.round(st!.score * 100)}%</span></div>
      <p style="margin:4px 0"><b>Jeśli</b> ${esc(s.jesli)} <b>→</b> ${esc(s.to)}</p>
      <div style="height:6px;border-radius:3px;background:var(--d);overflow:hidden"><span style="display:block;height:100%;width:${Math.round(st!.score * 100)}%;background:var(--${s.kierunek === 'byczy' ? 'ok' : s.kierunek === 'niedzwiedzi' ? 'er' : 't3'})"></span></div>
      <p class="sm" style="margin-top:4px">${esc(stateLabel(st!))}${tr} · ${s.mierniki.map((c) => `${closeness(c, vNow[c.m]) === 1 ? '✓' : '○'} ${esc(condText(c, vNow[c.m]))}`).join(' · ')}</p></div>`;
  };
  return `<div class="card"><div class="row"><h2>Scenariusze ekspertów</h2><span class="chip">${items.length ? `${items.length} z 90 dni` : 'czekam'}</span></div>
    ${pct == null ? '' : `<div class="big" style="font-size:18px;margin-top:4px">${esc(out.label)}</div>
      <div style="display:flex;height:8px;border-radius:4px;overflow:hidden;margin:8px 0 4px"><span style="flex:${pct};background:var(--ok)"></span><span style="flex:${100 - pct};background:var(--er)"></span></div>
      <p class="sm">Bycze ${pct}% · niedźwiedzie ${100 - pct}% (udział w bliskości warunków).</p>`}
    <p class="sm">Automaty zapisują z filmów i artykułów scenariusze „jeśli → to” z mierzalnymi warunkami. Procent mówi, jak blisko nasze dane są tych warunków (100% = spełnione). To nie jest prawdopodobieństwo statystyczne; skuteczność sprawdzisz, śledząc tezy w BRIEF-ie.</p>
    ${shown.length ? shown.map(row).join('') : '<p class="sm">Brak scenariuszy z mierzalnymi warunkami albo czekam na dane makro i on-chain.</p>'}
    <button class="chip" ${navAttr({ page: 'raporty', feat: 'brief' })} style="min-height:36px;margin-top:6px">Tezy ekspertów w BRIEF ›</button></div>`;
}

export function mountScenarios(el: HTMLElement): void {
  let fetched = false;
  const render = () => {
    if (!fetched) {
      fetched = true;
      void Promise.allSettled([loadCowen(), loadArticles()]).then(() => { if (el.isConnected) render(); });
    }
    const sets = loadSets();
    const cur = sets[0]?.items ?? EMPTY;
    const sum = cur.reduce((a, x) => a + x.prob, 0);
    el.innerHTML = '<div data-oddshost></div>' + expertScenariosHtml() + `<div class="card"><div class="row"><h2>Moje scenariusze</h2><span class="chip">${sets.length ? 'ostatnio ' + new Date(sets[0].t).toLocaleDateString('pl-PL') : 'nowe'}</span></div>
      <p class="sm">Zamiast jednej prognozy zapisz 2–4 scenariusze z prawdopodobieństwami i warunkiem, który je potwierdzi. Aktualizuj raz w miesiącu i patrz, jak zmieniało się Twoje zdanie.</p>
      ${cur.map((s, i) => `<div style="border-top:1px solid var(--d);padding:8px 0"><input class="fld" data-sn="${i}" value="${esc(s.name)}" style="margin:0 0 6px">
        <div class="row" style="gap:8px"><input type="range" min="0" max="100" step="5" value="${s.prob}" data-sp2="${i}" style="flex:1"><b data-spv="${i}" style="width:46px;text-align:right">${s.prob}%</b></div>
        <input class="fld" data-st="${i}" value="${esc(s.trigger)}" placeholder="Co go potwierdzi? np. 2 tyg. nad 50W SMA" style="margin:6px 0 0"></div>`).join('')}
      <div class="row" style="gap:8px;margin-top:8px"><button class="chip" data-sadd style="min-height:40px" ${cur.length >= 4 ? 'disabled' : ''}>+ scenariusz</button><span class="sm" data-ssum>suma ${sum}%</span></div>
      <button class="sbtn" data-ssave style="margin-top:8px">Zapisz na ${new Date().toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}</button></div>
      ${sets.length > 1 || (sets.length === 1) ? `<div class="card"><h2>Historia</h2>${sets.map((st) => `<div style="border-top:1px solid var(--d);padding:8px 0"><div class="row sm"><span>${new Date(st.t).toLocaleDateString('pl-PL')}</span><span>BTC ${st.price ? usd(st.price) : '—'}</span></div>${st.items.map((x) => `<div class="row"><span>${esc(x.name)}</span><b>${x.prob}%</b></div>`).join('')}</div>`).join('')}</div>` : ''}`;
    mountOdds(el.querySelector<HTMLElement>('[data-oddshost]')!);
    const read = (): Scenario[] => [...el.querySelectorAll<HTMLInputElement>('[data-sn]')].map((inp, i) => ({
      name: inp.value.trim() || `Scenariusz ${i + 1}`,
      prob: Number(el.querySelector<HTMLInputElement>(`[data-sp2="${i}"]`)!.value),
      trigger: el.querySelector<HTMLInputElement>(`[data-st="${i}"]`)!.value.trim(),
    }));
    el.querySelectorAll<HTMLInputElement>('[data-sp2]').forEach((r) => (r.oninput = () => {
      el.querySelector(`[data-spv="${r.dataset.sp2}"]`)!.textContent = r.value + '%';
      el.querySelector('[data-ssum]')!.textContent = `suma ${read().reduce((a, x) => a + x.prob, 0)}%`;
    }));
    el.querySelector<HTMLElement>('[data-sadd]')!.onclick = () => {
      const items = [...read(), { name: `Scenariusz ${read().length + 1}`, prob: 0, trigger: '' }];
      const s = loadSets();
      const draft = { t: Date.now(), price: getData().price ?? null, items };
      if (s.length && new Date(s[0].t).getMonth() === new Date().getMonth()) s[0] = draft; else s.unshift(draft);
      localStorage.setItem(SKEY, JSON.stringify(s));
      render();
    };
    el.querySelector<HTMLElement>('[data-ssave]')!.onclick = () => {
      const items = normalizeProbs(read());
      const s = loadSets();
      const set: ScenarioSet = { t: Date.now(), price: getData().price ?? null, items };
      const d = new Date();
      if (s.length && new Date(s[0].t).getMonth() === d.getMonth() && new Date(s[0].t).getFullYear() === d.getFullYear()) s[0] = set; else s.unshift(set);
      localStorage.setItem(SKEY, JSON.stringify(s.slice(0, 60)));
      window.__CM_TOAST__?.('Scenariusze zapisane (suma przeliczona do 100%)');
      render();
    };
  };
  render();
}
