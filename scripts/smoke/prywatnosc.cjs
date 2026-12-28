/**
 * Sprawdza prywatność w prawdziwej przeglądarce: wpisuje charakterystyczne fałszywe kwoty do wszystkich prywatnych
 * kluczy i szuka ich w HTML (tekst, atrybuty i wartości pól) na każdym ekranie. Kończy się błędem, gdy coś wycieknie.
 * Użycie: node scripts/smoke/prywatnosc.cjs http://localhost:4173 [katalog na zrzuty]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const [, , url = 'http://localhost:4173/', out = ''] = process.argv;
const DAY = 86400000;
const d = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

const PRIVATE = {
  cm_hold: [{ t: 'BTC', a: 7.1357913, c: 31337.77 }, { t: 'ETH', a: 88.8246, c: 1717.19 }],
  cm_ledger_v1: [
    { id: 'f1', d: d(400), a: 'BTC', side: 'buy', q: 5.1357913, p: 28282.82, note: 'SEKRETNANOTATKA' },
    { id: 'f2', d: d(20), a: 'BTC', side: 'buy', q: 2, p: 39191.91 },
    { id: 'f3', d: d(35), a: 'BTC', side: 'buy', q: 0.4142135, p: 41414.14 },
    { id: 'f4', d: d(90), a: 'ETH', side: 'buy', q: 88.8246, p: 1717.19 },
  ],
  cm_goal: { target: 7654321, monthly: 4343, ret: 23.7, infl: 6.6 },
  cm_lgoals_v1: [{ id: 'g1', name: 'SEKRETNYCEL', icon: '🚗', target: 565656, due: '2031-07-13', share: 37, created: d(100) }],
  cm_base: 7331, cm_sb: 9119, cm_sp: 0,
  cm_profile_v1: { answers: {}, monthly: 8642, freq: 'week', kind: 'balanced', label: 'Zrównoważony', at: new Date().toISOString() },
  cm_strat_meta: { name: 'Profil', author: '', desc: 'Inwestuję około 8642 USD miesięcznie, co tydzień.\nKupuj według ryzyka.' },
};
/** Czego szukamy po usunięciu spacji (liczby z polskim i angielskim zapisem). */
const MARKS = ['71357913', '7,1357913', '7.1357913', '888246', '88,8246', '88.8246', '3133777', '31338', '31337', '171719', '51357913', '5,1357', '5.1357', '2828282', '28283', '3919191', '39192', '04142135', '0,414214', '4141414', '41414', '7654321', '4343', '565656', '7331', '14662', '21993', '29324', '36655', '9119', '18238', '27357', '36476', '45595', '8642', 'SEKRETNANOTATKA', 'SEKRETNYCEL'];

function market() {
  const daily = [], weekly = [];
  const now = Math.floor(Date.now() / DAY) * DAY;
  for (let i = 1600; i >= 0; i--) {
    const t = now - i * DAY, p = 60000 + 25000 * Math.sin(i / 210) + 900 * Math.sin(i / 7);
    daily.push([t, p * 0.99, p * 1.02, p * 0.97, p, 1000 + (i % 13) * 50]);
  }
  for (let i = 0; i + 6 < daily.length; i += 7) { const w = daily.slice(i, i + 7); weekly.push([w[0][0], w[0][1], Math.max(...w.map((x) => x[2])), Math.min(...w.map((x) => x[3])), w[6][4], w.reduce((s, x) => s + x[5], 0)]); }
  return { daily, weekly, prices: { BTC: daily.at(-1)[4], ETH: 3000 }, change24hPct: 1.2, fetchedAt: Date.now() };
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 400, height: 860 } });
  const fails = [], errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route((u) => !u.href.startsWith(url), (r) => r.abort());
  await p.goto(url);
  await p.evaluate(([priv, mk]) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(priv)) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('cm_market_cache_v1', JSON.stringify(mk));
    localStorage.setItem('cm_onb_skip', '1');
    localStorage.setItem('cm_density', '"dense"');
  }, [PRIVATE, market()]);
  await p.reload();
  await p.waitForSelector('#nav button', { timeout: 20000 });
  await p.waitForTimeout(3500);
  const leaks = () => p.evaluate((marks) => {
    let h = document.documentElement.outerHTML;
    document.querySelectorAll('input,textarea').forEach((i) => { h += ' ' + i.value + ' '; });
    h = h.replace(/<path [^>]*>|<poly[^>]*>|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/(\d)[\s\u00a0\u202f]+(?=\d{3})/g, '$1');
    return marks.filter((m) => new RegExp('(^|[^0-9])' + m.replace('.', '\\.')).test(h));
  }, MARKS);
  const check = async (where, expect = false) => {
    const l = await leaks();
    if (expect ? !l.length : l.length) fails.push(`${where}: ${expect ? 'nie widać kwot, a powinno' : 'wyciekło ' + l.join(', ')}`);
    else console.log(`✓ ${where}${expect ? ` (widać ${l.length} oznaczeń)` : ''}`);
  };
  const shot = async (n) => { if (out) { fs.mkdirSync(out, { recursive: true }); await p.screenshot({ path: `${out}/${n}.png`, fullPage: true }); } };
  const nav = async (t) => { await p.evaluate((x) => window.__CM_NAV__(x), t); await p.waitForTimeout(350); };
  const page = () => p.evaluate(() => window.__CM_CUR__().page);

  await check('Start'); await shot('start');
  const keys = await p.evaluate(() => window.__CM_LAYOUT__.LAYOUT.filter((t) => t.page !== 'kula').flatMap((t) => t.subs.flatMap((s) => s.blocks.flatMap((x) => (typeof x === 'string' ? [x] : x.items.flatMap((i) => [].concat(i[1])))).map((k) => [t.page, k]))));
  for (const [pg, k] of keys) { await nav({ page: pg, feat: k }); const l = await leaks(); if (l.length) fails.push(`${pg}/${k}: wyciekło ${l.join(', ')}`); }
  console.log(`✓ przejrzane karty: ${keys.length}`);
  await shot('wiecej');

  // Cicha nawigacja (wyszukiwarka) nie otwiera Kuli, zwykła przechodzi przez zamek.
  await nav({ page: 'start' });
  await p.evaluate(() => window.__CM_NAV__({ page: 'kula' }, true));
  if (await page() !== 'start') fails.push('cicha nawigacja otworzyła Kulę');
  await p.evaluate(() => window.__CM_KULA_SHOW__({ page: 'kula' }));
  if (await page() !== 'start') fails.push('Kula otworzyła się bez zamka');

  await nav({ page: 'kula' });
  if (await page() !== 'kula') fails.push('przycisk nie otworzył Kuli');
  await check('Kula bez trybu prywatnego', true); await shot('kula');
  if (await p.evaluate(() => document.getElementById('kula')?.getAttribute('aria-hidden')) !== 'true') fails.push('Kula nie ma aria-hidden');
  for (const s of ['hold', 'dca']) { await nav({ page: 'kula', sheet: s }); await check('arkusz ' + s, true); await shot('arkusz-' + s); }
  await p.evaluate(() => window.__CM_BACK__()); await p.waitForTimeout(200);
  if (await p.evaluate(() => document.getElementById('s2b').innerHTML) !== '') fails.push('arkusz został w HTML po zamknięciu');
  await p.evaluate(() => window.__CM_BACK__()); await p.waitForTimeout(200);
  await check('Start po wyjściu z Kuli');

  // Wyjście z aplikacji zamyka Kulę.
  await nav({ page: 'kula', sheet: 'hold' });
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(100);
  await check('po wyjściu z aplikacji');
  if (await page() !== 'start') fails.push('Kula została otwarta w tle');
  await p.evaluate(() => { delete document.hidden; });

  // Tryb prywatny: kwot nie ma nigdzie, także w polach i celach.
  await p.evaluate(() => { localStorage.setItem('cm_priv', '1'); window.dispatchEvent(new Event('cm-priv')); });
  for (const f of ['ledger', 'lifegoals', 'goals']) { await nav({ page: 'kula', feat: f }); await check('tryb prywatny: Kula, ' + f); await shot('prywatny-' + f); }
  await nav({ page: 'kula', feat: 'lifegoals' });
  await p.click('[data-lg-ed]'); await p.waitForTimeout(100); await check('tryb prywatny: edycja celu');
  for (const s of ['hold', 'dca']) { await nav({ page: 'kula', sheet: s }); await check('tryb prywatny: arkusz ' + s); await shot('prywatny-' + s); }
  const dots = await p.evaluate(() => document.getElementById('kula').innerText.split('•••').length - 1);
  if (dots < 6) fails.push('w trybie prywatnym brakuje „•••”');
  await p.evaluate(() => window.__CM_BACK__());

  // Dane po przejściu testu są takie same (nic nie zapisało zer w miejsce ukrytych pól).
  const after = await p.evaluate((ks) => Object.fromEntries(ks.map((k) => [k, localStorage.getItem(k)])), Object.keys(PRIVATE));
  for (const [k, v] of Object.entries(PRIVATE)) if (after[k] !== JSON.stringify(v)) fails.push(`zmieniły się dane ${k}: ${after[k]}`);

  // Wyłączona karta: nie ma przycisków, a dane zostają.
  await p.evaluate(() => { localStorage.setItem('cm_kula_on', '0'); window.dispatchEvent(new Event('cm-kula')); });
  await nav({ page: 'start' });
  if (await p.evaluate(() => !!document.querySelector('[data-w=snow]'))) fails.push('przycisk Kuli został po wyłączeniu karty');
  await nav({ page: 'kula' });
  if (await page() === 'kula') fails.push('wyłączona Kula się otworzyła');

  if (errs.length) fails.push('błędy JS: ' + [...new Set(errs)].join(' | '));
  await b.close();
  if (fails.length) { console.error('\n✗ ' + fails.join('\n✗ ')); process.exit(1); }
  console.log('\nPrywatność: wszystko w porządku.');
})();
