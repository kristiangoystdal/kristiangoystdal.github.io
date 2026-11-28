// Rangeringshatten med TV og to mobiler mot Firebase-emulatoren: npm run e2e:rangeringshatten.
// Vanlig rom med bokstavkode, og det faste rommet (1210).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '').replace(/(^|\/)$/, '$1index.html');
  try { const body = await readFile(join(root, path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const URL_ = `http://127.0.0.1:${server.address().port}/rangeringshatten/?emu`;
const HUB = URL_.replace('rangeringshatten/', '');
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
const klar = async (phones) => { for (const p of phones) { await p.locator('.btn.ready').click(); await p.locator('.btn.ready.on, .rank').first().waitFor(); } };
const menuTap = async (p, label, sure) => {
  await p.getByRole('button', { name: 'Meny', exact: true }).click();
  await p.locator('.drawer').getByRole('button', { name: label }).click();
  if (sure) await p.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click();
};
const noButtons = async (t) => assert.deepEqual((await t.locator('.host button').allInnerTexts()).filter((x) => x !== 'Fullskjerm'), [], 'TV-en skal ikke ha knapper');
const round = async (tv, phones) => {
  for (const p of phones) { await p.getByText('Send inn listen').click(); await p.getByText('Listen din er sendt').waitFor(); }
  await tv.getByText('Mest like').waitFor();
  await noButtons(tv);
};
const step = (t) => console.log('ok  ' + t);
try {
  const tv = await tvScreen(), p1 = await phone(), p2 = await phone(), p3 = await phone();
  await tv.getByText('Lag rom på denne skjermen').click(); await skipIntro(tv);
  const code = (await tv.locator('.code-big').innerText()).replace(/\s/g, '');
  assert.match(code, /^[A-HJKMNP-Z]{4}$/);
  for (const [p, n] of [[p1, 'Ada'], [p2, 'Bo'], [p3, 'Cy']]) { await join_(p, code, n); await p.getByText('Du er med!').waitFor(); }
  await klar([p1, p2]); await tv.getByText('2 av 3 er klare').waitFor(); await noButtons(tv);
  await klar([p3]);
  await round(tv, [p1, p2, p3]);
  // Følg en ting fra mobilen, la alle endre, og så neste runde når alle er klare.
  await p2.locator('.follow button').nth(0).click(); await tv.locator('.bump-chip.hot').nth(2).waitFor();
  await menuTap(p1, 'La alle endre listen'); await p2.getByText('Send inn listen').waitFor();
  await round(tv, [p1, p2, p3]);
  const before = await tv.locator('.compare h1').innerText();
  await klar([p1, p2, p3]); await tv.locator('.ranking').waitFor();
  assert.notEqual(await tv.locator('.ranking h1').getAttribute('aria-label'), before);
  // Vis listene før alle er ferdige, og bytt kategori.
  const c1 = await tv.locator('.ranking h1').getAttribute('aria-label');
  await menuTap(p3, 'Bytt kategori'); await tv.waitForFunction((c) => document.querySelector('.ranking h1')?.getAttribute('aria-label') !== c, c1);
  for (const p of [p1, p2]) { await p.waitForTimeout(400); await p.getByText('Send inn listen').click(); await p.getByText('Listen din er sendt').waitFor(); }
  await menuTap(p1, 'Vis listene nå'); await tv.getByText('Mest like').waitFor();
  // En som går ut, holder ikke de andre igjen.
  await klar([p1, p2]); await menuTap(p3, 'Gå ut', true); await tv.locator('.ranking').waitFor();
  await menuTap(p2, 'Avslutt rommet for alle', true);
  await p1.getByText('Rommet er avsluttet').waitFor();
  step('vanlig rom: tre spillere, alt fra mobilene');

  // Uten plass i Spillkveld kommer ingen inn.
  await lock(tv); await tv.getByText('ingen plass i rommet 1210').waitFor();
  const hubTv = async (t) => { await t.goto(HUB); await t.fill('.pin-input', '1210'); await t.getByRole('button', { name: 'Åpne fast rom' }).click(); await t.locator('.seats').waitFor(); await t.goto(URL_); };
  const hubPhone = async (p, n) => { await p.goto(HUB); await p.fill('.code-input', '1210'); await p.fill('.name-input', n); await p.getByRole('button', { name: 'Bli med' }).click(); await p.getByText('Du er med').waitFor(); await p.goto(URL_); };
  await hubTv(tv); await hubPhone(p1, 'Ada'); await hubPhone(p2, 'Bo');
  await lock(tv); await skipIntro(tv); await tv.locator('.code-big').waitFor();
  await join_(p1, '1210', 'Ada'); await p1.getByText('Du er med!').waitFor();
  await join_(p2, '1210', 'Bo'); await p2.getByText('Du er med!').waitFor();
  await join_(p3, '1210', 'Cy'); await p3.getByText('ingen plass i rommet 1210').waitFor();
  const tv2 = await tvScreen(); await lock(tv2); await tv2.getByText('ingen plass i rommet 1210').waitFor();
  step('fast rom: plassene fra Spillkveld gjelder her, andre avvises');
  await klar([p1, p2]); await tv.locator('.ranking').waitFor();
  await p1.reload(); await p1.getByText('Send inn listen').waitFor();
  const cat1 = await tv.locator('.ranking h1').getAttribute('aria-label');
  await round(tv, [p1, p2]);
  await menuTap(p1, 'Ferdig for i kveld');
  await tv.getByText(/Alle kvelder: \d+ % like over 1 runde\./).waitFor();
  await menuTap(p1, 'Nytt spill med de samme', true);
  await tv.getByText(/Dere er \d+ % like over 1 runde\./).waitFor();
  await menuTap(p1, 'Lukk rommet på TV-en', true); await tv.locator('.pin-input').waitFor();
  await lock(tv); await skipIntro(tv);
  await tv.getByText(/Dere er \d+ % like over 1 runde\./).waitFor();
  await klar([p1, p2]); await tv.locator('.ranking').waitFor();
  assert.notEqual(await tv.locator('.ranking h1').getAttribute('aria-label'), cat1);
  await round(tv, [p1, p2]);
  await menuTap(p1, 'Ferdig for i kveld');
  await tv.getByText(/over 2 runder\./).waitFor();
  step('fast rom: likheten og kategoriene huskes etter lukking');
  // Bo bytter mobil og TV-en byttes, i Spillkveld.
  await tv.goto(HUB); await tv.locator('.seats').waitFor(); await p1.goto(HUB); await p1.getByRole('button', { name: 'Meny', exact: true }).click(); await p1.getByRole('button', { name: 'Frigjør plassen til Bo' }).click(); await p1.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click(); await tv.locator('.seat-b').filter({ hasText: 'Ledig plass' }).waitFor();
  await hubPhone(p3, 'Bo');
  await p1.goto(HUB); await p1.getByRole('button', { name: 'Meny', exact: true }).click(); await p1.getByRole('button', { name: 'Vi har byttet TV' }).click(); await p1.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click();
  await hubTv(tv2); await lock(tv2); await skipIntro(tv2); await tv2.locator('.final').waitFor();
  await join_(p3, '1210', 'Bo'); await p3.getByText('Kvelden').first().waitFor();
  step('fast rom: følger med når TV og mobil byttes i Spillkveld');
  assert.deepEqual(problems, []);
  console.log('RANGERINGSHATTEN OK');
} catch (e) {
  for (const c of browser.contexts()) for (const p of c.pages()) console.log('---', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260));
  console.log(problems.join('\n'));
  throw e;
} finally { await browser.close(); server.close(); }
