// Egen modus, lagrede pakker og 👍/👎 med TV og mobiler mot Firebase-emulatoren: npm run e2e:egen. SHOTS=<mappe> lagrer skjermbilder.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { GAMES } from '../../felles/packs.js';
import { pageFor } from '../../felles/sider.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  let path = normalize(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '').replace(/^spill\//, '') || 'index.html';
  const game = GAMES.find((g) => path === g.mappe + '/');
  if (game) path = 'index.html';
  try { const raw = await readFile(join(root, path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' }); res.end(game ? pageFor(game, raw.toString()) : raw); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/spill/`;
const admin = async (path) => (await (await fetch(`http://127.0.0.1:9000/${path}.json?ns=demo-minigames-default-rtdb`, { headers: { Authorization: 'Bearer owner' } })).json());
const browser = await chromium.launch(), problems = [], shots = process.env.SHOTS;
const open = async (w, h, path, q = '') => { const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => problems.push(e.message)); await p.goto(`${base}${path}?emu${q}`); return p; };
const shot = (p, n) => (shots ? p.waitForTimeout(700).then(() => p.screenshot({ path: join(shots, n + '.png') })) : null);
const step = (t) => console.log('ok  ' + t);
const join_ = async (p, code, name) => { await p.fill('.code-input', code); await p.fill('.name-input', name); await p.getByRole('button', { name: 'Bli med' }).click(); await p.getByText('Du er med').waitFor(); };
const klar = async (ph) => { for (const p of ph) { const b = p.locator('.choice.ready'); await b.waitFor(); if (await b.getAttribute('aria-pressed') !== 'true') await b.click(); } };
const noButtons = async (t) => assert.deepEqual((await t.locator('.host button').allInnerTexts()).filter((x) => x !== 'Fullskjerm'), []);
const menuTap = async (p, label, sure) => { await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.locator('.drawer').getByRole('button', { name: label }).click(); if (sure) await p.locator('.drawer').getByRole('button', { name: 'Trykk igjen' }).click(); };
const room = async (names, men) => {
  const tv = await open(1600, 900, 'egen/', `&men=${men}`);
  await tv.getByRole('button', { name: 'Lag rom' }).click();
  const code = (await tv.locator('.code-big').innerText()).trim(), ph = [];
  for (const n of names) { const p = await open(390, 844, ''); await join_(p, code, n); ph.push(p); }
  return { tv, code, ph };
};
const length = async (ph, id) => { await klar(ph); for (const p of ph) await p.locator(`[data-length=${id}]`).click(); for (const p of ph) await p.locator('.write input').first().waitFor(); };
let nr = 0;
const fill = async (p, tag, text) => { const n = await p.locator('.write input').count(); for (let i = 0; i < n; i++) await p.locator('.write input').nth(i).fill(text ? text(i) : `${tag} tekst ${++nr}`); return n; };
const sendIn = (p) => p.getByRole('button', { name: /^Send inn/ }).click();
/** Spiller én runde: alle svarer. Gir oppgaveteksten. */
const sett = new Set();
const play = async ({ tv, ph }) => {
  await tv.locator('.verdict').waitFor({ state: 'detached' }); await tv.locator('.round .question h1').waitFor();
  const t = await tv.locator('.question h1').innerText(), g = await tv.locator('.game-name').innerText();
  assert.equal(await tv.locator('.by').count(), 0, 'forfatteren vises ikke før runden er over');
  await noButtons(tv);
  if (g.startsWith('Forsvareren')) {
    // Bare den som forsvarer, har knappen. Ikke la klikk fra de andre bli hengende til neste gang.
    for (let i = 0, ferdig = false; i < 100 && !ferdig; i++) { for (const p of ph) { const k = p.getByRole('button', { name: 'Ferdig', exact: true }); if (!ferdig && await k.count()) { await k.click(); ferdig = true; } } if (!ferdig) await tv.waitForTimeout(100); }
    await tv.locator('.sides').waitFor(); for (const p of ph) await p.getByText(/Ble du overbevist|Nå dømmer/).waitFor(); }
  else if (/^(Hvor enig|Hva må du ha)/.test(g)) {
    // Svaret sendes fra et skjema, og forfatteren skal ikke vises før begge har svart.
    for (const [i, p] of ph.entries()) {
      if (g.startsWith('Hvor enig')) for (const f of ['own', 'guess']) await p.locator(`[data-field=${f}] button`).nth(5 + i).click();
      else await p.fill('.price-input', String(1000 * (i + 1)));
      await p.getByRole('button', { name: 'Send svaret' }).click();
      if (i < ph.length - 1) { await p.getByText('Venter på').waitFor(); assert.equal(await tv.locator('.by').count(), 0); }
    }
    // Med to spillere har prisspillet et steg til: gjett hva den andre svarte.
    if (ph.length === 2 && g.startsWith('Hva må du ha')) {
      await tv.getByText('Nå gjetter dere hva den andre svarte.').waitFor();
      assert.equal(await tv.locator('.by').count(), 0);
      for (const [i, p] of ph.entries()) {
        await p.getByText(/Nå gjetter du hva/).waitFor();
        await p.fill('.price-input', String(2000 - 1000 * i));
        await p.getByRole('button', { name: 'Send svaret' }).click();
      }
    }
    sett.add(g.split(',')[0]);
    await shot(tv, 'egen-' + (g.startsWith('Hvor') ? 'enig' : 'pris'));
  } else for (const p of ph) await p.locator('.choices .choice').first().waitFor();
  for (const p of ph) if (await p.locator('.choices .choice').count()) await p.locator('.choices .choice').first().click();
  await tv.locator('.verdict .by').waitFor();
  return { t, g, by: await tv.locator('.by').innerText() };
};
const R = { tv: null, ph: null };
try {
  // Kort, n = 2, to spillere
  let r = await room(['Ada', 'Bo'], 2);
  await length(r.ph, 'kort'); const [p1, p2] = r.ph, tv = r.tv;
  assert.equal(await p1.locator('.write input').count(), 3 + 3 + 3);
  await p1.locator('.write input').nth(0).fill('Ada halv'); await tv.locator('.writing li').nth(0).getByText('1 av 9').waitFor();
  const tvText = await tv.locator('body').innerText(); assert(!tvText.includes('Ada halv'));
  // Bytt spill, og utkastet tåler omlasting
  const before = await p1.locator('.field-head b').nth(0).innerText(); await p1.locator('.field-head .link').nth(0).click(); assert.notEqual(await p1.locator('.field-head b').nth(0).innerText(), before);
  assert((await p1.locator('.field-head b').allInnerTexts()).every((x) => !x.startsWith('Men')));
  await p1.reload(); await p1.locator('.write input').nth(0).waitFor(); assert.equal(await p1.locator('.write input').nth(0).inputValue(), 'Ada halv');
  await shot(p1, 'egen-skriv'); await shot(tv, 'egen-skriv-tv');
  assert(await p1.getByRole('button', { name: /^Send inn/ }).isDisabled());
  const evil = '<img src=x onerror="window.__xss=1">';
  await fill(p1, 'Ada', (i) => (i === 0 ? evil : `Ada nr ${i}`)); await sendIn(p1); await p1.getByText('Sendt').waitFor();
  // Like tekster hos en selv og hos andre
  await fill(p2, 'Bo', (i) => (i === 1 ? 'Bo nr 0' : `Bo nr ${i}`)); await p2.getByText('Noen har skrevet det samme').first().waitFor(); assert(await p2.getByRole('button', { name: /^Send inn/ }).isDisabled());
  await p2.locator('.write input').nth(1).fill('ADA nr 1!'); await sendIn(p2);
  await p2.getByText('Noe må endres').waitFor(); await p2.getByText('Noen har skrevet det samme').first().waitFor();
  await p2.locator('.write input').nth(1).fill('Bo helt ny'); 
  // De andre mobilene kan ikke lese det som er skrevet
  assert.equal(await p2.evaluate(async (c) => { const m = await import('./felles/sync.js'); try { await m.readOwn(c, 'a'); return 'lest'; } catch (e) { return 'nektet'; } }, r.code), 'nektet');
  await tv.reload(); await tv.locator('.writing').waitFor();
  await sendIn(p2);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const x = await play(r); seen.push(x); assert.match(x.g, new RegExp(`runde ${i + 1} av 6`));
    if (x.t.includes('<img')) { assert.equal(await tv.locator('.question img').count(), 0); assert.equal(await p1.locator('.ask img').count(), 0); }
    if (i === 0) { await shot(tv, 'egen-runde'); await tv.reload(); await tv.locator('.verdict .by').waitFor(); await p1.reload(); await p1.locator('.choice.ready').waitFor(); }
    if (i === 2) { // stopp og fortsett
      await menuTap(p1, 'Til oversikten'); await p1.getByText('Du er med', { exact: true }).waitFor(); await klar(r.ph); for (const p of r.ph) { await p.locator('[data-vote=egen]').filter({ hasText: 'Fortsett egen modus' }).click(); }
    } else await klar(r.ph);
  }
  const all = await Promise.all([tv, p1, p2].map((p) => p.evaluate(() => window.__xss))); assert(all.every((x) => x === undefined), 'HTML kjøres aldri');
  assert.equal(new Set(seen.map((x) => x.t)).size, 6); assert.equal(seen.filter((x) => x.g.startsWith('Men')).length, 2);
  assert(seen.filter((x) => x.g.startsWith('Men')).every((x) => /Fordelen er fra (Ada|Bo), ulempen fra (Ada|Bo)\./.test(x.by) && x.t.includes(', men ')));
  assert(seen.filter((x) => !x.g.startsWith('Men')).every((x) => /Skrevet av (Ada|Bo)\./.test(x.by)));
  await p1.getByText('Alle rundene er spilt').waitFor();
  const igjen = (await tv.locator('.lede').innerText()); assert.match(igjen, /^6 ubrukte/); // 2 oppgaver + 4 Men
  const body = await tv.locator('body').innerText(); for (const t of ['Ada nr', 'Bo nr']) assert(!body.includes(t), 'ubrukte vises ikke');
  step('kort, n = 2: skjult skriving, like tekster, omlasting, HTML som tekst, stopp og fortsett');

  // Lagre som pakke, og spill resten
  await p1.fill('.pack-form input', 'Vår kveld'); await p1.getByRole('button', { name: 'Lagre pakke' }).click();
  const kode = (await p2.locator('.pack-code').innerText()).trim(); assert.match(kode, /^[A-HJKMNP-Z]{10}$/); await shot(tv, 'egen-ferdig');
  const pk = await admin('pakker/' + kode); assert.equal(pk.navn, 'Vår kveld'); assert(!pk.innhold.includes('"by"')); assert.equal(JSON.parse(pk.innhold).o.length, 6); assert.equal(JSON.parse(pk.innhold).f.length, 6);
  await p2.getByRole('button', { name: /Spill flere runder/ }).click();
  for (let i = 0; i < 6; i++) { await play(r); await klar(r.ph); }
  await p1.getByText('Alle rundene er spilt').waitFor(); assert.equal(await p1.getByRole('button', { name: /Spill flere/ }).count(), 0);
  assert.equal(await admin(`egne/${r.code}/a`), null, 'arkene er ryddet bort');
  await p1.getByRole('button', { name: 'Avslutt egen modus' }).click(); await p1.getByRole('button', { name: 'Trykk igjen' }).click(); await p1.getByText('Du er med', { exact: true }).waitFor();
  assert.equal(await admin(`egne/${r.code}`), null);
  step('flere runder fra det ubrukte, pakke med kode, og rydding');

  // Pakken i et annet rom, på andre enheter, n = 0: nok til alt, ingenting å skrive
  const b = await room(['Cy', 'Di'], 0);
  await klar(b.ph); await b.ph[0].fill('.pack-input', 'feil'); await b.ph[0].getByRole('button', { name: 'Bruk' }).click(); await b.ph[0].getByText('ti bokstaver').waitFor();
  await b.ph[0].fill('.pack-input', kode.toLowerCase()); await b.ph[0].getByRole('button', { name: 'Bruk' }).click(); await b.tv.getByText('Vår kveld').waitFor(); await shot(b.tv, 'egen-lengde');
  for (const p of b.ph) await p.locator('[data-length=kort]').click();
  // 6 × 1,5 = 9 oppgaver, 6 fra pakken: to hver
  await b.ph[0].locator('.write input').nth(1).waitFor(); assert.equal(await b.ph[0].locator('.write input').count(), 2);
  for (const [i, p] of b.ph.entries()) { await fill(p, 'Pakke' + i); await sendIn(p); }
  const first = await play(b); assert(!first.g.startsWith('Men'));
  // 👎 fra én av to sperrer
  if (first.by.includes('en pakke')) { await b.ph[0].getByRole('button', { name: 'Dårlig oppgave' }).click(); await b.ph[0].locator('.thumbs .on').waitFor(); for (let i = 0; i < 40 && !(await admin(`rom/${b.code}/spillkveld/sperret/egen`)); i++) await b.tv.waitForTimeout(100); assert.equal(JSON.parse(await admin(`rom/${b.code}/spillkveld/sperret/egen`)).length, 1); }
  await klar(b.ph);
  for (let i = 1; i < 6; i++) { const x = await play(b); assert(!x.g.startsWith('Men')); await klar(b.ph); }
  await b.ph[0].getByText('Alle rundene er spilt').waitFor();
  step('pakke brukt i et annet rom, n = 0, og 👎');

  // 👎 på en innebygd oppgave
  await b.ph[0].getByRole('button', { name: 'Avslutt egen modus' }).click(); await b.ph[0].getByRole('button', { name: 'Trykk igjen' }).click();
  await klar(b.ph); for (const p of b.ph) await p.locator('[data-vote=dom]').click();
  for (const p of b.ph) await p.locator('.choices .choice').first().click();
  await b.tv.locator('.verdict').waitFor(); await b.ph[1].getByRole('button', { name: 'Bra oppgave' }).click(); await b.ph[0].getByRole('button', { name: 'Dårlig oppgave' }).click();
  for (let i = 0; i < 40 && !(await admin(`rom/${b.code}/spillkveld/sperret/dom`)); i++) await b.tv.waitForTimeout(100);
  const sperret = JSON.parse(await admin(`rom/${b.code}/spillkveld/sperret/dom`)); assert.equal(sperret.length, 1); assert.deepEqual(sperret, JSON.parse(await admin(`rom/${b.code}/spillkveld/brukt/dom`)));
  await b.ph[0].getByRole('button', { name: 'Dårlig oppgave' }).click(); // angrer
  for (let i = 0; i < 40 && (await admin(`rom/${b.code}/spillkveld/sperret/dom`)) !== '[]'; i++) await b.tv.waitForTimeout(100);
  assert.equal(await admin(`rom/${b.code}/spillkveld/sperret/dom`), '[]');
  step('👎 på innebygd oppgave sperrer, og kan angres');

  // Middels, n = 3, fire spillere. Én går før de har sendt, én etter.
  const c = await room(['Ed', 'Fi', 'Gu', 'Ha'], 3);
  await length(c.ph, 'middels'); assert.equal(await c.ph[0].locator('.write input').count(), 4 + 4 + 4);
  for (const i of [0, 1, 2]) { await fill(c.ph[i], 'M' + i); await sendIn(c.ph[i]); await c.ph[i].getByText('Sendt').waitFor(); }
  for (const i of [2, 3]) { await menuTap(c.ph[i], 'Gå ut', true); }
  const four = { tv: c.tv, ph: c.ph.slice(0, 2) }, txt = [];
  for (let i = 0; i < 12; i++) { const x = await play(four); txt.push(x); await klar(four.ph); }
  assert.equal(txt.filter((x) => x.g.startsWith('Men')).length, 3); assert.equal(new Set(txt.map((x) => x.t)).size, 12);
  await c.ph[0].getByText('Alle rundene er spilt').waitFor();
  step('middels, n = 3: fire skriver, to går, og resten spiller alle tolv');

  // Lang, n = 4, fire spillere: riktig antall felt og full lengde
  const d = await room(['I', 'J', 'K', 'L'], 4);
  await length(d.ph, 'lang'); assert.equal(await d.ph[0].locator('.write input').count(), 6 + 5 + 5);
  for (const [i, p] of d.ph.entries()) { await fill(p, 'L' + i); await sendIn(p); }
  for (let i = 0; i < 18; i++) { const x = await play(d); assert.match(x.g, new RegExp(`runde ${i + 1} av 18`)); await klar(d.ph); }
  await d.tv.getByText('Alle rundene er spilt').waitFor();
  assert.equal(sett.size, 2, 'Hvor enig? og Hva må du ha? har vært med');
  step('lang, n = 4: fire spillere og atten runder');
  assert.deepEqual(problems, []);
  console.log('EGEN OK');
} catch (e) {
  for (const x of browser.contexts()) for (const p of x.pages()) console.log('---', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 220));
  console.log(problems.join('\n'));
  throw e;
} finally { await browser.close(); server.close(); }
