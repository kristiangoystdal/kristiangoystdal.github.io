import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../felles/turn.js';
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
  const need = { bort: 4, bytt: 3, oy: 8, hundre: 4, blind: 8, skjult: 8, ranking: 8, auksjon: 16, kart: 6 };
  for (const t of TASKS) {
    assert(GAMES.some((g) => g.id === t.spill), t.spill);
    if (need[t.spill]) { assert.equal(t.items.length, need[t.spill], t.tekst); assert.equal(new Set(t.items).size, t.items.length, t.tekst); }
  }
  for (const g of GAMES.filter((x) => !x.egen)) assert(TASKS.some((t) => t.spill === g.id), g.id);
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
