// Sprawdza wspólne pokazywanie z JARVISEM w przeglądarce (telefon 412 px): czy każde miejsce z mapy da się otworzyć,
// czy ramki trafiają w elementy po przewinięciu i przybliżeniu i czy nic nie prowadzi do Kuli.
// Na końcu wypisuje, których pozycji i serii dla JARVISA dziś brakuje (sama informacja, bo źródła bywają niedostępne).
// Użycie: npx vite --port 4174 & node scripts/smoke/jarvis.cjs http://localhost:4174/   (JV_REAL=1 = prawdziwe ceny zamiast udawanych)
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:4174/';
const map = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../public/jarvis-map.json'), 'utf8'));
const errs = [];
const bad = (m) => { errs.push(m); console.log('✗', m); };

(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const ctx = await b.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => bad(`błąd strony: ${String(e).slice(0, 160)}`));
  p.on('console', (m) => { if (m.text().startsWith('JV-SKALA')) console.log('  strona szersza niż ekran:', m.text().slice(9, 400)); });
  await p.addInitScript(() => { localStorage.setItem('cm_onb_skip', '1'); localStorage.setItem('cm_seen_version', '"999.0.0"'); localStorage.setItem('cm_density', '"dense"'); });
  // Świece Binance są udawane (stałe wzory), żeby wynik nie zależał od sieci. Reszta danych przychodzi z sieci albo wcale.
  const DAY = 864e5, price = (t) => 8000 * Math.exp((t - Date.UTC(2017, 7, 17)) / (1400 * DAY) + 0.7 * Math.sin(t / (230 * DAY)));
  if (!process.env.JV_REAL) await p.route(/binance\.(com|vision)\/api\/v3\//, (r) => {
    const u = new URL(r.request().url()), json = (body) => r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
    if (u.pathname.endsWith('ticker/24hr')) return json(JSON.parse(u.searchParams.get('symbols') || '[]').map((symbol) => ({ symbol, lastPrice: String(price(Date.now())), priceChangePercent: '1.2' })));
    if (!u.pathname.endsWith('klines')) return r.abort();
    const step = { '1w': 7 * DAY, '1d': DAY, '4h': DAY / 6, '1h': DAY / 24 }[u.searchParams.get('interval')] || DAY, lim = +(u.searchParams.get('limit') || 500);
    const first = Date.UTC(2017, 7, 14) , end = Math.floor((Date.now() - first) / step) * step + first;
    let t = u.searchParams.get('startTime') ? Math.ceil((+u.searchParams.get('startTime') - first) / step) * step + first : Math.max(first, end - (lim - 1) * step);
    const out = [];
    for (; t <= end && out.length < lim; t += step) { const c = price(t); out.push([t, String(c * 0.99), String(c * 1.02), String(c * 0.97), String(c), '12000', t + step - 1, '0', 0, '0', '0', '0']); }
    return json(out);
  });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#jv-start', { timeout: 60000 });
  await p.waitForTimeout(20000);
  await p.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); window.__jv = await import('/src/core/jarvisView.ts'); window.__ch = await import('/src/ui/chart/jarvisCharts.ts'); });
  const before = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^cm_(sw|density|theme|priv|risk|cy_|ws|as_type|as_log|hold|ledger|goal)/.test(k)).sort()));

  // Karty, które pokazują się tylko przy danych albo po wybraniu innego trybu na karcie.
  const later = [];
  for (const s of map.screens) for (const e of [{ id: s.id, screen: true }, ...s.elements]) {
    const ok = await p.evaluate(async (id) => {
      if (!window.__jv.openPlace({ id })) return 'odmowa';
      await new Promise((r) => setTimeout(r, 350));
      const el = document.getElementById(id);
      if (!el) return 'brak';
      // Dane, które właśnie doszły wyżej, mogą przesunąć stronę: aplikacja ma 2 s, żeby wrócić na miejsce.
      let v = window.__jv.collectView();
      for (let i = 0; i < 9 && v.screen !== id && el.getBoundingClientRect().height >= 8 && !v.elements.some((x) => x.id === id); i++) { await new Promise((r) => setTimeout(r, 200)); v = window.__jv.collectView(); }
      if (v.screen === id) return 'ok';
      const hit = v.elements.find((x) => x.id === id), z = visualViewport.scale, k = devicePixelRatio * z;
      if (innerWidth > screen.width + 1) {
        const wide = [...document.querySelectorAll('#view *')].filter((x) => x.getBoundingClientRect().right > screen.width + 1 && ![...x.children].length).slice(0, 3).map((x) => `${x.tagName}.${x.className} ${x.textContent.slice(0, 40)}`);
        console.log(`JV-SKALA ${id} ${z} ${innerWidth} ${document.documentElement.scrollWidth} ${wide.join(' ; ')}`);
      }
      if (!hit) { const q = el.getBoundingClientRect(); return q.height < 8 ? 'pusty' : `niewidoczny ${JSON.stringify(q)} w ${el.parentElement?.outerHTML.slice(0, 120)}`; }
      const r = el.getBoundingClientRect(), [l, t, rr, bb] = hit.box.map((x, i) => x / k + (i % 2 ? visualViewport.offsetTop : visualViewport.offsetLeft));
      const inside = l >= r.left - 1 && t >= r.top - 1 && rr <= r.right + 1 && bb <= r.bottom + 1 && t >= 0 && bb <= innerHeight + 1;
      return inside ? 'ok' : `ramka poza elementem ${JSON.stringify({ box: [l, t, rr, bb], r, z, off: [visualViewport.offsetLeft, visualViewport.offsetTop], win: [innerWidth, innerHeight] })}`;
    }, e.id);
    if (ok === 'ok') continue;
    if (ok === 'brak' || ok === 'pusty') later.push(e.id); else bad(`${e.id}: ${ok}`);
    const scr = await p.evaluate(() => document.querySelector('#view > [id^="jv-"]')?.id);
    if (scr !== s.id) bad(`${e.id}: ekran ${scr} zamiast ${s.id}`);
  }
  console.log('Miejsc na mapie:', map.screens.reduce((n, s) => n + 1 + s.elements.length, 0), '· dziś bez treści:', later.join(', ') || 'brak');

  // Zakres dat, dotyk, przewinięcie i przybliżenie na wykresie ryzyka i w Chart Lab.
  for (const id of ['jv-riskchart', 'jv-chartlab', 'jv-start-asset']) {
    const r = await p.evaluate(async (id) => {
      window.__jv.openPlace({ id, from: '2024-01-01', to: '2024-12-31' });
      await new Promise((r) => setTimeout(r, 1500));
      const v = window.__jv.collectView();
      return { c: v.charts.find((c) => c.id === id), box: v.elements.find((e) => e.id === id)?.box };
    }, id);
    if (!r.c) { bad(`${id}: brak wykresu w widoku`); continue; }
    const near = (a, want, d) => Math.abs(Date.parse(a) - Date.parse(want)) < d * 864e5;
    if (!near(r.c.from, '2024-01-01', 12) || !near(r.c.to, '2025-01-01', 40)) bad(`${id}: zakres ${r.c.from}–${r.c.to}`);
    if (!(r.c.max > r.c.min) || r.c.plot[0] < r.box[0] || r.c.plot[2] > r.box[2] || r.c.plot[3] > r.box[3]) bad(`${id}: pole wykresu poza ramką ${JSON.stringify(r)}`);
    await p.evaluate(() => window.scrollBy(0, 60));
    await p.waitForTimeout(150);
    const m = await p.evaluate((id) => { const c = window.__jv.collectView().charts.find((x) => x.id === id), l = window.__ch.liveChart(id).view(); return { c, l, k: devicePixelRatio }; }, id);
    const clipOk = Math.abs(m.c.plot[0] / m.k - m.l.plot[0]) < 1 && Math.abs(m.c.plot[1] / m.k - Math.max(m.l.plot[1], 0)) < 80;
    if (!clipOk) bad(`${id}: po przewinięciu pole się nie zgadza`);
    console.log(id, r.c.from, r.c.to, r.c.min, r.c.max, r.c.scale, 'plot', r.c.plot.join(','));
  }
  // Mapa nie zna Kuli, a wpisy spoza niej są pomijane.
  const no = await p.evaluate(() => ['jv-kula', 'jv-snow', 'kula', '{"page":"kula"}', 'jv-ledger'].filter((id) => window.__jv.openPlace({ id })));
  if (no.length || (await p.evaluate(() => !!document.getElementById('kula')))) bad(`otwarto zamknięte miejsce: ${no}`);
  const after = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^cm_(sw|density|theme|priv|risk|cy_|ws|as_type|as_log|hold|ledger|goal)/.test(k)).sort()));
  if (before !== after) bad(`ustawienia się zmieniły: ${before} → ${after}`);
  // Pod otwartym arkuszem ustawień karty nie są „na ekranie”.
  await p.click('#gear');
  await p.waitForTimeout(600);
  const under = await p.evaluate(() => window.__jv.collectView().charts.length);
  if (under) bad('wykres pod arkuszem liczony jako widoczny');
  const miss = await p.evaluate(async () => {
    const J = await import('/src/core/jarvisExport.ts'), s = J.buildSnapshot(), have = new Set(s.items.map((x) => x.id));
    const series = J.SERIES_IDS.map((id) => [id, J.buildSeries(id)]);
    return { items: s.items.length, kb: Math.round(JSON.stringify(s).length / 102.4) / 10, noItems: J.ITEM_IDS.filter((x) => !have.has(x)), series: series.filter((x) => x[1]).length, noSeries: series.filter((x) => !x[1]).map((x) => x[0]) };
  });
  console.log(`Migawka: ${miss.items} pozycji, ${miss.kb} KB; bez danych: ${miss.noItems.join(', ') || 'nic'}`);
  console.log(`Serie: ${miss.series}; bez danych: ${miss.noSeries.join(', ') || 'nic'}`);
  await b.close();
  console.log(errs.length ? `BŁĘDY: ${errs.length}` : 'Wspólne pokazywanie: OK');
  process.exit(errs.length ? 1 : 0);
})();
