/**
 * Sprawdzian zamka Kuli i okienka dla JARVISA na emulatorze: prawdziwy Android, udawany JARVIS (android/fakejarvis).
 * Użycie: node scripts/emulator/jarvis.mjs <katalog z APK: old, real, test, fake> [katalog na zrzuty]
 * - old  = CycleMetric z gałęzi main (sprawdzamy, czy aktualizacja zostawia dane),
 * - real = ta wersja z prawdziwym odciskiem JARVISA (udawany ma więc zły podpis),
 * - test = ta wersja, która ufa podpisowi udawanego JARVISA.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [, , APKS, OUT = 'emulator-out'] = process.argv;
mkdirSync(OUT, { recursive: true });
const APP = 'com.saz.cyclemetric', DEVICE_PIN = '1111', PIN = '135790', PIN2 = '246813';
const DAY = 864e5, d = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
const PRIVATE = {
  cm_hold: [{ t: 'BTC', a: 7.1357913, c: 31337.77 }, { t: 'ETH', a: 88.8246, c: 1717.19 }],
  cm_ledger_v1: [{ id: 'f1', d: d(400), a: 'BTC', side: 'buy', q: 5.1357913, p: 28282.82, note: 'SEKRETNANOTATKA' }, { id: 'f2', d: d(20), a: 'BTC', side: 'buy', q: 2, p: 39191.91 }],
  cm_goal: { target: 7654321, monthly: 4343, ret: 23.7, infl: 6.6 },
  cm_lgoals_v1: [{ id: 'g1', name: 'SEKRETNYCEL', icon: '🚗', target: 565656, due: '2031-07-13', share: 37, created: d(100) }],
  cm_base: 7331, cm_sb: 9119, cm_sp: 0,
};
const MARKS = ['71357913', '7,1357913', '7.1357913', '88,8246', '88.8246', '31338', '31337', '51357913', '5,1357', '5.1357', '28283', '39192', '7654321', '4343', '565656', '7331', '14662', '29324', '36655', '9119', 'SEKRETNANOTATKA', 'SEKRETNYCEL'];
const leaks = (s) => { const t = s.replace(/&nbsp;|[\s\u00a0\u202f]/g, ''); return MARKS.filter((m) => new RegExp(`(?<![\\d.,])${m.replace(/[.]/g, '\\.')}(?!\\d)`).test(t)); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Wyjście i błędy razem: `content` pisze odmowy na stderr i mimo to kończy się kodem 0. */
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] }); return `${r.stdout ?? ''}${r.stderr ?? ''}`; };
const sh = (cmd) => adb('shell', cmd);
let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(`${pass ? '✓' : '✗'} ${name}${pass || !more ? '' : `: ${String(more).slice(0, 400)}`}`); if (!pass) console.log(`  na ekranie: ${screenText()}`); return pass; };
/** Teksty z ekranu do logu po błędzie (dane są zmyślone, więc wolno je wypisać). */
const screenText = () => { sh('uiautomator dump /sdcard/e.xml'); return [...sh('cat /sdcard/e.xml').matchAll(/ (?:text|content-desc)="([^"]+)"/g)].map((m) => m[1]).join(' | ').slice(0, 500); };
async function until(fn, ms = 15000, step = 300) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(step); } }

// --- strona aplikacji przez protokół debugowania WebView (działa tylko w wersji debug) ---
let ws = null, seq = 0;
const wait = new Map();
async function connect() {
  ws?.close();
  ws = null;
  const url = await until(async () => {
    const pid = sh(`pidof ${APP}`).trim().split(' ')[0];
    if (!pid) return null;
    adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
    try { return (await (await fetch('http://127.0.0.1:9222/json')).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { return null; }
  }, 60000);
  if (!url) throw new Error('brak WebView');
  ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('CDP')); });
  ws.onmessage = (m) => { const o = JSON.parse(m.data); wait.get(o.id)?.(o); wait.delete(o.id); };
}
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; const t = setTimeout(() => { wait.delete(id); r({}); }, 10000); wait.set(id, (o) => { clearTimeout(t); r(o); }); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
async function launch(extra = '') {
  sh(`am start -W -n ${APP}/.MainActivity ${extra}`);
  await connect();
  return until(() => js("!!document.querySelector('#view > *')"), 60000);
}
const stop = async () => { sh(`am force-stop ${APP}`); await sleep(800); };
const html = () => js('document.documentElement.outerHTML');
const kulaOpen = () => js("!!document.querySelector('#kula')?.innerHTML.trim()");
const goKula = () => js("window.__CM_CLOSE__?.();window.__CM_NAV__({page:'kula'});1");

// --- ekran telefonu ---
async function dump() {
  for (let i = 0; i < 6; i++) {
    sh('rm -f /sdcard/w.xml; uiautomator dump /sdcard/w.xml');
    const x = adb('exec-out', 'cat', '/sdcard/w.xml');
    if (x.includes('<hierarchy')) return x;
    await sleep(700);
  }
  return '';
}
const dec = (s) => s.replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const nodes = (x) => [...x.matchAll(/<node ([^>]*?)\/?>/g)].map((m) => { const g = (k) => dec(m[1].match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? ''); return { text: g('text'), id: g('resource-id').split('/').pop(), desc: g('content-desc'), box: (g('bounds').match(/-?\d+/g) ?? []).map(Number) }; });
const find = async (t, ms = 12000) => until(async () => nodes(await dump()).find((n) => n.text.includes(t)), ms);
const tapAt = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
async function tap(t) { const n = await find(t); if (!n) return false; tapAt((n.box[0] + n.box[2]) / 2, (n.box[1] + n.box[3]) / 2); return true; }
const density = () => Number(sh('wm density').match(/(\d+)\s*$/)[1]) / 160;
/** Klawiatura PIN-u nie istnieje dla ułatwień dostępu, więc jej miejsce liczymy od pierwszego przycisku pod nią. */
async function typePin(p) {
  const btn = nodes(await dump()).filter((n) => ['Odcisk palca', 'Nie pamiętam PIN-u', 'Anuluj'].includes(n.text)).sort((a, b) => a.box[1] - b.box[1])[0];
  if (!btn) return false;
  const k = density(), bottom = btn.box[1] - 20 * k, top = bottom - 272 * k, l = btn.box[0], w = (btn.box[2] - btn.box[0]) / 3, h = 68 * k;
  for (const c of p) { const i = '123456789 0'.indexOf(c); tapAt(l + (i % 3 + 0.5) * w, top + (Math.floor(i / 3) + 0.5) * h); await sleep(120); }
  return true;
}
/** Ile środka ekranu (0–1) jest czarne na zrzucie. Gdy system w ogóle odmawia zrzutu osłoniętego okna, zrzut jest pusty: liczymy go jako czarny i piszemy to wprost. */
function black(name) {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 });
  writeFileSync(`${OUT}/${name}.png`, png);
  const b = execFileSync('adb', ['exec-out', 'screencap'], { maxBuffer: 64e6 });
  if (b.length < 1000) { console.log(`  ${name}: system odmówił zrzutu (${b.length} B) ${b.toString('latin1').trim().slice(0, 120)}`); return 1; }
  const w = b.readUInt32LE(0), h = b.readUInt32LE(4), at = b.length - w * h * 4;
  let n = 0, all = 0;
  for (let y = Math.round(h * 0.15); y < h * 0.85; y += 7) for (let x = 10; x < w - 10; x += 7) { const i = at + (y * w + x) * 4; all++; if (b[i] + b[i + 1] + b[i + 2] < 6) n++; }
  return n / all;
}
async function unlock() {
  sh('input keyevent KEYCODE_WAKEUP');
  await sleep(700);
  sh('wm dismiss-keyguard');
  await sleep(900);
  sh(`input text ${DEVICE_PIN}`);
  sh('input keyevent 66');
  await sleep(1500);
}
/** Wejście do Kuli z PIN-em. */
async function openKula(pin = PIN) {
  await goKula();
  if (!(await find('Podaj PIN', 15000))) return false;
  await typePin(pin);
  return until(kulaOpen, 12000);
}
const closed = async (name, ms = 4000) => ok(name, await until(async () => !(await kulaOpen()), ms) && !leaks(await html()).length, leaks(await html()));

// --- JARVIS ---
const control = (method, arg = '', id = '') => sh(`content call --uri content://pl.jarvis.app.control --method ${method}${arg ? ` --arg '${arg}'` : ''}${id ? ` --extra 'id:s:${id}'` : ''}`);
const ask = (method, id) => { const t = control('ask', method, id); const no = t.match(/no=([\s\S]*?)\}\]/)?.[1]; const j = t.match(/json=([\s\S]*)\}\]\s*$/)?.[1]; let json = null; try { json = JSON.parse(j); } catch { /* odmowa */ } return { no, json, raw: j ?? t }; };
const toggle = async (k, on) => { await js(`window.__CM_CLOSE__?.();document.querySelector('#gear').click();(()=>{const b=document.querySelector('[data-jv=${k}]');if(b.checked!==${on})b.click()})();1`); await sleep(1200); await js('window.__CM_CLOSE__?.();1'); await sleep(500); };

async function main() {
  adb('wait-for-device');
  sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0; settings put system screen_off_timeout 1800000; svc power stayon true');
  adb('logcat', '-c');

  console.log('\n# Aktualizacja z poprzedniej wersji');
  console.log(adb('install', '-r', `${APKS}/old.apk`).trim().split('\n').pop());
  await launch();
  const seed = { ...PRIVATE, cm_onb_skip: '1', cm_priv: false };
  await js(`(()=>{const s=${JSON.stringify(seed)};for(const k in s)localStorage.setItem(k,k==='cm_onb_skip'?'1':JSON.stringify(s[k]));localStorage.setItem('cm_seen_version','"999.0.0"');return 1})()`);
  sh('input keyevent KEYCODE_HOME');
  await sleep(6000);
  await stop();
  ok('nowa wersja wchodzi na starą', adb('install', '-r', `${APKS}/real.apk`).includes('Success'));
  await launch();
  await sleep(8000);
  const same = () => js(`(()=>{const s=${JSON.stringify(PRIVATE)};return Object.keys(s).filter(k=>JSON.stringify(JSON.parse(localStorage.getItem(k)))!==JSON.stringify(s[k])).join()})()`);
  ok('aktywa, zakupy, cele i kwoty DCA bez zmian po aktualizacji', (await same()) === '', await same());
  ok('zwykły ekran daje normalny zrzut (kontrola testu)', black('start-przed') < 0.95);
  ok('Start bez kwot', !leaks(await html()).length, leaks(await html()));

  console.log('\n# Bez JARVISA: blokada ekranu telefonu i PIN');
  await goKula();
  ok('bez blokady ekranu telefonu PIN-u nie da się ustawić i widać powód', !!(await find('nie ma blokady ekranu')));
  await tap('Zamknij');
  ok('Kula nadal zamknięta', !(await kulaOpen()));
  sh(`locksettings set-pin ${DEVICE_PIN}`);
  await goKula();
  ok('pierwsze wejście prosi o ustawienie PIN-u', !!(await find('Ustaw PIN')));
  ok('zrzut ekranu PIN-u jest czarny', black('pin') > 0.99);
  const pinDump = await dump();
  ok('ekran PIN-u nie pokazuje cyfr ułatwieniom dostępu', !nodes(pinDump).some((n) => /^\d$/.test(n.text) || /^\d$/.test(n.desc)));
  await typePin(PIN);
  await find('Powtórz PIN');
  await typePin(PIN);
  ok('po PIN-ie Kula się otwiera (JARVISA nie ma)', await until(kulaOpen, 12000));
  await sleep(1500);
  ok('w Kuli widać moje kwoty (kontrola testu)', leaks(await html()).length > 0);
  const share = black('kula');
  ok('zrzut Kuli jest czarny', share > 0.99, share);
  const kd = await dump();
  writeFileSync(`${OUT}/kula-uiautomator.xml`, kd);
  ok('uiautomator dump Kuli nie zawiera kwot', kd.includes('<hierarchy') && !leaks(kd).length, leaks(kd));

  console.log('\n# Wyjścia z Kuli');
  sh('input keyevent KEYCODE_BACK');
  await closed('przycisk wstecz zamyka Kulę i usuwa kwoty');
  await launch();
  ok('ponowne wejście wymaga PIN-u', await openKula());
  sh('input keyevent KEYCODE_HOME');
  await sleep(1500);
  await launch();
  await closed('wyjście z aplikacji zamyka Kulę');
  ok('Kula otwarta przed listą ostatnich', await openKula());
  sh('input keyevent KEYCODE_APP_SWITCH');
  await sleep(1500);
  black('ostatnie-aplikacje');
  sh('input keyevent KEYCODE_APP_SWITCH');
  await sleep(1500);
  await launch();
  await closed('powrót z listy ostatnich aplikacji nie otwiera Kuli');
  ok('Kula otwarta przed zgaszeniem ekranu', await openKula());
  sh('svc power stayon false; input keyevent KEYCODE_SLEEP');
  await sleep(2000);
  await unlock();
  sh('svc power stayon true');
  await launch();
  await closed('zgaśnięcie ekranu zamyka Kulę');
  ok('po Kuli zwykły ekran nie jest osłonięty', (await sleep(1500), black('start') < 0.95));
  for (const [name, extra] of [['widget', '--es cm_open kula'], ['intencja jv_open', '--es jv_open jv-kula'], ['adres', "-a android.intent.action.VIEW -d 'https://localhost/#kula'"]]) {
    await launch(extra);
    await sleep(800);
    ok(`${name} nie otwiera Kuli`, !(await kulaOpen()));
  }
  for (const [name, code] of [
    ['wynik wyszukiwarki', "window.__CM_NAV__({page:'kula',feat:'snow'})"], ['arkusz aktywów', "window.__CM_NAV__({page:'kula',sheet:'hold'})"], ['arkusz DCA', "window.__CM_NAV__({page:'kula',sheet:'dca'})"], ['przycisk na Starcie', "window.__CM_NAV__({page:'start'});document.querySelector('[data-w=snow]').click()"],
  ]) {
    await js(`window.__CM_CLOSE__?.();${code};1`);
    const asks = !!(await find('Podaj PIN'));
    ok(`${name}: najpierw PIN, bez kwot w HTML`, asks && !(await kulaOpen()) && !leaks(await html()).length, `PIN: ${asks}, ${leaks(await html())}`);
    await tap('Anuluj');
    await sleep(500);
  }

  console.log('\n# Limit prób i odzyskanie PIN-u');
  await goKula();
  await find('Podaj PIN');
  for (let i = 0; i < 5; i++) { await typePin('000000'); await sleep(2500); }
  ok('po 5 błędach trzeba czekać', !!(await find('Za dużo błędów')));
  await stop();
  await launch();
  await goKula();
  ok('limit prób działa po restarcie aplikacji', !!(await find('Za dużo błędów')));
  await typePin(PIN);
  await sleep(1500);
  ok('w czasie czekania nawet dobry PIN nie wpuszcza', !(await kulaOpen()));
  ok('po czekaniu można spróbować znowu', !!(await find('Podaj PIN', 45000)));
  await tap('Nie pamiętam PIN-u');
  await sleep(2500);
  sh(`input text ${DEVICE_PIN}`);
  sh('input keyevent 66');
  ok('po blokadzie ekranu telefonu można ustawić nowy PIN', !!(await find('Ustaw PIN', 15000)));
  await typePin(PIN2);
  await find('Powtórz PIN');
  await typePin(PIN2);
  ok('nowy PIN otwiera Kulę', await until(kulaOpen, 12000));
  ok('odzyskanie PIN-u nie kasuje danych', (await same()) === '', await same());
  await js("window.__CM_NAV__({page:'start'});1");
  await sleep(1500);
  await goKula();
  await find('Podaj PIN');
  await typePin(PIN);
  ok('stary PIN już nie działa', !!(await find('Zły PIN')) && !(await kulaOpen()));
  await tap('Anuluj');
  const stored = sh(`run-as ${APP} grep -rlE '${PIN}|${PIN2}' . `).trim();
  ok('PIN-u nie ma w plikach aplikacji (localStorage, ustawienia)', stored === '', stored);
  ok('PIN-u nie ma w logach', !new RegExp(`${PIN}|${PIN2}`).test(adb('logcat', '-d')));

  console.log('\n# JARVIS z innym podpisem');
  console.log(adb('install', '-r', `${APKS}/fake.apk`).trim().split('\n').pop());
  await goKula();
  ok('Kula nie wpuszcza przy złym podpisie JARVISA', !!(await find('inny podpis')));
  await tap('Zamknij');
  await toggle('read', true);
  ok('okienko odmawia aplikacji pl.jarvis.app ze złym podpisem', ask('snapshot').no?.includes('SecurityException'), ask('snapshot').raw);

  console.log('\n# Tabela stanów JARVISA');
  await stop();
  ok('wersja testowa ufa udawanemu JARVISOWI', adb('install', '-r', `${APKS}/test.apk`).includes('Success'));
  await launch();
  const enterWith = async (state) => { control('set', state); control('log'); await goKula(); };
  for (const s of ['off', 'waiting', 'asleep']) {
    await enterWith(s);
    ok(`${s}: usypia i pyta o PIN`, !!(await find('Podaj PIN')) && control('log').includes('sleep:60:false'));
    await typePin(PIN2);
    ok(`${s}: po PIN-ie wpuszcza`, await until(kulaOpen, 12000));
    control('log');
    await js("window.__CM_NAV__({page:'start'});1");
    ok(`${s}: przy wyjściu woła wake`, await until(() => control('log').includes('wake'), 5000));
    await sleep(1200);
  }
  await enterWith('active');
  const busy = await find('Zakończ rozmowę i wejdź');
  ok('active: nie wpuszcza i pokazuje przycisk', !!busy && !(await kulaOpen()) && !control('log').includes('sleep'));
  await tap('Zakończ rozmowę i wejdź');
  ok('active: przycisk woła sleep z end=true i dopiero wtedy pyta o PIN', !!(await find('Podaj PIN')) && control('log').includes('sleep:60:true'));
  await tap('Anuluj');
  for (const [s, why] of [['hang', '2 sekundy'], ['error', 'nie odpowiedział'], ['weird', 'nieznanego'], ['stubborn', 'nie zasnął']]) {
    await enterWith(s);
    ok(`${s}: nie wpuszcza i mówi dlaczego`, !!(await find(why)) && !(await kulaOpen()));
    await tap('Zamknij');
    if (s === 'hang') await sleep(5000);
  }
  control('set', 'asleep');
  control('provider', 'off');
  await sleep(1000);
  await goKula();
  ok('brak providera: nie wpuszcza i mówi dlaczego', !!(await find('nie podaje, czy śpi')));
  await tap('Zamknij');
  control('provider', 'on');
  sh('am force-stop pl.jarvis.app'); // świeży proces udawanego JARVISA z włączonym okienkiem
  await sleep(1000);

  console.log('\n# Zmiana stanu przy otwartej Kuli');
  control('set', 'asleep');
  ok('Kula otwarta', await openKula(PIN2));
  control('log');
  await sleep(43000);
  const renewals = (control('log').match(/sleep:60:false/g) ?? []).length;
  ok('sen odnawiany co 20 sekund', renewals === 2 && (await kulaOpen()), renewals);
  control('notify', 'active');
  await closed('JARVIS się budzi: Kula zamknięta od razu', 3000);
  await sleep(1500);
  control('set', 'asleep');
  ok('Kula otwarta drugi raz', await openKula(PIN2));
  control('set', 'hang');
  await closed('nieudane ponowienie zamyka Kulę', 26000);
  await sleep(6000);
  control('set', 'asleep');
  ok('Kula otwarta trzeci raz', await openKula(PIN2));
  await sleep(110000);
  ok('przed upływem 2 minut nadal otwarta', await kulaOpen());
  await closed('2 minuty bez dotyku zamykają Kulę', 16000);

  console.log('\n# Okienko dla JARVISA');
  await toggle('read', false);
  ok('bez zgody odmowa', ask('snapshot').no?.includes('SecurityException'), ask('snapshot').raw);
  ok('bez zgody nie ma plików z danymi', !/s\d+\.json/.test(sh(`run-as ${APP} ls -R no_backup`)));
  await toggle('read', true);
  const snap = await until(() => ask('snapshot').json, 90000, 2000);
  ok('migawka przychodzi', snap?.schema === 1 && snap.app === 'CycleMetric' && snap.items.length > 40, snap?.items.length);
  await sleep(25000);
  const list = await until(() => { const l = ask('charts').json; return l?.charts.length > 60 ? l : null; }, 90000, 3000);
  ok('lista serii przychodzi', !!list, `${ask('charts').json?.charts.length} serii`);
  console.log(`  migawka: ${snap?.items.length} pozycji, ${JSON.stringify(snap ?? '').length} znaków · serie: ${list?.charts.length}`);
  const one = ask('chart', list?.charts[0]?.id).json;
  ok('jedna seria przychodzi', !!one && one.id === list?.charts[0].id && one.points.length > 1);
  const all = JSON.stringify(snap) + (list?.charts ?? []).map((c) => ask('chart', c.id).raw).join('');
  ok('w migawce i seriach nie ma prywatnych kwot', !leaks(all.replace(/"points":\[\[.*?\]\]/g, '')).length && !/SEKRET/.test(all), leaks(all.replace(/"points":\[\[.*?\]\]/g, '')));
  for (const id of ['nie_ma', '../shared_prefs/cm_lock', 's0.json']) ok(`nieznane id „${id}”: odmowa`, !!ask('chart', id).no);
  ok('mapa przychodzi', ask('map').json?.screens.length > 10);
  ok('nieznana metoda: odmowa', ask('pair').no?.includes('SecurityException'));
  await stop();
  ok('działa przy zamkniętej aplikacji', ask('snapshot').json?.items.length > 40);
  const foreign = sh('content call --uri content://com.saz.cyclemetric.jarvis --method snapshot');
  ok('obca aplikacja dostaje odmowę', /SecurityException/.test(foreign) && !/schema/.test(foreign), foreign);
  for (const [n, cmd] of [['insert', "insert --uri content://com.saz.cyclemetric.jarvis --bind a:s:b"], ['update', "update --uri content://com.saz.cyclemetric.jarvis --bind a:s:b"], ['delete', 'delete --uri content://com.saz.cyclemetric.jarvis'], ['openFile', 'read --uri content://com.saz.cyclemetric.jarvis/x']]) ok(`${n}: odmowa`, /SecurityException|Tylko odczyt/.test(sh(`content ${cmd}`)), sh(`content ${cmd}`));
  ok('query nie oddaje danych', !/Row|schema/.test(sh('content query --uri content://com.saz.cyclemetric.jarvis')));

  console.log('\n# Wspólne pokazywanie');
  await launch('--es jv_open jv-riskchart');
  await sleep(1500);
  ok('bez zgody jv_open jest pomijane', (await js("document.querySelector('#view > [id^=jv-]').id")) === 'jv-start');
  ok('bez zgody view odmawia', ask('view').no?.includes('SecurityException'));
  await toggle('show', true);
  const view = async () => { ask('view'); await sleep(900); return ask('view').json; };
  await until(() => js("!!localStorage.getItem('cm_market')||true"), 1000);
  sh(`am start -W -n ${APP}/.MainActivity --es jv_open jv-riskchart --es jv_from 2024-01-01 --es jv_to 2024-12-31`);
  await sleep(6000);
  let v = await view();
  const c = v?.charts?.find((x) => x.id === 'jv-riskchart');
  ok('jv_open otwiera wykres ryzyka z zakresem dat', v?.screen === 'jv-ryzyko' && c && Math.abs(Date.parse(c.from) - Date.parse('2024-01-01')) < 12 * DAY && Math.abs(Date.parse(c.to) - Date.parse('2025-01-01')) < 40 * DAY, JSON.stringify(v));
  // Niezależny pomiar: ramki z „view” kontra położenia, które Android sam podaje dla tych samych id.
  const compare = async (name) => {
    // Drzewo dla ułatwień dostępu powstaje z opóźnieniem: czekamy, aż będzie w nim wykres.
    const all = (await until(async () => { const a = nodes(await dump()); return a.some((n) => n.id === 'jv-riskchart' || /Cena i ryzyko BTC/.test(n.text + n.desc)) ? a : null; }, 25000, 1000)) ?? nodes(await dump());
    const labels = await js("Object.fromEntries([...document.querySelectorAll('[id^=jv-][aria-label]')].map((e)=>[e.id,e.getAttribute('aria-label')]))") ?? {};
    // WebView nie zawsze podaje id elementów, ale wykresy mają podpis (aria-label), a ten Android oddaje razem z położeniem.
    const spot = (id) => all.find((n) => n.id === id) ?? (labels[id] ? all.find((n) => n.text === labels[id] || n.desc === labels[id]) : undefined);
    const now = await view();
    let n = 0, worst = 0, at = '';
    for (const e of now?.elements ?? []) { const m = spot(e.id); if (!m || m.box[3] - m.box[1] < 8) continue; n++; const off = Math.max(Math.abs(m.box[0] - e.box[0]), Math.abs(m.box[2] - e.box[2]), m.box[1] > 300 ? Math.abs(m.box[1] - e.box[1]) : 0); if (off > worst) { worst = off; at = `${e.id} ${e.box} / ${m.box}`; } }
    ok(`${name}: ramki zgodne z pomiarem Androida (${n} elementów, różnica do ${worst} px)`, n > 0 && worst <= 6, at || JSON.stringify(labels));
    black(name.replace(/\W+/g, '-'));
    writeFileSync(`${OUT}/${name.replace(/\W+/g, '-')}.json`, JSON.stringify(now, null, 1));
    return now;
  };
  await compare('wykres ryzyka');
  await js('window.scrollBy(0,140);1');
  await sleep(500);
  await compare('po przewinieciu');
  await js('window.scrollBy(0,-140);1');
  await sleep(400);
  v = await view();
  const p = v.charts.find((x) => x.id === 'jv-riskchart').plot;
  tapAt((p[0] + p[2]) / 2, (p[1] + p[3]) / 2);
  await sleep(700);
  v = ask('view').json;
  ok('dotknięcie wykresu ma datę i wartość', v?.touch?.id === 'jv-riskchart' && Math.abs(v.touch.x - (p[0] + p[2]) / 2) < 4 && /^2024-0[5-8]/.test(v.touch.date ?? '') && v.touch.value > 0.3 && v.touch.value < 0.7, JSON.stringify(v?.touch));
  ok('widoku nie ma w plikach', sh(`run-as ${APP} grep -rlE '"screen":"jv-' shared_prefs no_backup files`).trim() === '');
  ok('Kula otwarta', await openKula(PIN2));
  ok('przy Kuli view mówi tylko closed', ask('view').raw === '{"screen":"closed"}', ask('view').raw);
  sh(`am start -W -n ${APP}/.MainActivity --es jv_open jv-riskchart`);
  await sleep(1000);
  ok('przy otwartej Kuli jv_open jest pomijane', (await js("document.querySelector('#view > [id^=jv-]')?.id ?? 'kula'")) !== 'jv-ryzyko');
  await js("window.__CM_NAV__({page:'start'});1");
  await sleep(1500);
  await goKula();
  await find('Podaj PIN');
  ok('przy PIN-ie view mówi tylko closed', ask('view').raw === '{"screen":"closed"}', ask('view').raw);
  await tap('Anuluj');
  await toggle('read', false);
  ok('wyłączenie zgody od razu kasuje migawkę i serie', !!ask('snapshot').no && !/s\d+\.json/.test(sh(`run-as ${APP} ls -R no_backup`)) && !/schema/.test(sh(`run-as ${APP} cat shared_prefs/cm_jarvis.xml`)));
  ok('na koniec dane w telefonie bez zmian', (await same()) === '', await same());
}

try { await main(); } catch (e) { bad++; console.log('✗ przerwane:', e.stack, screenText()); try { black('przerwane'); } catch { /* zrzut to tylko dodatek */ } writeFileSync(`${OUT}/przerwane.xml`, await dump()); }
writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-t', '4000'));
console.log(bad ? `\nBŁĘDY: ${bad}` : '\nZamek Kuli i okienko dla JARVISA: wszystko w porządku');
process.exit(bad ? 1 : 0);
