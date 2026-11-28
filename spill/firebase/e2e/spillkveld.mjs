// Spiller Spillkveld med TV og to mobiler mot Firebase-emulatoren: npm run e2e:spillkveld (starter emulatoren selv).
// SHOTS=<mappe> lagrer skjermbilder.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { GAMES } from '../../felles/packs.js';
import { pageFor } from '../../felles/sider.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  let path = normalize(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '').replace(/^spill\//, '') || 'index.html';
  const game = GAMES.find((g) => path === g.mappe + '/');
  if (game) path = 'index.html';
  try { const raw = await readFile(join(root, path)); const body = game ? pageFor(game, raw.toString()) : raw; res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const URL_ = `http://127.0.0.1:${server.address().port}/spill/?emu`;
const shots = process.env.SHOTS;

const browser = await chromium.launch();
const problems = [];
const open = async (w, h, at = '') => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(URL_.replace('?', at + '?'));
  return page;
};
const phone = () => open(390, 844);
const shot = (page, name) => (shots ? page.waitForTimeout(800).then(() => page.screenshot({ path: join(shots, name + '.png') })) : null);
const join_ = async (page, code, name) => { await page.fill('.code-input', code); await page.fill('.name-input', name); await page.getByRole('button', { name: 'Bli med' }).click(); };
const klar = async (phones) => { for (const p of phones) { const b = p.locator('.choice.ready'); await b.waitFor(); if (await b.getAttribute('aria-pressed') !== 'true') { await b.click(); await p.locator('.choice.ready.on, .ballot').first().waitFor(); } } };
let duo = [];
// Inn i et spill: åpne siden til spillet, alle melder seg klare, Start.
const enter = async (g, t = tv, phones = duo) => {
  if (await t.locator('.game-home').count()) await t.getByRole('button', { name: 'Alle spillene' }).click();
  await t.locator(`[data-game=${g}]`).click();
  const start = t.getByRole('button', { name: 'Start', exact: true });
  await start.waitFor();
  await klar(phones);
  await start.click();
};
let tv;
const step = (t) => console.log('ok  ' + t);

try {
  tv = await open(1600, 900);
  await shot(tv, 'start');
  assert.equal(await tv.locator('.overview a').count(), GAMES.length);
  // Et rom laget fra siden til ett spill gjelder for alle.
  await tv.locator('.overview a', { hasText: 'Øde øy' }).click();
  await tv.locator('.game-hero').filter({ hasText: 'Øde øy' }).waitFor();
  await tv.getByRole('button', { name: 'Lag rom' }).click();
  const code = (await tv.locator('.code-big').innerText()).trim();
  assert.match(code, /^[A-HJKMNP-Z]{4}$/);
  await shot(tv, 'lobby');
  const p1 = await phone(), p2 = await phone(), p3 = await phone();
  await join_(p1, code, 'Ada'); await p1.getByText('Venter på flere').waitFor();
  await join_(p2, code, 'Bo'); await p2.getByText('Øde øy starter når alle er klare').waitFor();
  
  duo = [p1, p2];
  await klar([p1]); await tv.getByText('1 av 2 er klare').first().waitFor();
  await klar([p2]);
  assert(await tv.getByRole('button', { name: 'Start', exact: true }).isEnabled());
  await tv.getByRole('button', { name: 'Alle spillene' }).click(); await p2.locator('.ballot').waitFor();
  await tv.getByRole('button', { name: 'Avbryt avstemningen' }).click(); await p2.getByText('Når alle er klare').waitFor();
  step('rom med bokstavkode, to spillere');
  await tv.goto(URL_); await tv.locator('.games').waitFor();
  await shot(tv, 'menu');

  const games = ['flagg', 'vurdert', 'dom', 'teller', 'men', 'hvem'];
  for (const [i, g] of games.entries()) {
    const same = i % 2 === 0;
    await enter(`${g}`);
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

  await enter('forsvarer');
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
  await enter('flagg');
  for (let n = 0; n < 13; n++) {
    const t = await tv.locator('.question h1').innerText();
    assert(!seen.has(t), 'gjentatt oppgave'); seen.add(t);
    await tv.getByRole('button', { name: 'Bytt oppgave' }).click();
    if (n < 12) await tv.waitForFunction((old) => document.querySelector('.question h1')?.innerText !== old, t);
  }
  await tv.getByText('Alle oppgavene er brukt').waitFor();
  await tv.getByRole('button', { name: 'Alle spillene' }).click();
  step('oppgaver gjentas ikke, og spillet sier fra når alle er brukt');
  // Rangering: Blindranking med de tre vriene, og Skjult tema
  const blind = async (p, slots) => {
    for (const n of slots) {
      await p.locator('.slot').nth(n).click();
      await p.waitForFunction((k) => document.querySelectorAll('.slot')[k]?.classList.contains('taken') || !document.querySelector('.slot'), n);
    }
  };
  await enter('blind');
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
  await enter('skjult');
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
  // Fase 3: Skala, Plukk og Poeng
  const send = (p) => p.getByRole('button', { name: 'Send svaret' }).click();
  const start = async (g) => { await enter(`${g}`); await p1.getByRole('button', { name: 'Send svaret' }).waitFor(); await p2.getByRole('button', { name: 'Send svaret' }).waitFor(); assert(await p1.getByRole('button', { name: 'Send svaret' }).isDisabled()); };
  const result = async (pct, name) => { await tv.locator('.verdict b').filter({ hasText: `${pct} % like` }).waitFor(); await shot(tv, name); };
  const stop = () => tv.getByRole('button', { name: 'Stopp' }).click();
  const before = async () => { await tv.getByRole('button', { name: 'Stillingen' }).click(); const n = (await tv.locator('.points p b').allInnerTexts()).map(Number); await tv.getByRole('button', { name: 'Til spillene' }).click(); return n; };
  const pts0 = await before();
  await start('enig');
  const scale = (p, f, n) => p.locator(`[data-field=${f}] button`).nth(n).click();
  await scale(p1, 'own', 8); await scale(p1, 'guess', 5); await shot(p1, 'mobil-skala'); await send(p1);
  await p1.reload(); await p1.getByText('Venter på Bo').waitFor();
  await tv.reload(); await tv.locator('.side-a .says').filter({ hasText: 'Klar' }).waitFor();
  await p2.getByRole('button', { name: 'Send svaret' }).waitFor();
  await scale(p2, 'own', 5); await scale(p2, 'guess', 6); await send(p2);
  await result(70, 'skala'); await stop();
  const pts1 = await before();
  assert.deepEqual([pts1[0] - pts0[0], pts1[1] - pts0[1]], [3, 1]);

  await start('pris');
  await p1.fill('.price-input', '10 000'); await shot(p1, 'mobil-pris'); await send(p1);
  await p2.fill('.price-input', '4000'); await send(p2);
  await result(40, 'pris'); await stop();
  await start('pris');
  await p1.fill('.price-input', '500'); await send(p1); await p2.getByRole('button', { name: 'Ikke for noen pris' }).click();
  await result(0, 'pris-aldri'); await stop();

  await start('bytt');
  const fate = (p, i, role) => p.locator('.fate').nth(i).getByRole('button', { name: role }).click();
  await fate(p1, 0, 'Behold'); await fate(p1, 1, 'Bytt'); await fate(p1, 2, 'Kast'); await shot(p1, 'mobil-bytt'); await send(p1);
  await fate(p2, 0, 'Behold'); await fate(p2, 1, 'Bytt'); await fate(p2, 2, 'Bytt'); await fate(p2, 1, 'Kast'); await send(p2);
  await result(33, 'bytt'); await stop();

  await start('oy');
  for (const n of [0, 1, 2]) await p1.locator('.chips button').nth(n).click();
  assert(await p1.locator('.chips button').nth(3).isDisabled());
  await shot(p1, 'mobil-oy'); await send(p1);
  for (const n of [1, 2, 7]) await p2.locator('.chips button').nth(n).click();
  await send(p2); await result(67, 'oy');
  assert.equal(await tv.locator('.picks li.common').count(), 4); await stop();

  await start('hundre');
  const give = async (p, i, times) => { for (let n = 0; n < times; n++) await p.locator('.give').nth(i).getByRole('button').nth(1).click(); };
  await give(p1, 0, 14); await give(p1, 1, 6); await shot(p1, 'mobil-hundre'); await send(p1);
  await give(p2, 0, 10); await give(p2, 2, 10); await send(p2);
  await result(50, 'hundre'); await stop();

  await enter('bort');
  await p1.locator('.choice').nth(3).waitFor();
  await p1.locator('.choice').nth(3).click(); await p2.locator('.choice').nth(3).click();
  await tv.locator('.host.agree').waitFor(); await stop();
  await tv.getByRole('button', { name: 'Stillingen' }).click();
  await tv.getByText('Dere er enige 4 av 7 ganger').waitFor();
  for (const n of ['Hvor enig?', 'Hva må du ha?', 'Behold, bytt, kast', 'Øde øy', 'Hundre poeng']) await tv.locator('.bars li', { hasText: n }).waitFor();
  await shot(tv, 'stilling3');
  await tv.getByRole('button', { name: 'Til spillene' }).click(); await tv.locator('.game-home, .games').first().waitFor(); if (await tv.locator('.game-home').count()) await tv.getByRole('button', { name: 'Alle spillene' }).click(); await shot(tv, 'meny3');
  step('fase 3: alle seks spill, poeng for å gjette, omlasting og stilling');
  // Fase 4 med to
  await enter('topp');
  const write5 = async (p, list) => { for (const [n, t] of list.entries()) await p.locator('.five').nth(n).fill(t); await p.getByRole('button', { name: 'Send svaret' }).click(); };
  await write5(p1, ['Pizza', 'Taco', 'Is', 'Sushi', 'Ost']); await write5(p2, ['pizza!', 'Iskrem', 'Suppe', 'Grøt', 'Fisk']);
  await tv.locator('.verdict b').filter({ hasText: '20 % like' }).waitFor();
  await tv.getByRole('button', { name: 'Is', exact: true }).click(); await tv.getByRole('button', { name: 'Iskrem' }).click();
  await tv.locator('.verdict b').filter({ hasText: '40 % like' }).waitFor(); await shot(tv, 'topp-fem');
  await tv.getByRole('button', { name: 'Is', exact: true }).click(); await tv.getByRole('button', { name: 'Iskrem' }).click();
  await tv.locator('.verdict b').filter({ hasText: '20 % like' }).waitFor(); await stop();

  await enter('kart');
  const tapMap = async (p, spots) => { const box = await p.locator('.phone-map').boundingBox(); for (const [x, y] of spots) await p.mouse.click(box.x + box.width * x, box.y + box.height * y); };
  await tapMap(p1, [[.1, .1], [.3, .3], [.5, .5], [.7, .7], [.9, .9], [.1, .9]]);
  // Dra den siste tingen til et nytt sted
  const mb = await p1.locator('.phone-map').boundingBox();
  await p1.mouse.move(mb.x + mb.width * .1, mb.y + mb.height * .9); await p1.mouse.down(); await p1.mouse.move(mb.x + mb.width * .9, mb.y + mb.height * .1, { steps: 6 }); await p1.mouse.up();
  await shot(p1, 'mobil-kart'); await p1.getByRole('button', { name: 'Send svaret' }).click();
  await tapMap(p2, [[.1, .1], [.3, .3], [.5, .5], [.7, .7], [.9, .9], [.1, .9]]); await p2.getByRole('button', { name: 'Send svaret' }).click();
  await tv.locator('.map .dot').nth(11).waitFor();
  assert.equal(await tv.locator('.verdict b').innerText(), '87 % like'); await shot(tv, 'kartet'); await stop();

  await enter('draft');
  const turnOf = async (t, phones) => { for (let n = 0; n < 100; n++) { for (const p of phones) if (await p.getByText('Din tur').count()) return p; await t.waitForTimeout(50); } throw new Error('ingen har tur'); };
  const first = await turnOf(tv, [p1, p2]);
  await first.reload(); await first.getByText('Din tur').waitFor(); await tv.reload(); await tv.locator('.pool').waitFor();
  for (let n = 0; n < 8; n++) {
    await tv.waitForFunction((k) => document.querySelectorAll('.teams .picks li:not(.empty)').length === k, n);
    const p = n % 2 ? (first === p1 ? p2 : p1) : first;
    await p.getByText('Din tur').waitFor(); await p.locator('.chips button:not(:disabled)').first().click();
    if (n === 4) await shot(tv, 'draft');
  }
  await tv.getByText('Hvem vant? Diskuter.').waitFor(); await p1.getByText('Laget ditt').waitFor(); await stop();

  await enter('auksjon');
  const bidder = async () => { for (let n = 0; n < 100; n++) { for (const p of [p1, p2]) if (await p.locator('.choice.pass').count()) return p; await tv.waitForTimeout(50); } throw new Error('ingen kan by'); };
  const b1 = await bidder(), b2 = b1 === p1 ? p2 : p1;
  await shot(b1, 'mobil-bud');
  await b1.getByText('Du kan by opptil 17 $').waitFor();
  await b1.getByRole('button', { name: 'Høyere bud' }).click(); await b1.getByRole('button', { name: 'By 2 $' }).click();
  await b2.getByRole('button', { name: 'By 3 $' }).waitFor(); await b1.getByText('Du leder').waitFor();
  await tv.reload(); await tv.locator('.lot').waitFor(); await shot(tv, 'auksjon');
  await b2.getByRole('button', { name: 'By 3 $' }).click(); await b1.locator('.choice.pass').click();
  await tv.getByText(/for 3 \$\./).waitFor();
  for (let n = 0; n < 60 && !(await tv.getByText('Hvem vant? Diskuter.').count()); n++) { for (const p of [p1, p2]) if (await p.locator('.choice.pass').count()) await p.locator('.choice.pass').click({ timeout: 1500 }).catch(() => {}); await tv.waitForTimeout(80); }
  await tv.getByText('Hvem vant? Diskuter.').waitFor();
  assert.equal(await tv.locator('.teams .picks li:not(.empty)').count(), 8); await shot(tv, 'auksjon-ferdig'); await stop();
  step('fase 4 for to: Topp fem, Kartet, Draftduellen og 20 $-draften');
  await enter('ranking');
  for (const p of [p1, p2]) await p.locator('.sort-row').nth(7).waitFor();
  for (const p of [p1, p2]) await p.getByRole('button', { name: 'Send listen' }).click();
  await tv.locator('.badge b').filter({ hasText: '100 %' }).waitFor();
  await tv.getByRole('button', { name: 'Stopp' }).click();
  await tv.locator('.game-home').getByText('Dere er 100 % like over 1 runde.').waitFor();
  await shot(tv, 'spillside');
  step('Ranking, og tilbake til spillets egen side');
  // TV-en åpner siden til et annet spill: samme rom, rett inn i spillet
  await tv.goto(URL_.replace('?', 'hvem-av-oss/?'));
  await tv.locator('.game-home h1').filter({ hasText: 'Hvem av oss?' }).waitFor();
  await p1.getByText('Hvem av oss? starter når alle er klare').waitFor();
  assert.equal(await tv.title(), 'Hvem av oss?');
  step('egen adresse per spill, i samme rom');
  await tv.getByRole('button', { name: 'Avslutt rommet' }).click();
  await tv.getByRole('button', { name: 'Trykk igjen' }).click();
  await p1.getByText('Rommet er avsluttet').waitFor();
  step('rommet avsluttes');

  // Siden til ett spill, uten rom fra før
  await tv.goto(URL_);
  const solo = await open(1200, 800, 'ode-oy/');
  await solo.locator('.game-hero').filter({ hasText: 'Øde øy' }).waitFor();
  await shot(solo, 'spillstart');
  // Fast rom
  const lock = async (page) => { await page.fill('.pin-input', '1210'); await page.getByRole('button', { name: 'Åpne fast rom' }).click(); };
  await lock(tv); await tv.locator('.code-big').waitFor();
  await join_(p1, '1210', 'Ada'); await p1.getByText('Du er med').waitFor();
  await join_(p2, '1210', 'Bo'); await p2.getByText('Når alle er klare').waitFor();
  await p3.reload(); await join_(p3, '1210', 'Cy'); await p3.getByText('virker ikke på denne mobilen').waitFor();
  const tv2 = await open(1600, 900); await lock(tv2); await tv2.getByText('virker ikke på denne skjermen').waitFor();
  step('fast rom: fremmed mobil og fremmed TV avvises');
  await enter('men');
  await p1.locator('.choice').nth(0).click(); await p2.locator('.choice').nth(0).click();
  await tv.locator('.verdict').waitFor();
  await tv.getByRole('button', { name: 'Stopp' }).click();
  await tv.getByRole('button', { name: 'Lukk rommet' }).click(); await tv.getByRole('button', { name: 'Trykk igjen' }).click();
  await lock(tv); await tv.getByRole('button', { name: 'Stillingen' }).click();
  await tv.getByText('Dere er enige 1 av 1 ganger').waitFor();
  await tv.getByRole('button', { name: 'Til spillene' }).click();
  if (await tv.locator('.game-home').count()) { await tv.getByText('Enige 1 av 1 ganger.').waitFor(); await tv.getByRole('button', { name: 'Alle spillene' }).click(); }
  assert.equal(await tv.locator('[data-game=men]').getAttribute('data-left'), '13');
  step('fast rom: stilling og brukte oppgaver huskes etter lukking');
  // Plassene fra før spillene ble delt opp gjelder fortsatt: samme rom, gammel øktnøkkel.
  for (const p of [tv, p1]) { await p.evaluate(() => { const k = 'spill-session-v1'; localStorage.setItem('uenig-session-v1', localStorage.getItem(k)); localStorage.removeItem(k); }); await p.reload(); }
  await tv.locator('.seat-a').filter({ hasText: 'Ada' }).waitFor(); await p1.getByText('Du er med').waitFor();
  step('fast rom: plassene fra før oppdelingen gjelder fortsatt');
  await tv.locator('.seat-b .link').click(); await tv.locator('.seat-b .link').click();
  await p2.getByText('ikke lenger en plass').waitFor();
  await join_(p3, '1210', 'Bo'); await p3.getByText('Når alle er klare').waitFor();
  await p1.getByRole('button', { name: 'Vi har byttet TV' }).click(); await p1.getByRole('button', { name: 'Trykk igjen' }).click();
  await tv.getByText('ikke lenger en plass').waitFor();
  await lock(tv2); await tv2.locator('.games').waitFor();
  step('fast rom: ny mobil og ny TV kan overta en frigjort plass');
  // Flere enn to
  let bigPhones = [];
  const big = await open(1600, 900);
  await big.getByRole('button', { name: 'Lag rom' }).click();
  const bigCode = (await big.locator('.code-big').innerText()).trim();
  const ph = [await phone(), await phone(), await phone()];
  for (const [n, p] of ph.entries()) { await join_(p, bigCode, ['Ada', 'Bo', 'Cy'][n]); await p.getByText(/Venter på flere|Når alle er klare/).waitFor(); }
  await klar(ph); await ph[0].locator('.ballot').waitFor();
  await big.locator('.games.voting').waitFor(); await ph[0].locator('[data-vote=men]').click(); await ph[1].locator('[data-vote=flagg]').click();
  await big.getByText('2 av 3 har stemt').waitFor(); assert.equal(await big.locator('[data-game=men] .pips em').innerText(), 'Ada'); await shot(big, 'avstemning'); await shot(ph[2], 'mobil-stem');
  await ph[2].locator('[data-vote=flagg]').click();
  const bigStart = (g) => enter(g, big, bigPhones), bigStop = () => big.getByRole('button', { name: 'Stopp' }).click();
  await ph[2].locator('.choice').first().waitFor();
  assert.equal(await big.locator('.side').count(), 3); await shot(big, 'tre-tenker');
  step('tre spillere melder seg klare og stemmer, flertallet vinner');
  await ph[0].locator('.choice').nth(0).click(); await ph[1].locator('.choice').nth(0).click();
  await big.locator('.side-b .says').filter({ hasText: 'Klar' }).waitFor();
  const late = await phone(); await join_(late, bigCode, 'Di'); await late.getByText('Du er med fra neste').waitFor();
  assert.equal(await big.locator('.side').count(), 3);
  await ph[2].locator('.choice').nth(1).click();
  await big.locator('.verdict').filter({ hasText: 'Rødt flagg: 2, Grønt flagg: 1' }).waitFor();
  await shot(big, 'fire-uenige');
  await klar(ph); await big.getByText('3/4 klare').waitFor(); await late.getByText('Du er med fra neste').waitFor();
  await big.getByRole('button', { name: 'En til' }).click();
  const all = [...ph, late]; bigPhones = all;
  for (const p of all) await p.locator('.choice').nth(1).click();
  await big.locator('.host.agree').waitFor();
  // Alle klare etter runden: ny avstemning. Uavgjort trekkes.
  await klar(all); await all[3].locator('.ballot').waitFor();
  for (const [n, p] of all.entries()) await p.locator(`[data-vote=${n % 2 ? 'dom' : 'teller'}]`).click();
  await all[0].locator('.choice').first().waitFor(); assert.match(await big.locator('.game-name').innerText(), /Hverdagsdomstolen|Teller det/);
  await big.getByRole('button', { name: 'Avbryt' }).click();
  step('tre spillere, opptelling, og en fjerde som er med fra neste runde');
  await bigStart('dom');
  for (const [n, p] of all.entries()) await p.locator('.choice').nth(n < 3 ? 0 : 1).click();
  await big.locator('.verdict').filter({ hasText: '3 mot 1' }).waitFor(); await bigStop();
  await bigStart('hvem');
  await late.locator('.choice').nth(3).waitFor(); assert.equal(await late.locator('.choice').count(), 4);
  for (const p of all) await p.locator('.choice').nth(2).click();
  await big.locator('.host.agree').waitFor(); await bigStop();
  await bigStart('forsvarer');
  await big.getByRole('button', { name: 'Start klokka' }).click(); await big.getByRole('button', { name: 'Ferdig, døm nå' }).click();
  const judges = [];
  for (const p of all) { await p.getByText(/Ble du overbevist|Du er (for|mot)/).waitFor(); if (await p.locator('.choice').count()) judges.push(p); }
  assert.equal(judges.length, 3);
  for (const [n, p] of judges.entries()) await p.locator('.choice').nth(n ? 0 : 1).click();
  await big.locator('.verdict').filter({ hasText: 'Overbevist: 2, Ikke overbevist: 1' }).waitFor(); await bigStop();
  await bigStart('enig');
  for (const [n, p] of all.entries()) { await p.locator('[data-field=own] button').nth([2, 4, 6, 8][n]).click(); await p.locator('[data-field=guess] button').nth(6).click(); await p.getByRole('button', { name: 'Send svaret' }).click(); }
  await big.locator('.verdict').filter({ hasText: '6 mellom høyeste og laveste' }).waitFor();
  // Snittet av de andre: 6, 5,33, 4,67 og 4
  assert.deepEqual((await big.locator('.side p:last-child').allInnerTexts()).map((t) => Number(t.match(/(\d) poeng/)[1])), [3, 2, 2, 1]);
  await shot(big, 'fire-enig'); await bigStop();
  await bigStart('hundre');
  for (const [n, p] of all.entries()) { for (let k = 0; k < 20; k++) await p.locator('.give').nth(n % 2).getByRole('button').nth(1).click(); await p.getByRole('button', { name: 'Send svaret' }).click(); }
  await big.locator('.verdict b').filter({ hasText: '33 % like' }).waitFor(); await shot(big, 'fire-hundre'); await bigStop();
  for (const g of ['oy', 'bytt']) {
    await bigStart(g);
    for (const p of all) {
      if (g === 'oy') for (const k of [0, 1, 2]) await p.locator('.chips button').nth(k).click();
      else for (const k of [0, 1, 2]) await p.locator('.fate').nth(k).getByRole('button').nth(k).click();
      await p.getByRole('button', { name: 'Send svaret' }).click();
    }
    await big.locator('.verdict b').filter({ hasText: '100 % like' }).waitFor(); await bigStop();
  }
  await bigStart('pris');
  for (const [n, p] of all.entries()) { await p.fill('.price-input', String(1000 * (n + 1))); await p.getByRole('button', { name: 'Send svaret' }).click(); }
  await big.locator('.verdict').filter({ hasText: '3 000 kr mellom høyeste og laveste' }).waitFor(); await bigStop();
  step('fire spillere: flertall, dommere, snittgjetting, poeng, plukk og priser');
  await bigStart('ranking');
  for (const p of all) { await p.locator('.sort-row').nth(7).waitFor(); await p.getByRole('button', { name: 'Send listen' }).click(); }
  await big.locator('.ends').filter({ hasText: '100 % like' }).waitFor();
  assert.equal(await big.locator('.list').count(), 4);
  assert.equal(await big.getByRole('button', { name: 'Ett bytte' }).count(), 0);
  await big.getByRole('button', { name: 'Ny sjanse' }).click();
  await ph[0].locator('.sort-row').nth(0).press('ArrowDown');
  for (const p of all) await p.getByRole('button', { name: 'Send listen' }).click();
  await big.getByText('Ada flyttet seg mest.').waitFor();
  await big.getByRole('button', { name: 'Største krangel' }).click(); await big.locator('.ends').filter({ hasText: 'sekunder' }).waitFor();
  await shot(big, 'fire-lister'); await bigStop();
  // Draft og auksjon med fire
  await bigStart('draft');
  for (let n = 0; n < 16; n++) {
    await big.waitForFunction((k) => document.querySelectorAll('.teams .picks li:not(.empty)').length === k, n);
    const t = await big.locator('.teams .now').getAttribute('class');
    const p = all[['a', 'b', 'c', 'd'].findIndex((x) => t.includes('side-' + x))];
    await p.getByText('Din tur').waitFor();
    await p.locator('.chips button:not(:disabled)').first().click();
    if (n === 6) await shot(big, 'fire-draft');
  }
  await big.getByText('Hvem vant? Diskuter.').waitFor(); await bigStop();
  await bigStart('auksjon');
  for (let n = 0; n < 200 && !(await big.getByText('Hvem vant? Diskuter.').count()); n++) {
    for (const [k, p] of all.entries()) if (await p.locator('.choice.pass').count()) { const b = p.getByRole('button', { name: /^By / }); await ((await b.count()) && (n + k) % 3 ? b : p.locator('.choice.pass')).click({ timeout: 1500 }).catch(() => {}); }
    if (n === 4) await shot(big, 'fire-auksjon');
    await big.waitForTimeout(60);
  }
  await big.getByText('Hvem vant? Diskuter.').waitFor();
  assert.equal(await big.locator('.teams .picks li:not(.empty)').count(), 16); await bigStop();
  step('fire spillere: Draftduellen og 20 $-draften');
  // En som går midt i en runde, stopper ikke de andre.
  await bigStart('men');
  for (const p of ph) await p.locator('.choice').nth(0).click();
  await big.locator('.side-c .says').filter({ hasText: 'Klar' }).waitFor();
  assert.equal(await big.locator('.verdict').count(), 0);
  await late.getByRole('button', { name: 'Gå ut' }).click(); await late.getByRole('button', { name: 'Trykk igjen' }).click();
  await big.locator('.host.agree').waitFor(); await bigStop();
  await big.getByRole('button', { name: 'Stillingen' }).click(); assert.equal(await big.locator('.points p').count(), 3);
  await shot(big, 'fire-stilling');
  step('fire spillere: rangering med vrier, og en som går midt i en runde');
  // Åtte plasser, den niende avvises
  await big.getByRole('button', { name: 'Til spillene' }).click();
  bigPhones = [...ph];
  for (let n = 4; n <= 8; n++) { const p = await phone(); await join_(p, bigCode, 'S' + n); await p.getByText('Du er med').waitFor(); bigPhones.push(p); }
  const ninth = await phone(); await join_(ninth, bigCode, 'Ni'); await ninth.getByText('Rommet er fullt').waitFor();
  await bigStart('vurdert'); await big.locator('.side').nth(7).waitFor(); await shot(big, 'atte');
  step('åtte plasser, den niende avvises');
  assert.deepEqual(problems, []);
  console.log('SPILLKVELD OK');
} catch (e) {
  // Vis hva skjermene viste da testen feilet.
  for (const c of browser.contexts()) for (const p of c.pages()) console.log('---', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  console.log(problems.join('\n'));
  throw e;
} finally {
  await browser.close();
  server.close();
}
