import { APK_URL, cachedUpdate, checkUpdate, isNewer, skippedVersion, skipVersion, type UpdateInfo } from '../../core/updateCheck';
import { esc } from '../ui';
import { APP_VERSION } from './changelogView';

/** Pasek „Nowa wersja” na Starcie: pojawia się tylko, gdy w repozytorium jest nowsze APK. */
export function mountUpdateBanner(el: HTMLElement): void {
  const show = (u: UpdateInfo | null) => {
    if (!u || APP_VERSION === 'lokalna' || !isNewer(u.latest, APP_VERSION) || skippedVersion() === u.latest) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="card" style="border-color:var(--p)"><div class="row"><b>Nowa wersja ${esc(u.latest)}</b><span class="chip">masz ${esc(APP_VERSION)}</span></div>
    <p class="sm">Pobierz i zainstaluj na wierzch. Twoje dane zostaną. Po instalacji zobaczysz, co nowego.</p>
    <div class="row"><button class="sbtn" data-up="later">Później</button><a class="sbtn" href="${APK_URL}" style="text-align:center;text-decoration:none">Pobierz aktualizację</a></div></div>`;
    const l = el.querySelector<HTMLElement>('[data-up=later]');
    if (l) l.onclick = () => { skipVersion(u.latest); el.innerHTML = ''; };
  };
  show(cachedUpdate());
  void checkUpdate().then(show);
}

/** Wiersz w okienku Pomoc: stan wersji i ręczne sprawdzenie. */
export function updateRowHTML(): string {
  const u = cachedUpdate();
  const newer = u && APP_VERSION !== 'lokalna' && isNewer(u.latest, APP_VERSION);
  return `<div class="card" data-upd-row style="margin:8px 0"><div class="row"><span>${newer ? `<b>Dostępna wersja ${esc(u!.latest)}</b>` : 'Masz najnowszą znaną wersję'}<br><span class="sm">${u ? `sprawdzono ${new Date(u.at).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}` : 'jeszcze nie sprawdzano'}</span></span>${newer ? `<a class="chip ok" href="${APK_URL}" style="text-decoration:none">Pobierz</a>` : '<button class="chip" data-upd-check>Sprawdź</button>'}</div></div>`;
}

export function bindUpdateRow(root: ParentNode): void {
  const b = root.querySelector<HTMLElement>('[data-upd-check]');
  if (!b) return;
  b.onclick = () => {
    b.textContent = 'Sprawdzam…';
    void checkUpdate(true).then(() => {
      const row = root.querySelector<HTMLElement>('[data-upd-row]');
      if (row) { row.outerHTML = updateRowHTML(); bindUpdateRow(root); }
    });
  };
}
