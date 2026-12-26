/** Wiadomości → Badania: zależność, jej możliwe przyczyny, kontrteza i prace naukowe z linkami. */
import { type Cause, type CauseState, type Paper, type Research, type Scope } from '../../core/researchFeed';
import { esc } from '../ui';

const STATE: Record<CauseState, [string, string]> = {
  za: ['ok', 'badania wspierają'], przeciw: ['er', 'badania podważają'], spor: ['wa', 'badania się spierają'], brak: ['', 'przypuszczenie, bez badań'],
};
const SCOPE: Record<Scope, string> = { bitcoin: 'o Bitcoinie i krypto', akcje: 'o akcjach, nie o Bitcoinie', ludzie: 'o zachowaniu ludzi', inne: 'o innym rynku' };

function paper(p: Paper): string {
  const meta = [p.rok ? String(p.rok) : '', p.gdzie ? esc(p.gdzie) : ''].filter(Boolean).join(' · ');
  const tags = [p.dotyczy ? SCOPE[p.dotyczy] : '', p.preprint ? 'bez recenzji naukowej' : ''].filter(Boolean).map((t) => `<span>${t}</span>`).join(' · ');
  return `<li>${p.strona ? `<b>${p.strona === 'za' ? 'Za' : 'Przeciw'}</b>: ` : ''}${esc(p.wynik)}${p.po_co ? `<br>${esc(p.po_co)}` : ''}
<br><span class="sm">${tags}${p.cyt ? ` · <span>cytowań: ${p.cyt}</span>` : ''}</span>
${p.cytat ? `<br><span class="sm">„${esc(p.cytat)}”</span>` : ''}
<br><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.t)}</a>${meta ? ` <span class="sm">${meta}</span>` : ''}
${p.mowi ? `<br><span class="sm"><span>Mówił o tym</span> ${esc(p.mowi)}</span>` : ''}</li>`;
}

function causeHtml(c: Cause): string {
  const [cls, label] = STATE[c.stan];
  return `<details><summary><span>${esc(c.n)}</span><span class="chip ${cls}" style="margin-left:auto;font-weight:400;flex-shrink:0">${label}</span></summary><p>${esc(c.m)}</p>${c.prace.length ? `<ul class="cw-ul">${c.prace.map(paper).join('')}</ul>` : ''}</details>`;
}

export function researchCard(r: Research): string {
  const s = r.zrodlo;
  const head = `<div class="cw-h"><b>${esc(r.title)}</b><span class="sm">${esc(r.date)}</span></div>`;
  if (r.rodzaj === 'nowe') return `<article class="card cw">${head}${r.wniosek ? `<p>${esc(r.wniosek)}</p>` : ''}<ul class="cw-ul">${r.nowe.map(paper).join('')}</ul></article>`;
  const from = s ? `<p class="sm">${esc(s.ch ?? '')}: ${/^https:\/\//.test(s.url ?? '') ? `<a href="${esc(s.url!)}" target="_blank" rel="noopener">${esc(s.t)}</a>` : esc(s.t)}</p>` : '';
  const sug = (r.sekcje ?? []).filter((x) => x.sugestia).map((x) => `<li><b>${esc(x.gdzie || x.sekcja || '')}</b><br>${esc(x.sugestia!)}</li>`).join('');
  return `<article class="card cw">${head}${from}
<p><b>Zależność:</b> ${esc(r.teza ?? '')}</p>
${r.wniosek ? `<p><b>Wniosek:</b> ${esc(r.wniosek)}</p>` : ''}
<div class="eb">Dlaczego tak może być</div>${r.przyczyny.map(causeHtml).join('')}
${r.kontrteza ? `<div class="eb">A może to coś innego</div>${causeHtml(r.kontrteza)}` : ''}
${r.ukryte ? `<p><b>Łatwo przeoczyć:</b> ${esc(r.ukryte)}</p>` : ''}
${sug ? `<details><summary>Co to znaczy dla CycleMetric</summary><ul class="cw-ul">${sug}</ul></details>` : ''}
</article>`;
}

export function researchHtml(items: Research[]): string {
  return '<p class="sm">Ktoś w filmie albo artykule zauważa zależność, a automat szuka, skąd się bierze: możliwe przyczyny, kontrteza i prace naukowe. Raz w tygodniu dochodzą nowe badania o Bitcoinie.</p>' +
    (items.length ? items.map(researchCard).join('') : '<p class="sm">Pierwsze badania pojawią się po najbliższym przebiegu automatu.</p>');
}
