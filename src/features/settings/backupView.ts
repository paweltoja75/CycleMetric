import { Capacitor } from '@capacitor/core';
import { applyBackup, makeBackup, validateBackup, type BackupFile } from '../../core/backup';
import { esc } from '../ui';
import { buildAiExport } from '../../core/aiExport';
import { getData } from '../../core/store';
import { activeRisk, riskModel } from '../../core/riskSelect';
import { APP_LABEL } from './changelogView';
import { readProfile } from './onboardingView';
import { loadGoals } from '../portfolio/lifeGoalsView';
import { portfolioUsd } from '../portfolio/holdStore';
import { isOpen, openVault, vaultSheet } from '../portfolio/kulaGate';
import { pickFile } from '../../core/pickFile';
import { goalProgress } from '../../math/lifeGoals';

const ls = <T>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

function aiExport() {
  const D = getData();
  const r = D.daily.length ? activeRisk(D.daily as never, D.weekly as never, D.price) : null;
  const marks = ((window as unknown as { __CM_CHART__?: { markers(): Array<{ t: number; label: string; custom?: boolean }> } }).__CM_CHART__?.markers() ?? []).filter((m) => m.custom);
  return buildAiExport({
    now: new Date(),
    version: APP_LABEL,
    price: D.price,
    riskModel: r?.model ?? riskModel(),
    risk: r?.series ?? [],
    closes: D.closes as never,
    fng: D.ext?.fng,
    onchain: D.onchain?.series,
    hold: ls('cm_hold', []),
    ledger: ls('cm_ledger_v1', []),
    goal: ls('cm_goal', undefined),
    dca: { baseUsd: ls('cm_base', 100), sellBaseUsd: ls('cm_sb', 100), sellPct: ls('cm_sp', 0) },
    notes: ls('cm_notes', []),
    markers: marks,
    profile: (() => { const p = readProfile(); return p ? { label: p.label, monthly: p.monthly, freq: p.freq } : null; })(),
    lifeGoals: loadGoals().map((g) => { const p = goalProgress(g, portfolioUsd().v); return { name: g.name, target: g.target, due: g.due, share: g.share, current: Math.round(p.current), pct: +p.pct.toFixed(1) }; }),
  });
}

async function saveText(text: string, name: string, mime: string, title: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const r = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title, files: [r.uri], dialogTitle: 'Zapisz albo wyślij' });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
  }
}

const toast = (t: string) => (window as unknown as { __CM_TOAST__?: (t: string) => void }).__CM_TOAST__?.(t);

async function exportFile(): Promise<void> {
  await saveText(JSON.stringify(makeBackup(), null, 1), `cyclemetric-kopia-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', 'Kopia CycleMetric');
}

let pending: BackupFile | null = null;

/** W Ustawieniach jest sam przycisk. Wyciąg i kopia zawierają Kulę Śnieżną, więc otwiera je ten sam zamek. */
export function mountBackup(el: HTMLElement): void {
  el.innerHTML = `<div class="eb">Wyciąg danych i kopia</div><button class="src" data-bk-open style="width:100%;background:none;border:0;color:inherit;padding:0;text-align:left;min-height:48px"><span>Wyciąg dla AI, pełna kopia i przywracanie<br><span class="sm">Zawierają Kulę Śnieżną, więc wymagają PIN-u albo odcisku palca.</span></span><span class="mut" style="margin-left:auto">›</span></button>`;
  el.querySelector<HTMLElement>('[data-bk-open]')!.onclick = () => void openBackup();
}

async function openBackup(msg = ''): Promise<void> {
  if (!(await openVault('backup'))) return;
  const b = vaultSheet('Wyciąg danych i kopia', '<div data-bk-root></div>');
  const root = b?.querySelector<HTMLElement>('[data-bk-root]');
  if (root) drawBackup(root, msg);
}

function drawBackup(el: HTMLElement, first: string): void {
  const draw = (msg = '') => {
    if (!isOpen('backup')) return;
    const n = Object.keys(makeBackup().data).length;
    el.innerHTML = `<div><div class="eb">Wyciąg danych</div>
    <p class="sm">Twoje aktywa, transakcje z ryzykiem i ceną w dniu zakupu, plan DCA, cel i notatki w jednym pliku tekstowym. Możesz go przeczytać sam albo wkleić do AI, żeby oceniło Twoje wejścia i podpowiedziało kolejne kroki. Plik zawiera też te same dane jako JSON.</p>
    <div class="grid" style="grid-template-columns:1fr 1fr"><button class="m" data-bk="ai" style="text-align:center;font-weight:600;font-size:13px">Pobierz wyciąg</button><button class="m" data-bk="aicopy" style="text-align:center;font-weight:600;font-size:13px">Kopiuj dla AI</button></div>
    <details style="margin-top:8px" ${pending || msg ? "open" : ""}><summary class="sm" style="min-height:40px;display:flex;align-items:center">Pełna kopia i przywracanie (np. nowy telefon) · ${n} ${plSets(n)}</summary>
    <p class="sm">Aktualizacje aplikacji zachowują dane same. Pełna kopia przydaje się tylko przy zmianie telefonu albo odinstalowaniu.</p>
    <div class="grid" style="grid-template-columns:repeat(3,1fr)"><button class="m" data-bk="exp" style="text-align:center;font-weight:600;font-size:13px">Zapisz kopię</button><button class="m" data-bk="imp" style="text-align:center;font-weight:600;font-size:13px">Przywróć</button><button class="m" data-bk="copy" style="text-align:center;font-weight:600;font-size:13px">Kopiuj kopię</button></div>
    ${pending ? `<div class="card" style="border-color:var(--wa);margin-top:10px"><b>Przywrócić kopię z ${esc(new Date(pending.exportedAt).toLocaleString('pl-PL'))}?</b><p class="sm">Zawiera ${Object.keys(pending.data).length} ${plSets(Object.keys(pending.data).length)}: notatki, portfel, cel, rysunki, markery, ustawienia. Obecne dane zapiszę najpierw jako kopię awaryjną.</p><div class="row"><button class="sbtn" data-bk="cancel">Anuluj</button><button class="sbtn" data-bk="apply" style="background:var(--wa);color:#000">Przywróć</button></div></div>` : ''}
    <p class="sm">Kopia obejmuje portfel, cel, notatki, rysunki, markery, prognozy, ustawienia i klucze wpisane przez Ciebie. Nie obejmuje danych rynkowych, bo pobierają się same.</p></details>
    ${msg ? `<p class="sm">${esc(msg)}</p>` : ''}</div>`;
    el.querySelector<HTMLElement>('[data-bk=ai]')!.onclick = () => saveText(aiExport().markdown, `cyclemetric-wyciag-${new Date().toISOString().slice(0, 10)}.md`, 'text/markdown', 'Wyciąg CycleMetric').then(() => toast('Wyciąg gotowy')).catch((e) => draw('Nie udało się zapisać: ' + String(e)));
    el.querySelector<HTMLElement>('[data-bk=aicopy]')!.onclick = () => navigator.clipboard.writeText(aiExport().markdown).then(() => toast('Skopiowano. Wklej do czatu z AI.')).catch(() => draw('Schowek niedostępny, użyj „Pobierz wyciąg”.'));
    el.querySelector<HTMLElement>('[data-bk=exp]')!.onclick = () => exportFile().then(() => toast('Kopia gotowa')).catch((e) => draw('Nie udało się zapisać: ' + String(e)));
    el.querySelector<HTMLElement>('[data-bk=copy]')!.onclick = () => navigator.clipboard.writeText(JSON.stringify(makeBackup())).then(() => toast('Skopiowano kopię do schowka')).catch(() => draw('Schowek niedostępny, użyj eksportu.'));
    // Wybór pliku wychodzi poza aplikację i zamyka zamek, więc potwierdzenie pokazuje się po ponownym wejściu.
    el.querySelector<HTMLElement>('[data-bk=imp]')!.onclick = async () => {
      const f = await pickFile('application/json,.json');
      if (!f) return;
      const v = validateBackup(await f.text());
      pending = v.ok ? v.file : null;
      if (v.ok) await openBackup();
      else toast(v.error);
    };
    const ap = el.querySelector<HTMLElement>('[data-bk=apply]');
    if (ap) ap.onclick = () => { const n2 = applyBackup(pending!); toast(`Przywrócono ${n2} ${plSets(n2)}. Uruchamiam ponownie…`); setTimeout(() => location.reload(), 800); };
    const cn = el.querySelector<HTMLElement>('[data-bk=cancel]');
    if (cn) cn.onclick = () => { pending = null; draw(); };
  };
  draw(first);
}

function plSets(n: number): string {
  if (n === 1) return 'zestaw';
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'zestawy' : 'zestawów';
}
