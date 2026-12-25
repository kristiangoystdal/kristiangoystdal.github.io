// Spiller Spillkveld med TV og to mobiler mot Firebase-emulatoren: npm run e2e:spillkveld (starter emulatoren selv).
// SHOTS=<mappe> lagrer skjermbilder.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { GAMES, TASKS } from '../../felles/packs.js';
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
/** Leser databasen i emulatoren utenom reglene. */
const admin = async (path) => (await (await fetch(`http://127.0.0.1:9000/${path}.json?ns=demo-minigames-default-rtdb`, { headers: { Authorization: 'Bearer owner' } })).json());

// Bare til opplysning: slipper den ekte ordboka inn kall fra nettsiden?
try { const r = await fetch('https://ord.uib.no/api/articles?w=biler&dict=bm,nn&scope=ei', { headers: { Origin: 'https://kristiangoystdal.github.io' }, signal: AbortSignal.timeout(8000) }); console.log('ord.uib.no', r.status, 'CORS:', r.headers.get('access-control-allow-origin'), await r.text()); } catch (e) { console.log('ord.uib.no svarte ikke:', e.message); }
const browser = await chromium.launch();
const problems = [];
const open = async (w, h, at = '') => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { window.__sfx = []; });
  page.on('pageerror', (e) => problems.push(e.message));
  // Ordboka i Samme hjerne byttes ut, så testen ikke er avhengig av nettet.
  await page.route('https://ord.uib.no/**', (r) => {
    const w = new URL(r.request().url()).searchParams.get('w'), id = { zbiler: 'zbil', zsjokolde: null }[w];
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ articles: { bm: id === null ? [] : [id || w] } }) });
  });
  await page.goto(URL_.replace('?', at + '?'));
  return page;
};
const phone = () => open(390, 844);
const noButtons = async (t) => assert.deepEqual((await t.locator('.host button').allInnerTexts()).filter((x) => x !== 'Fullskjerm'), [], 'TV-en skal ikke ha knapper');
const shot = (page, name) => (shots ? page.waitForTimeout(800).then(() => page.screenshot({ path: join(shots, name + '.png') })) : null);
const join_ = async (page, code, name) => { await page.fill('.code-input', code); await page.fill('.name-input', name); await page.getByRole('button', { name: 'Bli med' }).click(); };
const klar = async (phones) => { for (const p of phones) { const b = p.locator('.choice.ready'); await b.waitFor(); if (await b.getAttribute('aria-pressed') !== 'true') { await b.click(); await p.locator('.choice.ready.on, .ballot').first().waitFor(); } } };
let duo = [];
// Alt styres fra mobilene. Menyen på mobilen:
const menuTap = async (p, label, sure) => {
  if (!(await p.locator('.drawer').count())) await p.getByRole('button', { name: 'Meny', exact: true }).click();
  await p.locator('.drawer').getByRole('button', { name: label }).click();
  if (sure) await p.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click();
  await p.locator('.drawer').waitFor({ state: 'detached' });
};
const stopAll = async (p) => { await menuTap(p, 'Til oversikten'); await p.getByText('Du er med', { exact: true }).waitFor(); };
const score = async (p, t = tv) => { await menuTap(p, 'Vis stillingen'); await t.locator('.score').waitFor(); };
/** Alle melder seg klare, og stemmer på spillet. */
const enter = async (g, t = tv, phones = duo) => {
  // Etter en runde fortsetter samme spill, så et annet spill velges via oversikten.
  if (await t.locator('.round, .ranking').count()) await stopAll(phones[0]);
  await klar(phones);
  for (const p of phones) await p.locator(`[data-vote=${g}]`).click();
  await t.locator('.round, .ranking').first().waitFor();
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
  // Fra siden til ett spill starter det spillet når alle er klare.
  await p1.locator('.ask.tall').waitFor(); await tv.locator('.question .game-name').filter({ hasText: 'Øde øy' }).waitFor();
  await noButtons(tv);
  await stopAll(p1); await p2.getByText('Når alle er klare').waitFor();
  await menuTap(p1, 'Slå av lyden på TV-en'); await p2.getByRole('button', { name: 'Meny', exact: true }).click(); await p2.getByRole('button', { name: 'Slå på lyden på TV-en' }).waitFor(); await p2.getByRole('button', { name: 'Slå på lyden på TV-en' }).click(); await p2.locator('.drawer').waitFor({ state: 'detached' });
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
    await stopAll(p1);
  }
  const heard = new Set(await tv.evaluate(() => window.__sfx.map((x) => x.name)));
  for (const n of ['start', 'lock', 'agree', 'apart', 'ready', 'vote']) assert(heard.has(n), 'mangler lyden ' + n);
  step('alle seks valgspill, omlasting av TV og mobil midt i en runde');

  await enter('forsvarer');
  await tv.locator('.clock').waitFor(); await tv.waitForTimeout(1200);
  await tv.waitForTimeout(1500);
  await shot(tv, 'klokke');
  await tv.reload(); await tv.locator('.clock').waitFor();
  await Promise.any([p1, p2].map((p) => p.getByRole('button', { name: 'Ferdig', exact: true }).click()));
  await Promise.race([p1, p2].map((p) => p.getByRole('button', { name: 'Overbevist', exact: true }).click().catch(() => new Promise(() => {}))));
  await tv.locator('.verdict').filter({ hasText: 'overbeviste' }).waitFor();
  await score(p1);
  await tv.getByText('Dere er enige 3 av 6 ganger').waitFor();
  const pts = (await tv.locator('.points p b').allInnerTexts()).map(Number);
  // Valgspillene gir 2 poeng til flertallet (3 × 2 = 6, ingen når to er uenige), og Forsvareren 4 til vinneren.
  assert.deepEqual([...pts].sort((x, y) => x - y), [6, 10]);
  await shot(tv, 'stilling');
  step('valgspillene gir poeng, Forsvareren ett ekstra, og stillingen teller 3 av 6');

  await stopAll(p1);
  const seen = new Set();
  await enter('flagg');
  for (let n = 0; n < 12; n++) {
    const t = await tv.locator('.question h1').innerText();
    assert(!seen.has(t), 'gjentatt oppgave'); seen.add(t);
    await menuTap(p1, 'Bytt oppgave');
    await tv.waitForFunction((old) => document.querySelector('.question h1')?.innerText !== old, t);
  }
  await stopAll(p1);
  step('oppgaver gjentas ikke');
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

  await p1.getByRole('button', { name: 'Største krangel' }).click();
  await tv.locator('.badge.big').waitFor();
  assert.equal(await tv.locator('.list li.hot').count(), 2);
  await shot(tv, 'krangel');
  await p1.getByRole('button', { name: 'Ferdig kranglet' }).click();

  await p1.getByRole('button', { name: 'Ett bytte' }).click();
  for (const p of [p1, p2]) {
    await p.locator('.slot').nth(0).click();
    if (p === p1) await shot(p, 'mobil-bytte');
    await p.locator('.slot').nth(7).click();
    await p.getByRole('button', { name: 'Flytt den' }).click();
  }
  await p1.getByRole('button', { name: 'Ny sjanse' }).waitFor();
  assert.equal(await p1.getByRole('button', { name: 'Ett bytte' }).count(), 0);
  await tv.locator('.badge small').filter({ hasText: 'før 56 %' }).waitFor();
  step('Største krangel og Ett bytte');

  await p1.getByRole('button', { name: 'Ny sjanse' }).click();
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

  await stopAll(p1);
  await enter('skjult');
  await tv.getByText('Temaet er hemmelig').waitFor();
  await p1.locator('.slot').first().waitFor();
  assert.equal(await p1.locator('.end').first().innerText(), 'Øverst');
  await blind(p1, [0, 1, 2, 3, 4, 5, 6, 7]); await blind(p2, [0, 1, 2, 3, 4, 5, 6, 7]);
  await tv.locator('.badge b').filter({ hasText: '100 %' }).waitFor();
  assert.equal(await tv.getByText('Temaet er hemmelig').count(), 0);
  await score(p1);
  await tv.locator('.bars li', { hasText: 'Rangeringer' }).filter({ hasText: '78 %' }).waitFor();
  step('Skjult tema avsløres etterpå, og stillingen viser likhet i snitt');
  await stopAll(p1);
  // Fase 3: Skala, Plukk og Poeng
  const send = (p) => p.getByRole('button', { name: 'Send svaret' }).click();
  const start = async (g) => { await enter(`${g}`); await p1.getByRole('button', { name: 'Send svaret' }).waitFor(); await p2.getByRole('button', { name: 'Send svaret' }).waitFor(); assert(await p1.getByRole('button', { name: 'Send svaret' }).isDisabled()); };
  const result = async (pct, name) => { await tv.locator('.verdict b').filter({ hasText: `${pct} % like` }).waitFor(); await shot(tv, name); };
  const stop = () => stopAll(p1);
  const before = async () => { await score(p1); const n = (await tv.locator('.points p b').allInnerTexts()).map(Number); await stopAll(p1); return n; };
  // Med to spillere kommer «gjett den andre» og felles kart etter svarene. Det testes for seg under, så her slås det av.
  await menuTap(p1, 'Slå av gjett den andre og felles kart');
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
  assert.deepEqual([pts1[0] - pts0[0], pts1[1] - pts0[1]], [4, 1]);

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
  await score(p1);
  await tv.getByText('Dere er enige 4 av 7 ganger').waitFor();
  for (const n of ['Hvor enig?', 'Hva må du ha?', 'Behold, bytt, kast', 'Øde øy', 'Hundre poeng']) await tv.locator('.bars li', { hasText: n }).waitFor();
  await shot(tv, 'stilling3');
  await stopAll(p1); await tv.locator('.games').waitFor(); await shot(tv, 'meny3');
  step('fase 3: alle seks spill, poeng for å gjette, omlasting og stilling');
  // Gjett den andre: etter svarene gjetter begge hva den andre svarte, og poengene gis for hvor nær man var.
  await menuTap(p1, 'Slå på gjett den andre og felles kart');
  const pg0 = await before();
  await start('pris');
  await p1.fill('.price-input', '1000'); await send(p1);
  await p2.fill('.price-input', '4000'); await send(p2);
  await tv.getByText('Nå gjetter dere hva den andre svarte.').waitFor();
  assert.equal(await tv.locator('.verdict').count(), 0);
  await p1.getByText('Nå gjetter du hva Bo svarte.').waitFor(); await p1.fill('.price-input', '4000'); await send(p1);
  await p2.getByText('Nå gjetter du hva Ada svarte.').waitFor(); await p2.fill('.price-input', '1000'); await send(p2);
  await tv.locator('.verdict').waitFor(); await stop();
  const pg1 = await before();
  assert.deepEqual([pg1[0] - pg0[0], pg1[1] - pg0[1]], [4, 4]);
  await menuTap(p1, 'Slå av gjett den andre og felles kart');
  step('gjett den andre: eget steg, og full pott for riktig gjetning');
  // Fase 4 med to
  await enter('topp');
  const write5 = async (p, list) => { for (const [n, t] of list.entries()) await p.locator('.five').nth(n).fill(t); await p.getByRole('button', { name: 'Send svaret' }).click(); };
  await write5(p1, ['Pizza', 'Taco', 'Is', 'Sushi', 'Ost']); await write5(p2, ['pizza!', 'Iskrem', 'Suppe', 'Grøt', 'Fisk']);
  await tv.locator('.verdict b').filter({ hasText: '20 % like' }).waitFor();
  const sum = async (g) => Object.values((JSON.parse((await admin(`rom/${code}/spillkveld`)).state).points)[g] || {}).reduce((t, x) => t + x, 0);
  const topp20 = await sum('topp');
  await p1.locator('.merge').getByRole('button', { name: 'Is', exact: true }).click(); await p1.locator('.merge').getByRole('button', { name: 'Iskrem' }).click();
  await tv.locator('.verdict b').filter({ hasText: '40 % like' }).waitFor(); await shot(tv, 'topp-fem');
  assert.equal(await sum('topp') - topp20, 2); // 20 % gir 1 til hver, 40 % gir 2
  await p1.locator('.merge').getByRole('button', { name: 'Is', exact: true }).click(); await p1.locator('.merge').getByRole('button', { name: 'Iskrem' }).click();
  await tv.locator('.verdict b').filter({ hasText: '20 % like' }).waitFor(); assert.equal(await sum('topp'), topp20); await stop();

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
  step('fase 4 for to: Topp fem, Kartet og 20 $-draften');
  await enter('ranking');
  for (const p of [p1, p2]) await p.locator('.sort-row').nth(7).waitFor();
  for (const p of [p1, p2]) await p.getByRole('button', { name: 'Send listen' }).click();
  await tv.locator('.badge b').filter({ hasText: '100 %' }).waitFor();
  await stopAll(p1);
  step('Ranking');
  // Store lister: bytt til en oppgave fra en liste, last TV-en på nytt, og stem den ned
  await enter('ranking');
  const oppgave = async () => JSON.parse((await admin(`rom/${code}/spillkveld`)).state).task;
  let t = await oppgave();
  for (let i = 0; i < 25 && t.type !== 'liste'; i++) {
    const gammel = t.id;
    await menuTap(p1, 'Bytt oppgave');
    for (let j = 0; j < 50 && (t = await oppgave())?.id === gammel; j++) await tv.waitForTimeout(100);
  }
  assert.equal(t.type, 'liste');
  for (const p of [p1, p2]) await p.locator('.sort-row span').filter({ hasText: t.innhold.items[7] }).first().waitFor();
  await tv.reload(); await tv.getByText(t.innhold.tekst).first().waitFor();
  assert.equal((await oppgave()).id, t.id);
  assert(JSON.parse((await admin(`rom/${code}/spillkveld/brukt`)).ranking).includes(t.id));
  for (const p of [p1, p2]) await p.getByRole('button', { name: 'Send listen' }).click();
  await tv.locator('.badge b').filter({ hasText: '100 %' }).waitFor();
  await shot(tv, 'liste-ranking'); await shot(p1, 'mobil-liste');
  await p1.locator('.thumbs button').last().click();
  for (let j = 0; j < 50 && !JSON.parse((await admin(`rom/${code}/spillkveld/sperret`))?.ranking || '[]').includes(t.id); j++) await tv.waitForTimeout(100);
  assert(JSON.parse((await admin(`rom/${code}/spillkveld/sperret`)).ranking).includes(t.id));
  await stopAll(p1);
  step('store lister: trekk, omlasting og 👎');
  // Kjenner du meg?
  const svar = async (p, own, guess) => { for (const [f, n] of [['own', own], ['guess', guess]]) await p.locator(`[data-field=${f}] button`).nth(n).click(); await p.getByRole('button', { name: 'Send svaret' }).click(); };
  await enter('kjenner');
  await p1.getByText('Hva svarer Bo?').waitFor(); await p2.getByText('Hva svarer Ada?').waitFor();
  await shot(p1, 'mobil-kjenner');
  await svar(p1, 0, 2); await p1.reload(); await p1.getByText('Venter på Bo').waitFor(); await tv.reload(); await tv.locator('.side-a .says').filter({ hasText: 'Klar' }).waitFor();
  await svar(p2, 2, 3);
  await tv.locator('.verdict b').filter({ hasText: '50 % treff' }).waitFor(); await tv.getByText('Ada gjettet riktig.').waitFor();
  assert.equal(await tv.getByText('Riktig!').count(), 1); await shot(tv, 'kjenner'); await stopAll(p1);
  step('Kjenner du meg?: treff, poeng og omlasting');
  // Samme hjerne
  const ord = async (p, t) => { await p.locator('.word input').fill(t); await p.getByRole('button', { name: 'Send ordet' }).click(); };
  await enter('hjerne');
  const start2 = await tv.locator('.pair span').allInnerTexts();
  await p1.locator('.word input').fill(start2[0].toUpperCase()); await p1.getByText('Ordet er brukt').waitFor(); assert(await p1.getByRole('button', { name: 'Send ordet' }).isDisabled());
  await ord(p1, '<b>hei</b>'); await p1.getByText('Venter på Bo').waitFor(); assert(!(await tv.locator('body').innerText()).includes('hei'));
  await p1.reload(); await p1.getByText('Venter på Bo').waitFor(); await ord(p2, 'Testord');
  await tv.locator('.pair span').filter({ hasText: 'Testord' }).waitFor(); assert.deepEqual((await tv.locator('.pair span').allInnerTexts()).sort(), ['<b>hei</b>', 'Testord'].sort());
  await shot(tv, 'hjerne'); await shot(p1, 'mobil-hjerne'); await tv.reload(); await tv.getByText('Forsøk 2 av 8').waitFor();
  await ord(p1, 'Bølge'); await ord(p2, 'bølge'); await tv.locator('.verdict').filter({ hasText: '«Bølge» på 2 forsøk' }).waitFor(); await tv.locator('.host.agree').waitFor(); await shot(tv, 'hjerne-ferdig');
  await stopAll(p1); await enter('hjerne');
  for (let i = 1; i <= 8; i++) { await tv.getByText(`Forsøk ${i} av 8`).waitFor(); await ord(p1, 'en' + i); await ord(p2, 'to' + i); }
  await tv.getByText('Ikke samme hjerne i dag').waitFor(); const feil = await sum('hjerne'); await p2.getByRole('button', { name: 'Vi mente det samme sist' }).click(); await tv.getByText('Samme hjerne!').waitFor();
  assert.equal(await sum('hjerne') - feil, 6); // 1 til hver blir 4
  assert.equal(JSON.parse((await admin(`rom/${code}/spillkveld`)).state).stats.hjerne.n, 2); assert.equal(JSON.parse((await admin(`rom/${code}/spillkveld`)).state).stats.hjerne.sum, 200);
  await stopAll(p1);
  step('Samme hjerne: brukte ord, omlasting, klart, åtte forsøk og godkjenning');
  // Halv tegning
  const tegn = async (p, linjer) => { const b = await p.locator('.pad').boundingBox(); for (const l of linjer) { await p.mouse.move(b.x + l[0][0] * b.width, b.y + l[0][1] * b.height); await p.mouse.down(); for (const q of l.slice(1)) await p.mouse.move(b.x + q[0] * b.width, b.y + q[1] * b.height, { steps: 6 }); await p.mouse.up(); } };
  await enter('tegning');
  for (const p of [p1, p2]) await p.locator('.pad').waitFor();
  await tegn(p1, [[[.4, .95], [.3, .3], [.7, .3], [.6, .95]], [[.45, .5], [.5, .55]]]); await p1.getByRole('button', { name: 'Angre' }).click();
  await p1.locator('[aria-label="Farge 2"]').click(); await tegn(p1, [[[.5, .5], [.55, .6]]]);
  await shot(p1, 'mobil-tegning'); assert.equal(await p1.locator('.pad path:not(.mark)').count(), 2);
  for (let j = 0; j < 50 && JSON.parse((await admin(`rom/${code}/spillkveld/tegninger/a`)) || '{"s":[]}').s.length < 2; j++) await tv.waitForTimeout(100);
  await p1.reload(); await p1.locator('.pad path:not(.mark)').nth(1).waitFor({ state: 'attached' }); assert.equal(await tv.locator('.figures').count(), 0);
  await p1.getByRole('button', { name: 'Ferdig', exact: true }).click(); await p1.getByText('Venter på Bo').waitFor();
  await tegn(p2, [[[.4, .05], [.4, .9]], [[.6, .05], [.6, .9]], [[.2, .5], [.8, .5]]]); await p2.getByRole('button', { name: 'Ferdig', exact: true }).click();
  await tv.locator('.figures').waitFor(); assert.equal(await tv.locator('.figures path').count(), 5); await shot(tv, 'tegning');
  await tv.reload(); await tv.locator('.figures path').nth(4).waitFor({ state: 'attached' });
  await stopAll(p1); await enter('tegning'); await p1.locator('.pad').waitFor(); assert.equal(await p1.locator('.pad path:not(.mark)').count(), 0);
  await tegn(p1, [[[.2, .2], [.8, .8]]]); // ingen trykker Ferdig: tiden går ut
  await tv.locator('.figures').waitFor({ timeout: 25000 }); assert.equal(await tv.locator('.figures path').count(), 1); await stopAll(p1);
  step('Halv tegning: angre, farge, omlasting, figur på TV-en, og tiden ute');
  // Midt imellom: Ada gir hint først, Bo neste gang
  await enter('midt');
  const mal = JSON.parse((await admin(`rom/${code}/spillkveld`)).state).midt.mal.a;
  await p2.getByText('Ada skriver et hint').waitFor(); assert.equal(await p2.locator('.flag').count(), 0);
  await p1.locator('.word input').fill('Rundt 20'); await p1.getByText('Tall er ikke lov').waitFor(); assert(await p1.getByRole('button', { name: 'Send hintet' }).isDisabled());
  await p1.reload(); await p1.locator('.word input').fill('<i>Kakao</i>'); await shot(p1, 'mobil-midt'); await p1.getByRole('button', { name: 'Send hintet' }).click();
  await tv.getByText('<i>Kakao</i>').waitFor(); assert.equal(await tv.locator('.flag').count(), 0); await tv.reload(); await tv.getByText('Gjett på mobilen').waitFor();
  await p1.getByText('Nå gjetter Bo').waitFor(); assert.equal(await p1.locator('input[type=range]').count(), 0);
  await p2.locator('input[type=range]').fill(String(mal > 50 ? mal - 10 : mal + 10)); await shot(p2, 'mobil-midt-gjett'); await p2.getByRole('button', { name: 'Send gjetningen' }).click();
  await tv.locator('.verdict b').filter({ hasText: '80 % treff' }).waitFor(); assert.equal(await tv.locator('.flag').count(), 1); await shot(tv, 'midt'); await stopAll(p1);
  await enter('midt'); await p1.getByText('Bo skriver et hint').waitFor(); await p2.locator('.word input').waitFor(); await stopAll(p1);
  step('Midt imellom: hint uten tall, skjult punkt, omlasting, treff, og rollen går på omgang');
  // TV-en åpner siden til et annet spill: samme rom, rett inn i spillet
  await tv.goto(URL_.replace('?', 'hvem-av-oss/?'));
  await tv.locator('.game-home h1').filter({ hasText: 'Hvem av oss?' }).waitFor();
  await p1.getByText('Hvem av oss? starter når alle er klare').waitFor();
  assert.equal(await tv.title(), 'Hvem av oss?'); await shot(tv, 'spillside');
  await klar(duo); await p1.locator('.choice').nth(1).waitFor(); await noButtons(tv);
  for (const p of duo) await p.locator('.choice').nth(0).click();
  await tv.locator('.host.agree').waitFor(); await noButtons(tv);
  step('egen adresse per spill, i samme rom');
  await p2.getByRole('button', { name: 'Meny', exact: true }).click(); await p2.getByRole('button', { name: 'Avslutt rommet for alle' }).click(); await p2.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click();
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
  await p3.reload(); await join_(p3, '1210', 'Cy'); await p3.getByText('Alle plassene er tatt').waitFor();
  const tv2 = await open(1600, 900); await lock(tv2); await tv2.getByText('virker ikke på denne skjermen').waitFor();
  step('fast rom: fremmed mobil og fremmed TV avvises');
  await enter('men');
  await p1.locator('.choice').nth(0).click(); await p2.locator('.choice').nth(0).click();
  await tv.locator('.verdict').waitFor();
  await stopAll(p1);
  await menuTap(p1, 'Lukk rommet på TV-en', true); await tv.locator('.pin-input').waitFor();
  await lock(tv); await score(p1);
  await tv.getByText('Dere er enige 1 av 1 ganger').waitFor();
  await stopAll(p1);
  assert.equal(JSON.parse(await admin('rom/1210/spillkveld/brukt/men')).length, 1);
  step('fast rom: stilling og brukte oppgaver huskes etter lukking');
  // Plassene fra før spillene ble delt opp gjelder fortsatt: samme rom, gammel øktnøkkel.
  for (const p of [tv, p1]) { await p.evaluate(() => { const k = 'spill-session-v1'; localStorage.setItem('uenig-session-v1', localStorage.getItem(k)); localStorage.removeItem(k); }); await p.reload(); }
  await tv.locator('.seat-a').filter({ hasText: 'Ada' }).waitFor(); await p1.getByText('Du er med').waitFor();
  step('fast rom: plassene fra før oppdelingen gjelder fortsatt');
  await menuTap(p1, 'Frigjør plassen til Bo', true);
  await p2.getByText('ikke lenger en plass').waitFor();
  await join_(p3, '1210', 'Bo'); await p3.getByText('Når alle er klare').waitFor();
  await p1.getByRole('button', { name: 'Meny', exact: true }).click(); await p1.getByRole('button', { name: 'Vi har byttet TV' }).click(); await p1.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click();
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
  await big.getByText('2 av 3 har stemt').waitFor(); assert.equal(await big.locator('.games .pips em').count(), 0); await shot(big, 'avstemning'); await shot(ph[2], 'mobil-stem');
  await ph[2].locator('[data-vote=flagg]').click();
  const bigStart = (g) => enter(g, big, bigPhones), bigStop = () => stopAll(ph[0]);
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
  await klar(ph); await big.locator('.foot .wait').filter({ hasText: 'Di' }).waitFor(); assert.equal(await big.locator('.foot .wait').count(), 1);
  // Den som kom til midt i runden, melder seg klar sammen med de andre.
  await klar([late]); await late.locator('.choice').nth(1).waitFor();
  const all = [...ph, late]; bigPhones = all;
  for (const p of all) await p.locator('.choice').nth(1).click();
  await big.locator('.host.agree').waitFor();
  // Ut til oversikten etter runden: ny avstemning. Uavgjort trekkes.
  await stopAll(all[0]); await klar(all); await all[3].locator('.ballot').waitFor();
  for (const [n, p] of all.entries()) await p.locator(`[data-vote=${n % 2 ? 'dom' : 'teller'}]`).click();
  await all[0].locator('.choice').first().waitFor(); assert.match(await big.locator('.game-name').innerText(), /Hverdagsdomstolen|Teller det/);
  await stopAll(ph[0]);
  step('tre spillere, opptelling, og en fjerde som er med fra neste runde');
  await bigStart('dom');
  for (const [n, p] of all.entries()) await p.locator('.choice').nth(n < 3 ? 0 : 1).click();
  await big.locator('.verdict').filter({ hasText: '3 mot 1' }).waitFor(); await bigStop();
  await bigStart('hvem');
  await late.locator('.choice').nth(3).waitFor(); assert.equal(await late.locator('.choice').count(), 4);
  for (const p of all) await p.locator('.choice').nth(2).click();
  await big.locator('.host.agree').waitFor(); await bigStop();
  await enter('hjerne', big, bigPhones);
  const skriv = async (words) => { for (const [n, p] of all.entries()) { await p.locator('.word input').fill(words[n]); await p.getByRole('button', { name: 'Send ordet' }).click(); } };
  const poeng = async () => Object.values(JSON.parse(await admin(`rom/${bigCode}/spillkveld/state`)).points.hjerne);
  await skriv(['zbil', 'Zbiler', 'zkatt', 'zhund']);
  await big.getByText('Forsøk 2 av 8').waitFor(); assert.deepEqual(await poeng(), [1, 1, 0, 0]);
  await skriv(['zsjokolade', 'zsjokolade', 'Zsjokolade', 'zsjokolde']);
  await big.locator('.host.agree').waitFor(); assert.deepEqual(await poeng(), [5, 5, 4, 4]);
  step('Samme hjerne med fire: poeng underveis, bøyning og skrivefeil, og alle må treffe');
  // Samme spill fortsetter, også etter en titt på stillingen.
  await klar(all); await all[0].locator('.word input').waitFor();
  await skriv(['zfjell', 'zfjell', 'zfjell', 'zfjell']); await big.locator('.host.agree').waitFor();
  await score(all[0], big); await klar(all); await all[0].locator('.word input').waitFor(); await bigStop();
  step('flere runder av samme spill til man går ut i menyen');
  // Svarer ikke ordboka, spilles det videre, og ordene må være helt like.
  for (const p of all) await p.route('https://ord.uib.no/**', (r) => r.fulfill({ status: 500, body: '' }));
  await big.context().route('https://ord.uib.no/**', (r) => r.fulfill({ status: 500, body: '' }));
  await big.route('https://ord.uib.no/**', (r) => r.fulfill({ status: 500, body: '' }));
  await enter('hjerne', big, bigPhones);
  await skriv(['zbil', 'zbiler', 'zbil', 'zbil']); await big.getByText('Forsøk 2 av 8').waitFor();
  await skriv(['zsol', 'zsol', 'zsol', 'zsol']); await big.locator('.host.agree').waitFor(); await bigStop();
  step('ordboka svarer ikke: bare helt like ord');
  // Overrask oss fortsetter med nye tilfeldige spill, ikke tilbake til avstemningen.
  await klar(all); for (const p of all) await p.locator('[data-vote=mix]').click();
  await big.locator('.round, .ranking').first().waitFor();
  for (let i = 0; i < 3; i++) {
    await menuTap(all[0], 'Bytt oppgave'); await big.locator('.round, .ranking').first().waitFor();
    assert.equal(await big.locator('.games').count(), 0);
  }
  await bigStop(); await klar(all); await all[0].locator('.ballot').waitFor();
  assert.equal(await big.locator('.games .pips em').count(), 0);
  for (const p of all) await p.locator('[data-vote=dom]').click();
  await big.locator('.round').waitFor();
  for (let i = 0; i < 3; i++) {
    for (const p of all) await p.locator('.choice').nth(0).click();
    await big.locator('.verdict').waitFor(); await klar(all); await big.locator('.verdict').waitFor({ state: 'detached' });
    assert.match(await big.locator('.game-name').innerText(), /Hverdagsdomstolen/);
  }
  await bigStop();
  step('Overrask oss og tre runder på rad, og ut igjen via menyen');
  await bigStart('forsvarer');
  await Promise.any(all.map((p) => p.getByRole('button', { name: 'Ferdig', exact: true }).click()));
  await big.locator('.side').nth(3).waitFor(); for (const p of all) await p.getByText(/Ble du overbevist|Nå dømmer de andre/).waitFor();
  const judges = [];
  for (const p of all) { await p.getByText(/Ble du overbevist|Du er (for|mot)/).waitFor(); if (await p.locator('.choice').count()) judges.push(p); }
  assert.equal(judges.length, 3);
  for (const [n, p] of judges.entries()) await p.locator('.choice').nth(n ? 0 : 1).click();
  await big.locator('.verdict').filter({ hasText: 'Overbevist: 2, Ikke overbevist: 1' }).waitFor(); await bigStop();
  await bigStart('enig');
  for (const [n, p] of all.entries()) { await p.locator('[data-field=own] button').nth([2, 4, 6, 8][n]).click(); await p.locator('[data-field=guess] button').nth(6).click(); await p.getByRole('button', { name: 'Send svaret' }).click(); }
  await big.locator('.verdict').filter({ hasText: '6 mellom høyeste og laveste' }).waitFor();
  // Snittet av de andre: 6, 5,33, 4,67 og 4
  assert.deepEqual((await big.locator('.side p:last-child').allInnerTexts()).map((t) => Number(t.match(/(\d) poeng/)[1])), [4, 3, 3, 1]);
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
  await bigStart('kjenner');
  for (const [n, p] of all.entries()) { for (const [f, k] of [['own', n], ['guess', (n + 1) % 4]]) await p.locator(`[data-field=${f}] button`).nth(k).click(); await p.getByRole('button', { name: 'Send svaret' }).click(); }
  await big.locator('.verdict b').filter({ hasText: '100 % treff' }).waitFor(); await shot(big, 'fire-kjenner'); await bigStop();
  await bigStart('hjerne');
  for (const [n, p] of all.entries()) { await p.locator('.word input').fill(n < 3 ? 'Flertall' : 'Alene'); await p.getByRole('button', { name: 'Send ordet' }).click(); }
  // Tre av fire er ikke nok: alle må treffe.
  await big.getByText('Forsøk 2 av 8').waitFor(); assert.equal(await big.locator('.verdict').count(), 0);
  for (const p of all) { await p.locator('.word input').fill('Enighet'); await p.getByRole('button', { name: 'Send ordet' }).click(); }
  await big.getByText('«Enighet» på 2 forsøk').waitFor(); await shot(big, 'fire-hjerne'); await bigStop();
  await bigStart('tegning');
  for (const p of all) { await p.locator('.pad').waitFor(); const b = await p.locator('.pad').boundingBox(); await p.mouse.move(b.x + 80, b.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 150, { steps: 5 }); await p.mouse.up(); await p.getByRole('button', { name: 'Ferdig', exact: true }).click(); }
  await big.locator('.figures figure').nth(1).waitFor(); assert.equal(await big.locator('.figures path').count(), 4); await shot(big, 'fire-tegning'); await bigStop();
  await bigStart('midt');
  await all[0].locator('.word input').fill('Et hint'); await all[0].getByRole('button', { name: 'Send hintet' }).click();
  for (const p of all.slice(1)) { await p.locator('input[type=range]').waitFor(); await p.getByRole('button', { name: 'Send gjetningen' }).click(); }
  await big.locator('.line .guess').nth(2).waitFor(); await shot(big, 'fire-midt'); await bigStop();
  step('fire spillere: Kjenner du meg?, Samme hjerne, Halv tegning og Midt imellom');
  await bigStart('ranking');
  for (const p of all) { await p.locator('.sort-row').nth(7).waitFor(); await p.getByRole('button', { name: 'Send listen' }).click(); }
  await big.locator('.ends').filter({ hasText: '100 % like' }).waitFor();
  assert.equal(await big.locator('.list').count(), 4);
  assert.equal(await ph[0].getByRole('button', { name: 'Ett bytte' }).count(), 0);
  await ph[0].getByRole('button', { name: 'Ny sjanse' }).click();
  await ph[0].locator('.sort-row').nth(0).press('ArrowDown');
  for (const p of all) await p.getByRole('button', { name: 'Send listen' }).click();
  await big.getByText('Ada flyttet seg mest.').waitFor();
  await ph[0].getByRole('button', { name: 'Største krangel' }).click(); await big.locator('.ends').filter({ hasText: 'sekunder' }).waitFor();
  await shot(big, 'fire-lister'); await bigStop();
  // Auksjon med fire
  await bigStart('auksjon');
  // Førstemann til å by: alle kan by samtidig, og tingen selges av seg selv.
  for (const p of all) await p.locator('.choice.pass').waitFor();
  await all[2].getByRole('button', { name: 'By 1 $' }).click(); await all[2].getByText('Du leder').waitFor();
  await all[0].getByRole('button', { name: 'By 2 $' }).click(); await all[2].getByRole('button', { name: 'By 3 $' }).waitFor();
  await big.getByText(/Solgt om/).waitFor(); await big.getByText(/Ada fikk .* for 2 \$\./).waitFor();
  for (let n = 0; n < 200 && !(await big.getByText('Hvem vant? Diskuter.').count()); n++) {
    for (const [k, p] of all.entries()) if (await p.locator('.choice.pass').count()) { const b = p.getByRole('button', { name: /^By / }); await ((await b.count()) && (n + k) % 3 ? b : p.locator('.choice.pass')).click({ timeout: 1500 }).catch(() => {}); }
    if (n === 4) await shot(big, 'fire-auksjon');
    await big.waitForTimeout(60);
  }
  await big.getByText('Hvem vant? Diskuter.').waitFor();
  assert.equal(await big.locator('.teams .picks li:not(.empty)').count(), 16); await bigStop();
  step('fire spillere: 20 $-draften');
  // En som går midt i en runde, stopper ikke de andre.
  await bigStart('men');
  for (const p of ph) await p.locator('.choice').nth(0).click();
  await big.locator('.side-c .says').filter({ hasText: 'Klar' }).waitFor();
  assert.equal(await big.locator('.verdict').count(), 0);
  await late.getByRole('button', { name: 'Meny', exact: true }).click(); await late.locator('.drawer').getByRole('button', { name: 'Gå ut' }).click(); await late.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click();
  await big.locator('.host.agree').waitFor(); await bigStop();
  bigPhones = ph; await score(ph[0], big); await noButtons(big); assert.equal(await big.locator('.points p').count(), 3);
  await shot(big, 'fire-stilling');
  step('fire spillere: rangering med vrier, og en som går midt i en runde');
  // Åtte plasser, den niende avvises
  await stopAll(ph[0]);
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
