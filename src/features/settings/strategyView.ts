/**
 * Karta „Strategia” (Więcej): opisz swój plan słowami, udostępnij go koledze jako kod albo plik
 * i wczytaj cudzą strategię. Strategia nie zawiera portfela, transakcji ani kwot.
 */
import { Capacitor } from '@capacitor/core';
import { applyStrategy, describeStrategy, encodeStrategy, makeStrategy, parseStrategy, readMeta, STRAT_META, STRAT_PREV, undoStrategy, type StrategyFile } from '../../core/strategy';
import { esc } from '../ui';
import { openOnboarding, readProfile } from './onboardingView';

const toast = (t: string) => (window as unknown as { __CM_TOAST__?: (t: string) => void }).__CM_TOAST__?.(t);

function shareText(f: StrategyFile): string {
  const lines = [`Strategia CycleMetric: ${f.meta.name || 'bez nazwy'}${f.meta.author ? ` (${f.meta.author})` : ''}`];
  if (f.meta.desc) lines.push('', f.meta.desc);
  const d = describeStrategy(f);
  if (d.length) lines.push('', ...d.map((x) => '• ' + x));
  lines.push('', 'Wczytaj w aplikacji: Więcej → Strategia → Wczytaj i wklej całą wiadomość.', encodeStrategy(f));
  return lines.join('\n');
}

async function share(f: StrategyFile): Promise<'shared' | 'copied'> {
  const text = shareText(f);
  if (Capacitor.isNativePlatform()) {
    const { Share } = await import('@capacitor/share');
    await Share.share({ title: 'Strategia CycleMetric', text, dialogTitle: 'Udostępnij strategię' });
    return 'shared';
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

export function mountStrategy(el: HTMLElement): void {
  let mode: 'view' | 'edit' | 'load' = 'view';
  let pending: StrategyFile | null = null;
  let msg = '';
  const draw = () => {
    const m = readMeta();
    const cur = makeStrategy(m);
    const desc = describeStrategy(cur);
    const canUndo = !!localStorage.getItem(STRAT_PREV);
    const prof = readProfile();
    el.innerHTML = `<div class="card"><div class="row"><h2>Strategia</h2><span class="chip">bez Twoich kwot</span></div>
    <p class="sm" style="margin-top:6px"><b>${esc(m.name || 'Moja strategia')}</b>${m.author ? ` · ${esc(m.author)}` : ''}</p>
    <button class="src" data-st="prof" style="width:100%;background:none;border:0;color:inherit;padding:0;text-align:left"><span>Profil inwestora<br><span class="sm">${prof ? `${esc(prof.label)} · ${new Date(prof.at).toLocaleDateString('pl-PL')}` : 'Nieustalony. Krótki quiz ustawi startową strategię.'}</span></span><span class="mut" style="margin-left:auto">${prof ? 'Zmień ›' : 'Ustal ›'}</span></button>
    ${m.desc ? `<p class="sm" style="white-space:pre-wrap">${esc(m.desc)}</p>` : '<p class="sm">Opisz swój plan słowami, np. kiedy kupujesz, kiedy sprzedajesz, na co patrzysz.</p>'}
    ${desc.length ? `<ul class="sm" style="margin:4px 0 8px 18px;padding:0">${desc.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
    ${mode === 'edit' ? `<label class="sm" for="st-n">Nazwa</label><input class="fld" id="st-n" maxlength="80" value="${esc(m.name)}" placeholder="np. DCA wg ryzyka Cowena">
      <label class="sm" for="st-a">Autor (opcjonalnie)</label><input class="fld" id="st-a" maxlength="60" value="${esc(m.author)}">
      <label class="sm" for="st-d">Plan słowami</label><textarea class="fld" id="st-d" rows="6" maxlength="4000" placeholder="np. Kupuję co tydzień. Poniżej ryzyka 0,3 podwajam kwotę. Powyżej 0,7 sprzedaję 10% BTC na każde 0,1 ryzyka.">${esc(m.desc)}</textarea>
      <div class="row"><button class="sbtn" data-st="cancel">Anuluj</button><button class="sbtn" data-st="save">Zapisz</button></div>` : ''}
    ${mode === 'load' ? `<label class="sm" for="st-in">Wklej wiadomość albo kod CMSTRAT1:</label><textarea class="fld" id="st-in" rows="4"></textarea>
      <div class="row"><label class="sbtn" style="cursor:pointer;text-align:center">Z pliku<input type="file" accept=".json,.txt,application/json,text/plain" data-st="file" hidden></label><button class="sbtn" data-st="check">Sprawdź</button></div>` : ''}
    ${pending ? `<div class="card" style="border-color:var(--wa);margin-top:10px"><b>Wczytać „${esc(pending.meta.name || 'strategia')}”${pending.meta.author ? ` od ${esc(pending.meta.author)}` : ''}?</b>
      ${pending.meta.desc ? `<p class="sm" style="white-space:pre-wrap">${esc(pending.meta.desc)}</p>` : ''}
      <ul class="sm" style="margin:4px 0 8px 18px;padding:0">${describeStrategy(pending).map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
      <p class="sm">Zmienią się tylko ustawienia analizy. Twój portfel, transakcje, cel i notatki zostają. Obecne ustawienia zapiszę, żeby można było cofnąć.</p>
      <div class="row"><button class="sbtn" data-st="drop">Anuluj</button><button class="sbtn" data-st="apply" style="background:var(--wa);color:#000">Wczytaj</button></div></div>` : ''}
    ${mode === 'view' && !pending ? `<div class="grid" style="grid-template-columns:repeat(3,1fr)"><button class="m" data-st="edit" style="text-align:center;font-weight:600;font-size:13px">Opisz</button><button class="m" data-st="share" style="text-align:center;font-weight:600;font-size:13px">Udostępnij</button><button class="m" data-st="load" style="text-align:center;font-weight:600;font-size:13px">Wczytaj</button></div>` : ''}
    ${canUndo && mode === 'view' && !pending ? '<button class="sbtn" data-st="undo" style="margin-top:8px">Cofnij ostatnio wczytaną strategię</button>' : ''}
    ${msg ? `<p class="sm">${esc(msg)}</p>` : ''}
    <p class="sm">Udostępniasz zasady (model ryzyka, wygładzanie, sprzedaż DCA w %, wskaźniki, pary, scenariusze, progi powiadomień) i opis. Nigdy portfel, transakcje, kwoty, cel ani klucze.</p></div>`;
    const on = (k: string, f: () => void) => { const b = el.querySelector<HTMLElement>(`[data-st=${k}]`); if (b) b.onclick = f; };
    on('prof', () => openOnboarding(false));
    on('edit', () => { mode = 'edit'; msg = ''; draw(); });
    on('load', () => { mode = 'load'; msg = ''; draw(); });
    on('cancel', () => { mode = 'view'; draw(); });
    on('save', () => {
      const v = (id: string) => (el.querySelector<HTMLInputElement>('#' + id)?.value ?? '');
      localStorage.setItem(STRAT_META, JSON.stringify({ name: v('st-n').trim(), author: v('st-a').trim(), desc: v('st-d').trim() }));
      mode = 'view';
      draw();
      toast('Zapisano opis strategii');
    });
    on('share', () => { share(makeStrategy(readMeta())).then((r) => toast(r === 'copied' ? 'Skopiowano strategię do schowka' : 'Strategia gotowa')).catch((e) => { msg = 'Nie udało się udostępnić: ' + String(e); draw(); }); });
    const check = (text: string) => {
      const p = parseStrategy(text);
      if (!p.ok) { msg = p.error; draw(); return; }
      pending = p.file;
      mode = 'view';
      msg = p.skipped.length ? `Pominięto ${p.skipped.length} nieobsługiwanych wpisów.` : '';
      draw();
    };
    on('check', () => check(el.querySelector<HTMLTextAreaElement>('#st-in')?.value ?? ''));
    const fi = el.querySelector<HTMLInputElement>('[data-st=file]');
    if (fi) fi.onchange = async () => { const f = fi.files?.[0]; if (f) check(await f.text()); };
    on('drop', () => { pending = null; msg = ''; draw(); });
    on('apply', () => { const n = applyStrategy(pending!); toast(`Wczytano strategię (${n} ustawień). Uruchamiam ponownie…`); setTimeout(() => location.reload(), 800); });
    on('undo', () => { if (undoStrategy()) { toast('Przywrócono poprzednie ustawienia. Uruchamiam ponownie…'); setTimeout(() => location.reload(), 800); } });
  };
  draw();
}
