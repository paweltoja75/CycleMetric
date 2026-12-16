/**
 * Okienka (arkusze) od dołu: gdy otwarte, strona pod spodem się nie przewija,
 * a arkusz można zamknąć, przeciągając go w dół (za uchwyt, nagłówek albo treść przewiniętą na samą górę).
 */
const CLOSE_PX = 90;

function lockScroll(): void {
  const scrim = document.getElementById('scrim');
  if (!scrim) return;
  const sync = () => document.documentElement.classList.toggle('cm-lock', scrim.classList.contains('on'));
  new MutationObserver(sync).observe(scrim, { attributes: true, attributeFilter: ['class'] });
  sync();
  // przeciągnięcie po tle nie przewija strony
  scrim.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
}

function dragToClose(sheet: HTMLElement, close: () => void): void {
  let y0 = 0;
  let t0 = 0;
  let dy = 0;
  let active = false;
  let fromContent = false;
  sheet.addEventListener('touchstart', (e) => {
    if (!sheet.classList.contains('on') || e.touches.length !== 1) return;
    const target = e.target as HTMLElement;
    const onHeader = !!target.closest('.handle') || target.getBoundingClientRect().top - sheet.getBoundingClientRect().top < 64;
    fromContent = !onHeader;
    if (sheet.scrollTop > 0) return;
    if (target.closest('input,textarea,select,canvas,.as-host,[data-nodrag]')) return;
    y0 = e.touches[0].clientY;
    t0 = performance.now();
    dy = 0;
    active = true;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (!active) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0) {
      if (fromContent) { active = false; sheet.style.transform = ''; sheet.style.transition = ''; return; }
      dy = 0;
    }
    if (e.cancelable) e.preventDefault();
    sheet.style.transition = 'none';
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = () => {
    if (!active) return;
    active = false;
    const v = dy / Math.max(1, performance.now() - t0);
    sheet.style.transition = 'transform .22s ease-out';
    if (dy > CLOSE_PX || (dy > 30 && v > 0.6)) {
      sheet.style.transform = 'translateY(105%)';
      window.setTimeout(() => { close(); sheet.style.transform = ''; sheet.style.transition = ''; }, 220);
    } else {
      sheet.style.transform = '';
      window.setTimeout(() => (sheet.style.transition = ''), 230);
    }
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

export function initSheets(): void {
  lockScroll();
  const close = () => document.getElementById('scrim')?.click();
  document.querySelectorAll<HTMLElement>('.sheet').forEach((s) => dragToClose(s, close));
}
