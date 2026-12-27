/**
 * Makro → Rynki → Korelacje → „Sieć powiązań” (Saz, 27.12.2026): naczynia połączone.
 * Najpierw własna synteza w kilku zdaniach, potem rysunek sieci, hierarchia i lista powiązań z odpowiedzią
 * na pytanie „czy to nadal działa i od kiedy”. Uśpione zostają na liście, bo mogą wrócić w innym cyklu.
 * Liczenie: src/math/links.ts, źródła: src/math/linkNodes.ts i linksNow.ts.
 */
import { GROUP_COLOR, whyLink } from '../../math/linkNodes';
import { alive, byRegime, HARD, hierarchy, rollingLink, type Link, type LinkState } from '../../math/links';
import { consensusSentence, expertConsensus } from '../../math/expertTheses';
import { allExperts } from '../brief/briefView';
import { history } from '../start/aggregateView';
import { esc, fredWait, navAttr, sgn, spark } from '../ui';
import { linksNow, loadLinkData, MOOD_TXT, TILT_TXT, type LinksNow, type Mood } from './linksNow';

const STATE: Record<LinkState, [label: string, color: string]> = {
  holds: ['trzyma się', 'var(--ok)'], fades: ['słabnie', 'var(--wa)'], broken: ['nie działa', 'var(--t3)'], flipped: ['odwróciło się', 'var(--er)'],
};
const LEVEL: Record<Link['level'], string> = { strong: 'mocne', weak: 'możliwe', fresh: 'nowe' };
const REG = ['świat blisko kryzysu', 'świat pośrodku', 'świat napompowany'];
const month = (t: number): string => { const d = new Date(t); return `${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`; };
const line = 'border-top:1px solid var(--d)';

let focus: string | null = null;
let all = false;
const open = new Set<string>();

function netSvg(v: LinksNow, name: (id: string) => string): string {
  const rank = hierarchy(v.net.links);
  const score = new Map(rank.map((x) => [x.id, x.score]));
  const top = Math.max(0.001, ...rank.map((x) => x.score));
  const ids = v.nodes.filter((n) => score.has(n.id)).map((n) => n.id);
  const W = 360, H = 330, R = 112, cx = W / 2, cy = H / 2;
  const pos = new Map(ids.map((id, i) => { const a = (i / ids.length) * 2 * Math.PI - Math.PI / 2; return [id, [cx + R * Math.cos(a), cy + R * Math.sin(a), a] as const]; }));
  const near = new Set(focus ? v.net.links.filter((l) => alive(l) && (l.a === focus || l.b === focus)).flatMap((l) => [l.a, l.b]) : ids);
  const edges = v.net.links.filter(alive).map((l) => {
    const [x1, y1] = pos.get(l.a)!, [x2, y2] = pos.get(l.b)!;
    const on = !focus || l.a === focus || l.b === focus;
    const s = Math.abs(l.now);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx} ${cy} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${l.r > 0 ? 'var(--ok)' : 'var(--er)'}" stroke-width="${(0.6 + 3.4 * s).toFixed(1)}" stroke-opacity="${on ? (focus ? 0.8 : 0.15 + 0.5 * s).toFixed(2) : '0.05'}"${l.level === 'strong' ? '' : ' stroke-dasharray="4 3"'}/>`;
  }).join('');
  const dots = ids.map((id) => {
    const [x, y, a] = pos.get(id)!;
    const r = 4 + 7 * Math.sqrt(score.get(id)! / top);
    const right = Math.cos(a) > 0.15, left = Math.cos(a) < -0.15;
    const lx = cx + (R + 15) * Math.cos(a), ly = cy + (R + 15) * Math.sin(a) + (right || left ? 3 : Math.sin(a) > 0 ? 9 : -2);
    const node = v.nodes.find((n) => n.id === id)!;
    return `<g data-ln-node="${id}" style="cursor:pointer" opacity="${near.has(id) ? 1 : 0.3}" role="button" aria-label="${esc(name(id))}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="transparent"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${GROUP_COLOR[node.group]}" stroke="${id === focus ? 'var(--t)' : 'var(--s)'}" stroke-width="2"/>
      <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="11" fill="var(--t2)" text-anchor="${right ? 'start' : left ? 'end' : 'middle'}">${esc(node.short)}</text></g>`;
  }).join('');
  return `<svg id="jv-correlation-2" role="img" aria-label="Sieć powiązań rynków" viewBox="0 0 ${W} ${H}" style="display:block;width:100%;max-width:460px;margin:0 auto;stroke:none">${edges}${dots}</svg>`;
}

function linkRow(l: Link, v: LinksNow, name: (id: string) => string): string {
  const k = `${l.a}-${l.b}`, on = open.has(k);
  const [st, col] = STATE[l.state];
  const how = l.r > 0 ? 'w tę samą stronę' : 'odwrotnie';
  const when = l.lead ? `ok. ${l.lead} tyg. wcześniej` : 'równocześnie';
  let more = '';
  if (on) {
    const c = l.h === 4 ? 'c4' as const : 'c13' as const;
    const roll = rollingLink(v.net.ch.get(l.a)![c], v.net.ch.get(l.b)![c], l.lead, l.h, v.net.grid);
    const reg = byRegime(v.net, l, history().line);
    const w = whyLink(l.a, l.b, l.r);
    more = `<div style="padding:0 0 10px">
      <div class="row"><span class="sm">Siła związku w czasie</span><span>${spark(roll, 20 * 365, col, 150, 34)}</span></div>
      <div class="row sm"><span>cała historia</span><b>${sgn(l.r, 2)}</b></div>
      <div class="row sm"><span>${l.h === 4 ? 'ostatnie 2 lata' : 'ostatnie 3 lata'}</span><b>${sgn(l.now, 2)}</b></div>
      ${reg.map((x, i) => (x ? `<div class="row sm"><span>${REG[i]}</span><b>${sgn(x.r, 2)}</b></div>` : '')).join('')}
      <p class="sm" style="margin:6px 0 0"><b>Możliwa przyczyna:</b> <span>${w ? esc(w.text) : 'Nie mamy wyjaśnienia. Bez przyczyny traktuj to jako ciekawostkę.'}</span>${w && !w.fits ? ' <span>Dane pokazują jednak odwrotny kierunek, więc to wyjaśnienie nie pasuje.</span>' : ''}</p></div>`;
  }
  return `<div style="${line}"><button data-ln-link="${k}" aria-expanded="${on}" class="row" style="width:100%;text-align:left;background:none;border:0;color:inherit;min-height:52px;gap:8px">
    <span style="flex:1"><b>${esc(name(l.a))}</b> <span>${l.lead ? '→' : '↔'}</span> <b>${esc(name(l.b))}</b><br><span class="sm"><span>${how}</span>, <span>${when}</span></span></span>
    <span style="text-align:right"><b style="color:${col}">${st}</b><br><span class="sm"><span>${LEVEL[l.level]}</span>${l.since ? ` · <span>od ${month(l.since)}</span>` : ''}</span></span></button>${more}</div>`;
}

const meter = (label: string, v: number, l: string, r: string): string => `<div style="margin-top:8px"><div class="row"><span>${label}</span><b>${Math.round(v)}/100</b></div>
  <div style="position:relative;height:8px;border-radius:5px;background:linear-gradient(90deg,var(--er),var(--wa),var(--ok));margin:5px 0 3px"><i style="position:absolute;left:${v}%;top:-3px;width:4px;height:14px;margin-left:-2px;border-radius:2px;background:var(--t)"></i></div>
  <div class="row sm"><span>${l}</span><span>${r}</span></div></div>`;

function moodHtml(v: LinksNow, m: Mood | null, name: (id: string) => string): string {
  const good = v.parts.filter((p) => p.good), bad = v.parts.filter((p) => !p.good);
  const names = (p: typeof good): string => p.map((x) => `<span>${esc(name(x.id))}</span> <span>${x.good === HARD.find(([id]) => id === x.id)![1] ? '▲' : '▼'}</span>`).join(', ') || '—';
  const n = m?.hard ?? null;
  const pc = (x: number | null, d = 0): string => (x == null ? '—' : sgn(x, d, '%'));
  return `<div class="card"><div class="row"><h2>Narracja kontra twarde dane</h2></div>
    ${m ? meter('Nastrój ludzi (4 tygodnie)', m.value, 'strach', 'chciwość') : '<p class="sm">Czekam na historię Fear &amp; Greed.</p>'}
    ${n != null ? meter('Twarde dane (13 tygodni)', n * 100, 'nie sprzyjają', 'sprzyjają') : '<p class="sm">Za mało danych, żeby ocenić tło.</p>'}
    <p class="sm" style="margin:8px 0 0"><b style="color:var(--ok)">Sprzyjają:</b> ${names(good)}</p>
    <p class="sm" style="margin:4px 0 0"><b style="color:var(--er)">Nie sprzyjają:</b> ${names(bad)}</p>
    <p class="sm" style="margin:4px 0 0"><b>Eksperci:</b> <span>${esc(consensusSentence(expertConsensus(allExperts())))}</span></p>
    ${m?.stats.length ? `<details class="rw" style="margin-top:6px"><summary><span class="sm">Co było potem z BTC (13 tygodni)</span></summary>
      <table style="width:100%;border-collapse:collapse;font-size:13px"><tr class="sm"><th style="text-align:left">Układ</th><th style="text-align:right">ile razy</th><th style="text-align:right">mediana</th><th style="text-align:right">wzrosty</th></tr>
      ${m.stats.map((s) => `<tr style="${line}${s.state === m.state ? ';font-weight:700' : ''}"><td style="padding:6px 0">${MOOD_TXT[s.state][0]}</td><td style="text-align:right">${s.episodes}</td><td style="text-align:right">${pc(s.med)}</td><td style="text-align:right">${s.up == null ? '—' : Math.round(s.up * 100) + '%'}</td></tr>`).join('')}</table>
      <p class="sm"><span>Zwykłe 13 tygodni w tym czasie: ${pc(m.base)}.</span> <span>Historia od 2018 r. to tylko kilka niezależnych przypadków na układ, więc to opis, a nie reguła.</span></p></details>` : ''}</div>`;
}

let drawn: { el: HTMLElement; v: LinksNow } | null = null;

/** `ifChanged`: przy zwykłym odświeżeniu ceny nie rysuj od nowa, bo zamknęłoby to otwarte opisy. */
export function drawLinks(el: HTMLElement, ifChanged = false): void {
  const v = linksNow();
  if (ifChanged && v && drawn?.el === el && drawn.v === v) return;
  if (v) drawn = { el, v };
  if (!v) { el.innerHTML = fredWait('sieć powiązań'); return; }
  const by = new Map(v.nodes.map((n) => [n.id, n.name]));
  const name = (id: string): string => by.get(id) ?? id;
  const m = v.mood;
  const strong = v.pulls.filter((p) => Math.abs(p.z) >= 0.5 && Math.abs(p.push) >= 0.05);
  const helps = strong.filter((p) => p.push > 0).slice(0, 3), hurts = strong.filter((p) => p.push < 0).slice(0, 3);
  const pull = (p: (typeof strong)[number]): string => `<span><b>${esc(name(p.id))}</b> <span>${p.z > 0 ? '▲' : '▼'}</span></span>`;
  const live = v.net.links.filter(alive), off = v.net.links.filter((l) => !alive(l));
  const mine = (l: Link): boolean => !focus || l.a === focus || l.b === focus;
  const shown = live.filter(mine), cut = all ? shown : shown.slice(0, 6), dead = off.filter(mine);
  const rank = hierarchy(v.net.links).slice(0, 5);
  el.innerHTML = `<div class="card" style="background:var(--s2)"><div class="eb">Synteza</div>
    <h2 style="margin:2px 0 4px">${m?.state ? MOOD_TXT[m.state][0] : 'Co mówi sieć'}</h2>
    ${m?.state ? `<p style="margin:0 0 6px">${MOOD_TXT[m.state][1]}</p>` : ''}
    <p style="margin:0 0 6px">${TILT_TXT[v.tilt]}</p>
    ${helps.length ? `<p class="sm" style="margin:0"><b style="color:var(--ok)">Pomaga:</b> ${helps.map(pull).join(', ')}</p>` : ''}
    ${hurts.length ? `<p class="sm" style="margin:2px 0 0"><b style="color:var(--er)">Ciąży:</b> ${hurts.map(pull).join(', ')}</p>` : ''}
    ${m?.state ? '<p class="sm" style="margin:6px 0 0">Tło patrzy na 13 tygodni, powiązania głównie na ostatnie 4, więc mogą mówić co innego.</p>' : ''}
    <p class="sm" style="margin:6px 0 0">To domniemanie z danych, a nie prognoza. Większość tych sił rusza się razem z BTC, więc tłumaczy dziś, a nie jutro.</p></div>
  ${moodHtml(v, m, name)}
  <div class="card"><div class="row"><h2>Sieć powiązań</h2>${focus ? `<button class="chip" data-ln-clear>${esc(name(focus))} ×</button>` : `<span class="chip">działające: ${live.length}</span>`}</div>
    ${netSvg(v, name)}
    <p class="sm" style="margin:4px 0"><span style="color:var(--ok)">zielona</span>: <span>ruszają w tę samą stronę</span>, <span style="color:var(--er)">czerwona</span>: <span>odwrotnie</span>. <span>Grubsza linia to mocniejszy związek dziś. Dotknij kółka, żeby zobaczyć tylko jego powiązania.</span></p>
    <p class="sm" style="margin:4px 0 0"><b>Dziś najważniejsze w sieci:</b> ${rank.map((x, i) => `${i + 1}. <span>${esc(name(x.id))}</span>`).join(', ')}</p></div>
  <div class="card"><div class="row"><h2>Powiązania</h2><span class="chip">od najważniejszych</span></div>
    ${cut.map((l) => linkRow(l, v, name)).join('') || '<p class="sm">Żadne powiązanie nie przechodzi dziś testu.</p>'}
    ${shown.length > 6 ? `<button class="m" data-ln-all style="width:100%;margin-top:6px">${all ? 'Pokaż mniej' : `Pokaż wszystkie (${shown.length})`}</button>` : ''}
    ${dead.length ? `<details class="rw" data-ln-dead${open.has('dead') ? ' open' : ''}><summary><span class="sm">Uśpione: kiedyś działały, dziś nie (${dead.length})</span></summary>${dead.map((l) => linkRow(l, v, name)).join('')}</details>` : ''}
    <details class="rw"><summary><span class="sm">Jak to liczymy i czego nie wiemy</span></summary>
      <p class="sm">Sprawdzamy każdą parę z ${v.nodes.filter((n) => n.pts.length).length} serii (razem ${v.net.tested} par) i przesunięcia do 26 tygodni. Porównujemy zmiany, nie poziomy, bo dwie rosnące linie zawsze wyglądają na powiązane.</p>
      <p class="sm">Przy tylu próbach coś zawsze pasuje przypadkiem. Dlatego związek musi przejść surowszy próg i mieć ten sam kierunek w obu połowach historii. „Mocne” to najwyżej 5% spodziewanych fałszywych alarmów, „możliwe” 20%, „nowe” widać dopiero w ostatnich 3 latach.</p>
      <p class="sm">Związek nie jest przyczyną. Pokazane przyczyny to hipotezy. Pary liczone z tych samych składników pomijamy. Dane miesięczne liczymy od dnia publikacji, ale w dzisiejszej, poprawionej wersji.</p>
      <p class="sm">Każdy model jest błędny, a przydatny bywa przez chwilę. Sieć liczy się od nowa po każdych nowych danych, więc powiązania same awansują, słabną i wracają.</p>
      <button class="m" ${navAttr({ page: 'analiza', feat: 'liquidity' })}>Płynność</button></details></div>`;
  const redraw = (): void => drawLinks(el);
  el.querySelectorAll<SVGGElement>('[data-ln-node]').forEach((b) => (b.onclick = () => { focus = focus === b.dataset.lnNode ? null : b.dataset.lnNode!; all = false; redraw(); }));
  el.querySelectorAll<HTMLElement>('[data-ln-link]').forEach((b) => (b.onclick = () => { const k = b.dataset.lnLink!; if (!open.delete(k)) open.add(k); redraw(); }));
  el.querySelector<HTMLElement>('[data-ln-clear]')?.addEventListener('click', () => { focus = null; redraw(); });
  el.querySelector<HTMLElement>('[data-ln-all]')?.addEventListener('click', () => { all = !all; redraw(); });
  el.querySelector<HTMLDetailsElement>('[data-ln-dead]')?.addEventListener('toggle', (e) => { if ((e.target as HTMLDetailsElement).open) open.add('dead'); else open.delete('dead'); });
}

/** Rysuje od razu z tego, co jest, a po dociągnięciu brakujących serii jeszcze raz. */
export function mountLinks(el: HTMLElement): void {
  el.innerHTML = '<div class="card"><p class="sm">Liczę powiązania…</p></div>';
  const go = (): void => { window.setTimeout(() => { if (el.isConnected) drawLinks(el); }, 30); };
  go();
  void loadLinkData().then(go);
}
