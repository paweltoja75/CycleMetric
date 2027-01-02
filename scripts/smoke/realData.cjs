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
  const fred = {};
  p.on('requestfinished', async (r) => { const m = r.url().match(/fredgraph\.csv\?id=(\w+)/); if (m) { const a = await r.response().catch(() => null); (fred[m[1]] ??= []).push(a ? a.status() : 0); } });
  p.on('requestfailed', (r) => { const m = r.url().match(/fredgraph\.csv\?id=(\w+)/); if (m) (fred[m[1]] ??= []).push(r.failure()?.errorText ?? 'błąd'); });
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
  // Widoki ukryte za przełącznikami i rozwijane (sugestie 22.12.2026): kliknij, rozwiń i odczytaj
  const extra = [['correlation', '[data-com=net]'], ['correlation', '[data-com=corr]'], ['riskchart', '[data-rct=r]'], ['costbasis', '[data-cbm=trend]'], ['onchain', '[data-ocm=below]'], ['etf', '[data-etfw=m]'], ['correlation', '[data-com=days]'], ['correlation', '[data-com=ath]'], ['riskdca'], ['hashribbons'], ['fng'], ['watch'], ['rates', '[data-rx=ai]'], ['stress'], ['calendar', '[data-calf="5"]'], ['horizon'], ['commodities'], ['gold'], ['business'], ['bottomorder'], ['onchain', '[data-ocm=term]'], ['curve'], ['liquidity'], ['where'], ['etf'], ['etf', '[data-etfw=basis]'], ['midterm', '[data-mt-xmas]'], ['midterm', '[data-mt-xmas]>>[data-xa=ALT]'], ['interest'], ['street'], ['leverage'], ['liquidity', '[data-liqo=rrp]'], ['liquidity', '[data-liqo=tb1]'], ['liquidity', '[data-liqo=dealers]'], ['cycles', '[data-cya=fed]>>[data-fck=each]'], ['cycles', '[data-cya=arr]'], ['etf', '[data-etfw=cot]'], ['etf', '[data-etfw=basis]'], ['hashribbons', '[data-hrm=diff]'], ['altseason', '[data-asm=adl]'], ['correlation', '[data-com=corr]>>[data-coasym=vix]'], ['correlation', '[data-com=corr]>>[data-coasym=bkx]'], ['commodities', '[data-cmr=btc-xle]'], ['midterm', '[data-mt-tax]'], ['heatmap'], ['costbasis'], ['bottomorder'], ['business'], ['where'], ['leverage'], ['street']];
  for (const [k, sel] of extra) {
    const known = await p.evaluate((k) => { window.__CM_NAV__({ page: 'analiza', feat: k === 'horizon' ? 'kalkulator' : k }); return true; }, k);
    await p.waitForTimeout(1500);
    const txt = await p.evaluate(([k, sel]) => {
      const el = document.querySelector(`[data-feat='${k}']`);
      if (!el) return '(brak karty)';
      if (sel) sel.split('>>').forEach((x) => el.querySelector(x)?.click());
      el.querySelectorAll('details').forEach((d) => { d.open = true; });
      return null;
    }, [k, sel]);
    await p.waitForTimeout(sel?.includes('com=') || sel?.includes('xa=') ? 12000 : 1200);
    const t2 = txt ?? await p.evaluate((k) => document.querySelector(`[data-feat='${k}']`)?.innerText.replace(/\s+/g, ' ').slice(0, 6000) ?? '', k);
    report.push(`${known && !/NaN|undefined|Infinity|\(brak karty\)/.test(t2) ? '✓' : '⚠'} szczegóły ${k} ${sel ?? ''}: ${t2}`);
  }
  // Historia spółek i indeksów: liczba punktów (kilkadziesiąt albo ok. 180 = Yahoo oddało świece miesięczne)
  report.push('NOTOWANIA: ' + await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('cm_eq_')).map(([k, v]) => { const x = JSON.parse(v).pts; return `${k.slice(6)} ${x.p ? x.p.length / 2 : x.length}`; }).join(', ')));
  report.push('STABLECOINY I BIG TECH: ' + await p.evaluate(() => `${(localStorage.cm_sty_v1 ?? 'brak').slice(0, 120)} | ${localStorage.cm_btcx_v1 ?? 'brak'}`));
  report.push('BAZA CME I STRATEGY: ' + await p.evaluate(() => `${(localStorage.cm_cmebasis_v1 ?? 'brak').slice(-200)} | ${localStorage.cm_mstrbal_v1 ?? 'brak'}`));
  report.push('NOWE ŹRÓDŁA 1.69: ' + await p.evaluate(() => ['cm_dcenters_v1', 'cm_cot_v1', 'cm_flow_v1', 'cm_book_v1', 'cm_dexfund_v1', 'cm_panic_v1', 'cm_apprank_v1', 'cm_diff_v1'].map((k) => `${k} ${localStorage[k] ? localStorage[k].length + ' zn. …' + localStorage[k].slice(-90) : 'brak'}`).join(' | ')));
  const saved = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cm_fred_')).map((k) => k.slice(8)));
  report.push('FRED, serie z błędem: ' + (Object.entries(fred).filter(([, v]) => v.some((x) => x !== 200)).map(([k, v]) => `${k} ${v.join('/')}`).join(', ') || 'brak') + '; bez zapisu w pamięci: ' + Object.keys(fred).filter((k) => !saved.includes(k)).join(', '));
  // Pamięć przeglądarki: limit to ok. 5,2 mln znaków, po przekroczeniu nowe dane się nie zapisują
  report.push('PAMIĘĆ: ' + await p.evaluate(() => { const a = Object.entries(localStorage).map(([k, v]) => [v.length, k]).sort((x, y) => y[0] - x[0]); return `${a.reduce((s, x) => s + x[0], 0)} znaków; najwięcej: ${a.slice(0, 15).map((x) => `${x[1]} ${x[0]}`).join(', ')}`; }));
  await p.evaluate(() => window.__CM_NAV__({ page: 'start' }));
  await p.waitForTimeout(2000);
  await p.screenshot({ path: `${out}/_start.png`, fullPage: true });
  const start = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 1500));
  // Start → Pulpit → linia Agregatu rynku
  await p.evaluate(() => window.__CM_NAV__({ page: 'start', sheet: 'agg' }));
  await p.waitForTimeout(8000);
  await p.screenshot({ path: `${out}/_start_agregat.png`, fullPage: true });
  const agg = await p.evaluate(() => (document.querySelector("[data-feat='aggregate']")?.innerText ?? '(brak)').replace(/\s+/g, ' ').slice(0, 1500));
  const pts = await p.evaluate(() => (document.querySelector('[data-ag-line]')?.getAttribute('points') ?? '').split(' ').filter(Boolean).length);
  report.push(`${/czekam|nie udało|NaN|undefined|Infinity|1970|\(brak\)/i.test(agg) || pts < 10 ? '⚠' : '✓'} aggregate (${pts} pkt linii): ${agg}`);
  // Start → „Jastrząb czy gołąb”: licznik polityki Fed na prawdziwych danych
  const pol = await p.evaluate(() => (document.querySelector("[data-feat='policy']")?.innerText ?? '(brak)').replace(/\s+/g, ' ').slice(0, 1500));
  report.push(`${/czekam na dane fred|brak danych|NaN|undefined|Infinity|1970|\(brak\)/i.test(pol) ? '⚠' : '✓'} policy: ${pol}`);
  const all = [...report, '', 'START: ' + start, '', ...errs].join('\n');
  fs.writeFileSync(`${out}/raport.txt`, all);
  console.log(all);
  await b.close();
})();
