/** Panel „Więcej” z „Rano w 30 s”: co dane znaczą dla zwykłych ludzi i małych firm w USA i w Polsce. Można czytać albo słuchać. */
import { cachedLife, LIFE_DIFF, lifeSpeech, lines, loadLife, type Life, type LifeMood, type LifePerson } from '../../core/lifeFeed';
import { canSpeak, speak, stopSpeaking } from '../../core/speech';
import { esc } from '../ui';

const MOOD: Record<LifeMood, [string, string]> = { lzej: ['ok', 'lżej'], ciezej: ['wa', 'ciężej'], podobnie: ['', 'podobnie'] };
/** „300 000” nie może się złamać na końcu wiersza. */
const txt = (s: string): string => esc(s).replace(/(\d) (?=\d{3})/g, '$1\u00a0');
/** Co teraz jest czytane: id osoby, „bitcoin”, „all” albo nic. */
let playing = '';
let openIds = new Set<string>();

const playBtn = (id: string, label: string): string => (canSpeak() ? `<button class="chip" data-life-play="${esc(id)}" aria-label="${esc(label)}" style="min-height:44px;flex-shrink:0">${playing === id ? '■ Zatrzymaj' : '▶ Posłuchaj'}</button>` : '');

function personHtml(o: LifePerson): string {
  const topics = o.tematy.map((t) => `<div style="padding:10px 0;border-top:1px solid var(--d)"><div class="row" style="min-height:0"><b>${esc(t.t)}</b><span class="chip ${MOOD[t.jak][0]}" style="flex-shrink:0">${MOOD[t.jak][1]}</span></div><p style="margin:6px 0 0">${txt(lines(t))}</p></div>`).join('');
  const nums = o.tematy.map((t) => `<li><b>${esc(t.t)}</b><ul class="cw-ul">${t.fakty.map((x) => `<li>${txt(x)}</li>`).join('')}</ul></li>`).join('');
  return `<article class="card cw"><div class="row"><div class="cw-h" style="margin:0"><b>${esc(o.imie)}</b><span class="sm">${esc(o.kto)}</span></div>${playBtn(o.id, `Posłuchaj: ${o.imie}`)}</div>
${o.wstep ? `<p>${txt(o.wstep)}</p>` : ''}
<details data-life="${esc(o.id)}"${openIds.has(o.id) ? ' open' : ''}><summary>Co się zmieniło przez rok</summary>${topics}<details><summary>Skąd to wiadomo: liczby</summary><ul class="cw-ul">${nums}</ul></details></details></article>`;
}

export function lifeHtml(l: Life): string {
  const of = (kraj: string, title: string) => { const p = l.osoby.filter((o) => o.kraj === kraj); return p.length ? `<div class="eb">${title}</div>${p.map(personHtml).join('')}` : ''; };
  const btc = l.bitcoin.tekst || l.bitcoin.fakty.length ? `<div class="eb">Bitcoin prostymi słowami</div><article class="card cw"><div class="row"><b>Co się teraz dzieje</b>${playBtn('bitcoin', 'Posłuchaj: Bitcoin')}</div><p>${txt(lines(l.bitcoin))}</p></article>` : '';
  const diff = `<article class="card cw"><details data-life="roznice"${openIds.has('roznice') ? ' open' : ''}><summary>Czym różni się życie w USA i w Polsce</summary>${LIFE_DIFF.map((x) => `<p>${x}</p>`).join('')}${playBtn('roznice', 'Posłuchaj: różnice')}</details></article>`;
  return `<div class="row"><span class="sm">Stan na ${new Date(l.updated).toLocaleDateString('pl-PL')}</span>${canSpeak() ? `<button class="chip" data-life-play="all" style="min-height:44px">${playing === 'all' ? '■ Zatrzymaj' : '▶ Posłuchaj wszystkiego'}</button>` : ''}</div>
${of('USA', 'Państwo Smith w Stanach')}${of('Polska', 'Państwo Kowalscy w Polsce')}${diff}${btc}
<p class="sm">„Lżej” i „ciężej” liczymy względem tego, co było rok wcześniej. Smithowie i Kowalscy to przykładowe osoby, a liczby to średnie dla całego kraju. ${l.ai ? 'Zdania pisze darmowe AI, a skrypt sprawdza, czy każda liczba jest w danych.' : 'Darmowe AI jest dziś niedostępne, więc widzisz same fakty.'} To nie jest porada.</p>`;
}

const live = (): boolean => !!document.getElementById('lifeBox') && !!document.getElementById('sheet2')?.classList.contains('on');

function draw(l: Life): void {
  const box = document.getElementById('lifeBox');
  if (!box) return;
  box.innerHTML = lifeHtml(l);
  box.querySelectorAll<HTMLDetailsElement>('[data-life]').forEach((d) => (d.ontoggle = () => { if (d.open) openIds.add(d.dataset.life!); else openIds.delete(d.dataset.life!); }));
  box.querySelectorAll<HTMLElement>('[data-life-play]').forEach((b) => (b.onclick = () => {
    const id = b.dataset.lifePlay!, stop = playing === id;
    stopSpeaking();
    playing = '';
    if (!stop) {
      playing = id;
      // teksty są po polsku, więc czyta polski głos także przy angielskim menu
      void speak(lifeSpeech(l, id === 'all' ? undefined : id), 'pl', () => { if (playing === id) { playing = ''; if (live()) draw(l); } }).then((ok) => {
        if (ok) return;
        playing = '';
        window.__CM_TOAST__?.('Ten telefon nie ma syntezatora mowy. Zainstaluj „Usługi mowy Google”.');
        if (live()) draw(l);
      });
    }
    draw(l);
  }));
}

export function openLife(): void {
  stopSpeaking();
  playing = ''; openIds = new Set();
  const c = cachedLife();
  window.__CM_SHEET2__?.('Jak to wygląda w życiu', '<div id="lifeBox"><p class="sm">Wczytuję opis…</p></div>');
  if (c) draw(c.life);
  loadLife().then((l) => { if (live() && !playing && l.updated !== c?.life.updated) draw(l); })
    .catch(() => { const b = document.getElementById('lifeBox'); if (b && !c) b.innerHTML = '<p class="sm">Nie udało się wczytać opisu. Sprawdź internet i spróbuj ponownie.</p>'; });
}
