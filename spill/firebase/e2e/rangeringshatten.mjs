// Rangeringshatten med TV og to mobiler mot Firebase-emulatoren: npm run e2e:rangeringshatten.
// Vanlig rom med bokstavkode, og det faste rommet (1210). Bruker Playwright fra ../hollow-bell-src.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(new URL('../../hollow-bell-src/package.json', import.meta.url))('playwright');
const root = fileURLToPath(new URL('../../rangeringshatten/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  try { const body = await readFile(join(root, path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const URL_ = `http://127.0.0.1:${server.address().port}/?emu`;
const browser = await chromium.launch();
const problems = [];
const open = async (w, h) => {
  const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => problems.push(e.message));
  await p.goto(URL_);
  return p;
};
const phone = () => open(390, 844), tvScreen = () => open(1400, 900);
const skipIntro = async (tv) => {
  await tv.locator('.opener').waitFor({ timeout: 8000 }).catch(() => {});
  for (let i = 0; i < 30 && await tv.locator('.opener').count(); i++) { await tv.locator('.opener').click({ force: true, timeout: 2000 }).catch(() => {}); await tv.waitForTimeout(600); }
};
const join_ = async (p, code, name) => { await p.fill('.code-input', code); await p.fill('input[placeholder=Hermione]', name); await p.getByRole('button', { name: 'Bli med', exact: true }).click(); };
const lock = async (tv) => { await tv.fill('.pin-input', '1210'); await tv.getByRole('button', { name: 'Åpne fast rom' }).click(); };
const round = async (tv, phones) => {
  for (const p of phones) { await p.getByText('Send inn listen').click(); await p.getByText('Listen din er sendt').waitFor(); }
  await tv.getByText('Vis listene', { exact: true }).click();
  await tv.getByText('Mest like').waitFor();
};
const step = (t) => console.log('ok  ' + t);
try {
  const tv = await tvScreen(), p1 = await phone(), p2 = await phone(), p3 = await phone();
  await tv.getByText('Lag rom på denne skjermen').click(); await skipIntro(tv);
  const code = (await tv.locator('.code-big').innerText()).replace(/\s/g, '');
  assert.match(code, /^[A-HJKMNP-Z]{4}$/);
  for (const [p, n] of [[p1, 'Ada'], [p2, 'Bo'], [p3, 'Cy']]) { await join_(p, code, n); await p.getByText('Du er med!').waitFor(); }
  await tv.getByText('Start spillet').click();
  await round(tv, [p1, p2, p3]);
  await tv.getByRole('button', { name: 'Avslutt rommet' }).click(); await tv.getByRole('button', { name: 'Trykk igjen' }).click();
  await p1.getByText('Rommet er avsluttet').waitFor();
  step('vanlig rom: bokstavkode, tre spillere, en runde, avslutning');

  await lock(tv); await skipIntro(tv); await tv.locator('.code-big').waitFor();
  await join_(p1, '1210', 'Ada'); await p1.getByText('Du er med!').waitFor();
  await join_(p2, '1210', 'Bo'); await p2.getByText('Du er med!').waitFor();
  await join_(p3, '1210', 'Cy'); await p3.getByText('virker ikke på denne mobilen').waitFor();
  const tv2 = await tvScreen(); await lock(tv2); await tv2.getByText('virker ikke på denne skjermen').waitFor();
  step('fast rom: fremmed mobil og fremmed TV avvises');
  await tv.getByText('Start spillet').click();
  await p1.reload(); await p1.getByText('Send inn listen').waitFor();
  const cat1 = await tv.locator('.ranking h1').getAttribute('aria-label');
  await round(tv, [p1, p2]);
  await tv.getByRole('button', { name: 'Ferdig for i kveld' }).click();
  await tv.getByText(/Alle kvelder: \d+ % like over 1 runde\./).waitFor();
  await tv.getByRole('button', { name: 'Nytt spill med de samme' }).click();
  await tv.getByText(/Dere er \d+ % like over 1 runde\./).waitFor();
  await tv.getByRole('button', { name: 'Lukk rommet' }).first().click(); await tv.getByRole('button', { name: 'Trykk igjen' }).first().click();
  await lock(tv); await skipIntro(tv);
  await tv.getByText(/Dere er \d+ % like over 1 runde\./).waitFor();
  await tv.getByText('Start spillet').click();
  assert.notEqual(await tv.locator('.ranking h1').getAttribute('aria-label'), cat1);
  await round(tv, [p1, p2]);
  await tv.getByRole('button', { name: 'Ferdig for i kveld' }).click();
  await tv.getByText(/over 2 runder\./).waitFor();
  step('fast rom: likheten og kategoriene huskes etter lukking');
  await tv.getByRole('button', { name: 'Nytt spill med de samme' }).click();
  await tv.locator('.chip', { hasText: 'Bo' }).hover(); await tv.getByRole('button', { name: 'Fjern Bo' }).click();
  await p2.getByText('ikke lenger en plass').waitFor();
  await join_(p3, '1210', 'Bo'); await p3.getByText('Du er med!').waitFor();
  await p1.getByRole('button', { name: 'Vi har byttet TV' }).click(); await p1.getByRole('button', { name: 'Trykk igjen' }).click();
  await tv.getByText('ikke lenger en plass').waitFor();
  await lock(tv2); await skipIntro(tv2); await tv2.getByText('Start spillet').waitFor();
  step('fast rom: ny mobil og ny TV kan overta en frigjort plass');
  assert.deepEqual(problems, []);
  console.log('RANGERINGSHATTEN OK');
} catch (e) {
  for (const c of browser.contexts()) for (const p of c.pages()) console.log('---', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260));
  console.log(problems.join('\n'));
  throw e;
} finally { await browser.close(); server.close(); }
