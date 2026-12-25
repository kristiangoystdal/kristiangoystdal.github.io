// Spillmotorene i Spillkveld, kjørt med mange tilfeldige spill. Utfyller spill/firebase/e2e/logikk.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../../spill/felles/rank.js';
import * as T from '../../spill/felles/turn.js';
import * as M from '../../spill/felles/midt.js';
import * as D from '../../spill/felles/tegn.js';
import * as E from '../../spill/felles/egen.js';
import * as K from '../../spill/felles/trekk.js';
import * as H from '../../spill/felles/hjerne.js';
import { GAMES, REGLER, TASKS } from '../../spill/felles/packs.js';
import { rng } from '../../arena/kjerne.js';

const seter = (n) => 'abcdefgh'.slice(0, n).split('');
const pakke = (spill) => { const n = K.pakkeNavn(spill); return n ? JSON.parse(readFileSync(new URL(`../../spill/felles/pakker/${n}.json`, import.meta.url))) : []; };

for (const g of GAMES) {
  test(`${g.navn}: har regler, hjelpetekst${g.egen || g.hjerne ? '' : ' og nok oppgaver'}`, () => {
    assert(g.hjelp && g.mappe); assert(REGLER[g.id] && REGLER[g.id].length, 'mangler regler');
    if (g.egen) return;
    for (const par of [true, false]) {
      const alle = K.utvalg(g.id, pakke(g.id), par);
      assert(alle.length >= 10, `bare ${alle.length} oppgaver`);
      assert.equal(new Set(alle.map((t) => t.id)).size, alle.length, 'like id-er');
    }
    assert(K.juleutvalg(g.id).length, 'mangler juleoppgaver');
  });
}
test('adressene og id-ene er unike', () => {
  for (const felt of ['id', 'mappe', 'navn']) assert.equal(new Set(GAMES.map((g) => g[felt])).size, GAMES.length, felt);
  assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length);
});
test('auksjon: tusen tilfeldige spill slutter riktig, uten at penger blir borte', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const r = rng(seed), n = 2 + (seed % 7);
    let a = T.newGame(seter(n), r);
    for (let i = 0; !T.isDone(a); i++) {
      assert(i < 2000, 'auksjonen tar aldri slutt');
      const kan = a.order.filter((s) => T.canMove(a, s));
      if (!kan.length) { const solgt = T.sold(a); assert(solgt, 'ingen kan gjøre noe (frø ' + seed + ')'); a = solgt; continue; }
      const s = kan[Math.floor(r() * kan.length)], min = (a.high ? a.high.amount : 0) + 1, maks = T.maxBid(a, s);
      const neste = T.move(a, s, maks >= min && r() < 0.6 ? min + Math.floor(r() * Math.min(3, maks - min + 1)) : 'pass');
      assert(neste, 'lovlig trekk ble avvist');
      a = r() < 0.02 && a.order.length > 2 ? T.without(neste, neste.order[0]) : neste;
    }
    for (const s of a.order) {
      assert(a.money[s] >= 0); assert(a.teams[s].length <= a.per);
      assert.equal(a.money[s] + a.teams[s].reduce((t, x) => t + x.price, 0), T.MONEY);
    }
  }
});
test('rangering: lister, likhet og poeng holder seg innenfor', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed), lister = [R.shuffled(r), R.shuffled(r), R.shuffled(r)], [a, b] = lister;
    assert.equal(R.similarity(a, a), 100); assert.equal(R.similarity(a, b), R.similarity(b, a));
    assert(R.similarity(a, b) >= 0 && R.similarity(a, b) <= 100);
    assert.equal(R.similarity(a, a.slice().reverse()), 0);
    for (const l of lister) { const p = R.nearAverage(l, lister); assert(p >= 0 && p <= 4); }
    for (const l of [R.consensus(lister), R.move(a, seed % 8, (seed * 3) % 8)]) assert.deepEqual(l.slice().sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  }
});
test('midt imellom: hel runde for 2–8, og poeng mellom 0 og 4', () => {
  for (let n = 2; n <= 8; n++) {
    const p = seter(n); let m = M.ny('a', rng(n));
    assert(m.mal.a >= 5 && m.mal.a <= 95); assert.deepEqual(M.svarer(m, p), ['a']);
    m = M.neste(m, { a: 'Et hint' }); assert.deepEqual(M.svarer(m, p), p.slice(1));
    m = M.neste(m, Object.fromEntries(p.slice(1).map((s, i) => [s, { a: i * 14 }])));
    const [rad] = M.fasit(m).rader;
    for (const x of [...M.gjettepoeng(rad.mal, rad.gjett), M.giverpoeng(rad.mal, rad.gjett)]) assert(x >= 0 && x <= 4);
  }
  assert.equal(M.feil('42 meter'), 'tall'); assert.equal(M.feil('  '), 'tom'); assert.equal(M.nesteGiver(['a', 'b'], 'b'), 'a');
});
test('halv tegning: alle får en del, og banen er trygg', () => {
  for (let n = 2; n <= 8; n++) for (let seed = 1; seed < 20; seed++) {
    const g = D.grupper(seter(n), rng(seed));
    assert.deepEqual(g.flat().sort(), seter(n));
  }
  assert.equal(D.bane([0, 1, 2]), 'M1 2h.1'); assert.equal(D.bane([0, 1, 2, 3, 4]), 'M1 2L3 4');
});
test('egen modus: utdeling og lengde for alle antall', () => {
  for (const l of E.LENGDER) for (let n = 2; n <= 8; n++) for (let men = 0; men <= l.men; men++) {
    const krav = E.antall(l.id, men, n);
    assert(krav.o * n >= (l.runder - men) * 1.5 - 0.001); assert(men === 0 || krav.f * n >= n * (men + 1) - n);
    const del = E.delUt(seter(n), krav.o, rng(n));
    assert(Object.values(del).every((x) => x.length === krav.o && x.every((s) => E.SPILL.includes(s))));
  }
  assert.equal(E.velgLengde([]), 'middels'); assert.equal(E.velgLengde(['lang', 'lang', 'kort']), 'lang');
});
test('samme hjerne: tilfeldige runder for 2–8 slutter alltid', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed), p = seter(2 + (seed % 7)); let h = H.ny(['Start', 'Slutt']);
    while (!h.ferdig) h = H.neste(h, Object.fromEntries(p.map((s) => [s, 'ord' + h.steg + '-' + Math.floor(r() * 3)])), r);
    assert(h.historie.length <= H.MAKS);
    assert.equal(h.klart, new Set(Object.values(h.historie.at(-1).svar)).size === 1);
  }
});
