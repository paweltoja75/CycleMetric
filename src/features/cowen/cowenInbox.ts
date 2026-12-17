/**
 * Ikonka wiadomości na górnym pasku: nowe odcinki Benjamina Cowena z miniaturką (link do YouTube),
 * rozwijanym podsumowaniem, analizą i sugestiami usprawnień aplikacji.
 */
import { cachedCowen, decide, decisions, issueUrl, loadCowen, markSeen, suggKey, suggestionsBySection, unseenCount, type Episode } from '../../core/cowenFeed';
import { esc } from '../ui';

const ICON = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>';
const MOOD: Record<string, string> = { byczy: '🟢 byczy', niedzwiedzi: '🔴 niedźwiedzi', neutralny: '⚪ neutralny', mieszany: '🟡 mieszany' };

function setBadge(n: number): void {
  const b = document.getElementById('cowenBtn');
  if (!b) return;
  let s = b.querySelector<HTMLElement>('.badge');
  if (!n) { s?.remove(); return; }
  if (!s) { s = document.createElement('span'); s.className = 'badge'; b.appendChild(s); }
  s.textContent = n > 9 ? '9+' : String(n);
}

const list = (a: string[] | undefined) => (a?.length ? `<ul class="cw-ul">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

export function episodeCard(e: Episode): string {
  const thumb = `<a class="cw-th" href="${esc(e.url)}" target="_blank" rel="noopener" aria-label="Obejrzyj na YouTube: ${esc(e.title)}"><img src="${esc(e.thumb)}" alt="" loading="lazy"><span class="cw-play">▶</span></a>`;
  const head = `<div class="cw-h"><b>${esc(e.title)}</b><span class="sm">${esc(e.date)}${e.nastawienie ? ' · ' + esc(MOOD[e.nastawienie] ?? e.nastawienie) : ''}</span></div>`;
  if (e.pending) return `<article class="card cw">${thumb}${head}<p class="sm">Nowy odcinek. Analiza w przygotowaniu (automat sprawdza co godzinę; odcinki „Members first” czekają, aż będą publiczne).</p></article>`;
  const ind = (e.wskazniki ?? []).map((w) => `<li><b>${esc(w.n)}</b>${w.nowy ? ' 🆕' : ''}${w.o ? ` · teraz: ${esc(w.o)}` : ''}${w.i ? `<br><span class="sm">${esc(w.i)}</span>` : ''}</li>`).join('');
  const sec = (e.sekcje ?? []).map((s) => `<li><b>${esc(s.sekcja ?? '')}</b>: ${esc(s.co_wyjasnia ?? '')}${s.sugestia ? `<br><span class="sm">Sugestia: ${esc(s.sugestia)}</span>` : ''}</li>`).join('');
  return `<article class="card cw">${thumb}${head}
${e.teza ? `<p><b>Teza:</b> ${esc(e.teza)}</p>` : ''}
<details><summary>Podsumowanie</summary><p>${esc(e.streszczenie ?? '')}</p>${list(e.punkty)}</details>
<details><summary>Analiza: wskaźniki i scenariusze</summary>${ind ? `<ul class="cw-ul">${ind}</ul>` : '<p class="sm">Brak wskaźników.</p>'}${list(e.scenariusze)}</details>
${sec ? `<details><summary>Co to znaczy dla CycleMetric</summary><ul class="cw-ul">${sec}</ul></details>` : ''}
${e.note ? `<p class="sm"><a href="${esc(e.note)}" target="_blank" rel="noopener">Pełna notatka i transkrypcja słowo po słowie →</a></p>` : ''}
</article>`;
}

function suggestionsHtml(eps: Episode[]): string {
  const g = suggestionsBySection(eps);
  if (!g.length) return '<p class="sm">Sugestie pojawią się po pierwszej analizie odcinka.</p>';
  const dec = decisions();
  const item = (sec: string, s: { text: string; ep: Episode }) => {
    const k = suggKey(s.ep.id, s.text), d = dec[k];
    const btns = d === 'ok'
      ? `<span class="chip ok">Zaakceptowana</span> <a class="cw-b" href="${esc(issueUrl(sec, s.text, s.ep))}" target="_blank" rel="noopener">Zgłoszenie na GitHubie</a> <button class="cw-b" data-dec="" data-k="${esc(k)}">Cofnij</button>`
      : d === 'no'
        ? `<button class="cw-b" data-dec="" data-k="${esc(k)}">Przywróć</button>`
        : `<a class="cw-b ok" data-dec="ok" data-k="${esc(k)}" href="${esc(issueUrl(sec, s.text, s.ep))}" target="_blank" rel="noopener">Akceptuj</a> <button class="cw-b" data-dec="no" data-k="${esc(k)}">Odrzuć</button>`;
    return `<li>${esc(s.text)} <span class="sm">· ${esc(s.ep.date)}</span><div class="cw-act">${btns}</div></li>`;
  };
  const open = g.map(([k, v]) => {
    const todo = v.filter((s) => !dec[suggKey(s.ep.id, s.text)]);
    const ok = v.filter((s) => dec[suggKey(s.ep.id, s.text)] === 'ok');
    if (!todo.length && !ok.length) return '';
    return `<details open><summary>${esc(k)} <span class="sm">(${todo.length} do decyzji)</span></summary><ul class="cw-ul">${todo.map((s) => item(k, s)).join('')}${ok.map((s) => item(k, s)).join('')}</ul></details>`;
  }).join('');
  const rej = g.flatMap(([k, v]) => v.filter((s) => dec[suggKey(s.ep.id, s.text)] === 'no').map((s) => item(k, s)));
  return `<p class="sm">Akceptuj otwiera gotowe zgłoszenie na GitHubie (kliknij tam „Create”). Nic nie zmienia się w aplikacji samo.</p>` + open +
    (rej.length ? `<details><summary>Odrzucone <span class="sm">(${rej.length})</span></summary><ul class="cw-ul">${rej.join('')}</ul></details>` : '');
}

/** Ile sugestii czeka na decyzję. */
export function pendingSuggestions(eps: Episode[]): number {
  const dec = decisions();
  return suggestionsBySection(eps).reduce((n, [, v]) => n + v.filter((s) => !dec[suggKey(s.ep.id, s.text)]).length, 0);
}

function render(eps: Episode[], tab: 'odc' | 'sug'): string {
  const seg = `<div class="seg" id="cwSeg"><button data-cw="odc" class="${tab === 'odc' ? 'on' : ''}">Odcinki</button><button data-cw="sug" class="${tab === 'sug' ? 'on' : ''}">Sugestie${pendingSuggestions(eps) ? ` (${pendingSuggestions(eps)})` : ''}</button></div>`;
  const body = tab === 'odc'
    ? eps.length ? eps.map(episodeCard).join('') : '<p class="sm">Brak odcinków. Sprawdź połączenie z internetem.</p>'
    : suggestionsHtml(eps);
  return seg + `<div id="cwBody" style="margin-top:10px">${body}</div><p class="sm" style="margin-top:10px">Notatki robi AI, które ogląda cały film (obraz i dźwięk). Liczby z wykresów warto sprawdzić w odcinku.</p>`;
}

function open(): void {
  const show = (eps: Episode[], tab: 'odc' | 'sug' = 'odc') => {
    window.__CM_SHEET2__?.('Wiadomości · Benjamin Cowen', render(eps, tab));
    document.querySelectorAll<HTMLElement>('#cwSeg [data-cw]').forEach((b) => (b.onclick = () => show(eps, b.dataset.cw as 'odc' | 'sug')));
    document.querySelectorAll<HTMLElement>('#cwBody [data-dec]').forEach((b) => b.addEventListener('click', () => {
      decide(b.dataset.k!, (b.dataset.dec || null) as 'ok' | 'no' | null);
      setTimeout(() => show(eps, 'sug'), 50); // link „Akceptuj” zdąży otworzyć GitHuba
    }));
  };
  const c = cachedCowen();
  show(c?.episodes ?? []);
  if (c) { markSeen(c.episodes); setBadge(0); }
  loadCowen().then((x) => {
    if (document.getElementById('cwSeg') && (!c || x.at !== c.at)) show(x.episodes, document.querySelector('#cwSeg .on')?.getAttribute('data-cw') === 'sug' ? 'sug' : 'odc');
    markSeen(x.episodes); setBadge(0);
  }).catch(() => { /* zostaje pamięć */ });
}

declare global { interface Window { __CM_SHEET2__?: (t: string, h: string) => void } }

/** Dodaje ikonkę wiadomości obok lupy i co 30 min odświeża znaczek nowych odcinków. */
export function mountCowenButton(): void {
  const priv = document.getElementById('privBtn');
  if (!priv || document.getElementById('cowenBtn')) return;
  const b = document.createElement('button');
  b.className = 'ib';
  b.id = 'cowenBtn';
  b.setAttribute('aria-label', 'Wiadomości: odcinki Benjamina Cowena');
  b.innerHTML = ICON;
  priv.before(b);
  b.onclick = open;
  const tick = () => loadCowen().then((x) => setBadge(unseenCount(x.episodes))).catch(() => { /* offline */ });
  const c = cachedCowen();
  if (c) setBadge(unseenCount(c.episodes));
  setTimeout(tick, 4000);
  setInterval(tick, 30 * 60_000);
}
