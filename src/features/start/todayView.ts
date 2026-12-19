import { getData } from '../../core/store';
import { reading, upcoming } from '../macro/events';
import { countdown, dateStr, esc, live } from '../ui';

export function mountNextEvent(el: HTMLElement): void {
  live(
    el,
    () => {
      const e = upcoming(1)[0];
      if (!e) { el.innerHTML = '<span class="sm">Brak zaplanowanych wydarzeń.</span>'; return; }
      const r = reading(e, getData().macro);
      el.innerHTML = `<div class="row"><span class="eb">Najbliższe wydarzenie makro</span><span class="chip wa">${countdown(e.t)}</span></div><b style="display:block;margin-top:6px">${esc(e.title)} · ${dateStr(e.t, true)}</b><span class="sm">Poprzedni ${esc(r.prev)}${r.extra ? ' · ' + esc(r.extra) : ''}</span>`;
    },
    30_000,
  );
}
