import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../felles/turn.js';
import { GAMES, TASKS } from '../../felles/packs.js';
import * as F from '../../felles/forms.js';

const seeded = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
test('draft: rundgang, alle får like mange', () => {
  for (const n of [2, 3, 4, 5, 8]) {
    let d = T.newDraft('abcdefgh'.slice(0, n).split(''), seeded(n)), k = 0;
    for (let s; (s = T.draftSeat(d)); k++) { assert.equal(s, d.order[k % n]); assert.equal(T.draftPick(d, s, 99), null); d = T.draftPick(d, s, d.left[0]); }
    assert(Object.values(d.teams).every((t) => t.length === d.per));
  }
});
test('auksjon: tilfeldige bud ender alltid med fulle lag og aldri minus', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const rand = seeded(seed), n = 2 + seed % 7;
    let a = T.newAuction('abcdefgh'.slice(0, n).split(''), rand), steps = 0;
    while (!T.auctionDone(a)) {
      assert(++steps < 3000);
      const s = a.seat, min = (a.high ? a.high.amount : 0) + 1, max = T.maxBid(a, s);
      assert(max >= 1);
      assert.equal(T.auctionMove(a, s, String(max + 1)), null);
      a = T.auctionMove(a, s, rand() < 0.4 || min > max ? 'pass' : String(min + Math.floor(rand() * (max - min + 1))));
      assert(a);
    }
    for (const s of a.order) { assert.equal(a.teams[s].length, a.per); assert(a.money[s] >= 0); assert.equal(a.money[s], T.MONEY - a.teams[s].reduce((t, x) => t + x.price, 0)); }
  }
});
test('auksjon for to: passer den første, får den andre tingen for 1 $, og starten veksler', () => {
  let a = T.newAuction(['a', 'b'], seeded(3));
  const first = a.seat, second = first === 'a' ? 'b' : 'a', item = a.item;
  a = T.auctionMove(a, first, 'pass');
  assert.deepEqual(a.teams[second], [{ item, price: 1 }]);
  assert.equal(a.seat, second);
});
test('auksjon: en som går, stopper ikke de andre', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rand = seeded(seed); let a = T.newAuction(['a', 'b', 'c', 'd'], rand), steps = 0;
    while (!T.auctionDone(a)) {
      assert(++steps < 3000);
      if (steps === 1 + seed % 9) { a = T.auctionWithout(a, a.order[seed % a.order.length]); continue; }
      const min = (a.high ? a.high.amount : 0) + 1, max = T.maxBid(a, a.seat);
      const next = T.auctionMove(a, a.seat, rand() < 0.5 || min > max ? 'pass' : String(min)); assert(next); a = next;
    }
    for (const s of a.order) assert(a.money[s] >= 0);
  }
});
test('innholdet: unike id-er og riktig antall ting', () => {
  assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length);
  const need = { bort: 4, bytt: 3, oy: 8, hundre: 4, blind: 8, skjult: 8, ranking: 8, draft: 16, auksjon: 16, kart: 6 };
  for (const t of TASKS) {
    assert(GAMES.some((g) => g.id === t.spill), t.spill);
    if (need[t.spill]) { assert.equal(t.items.length, need[t.spill], t.tekst); assert.equal(new Set(t.items).size, t.items.length, t.tekst); }
  }
  for (const g of GAMES) assert(TASKS.some((t) => t.spill === g.id), g.id);
});
test('topp fem: like svar uansett store bokstaver, og sammenslåtte svar teller', () => {
  const r = F.matchLists({ a: ['Pizza', 'Taco', 'Is', 'Sushi', 'Ost'], b: ['pizza!', 'Iskrem', 'Suppe', 'Grøt', 'Fisk'] }, []);
  assert.equal(r.sim, 20);
  assert.equal(F.matchLists({ a: ['Pizza', 'Taco', 'Is', 'Sushi', 'Ost'], b: ['pizza!', 'Iskrem', 'Suppe', 'Grøt', 'Fisk'] }, [['a2', 'b1']]).sim, 40);
});
