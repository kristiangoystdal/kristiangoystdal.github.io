import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../felles/turn.js';
import * as H from '../../felles/hjerne.js';
import * as O from '../../felles/ord.js';
import * as M from '../../felles/midt.js';
import * as D from '../../felles/tegn.js';
import { GAMES, TASKS } from '../../felles/packs.js';
import * as F from '../../felles/forms.js';
import * as P from '../../felles/pakker.mjs';
import { EKSTRA } from '../../felles/ekstra.js';

const seeded = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
const play = (seed, pickMove, leaveAt) => {
  const rand = seeded(seed), n = 2 + seed % 7;
  let a = T.newGame('abcdefgh'.slice(0, n).split(''), rand), steps = 0;
  while (!T.isDone(a)) {
    assert(++steps < 4000);
    if (leaveAt && steps === leaveAt && a.order.length > 2) { a = T.without(a, a.order[seed % a.order.length]); continue; }
    const can = a.order.filter((s) => T.canMove(a, s));
    assert(can.length, 'noen må kunne gjøre noe');
    const s = can[Math.floor(rand() * can.length)], next = T.move(a, s, pickMove(a, s, rand));
    assert(next); a = next;
  }
  return a;
};
const bidOrPass = (p) => (a, s, rand) => {
  const min = (a.high ? a.high.amount : 0) + 1, max = T.maxBid(a, s);
  assert.equal(T.move(a, s, String(max + 1)), null);
  return rand() < p || min > max ? 'pass' : String(min + Math.floor(rand() * (max - min + 1)));
};
test('auksjon: tilfeldige bud ender alltid med fulle lag og aldri minus', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const a = play(seed, bidOrPass(0.4));
    for (const s of a.order) { assert.equal(a.teams[s].length, a.per); assert(a.money[s] >= 0); assert.equal(a.money[s], T.MONEY - a.teams[s].reduce((t, x) => t + x.price, 0)); }
  }
});
test('auksjon for to: annenhver gang, og passer den første, får den andre tingen for 1 $', () => {
  let a = T.newGame(['a', 'b'], seeded(3));
  const first = a.seat, second = first === 'a' ? 'b' : 'a', item = a.item;
  assert.equal(a.free, false);
  let b = T.move(a, first, '2'); assert.equal(b.seat, second); assert.equal(T.move(b, first, '3'), null);
  a = T.move(a, first, 'pass');
  assert.deepEqual(a.teams[second], [{ item, price: 1 }]);
  assert.equal(a.seat, second);
});
test('auksjon med flere: førstemann til å by, uten tur', () => {
  let a = T.newGame(['a', 'b', 'c'], seeded(5));
  assert.equal(a.free, true);
  const [x, y, z] = a.order, item = a.item, turn = a.turn;
  a = T.move(a, z, '2'); assert.equal(a.turn, turn);
  assert.equal(T.move(a, z, '3'), null, 'kan ikke by over seg selv');
  assert.equal(T.move(a, x, '2'), null, 'lik sum kommer for sent');
  a = T.move(a, x, '5'); a = T.move(a, y, 'pass');
  assert.equal(T.move(a, y, '6'), null, 'har passet');
  const s = T.sold(a); assert.deepEqual(s.teams[x], [{ item, price: 5 }]);
  a = T.move(a, z, 'pass'); assert.deepEqual(a.teams[x], [{ item, price: 5 }]); assert.equal(a.turn, turn + 1);
});
test('en som går, stopper ikke de andre', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const a = play(seed, bidOrPass(0.5), 1 + seed % 9);
    for (const s of a.order) assert(a.money[s] >= 0);
  }
});
test('innholdet: unike id-er og riktig antall ting', () => {
  assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length);
  const need = { bort: 4, bytt: 3, oy: 8, hundre: 4, blind: 8, skjult: 8, ranking: 8, auksjon: 16, kart: 6, kjenner: 4, midt: 2 };
  for (const t of TASKS) {
    assert(GAMES.some((g) => g.id === t.spill), t.spill);
    if (need[t.spill]) { assert.equal(t.items.length, need[t.spill], t.tekst); assert.equal(new Set(t.items).size, t.items.length, t.tekst); }
  }
  // Samme hjerne har bare maler.
  for (const g of GAMES.filter((x) => !x.egen && !x.hjerne)) assert(TASKS.some((t) => t.spill === g.id), g.id);
});
test('topp fem: like svar uansett store bokstaver, og sammenslåtte svar teller', () => {
  const r = F.matchLists({ a: ['Pizza', 'Taco', 'Is', 'Sushi', 'Ost'], b: ['pizza!', 'Iskrem', 'Suppe', 'Grøt', 'Fisk'] }, []);
  assert.equal(r.sim, 20);
  assert.equal(F.matchLists({ a: ['Pizza', 'Taco', 'Is', 'Sushi', 'Ost'], b: ['pizza!', 'Iskrem', 'Suppe', 'Grøt', 'Fisk'] }, [['a2', 'b1']]).sim, 40);
});

test('ekstrapakkene følger formatet, og samme pakke legges ikke til to ganger', () => {
  for (const [g, rows] of Object.entries(EKSTRA)) for (const r of rows) assert.deepEqual(P.problems(g, r), [], `${g}: ${r}`);
  const a = P.merge(EKSTRA, { flagg: ['Helt ny og unik oppgave 123', 'Helt ny og unik oppgave 123', 'x'], bort: [['T', 'a', 'a', 'b', 'c']], tull: ['x'] });
  assert.equal(a.log.nye, 1); assert.equal(a.log.finnes, 1); assert.equal(a.log.feil.length, 3);
  assert.equal(P.merge(EKSTRA, EKSTRA).log.nye, 0);
});

test('kjenner du meg: alle gjetter på den neste, og den som har gått, teller ikke', () => {
  assert.equal(F.gjetterPa(['a', 'b'], 'a'), 'b'); assert.equal(F.gjetterPa(['a', 'b'], 'b'), 'a'); assert.equal(F.gjetterPa(['a', 'b', 'c'], 'c'), 'a');
  assert.deepEqual(F.treff({ a: { own: 1, guess: 2, om: 'b' }, b: { own: 2, guess: 0, om: 'a' }, c: { own: 0, guess: 0, om: 'd' } }), { a: true, b: false, c: null });
  const t = { items: ['1', '2', '3', '4'] };
  assert(F.read('kjenner', '{"own":0,"guess":3,"om":"b"}', t)); assert.equal(F.read('kjenner', '{"own":0,"guess":4,"om":"b"}', t), null); assert.equal(F.read('kjenner', '{"own":0,"guess":1,"om":"x"}', t), null); assert.equal(F.read('kjenner', '{"own":null,"guess":1,"om":"b"}', t), null);
});
test('samme hjerne: likt ord vinner, ordene blir de neste, og brukte ord avvises', () => {
  let h = H.ny(['Fjell', 'Kaffe']);
  assert.equal(H.les('{"s":1,"t":"Hytte"}', h), 'Hytte'); assert.equal(H.les('{"s":2,"t":"Hytte"}', h), null); assert.equal(H.les('{"s":1,"t":" kaffe! "}', h), null); assert.equal(H.les('tull', h), null); assert.equal(H.les('null', h), null);
  h = H.neste(h, { a: 'Hytte', b: 'Termos' }, () => 0); assert.deepEqual(h.ord, ['Hytte', 'Termos']); assert.equal(h.steg, 2); assert(!h.ferdig); assert.equal(H.feil('hytte', h), 'brukt'); assert.equal(H.feil('x'.repeat(21), h), 'lang');
  const v = H.neste(h, { a: 'Tur', b: 'tur!' }); assert(v.klart && v.ferdig); assert.equal(v.fasit, 'Tur');
  assert(H.godkjenn(h).klart); assert(!H.godkjenn(H.ny(['A1', 'B1'])).klart);
  let g = H.ny(['Is', 'Tog']); for (let i = 0; i < H.MAKS; i++) g = H.neste(g, { a: 'a' + i, b: 'b' + i }); assert(g.ferdig && !g.klart); assert.equal(g.historie.length, H.MAKS); assert(H.godkjenn(g).klart);
  assert(H.neste(H.ny(['Is', 'Tog']), { a: 'x', b: 'x', c: 'X' }).klart); assert(!H.neste(H.ny(['Is', 'Tog']), { a: 'x', b: 'x', c: 'y' }).klart);
  assert.deepEqual(H.neste(H.ny(['Is', 'Tog']), { a: 'z', b: 'x', c: 'y', d: 'x' }, () => 0).ord, ['x', 'z']);
  // Likt antall trekkes, og de som skrev likt, får poeng.
  let n = 0; assert.deepEqual(H.neste(H.ny(['Is', 'Tog']), { a: 'x', b: 'y', c: 'z' }, () => 1 - n++ / 10).ord, ['z', 'y']);
  assert.deepEqual(H.like({ a: 'x', b: 'X!', c: 'y' }), { a: 1, b: 1, c: 0 });
});
test('samme ord: bøyninger og skrivefeil, men ikke to ekte ord', async () => {
  const bok = { bil: ['bm1'], biler: ['bm1', 'bm2'], katt: ['bm3'], matt: ['bm4'], sjokolade: ['bm5'] };
  const oppslag = async (o) => bok[o] || [];
  const k = await O.nokler(['Bil', 'biler', 'katt', 'matt', 'sjokolade', 'sjokolde'], oppslag);
  assert.equal(k('biler'), k('bil')); assert.notEqual(k('katt'), k('matt')); assert.equal(k('sjokolde'), k('Sjokolade'));
  assert(!O.skrivefeil('katt', 'kart')); assert(!O.skrivefeil('hytte', 'nytte')); assert.equal(O.avstand('tur', 'tru'), 1);
  const uten = await O.nokler(['bil', 'biler'], async () => null); assert.notEqual(uten('bil'), uten('biler'));
  assert(H.neste(H.ny(['Is', 'Tog']), { a: 'bil', b: 'Biler' }, Math.random, k).klart);
});
test('skrivefeil: grenser etter lengde, første bokstav og byttede naboer', () => {
  assert(!O.skrivefeil('hest', 'hets'));                 // under fem bokstaver: ingen feil
  assert(O.skrivefeil('banan', 'bnaan'));                // to nabobokstaver byttet er én feil
  assert(!O.skrivefeil('banan', 'bnnaa'));
  assert(!O.skrivefeil('banan', 'nanan'));               // første bokstav må stemme
  assert(O.skrivefeil('restaurant', 'restuarnat'));      // to feil når begge har minst ni
  assert(!O.skrivefeil('sjokolade', 'sjokkkkade'));
  assert.equal(O.avstand('', 'abc'), 3); assert.equal(O.avstand('abc', 'abc'), 0);
});
test('ordoppslag: svaret tolkes, og feil gir null', async () => {
  const ekte = globalThis.fetch;
  try {
    let url; globalThis.fetch = async (u) => { url = u; return { ok: true, json: async () => ({ articles: { bm: [1, 2], nn: [1] } }) }; };
    assert.deepEqual(await O.slaOpp('blåbær'), ['bm1', 'bm2', 'nn1']); assert(url.includes('bl%C3%A5b%C3%A6r'));
    globalThis.fetch = async () => ({ ok: false }); assert.equal(await O.slaOpp('bil'), null);
    globalThis.fetch = async () => { throw new Error('nett'); }; assert.equal(await O.slaOpp('bil'), null);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({}) }); assert.equal(await O.slaOpp('bil'), null);
  } finally { globalThis.fetch = ekte; }
});
test('samme hjerne: poeng til par, alle må treffe, og åtte forsøk', () => {
  assert.deepEqual(H.like({ a: 'x', b: 'x', c: 'y', d: 'y' }), { a: 1, b: 1, c: 1, d: 1 });
  assert.deepEqual(H.like({ a: 'x', b: 'y', c: 'z' }), { a: 0, b: 0, c: 0 });
  assert(!H.neste(H.ny(['Is', 'Tog']), { a: 'x', b: 'x', c: 'x', d: 'y' }).klart);
  assert(H.neste(H.ny(['Is', 'Tog']), { a: 'x', b: 'X', c: 'x!', d: ' x ' }).klart);
  let h = H.ny(['Is', 'Tog']); for (let i = 0; i < H.MAKS; i++) h = H.neste(h, { a: 'p' + i, b: 'p' + i, c: 'q' + i });
  assert(h.ferdig && !h.klart); assert.equal(h.fasit, null);
});
test('halv tegning: grupper på to og tre, og bare gyldige streker', () => {
  for (let n = 2; n <= 8; n++) { const p = 'abcdefgh'.slice(0, n).split(''), g = D.grupper(p); assert.deepEqual(g.flat().sort(), p); assert(g.every((x) => x.length === 2 || x.length === 3)); for (const s of p) assert(D.del(g, s).navn); }
  assert.equal(D.del([['a', 'b']], 'c'), null);
  const ok = D.skriv(4, [[0, 10, 10, 20, 20]], true); assert.deepEqual(D.les(ok, 4), { ferdig: true, streker: [[0, 10, 10, 20, 20]] }); assert.equal(D.les(ok, 5), null);
  for (const s of [[[0, 10]], [[9, 1, 1]], [[0, 1, 999]], [[0, '1', 1]], [[0, 1.5, 1]], ['x'], [[0, 1, 2, 3]]]) assert.equal(D.les(D.skriv(4, s, true), 4), null, JSON.stringify(s));
  assert.match(D.bane([0, 1, 2, 3, 4]), /^M1 2L3 4$/); assert.match(D.bane([0, 1, 2]), /^M1 2h/);
});
test('midt imellom: én gir hint uten tall, de andre gjetter, og rollen går på omgang', () => {
  for (let i = 0; i < 300; i++) { const v = M.ny('a').mal.a; assert(v >= 5 && v <= 95); }
  assert.equal(M.nesteGiver(['a', 'b'], null), 'a'); assert.equal(M.nesteGiver(['a', 'b'], 'a'), 'b'); assert.equal(M.nesteGiver(['a', 'b'], 'b'), 'a'); assert.equal(M.nesteGiver(['a', 'd'], 'c'), 'd');
  for (const [t, f] of [['', 'tom'], ['!!', 'tom'], ['Rundt 20', 'tall'], ['x'.repeat(31), 'lang'], ['Kakao', null]]) assert.equal(M.feil(t), f);
  let m = { ...M.ny('b'), mal: { b: 80 } };
  assert.deepEqual(M.svarer(m, ['a', 'b', 'c']), ['b']); assert.equal(M.les('{"s":"hint","t":"Kakao"}', m, 'b'), 'Kakao'); assert.equal(M.les('{"s":"hint","t":"Kakao"}', m, 'a'), null); assert.equal(M.les('tull', m, 'b'), null);
  m = M.neste(m, { b: 'Sol' });
  assert.deepEqual(M.svarer(m, ['a', 'b', 'c']), ['a', 'c']); assert.deepEqual(M.les('{"s":"gjett","v":{"b":70,"a":1}}', m, 'a'), { b: 70 });
  for (const v of ['{}', '{"b":101}', '{"b":"5"}', 'null']) assert.equal(M.les(`{"s":"gjett","v":${v}}`, m, 'a'), null);
  assert.equal(M.les('{"s":"gjett","v":{"b":80}}', m, 'b'), null);
  m = M.neste(m, { a: { b: 70 }, c: { b: 80 } }); const f = M.fasit(m); assert.equal(f.rader.length, 1); assert.equal(f.pct, 90); assert.equal(M.fasit({ ...m, gjett: {} }).pct, 0);
});

test('poeng for likhet: Hundre poeng og Kartet krever nesten like svar, Topp fem teller godkjente par', async () => {
  const F = await import('../../felles/forms.js');
  assert.deepEqual([100, 95, 90, 80, 70, 60, 33].map((x) => F.simPoeng('hundre', x)), [4, 4, 3, 2, 1, 0, 0]);
  assert.equal(F.simPoeng('pris', 70), 3);
  const lists = { a: ['is', 'to', 'tre', 'fire', 'fem'], b: ['iskrem', 'seks', 'sju', 'åtte', 'ni'] };
  assert.deepEqual(F.listePoeng(lists, []), { a: 1, b: 1 });
  assert.deepEqual(F.listePoeng(lists, [['a0', 'b0']]), { a: 1, b: 1 });
  assert.deepEqual(F.listePoeng({ ...lists, c: ['is', 'to', 'tre', 'fire', 'fem'] }, []), { a: 2, b: 0, c: 2 });
});

test('full pott er 4 i Hvor enig? og Midt imellom', async () => {
  const F = await import('../../felles/forms.js');
  assert.deepEqual([0, 1, 2, 3].map((d) => F.guessPoints(5 + d, 5)), [4, 3, 1, 0]);
  const g = (...v) => v.map((x) => ({ v: x }));
  assert.deepEqual(M.gjettepoeng(50, g(55)), [4]);
  assert.deepEqual(M.gjettepoeng(50, g(61)), [0]);
  assert.deepEqual(M.gjettepoeng(50, g(51, 55, 60, 70)), [4, 3, 2, 0]);
  assert.equal(M.giverpoeng(50, g(51, 60)), 4);
  assert.equal(M.giverpoeng(50, g(51, 70)), 2);
  assert.equal(M.giverpoeng(50, g(51, 70, 70)), 1);
});
