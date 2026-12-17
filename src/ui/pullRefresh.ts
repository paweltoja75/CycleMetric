/**
 * Odświeżanie przeciągnięciem w dół (jak w Chrome): na samej górze strony ciągniesz w dół,
 * pojawia się kółko, po puszczeniu za progiem aplikacja pobiera dane od nowa.
 */
const THRESHOLD = 72; // px po oporze, od którego puszczenie odświeża
const MAX = 120;

export function pullDistance(dy: number): number {
  if (dy <= 0) return 0;
  // Opór rośnie z odległością, jak w przeglądarce: z czasem kółko jedzie coraz wolniej.
  return MAX * (1 - Math.exp(-dy / 200));
}

const blocked = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  if (!el?.closest) return true;
  if (document.documentElement.classList.contains('cm-lock')) return true;
  if (document.querySelector('#drawer.on, #sheet.on, #sheet2.on, .onb')) return true;
  // Wykresy mają własne gesty (przesuwanie, zoom), pola tekstowe też zostawiamy.
  return !!el.closest('canvas, input, textarea, select, [data-noptr], .sheet, #drawer');
};

export function initPullRefresh(refresh: () => Promise<unknown>): void {
  const ind = document.createElement('div');
  ind.className = 'ptr';
  ind.setAttribute('aria-hidden', 'true');
  ind.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  document.body.appendChild(ind);

  let y0 = 0, x0 = 0, d = 0, active = false, busy = false, decided = false;
  const show = (dist: number) => {
    ind.style.transform = `translate(-50%, ${dist - 48}px) rotate(${dist * 3}deg)`;
    ind.style.opacity = String(Math.min(1, dist / THRESHOLD));
    ind.classList.toggle('ready', dist >= THRESHOLD);
  };
  const reset = () => {
    ind.classList.add('anim');
    ind.classList.remove('spin', 'ready');
    show(0);
    setTimeout(() => ind.classList.remove('anim'), 250);
  };

  document.addEventListener('touchstart', (e) => {
    if (busy || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)) { active = false; return; }
    active = true; decided = false; d = 0;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
    ind.classList.remove('anim');
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!active) return;
    const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (!decided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      decided = true;
      // Tylko ruch w dół i bardziej pionowy niż poziomy.
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0) { active = false; return; }
    }
    d = pullDistance(dy);
    if (e.cancelable) e.preventDefault();
    show(d);
  }, { passive: false });

  const end = () => {
    if (!active) return;
    active = false;
    if (d < THRESHOLD) { reset(); return; }
    busy = true;
    ind.classList.add('anim', 'spin');
    ind.style.transform = `translate(-50%, ${THRESHOLD - 40}px)`;
    ind.style.opacity = '1';
    const stop = new Promise((r) => setTimeout(r, 15000));
    const min = new Promise((r) => setTimeout(r, 600));
    void Promise.all([Promise.race([refresh().catch(() => undefined), stop]), min]).finally(() => { busy = false; reset(); });
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', () => { if (active) { active = false; reset(); } }, { passive: true });
}
