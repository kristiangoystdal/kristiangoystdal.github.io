// Spiller Uenig med TV og to mobiler mot Firebase-emulatoren: npm run e2e:uenig (starter emulatoren selv).
// SHOTS=<mappe> lagrer skjermbilder.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../uenig/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  try { const body = await readFile(join(root, path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const URL_ = `http://127.0.0.1:${server.address().port}/?emu`;
const shots = process.env.SHOTS;

const browser = await chromium.launch();
const problems = [];
const open = async (w, h) => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(URL_);
  return page;
};
const phone = () => open(390, 844);
const shot = (page, name) => (shots ? page.waitForTimeout(800).then(() => page.screenshot({ path: join(shots, name + '.png') })) : null);
const join_ = async (page, code, name) => { await page.fill('.code-input', code); await page.fill('.name-input', name); await page.getByRole('button', { name: 'Bli med' }).click(); };
const step = (t) => console.log('ok  ' + t);

try {
  const tv = await open(1600, 900);
  await shot(tv, 'start');
  await tv.getByRole('button', { name: 'Lag rom' }).click();
  const code = (await tv.locator('.code-big').innerText()).trim();
  assert.match(code, /^[A-HJKMNP-Z]{4}$/);
  await shot(tv, 'lobby');
  const p1 = await phone(), p2 = await phone(), p3 = await phone();
  await join_(p1, code, 'Ada'); await p1.getByText('Venter på den andre').waitFor();
  await join_(p2, code, 'Bo'); await p2.getByText('Velg et spill på TV-en').waitFor();
  await join_(p3, code, 'Cy'); await p3.getByText('Rommet er fullt').waitFor();
  step('rom med bokstavkode, to spillere, den tredje avvises');
  await shot(tv, 'menu');

  const games = ['flagg', 'vurdert', 'dom', 'teller', 'men', 'hvem'];
  for (const [i, g] of games.entries()) {
    const same = i % 2 === 0;
    await tv.locator(`[data-game=${g}]`).click();
    await p1.locator('.choice').first().waitFor();
    if (i === 0) await shot(p1, 'mobil');
    await p1.locator('.choice').nth(0).click();
    await tv.locator('.side-a .says').filter({ hasText: 'Klar' }).waitFor();
    assert.equal(await tv.locator('.verdict').count(), 0);
    if (i === 1) { await p1.reload(); await p1.locator('.choice.on').waitFor(); await tv.reload(); await tv.locator('.side-a .says').filter({ hasText: 'Klar' }).waitFor(); await p2.reload(); await p2.locator('.choice').first().waitFor(); }
    if (i === 2) { await p1.locator('.choice').nth(1).click(); await p1.locator('.choice').nth(1).and(p1.locator('.on')).waitFor(); await p1.locator('.choice').nth(0).click(); await p1.locator('.choice').nth(0).and(p1.locator('.on')).waitFor(); }
    await p2.locator('.choice').nth(same ? 0 : 1).click();
    await tv.locator('.verdict').waitFor();
    assert.equal(await tv.locator('.host.agree').count(), same ? 1 : 0, g);
    if (i < 2) await shot(tv, same ? 'enige' : 'uenige');
    await tv.getByRole('button', { name: 'Stopp' }).click();
  }
  step('alle seks valgspill, omlasting av TV og mobil midt i en runde');

  await tv.locator('[data-game=forsvarer]').click();
  await tv.getByRole('button', { name: 'Start klokka' }).click();
  await tv.waitForTimeout(1500);
  await shot(tv, 'klokke');
  await tv.reload(); await tv.locator('.clock').waitFor();
  await tv.getByRole('button', { name: 'Ferdig, døm nå' }).click();
  await Promise.race([p1, p2].map((p) => p.getByRole('button', { name: 'Overbevist', exact: true }).click().catch(() => new Promise(() => {}))));
  await tv.locator('.verdict').filter({ hasText: 'overbeviste' }).waitFor();
  await tv.getByRole('button', { name: 'Stillingen' }).click();
  await tv.getByText('Dere er enige 3 av 6 ganger').waitFor();
  const pts = (await tv.locator('.points p b').allInnerTexts()).map(Number);
  assert.equal(pts[0] + pts[1], 1);
  await shot(tv, 'stilling');
  step('Forsvareren gir ett poeng, og stillingen teller 3 av 6');

  await tv.getByRole('button', { name: 'Til spillene' }).click();
  const seen = new Set();
  await tv.locator('[data-game=flagg]').click();
  for (let n = 0; n < 13; n++) {
    const t = await tv.locator('.question h1').innerText();
    assert(!seen.has(t), 'gjentatt oppgave'); seen.add(t);
    await tv.getByRole('button', { name: 'Bytt oppgave' }).click();
    if (n < 12) await tv.waitForFunction((old) => document.querySelector('.question h1')?.innerText !== old, t);
  }
  await tv.getByText('Alle brukt').first().waitFor();
  step('oppgaver gjentas ikke, og spillet sier fra når alle er brukt');
  // Rangering: Blindranking med de tre vriene, og Skjult tema
  const blind = async (p, slots) => {
    for (const n of slots) {
      await p.locator('.slot').nth(n).click();
      await p.waitForFunction((k) => document.querySelectorAll('.slot')[k]?.classList.contains('taken') || !document.querySelector('.slot'), n);
    }
  };
  await tv.locator('[data-game=blind]').click();
  await p1.locator('.slot').first().waitFor();
  await blind(p1, [0, 1, 2]);
  await tv.locator('.side-a .says').filter({ hasText: '3 av 8' }).waitFor();
  assert.equal(await p1.locator('.slot.taken:disabled').count(), 3);
  await shot(p1, 'mobil-blind');
  await p1.reload(); await p1.locator('.slot.taken').nth(2).waitFor();
  await tv.reload(); await tv.locator('.side-a .says').filter({ hasText: '3 av 8' }).waitFor();
  await blind(p1, [3, 4, 5, 6, 7]);
  await p1.getByText('Venter på Bo').waitFor();
  await blind(p2, [7, 1, 2, 3, 4, 5, 6, 0]);
  await tv.locator('.badge').filter({ hasText: '%' }).waitFor();
  assert.equal(await tv.locator('.badge b').innerText(), '56 %');
  await shot(tv, 'lister');
  step('Blindranking: plassen låses, omlasting midt i, likhet 56 %');

  await tv.getByRole('button', { name: 'Største krangel' }).click();
  await tv.locator('.badge.big').waitFor();
  assert.equal(await tv.locator('.list li.hot').count(), 2);
  await shot(tv, 'krangel');
  await tv.getByRole('button', { name: 'Ferdig kranglet' }).click();

  await tv.getByRole('button', { name: 'Ett bytte' }).click();
  for (const p of [p1, p2]) {
    await p.locator('.slot').nth(0).click();
    if (p === p1) await shot(p, 'mobil-bytte');
    await p.locator('.slot').nth(7).click();
    await p.getByRole('button', { name: 'Flytt den' }).click();
  }
  await tv.getByRole('button', { name: 'Ny sjanse' }).waitFor();
  assert.equal(await tv.getByRole('button', { name: 'Ett bytte' }).count(), 0);
  await tv.locator('.badge small').filter({ hasText: 'før 56 %' }).waitFor();
  step('Største krangel og Ett bytte');

  await tv.getByRole('button', { name: 'Ny sjanse' }).click();
  await p1.locator('.sort-row').nth(0).waitFor();
  await shot(p1, 'mobil-sjanse');
  const box = await p1.locator('.sort-row').nth(0).boundingBox(), to = await p1.locator('.sort-row').nth(3).boundingBox();
  const firstName = await p1.locator('.sort-row span').nth(0).innerText();
  await p1.mouse.move(box.x + 90, box.y + 20); await p1.mouse.down(); await p1.mouse.move(box.x + 90, to.y + 20, { steps: 8 }); await p1.mouse.up();
  await p1.locator('.sort-row span').nth(3).filter({ hasText: firstName }).waitFor();
  await p1.getByRole('button', { name: 'Send listen' }).click();
  await p2.getByRole('button', { name: 'Send listen' }).click();
  await tv.getByText('Ada flyttet seg mest.').waitFor();
  step('Ny sjanse: dra i listen, og TV-en viser hvem som flyttet seg mest');

  await tv.getByRole('button', { name: 'Stopp' }).click();
  await tv.locator('[data-game=skjult]').click();
  await tv.getByText('Temaet er hemmelig').waitFor();
  await p1.locator('.slot').first().waitFor();
  assert.equal(await p1.locator('.end').first().innerText(), 'Øverst');
  await blind(p1, [0, 1, 2, 3, 4, 5, 6, 7]); await blind(p2, [0, 1, 2, 3, 4, 5, 6, 7]);
  await tv.locator('.badge b').filter({ hasText: '100 %' }).waitFor();
  assert.equal(await tv.getByText('Temaet er hemmelig').count(), 0);
  await tv.getByRole('button', { name: 'Stillingen' }).click();
  await tv.locator('.bars li', { hasText: 'Rangeringer' }).filter({ hasText: '78 %' }).waitFor();
  step('Skjult tema avsløres etterpå, og stillingen viser likhet i snitt');
  await tv.getByRole('button', { name: 'Til spillene' }).click();
  await tv.getByRole('button', { name: 'Avslutt rommet' }).click();
  await tv.getByRole('button', { name: 'Trykk igjen' }).click();
  await p1.getByText('Rommet er avsluttet').waitFor();
  step('rommet avsluttes');

  // Fast rom
  const lock = async (page) => { await page.fill('.pin-input', '1210'); await page.getByRole('button', { name: 'Åpne fast rom' }).click(); };
  await lock(tv); await tv.locator('.code-big').waitFor();
  await join_(p1, '1210', 'Ada'); await p1.getByText('Du er med').waitFor();
  await join_(p2, '1210', 'Bo'); await p2.getByText('Velg et spill').waitFor();
  await p3.reload(); await join_(p3, '1210', 'Cy'); await p3.getByText('virker ikke på denne mobilen').waitFor();
  const tv2 = await open(1600, 900); await lock(tv2); await tv2.getByText('virker ikke på denne skjermen').waitFor();
  step('fast rom: fremmed mobil og fremmed TV avvises');
  await tv.locator('[data-game=men]').click();
  await p1.locator('.choice').nth(0).click(); await p2.locator('.choice').nth(0).click();
  await tv.locator('.verdict').waitFor();
  await tv.getByRole('button', { name: 'Stopp' }).click();
  await tv.getByRole('button', { name: 'Lukk rommet' }).click(); await tv.getByRole('button', { name: 'Trykk igjen' }).click();
  await lock(tv); await tv.getByRole('button', { name: 'Stillingen' }).click();
  await tv.getByText('Dere er enige 1 av 1 ganger').waitFor();
  await tv.getByRole('button', { name: 'Til spillene' }).click();
  assert.equal(await tv.locator('.game-wrap', { has: tv.locator('[data-game=men]') }).locator('.left').innerText(), '13 igjen');
  step('fast rom: stilling og brukte oppgaver huskes etter lukking');
  await tv.locator('.seat-b .link').click(); await tv.locator('.seat-b .link').click();
  await p2.getByText('ikke lenger en plass').waitFor();
  await join_(p3, '1210', 'Bo'); await p3.getByText('Velg et spill').waitFor();
  await p1.getByRole('button', { name: 'Vi har byttet TV' }).click(); await p1.getByRole('button', { name: 'Trykk igjen' }).click();
  await tv.getByText('ikke lenger en plass').waitFor();
  await lock(tv2); await tv2.locator('.games').waitFor();
  step('fast rom: ny mobil og ny TV kan overta en frigjort plass');
  assert.deepEqual(problems, []);
  console.log('UENIG OK');
} catch (e) {
  // Vis hva skjermene viste da testen feilet.
  for (const c of browser.contexts()) for (const p of c.pages()) console.log('---', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  console.log(problems.join('\n'));
  throw e;
} finally {
  await browser.close();
  server.close();
}
