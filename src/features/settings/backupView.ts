import { Capacitor } from '@capacitor/core';
import { applyBackup, makeBackup, validateBackup, type BackupFile } from '../../core/backup';
import { esc } from '../ui';

const toast = (t: string) => (window as unknown as { __CM_TOAST__?: (t: string) => void }).__CM_TOAST__?.(t);

async function exportFile(): Promise<void> {
  const json = JSON.stringify(makeBackup(), null, 1);
  const name = `cyclemetric-kopia-${new Date().toISOString().slice(0, 10)}.json`;
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const r = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: 'Kopia CycleMetric', files: [r.uri], dialogTitle: 'Zapisz albo wyślij kopię' });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = name;
    a.click();
  }
}

export function mountBackup(el: HTMLElement): void {
  let pending: BackupFile | null = null;
  const draw = (msg = '') => {
    const n = Object.keys(makeBackup().data).length;
    el.innerHTML = `<div class="card"><div class="row"><h2>Kopia zapasowa</h2><span class="chip">${n} ${plSets(n)}</span></div>
    <div class="grid" style="grid-template-columns:repeat(3,1fr)"><button class="m" data-bk="exp" style="text-align:center;font-weight:600;font-size:13px">Eksport JSON</button><label class="m" style="text-align:center;font-weight:600;font-size:13px;cursor:pointer">Import JSON<input type="file" accept="application/json,.json" data-bk="imp" hidden></label><button class="m" data-bk="copy" style="text-align:center;font-weight:600;font-size:13px">Kopiuj JSON</button></div>
    ${pending ? `<div class="card" style="border-color:var(--wa);margin-top:10px"><b>Przywrócić kopię z ${esc(new Date(pending.exportedAt).toLocaleString('pl-PL'))}?</b><p class="sm">Zawiera ${Object.keys(pending.data).length} ${plSets(Object.keys(pending.data).length)}: notatki, portfel, cel, rysunki, markery, ustawienia. Obecne dane zapiszę najpierw jako kopię awaryjną.</p><div class="row"><button class="sbtn" data-bk="cancel">Anuluj</button><button class="sbtn" data-bk="apply" style="background:var(--wa);color:#000">Przywróć</button></div></div>` : ''}
    ${msg ? `<p class="sm">${esc(msg)}</p>` : ''}
    <p class="sm">Kopia obejmuje portfel, cel, notatki, rysunki, markery, prognozy, ustawienia i klucz FRED. Nie obejmuje danych rynkowych, bo pobierają się same.</p></div>`;
    el.querySelector<HTMLElement>('[data-bk=exp]')!.onclick = () => exportFile().then(() => toast('Kopia gotowa')).catch((e) => draw('Nie udało się zapisać: ' + String(e)));
    el.querySelector<HTMLElement>('[data-bk=copy]')!.onclick = () => navigator.clipboard.writeText(JSON.stringify(makeBackup())).then(() => toast('Skopiowano kopię do schowka')).catch(() => draw('Schowek niedostępny, użyj eksportu.'));
    const inp = el.querySelector<HTMLInputElement>('[data-bk=imp]')!;
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      const v = validateBackup(await f.text());
      if (!v.ok) { pending = null; draw(v.error); return; }
      pending = v.file;
      draw();
    };
    const ap = el.querySelector<HTMLElement>('[data-bk=apply]');
    if (ap) ap.onclick = () => { const n2 = applyBackup(pending!); toast(`Przywrócono ${n2} ${plSets(n2)}. Uruchamiam ponownie…`); setTimeout(() => location.reload(), 800); };
    const cn = el.querySelector<HTMLElement>('[data-bk=cancel]');
    if (cn) cn.onclick = () => { pending = null; draw(); };
  };
  draw();
}

function plSets(n: number): string {
  if (n === 1) return 'zestaw';
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'zestawy' : 'zestawów';
}
