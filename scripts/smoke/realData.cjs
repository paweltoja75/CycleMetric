/**
 * Przegląd aplikacji na prawdziwych danych (uruchamiany w GitHub Actions, gdzie sieć jest otwarta).
 * Otwiera każdy moduł z mapy układu, zbiera błędy JS i krótki tekst karty, robi zrzuty ekranu.
 * Użycie: node scripts/smoke/realData.cjs http://localhost:4173 out/
 */
const { chromium } = require('playwright');
const fs = require('fs');
const [, , url = 'http://localhost:4173/', out = 'smoke-out'] = process.argv;
(async () => {
  fs.mkdirSync(out, { recursive: true });
  // Na Androidzie zapytania idą natywnym HTTP (bez CORS), więc tu wyłączamy CORS, żeby FRED działał jak w telefonie.
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const p = await b.newPage({ viewport: { width: 400, height: 860 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push('JS: ' + e.message));
  await p.goto(url);
  await p.evaluate(() => localStorage.setItem('cm_onb_skip', '1'));
  await p.reload();
  await p.waitForTimeout(30000);
  const keys = await p.evaluate(() => {
    const L = window.__CM_LAYOUT__.LAYOUT;
    const ks = [];
    for (const t of L) for (const s of t.subs) for (const bl of s.blocks) {
      if (typeof bl === 'string') ks.push([t.page, bl]);
      else for (const it of bl.items) for (const k of [].concat(it[1])) ks.push([t.page, k]);
    }
    return ks;
  });
  const report = [];
  for (const [page, k] of keys) {
    await p.evaluate(([page, k]) => window.__CM_NAV__({ page, feat: k }), [page, k]);
    await p.waitForTimeout(2500);
    const txt = await p.evaluate((k) => {
      const el = document.querySelector(`[data-feat='${k}']`);
      return el ? el.innerText.replace(/\s+/g, ' ').slice(0, 1500) : '(karta powłoki)';
    }, k);
    const bad = /czekam|niedostępn|nie udało|brak danych|NaN|undefined|Infinity|1970/i.test(txt);
    report.push(`${bad ? '⚠' : '✓'} ${k}: ${txt}`);
    await p.screenshot({ path: `${out}/${k}.png` });
  }
  await p.evaluate(() => window.__CM_NAV__({ page: 'start' }));
  await p.waitForTimeout(2000);
  await p.screenshot({ path: `${out}/_start.png`, fullPage: true });
  const start = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 1500));
  // Start → Agregat rynku (drugie okienko Startu)
  await p.evaluate(() => window.__CM_NAV__({ page: 'start', sheet: 'agg' }));
  await p.waitForTimeout(8000);
  await p.screenshot({ path: `${out}/_start_agregat.png`, fullPage: true });
  const agg = await p.evaluate(() => (document.querySelector("[data-feat='aggregate']")?.innerText ?? '(brak)').replace(/\s+/g, ' ').slice(0, 1500));
  report.push(`${/czekam|nie udało|NaN|undefined|Infinity|1970|\(brak\)/i.test(agg) ? '⚠' : '✓'} aggregate: ${agg}`);
  await p.evaluate(() => document.querySelector('[data-ag-parts]')?.click());
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/_start_agregat_skladniki.png`, fullPage: true });
  await p.evaluate(() => window.__CM_NAV__({ page: 'start' }));
  await p.evaluate(() => document.querySelector('[data-stv=pulpit]')?.click());
  const all = [...report, '', 'START: ' + start, '', ...errs].join('\n');
  fs.writeFileSync(`${out}/raport.txt`, all);
  console.log(all);
  await b.close();
})();
