// Arenaen (Hunger Games): hele spill med tilfeldige valg, for alle antall spillere og begge oppsett.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../arena/spill/arenaen.js';
import { LISTE, SPILL } from '../../arena/spill/index.js';
import { rng, vekta, hjerter, esc, klem, hash } from '../../arena/kjerne.js';

const navn = (n) => Object.fromEntries(A.SETER.slice(0, n).map((s, i) => [s, 'Spiller' + (i + 1)]));
function spill(seed, n, par, velger = true) {
  const r = rng(seed * 31 + n);
  let g = A.ny(seed, navn(n), { par });
  for (let runde = 0; !A.ferdig(g); runde++) {
    assert(runde < 100, `spillet tar aldri slutt (frø ${seed}, ${n} spillere)`);
    const trekk = {};
    for (const s of A.hvem(g)) {
      const lovlige = A.valg(g, s).filter((v) => !v.av);
      assert(lovlige.length, `ingen lovlige valg (frø ${seed}, runde ${runde})`);
      assert.equal(new Set(lovlige.map((v) => v.id)).size, lovlige.length, 'to valg med samme id');
      for (const v of lovlige) assert(v.tekst && !/undefined|NaN|\{|\}/.test(v.tekst + (v.hint || '')), `rar tekst: ${v.tekst} ${v.hint}`);
      if (velger) trekk[s] = { id: lovlige[Math.floor(r() * lovlige.length)].id };
    }
    for (const s of ['tv', ...Object.keys(g.p)]) assert(!/undefined|NaN/.test(A.brett(g, s)));
    for (const s of A.hvem(g)) assert(A.trekkUI(g, s).includes('valg'));
    const for_ = A.igjen(g), res = A.avgjor(JSON.parse(JSON.stringify(g)), trekk);
    g = res.g;
    assert(A.igjen(g) <= for_, 'døde kommer ikke tilbake');
    assert(res.hendelser.every((h) => typeof h === 'string' && !/undefined|NaN/.test(h)));
  }
  return g;
}

for (let n = 2; n <= 8; n++) for (const par of [false, true]) {
  test(`${n} spillere${par ? ', to og to' : ''}: tolv spill går helt til en vinner`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = spill(seed, n, par), f = A.ferdig(g);
      assert(A.igjen(g) <= 1); assert(f.tittel && f.tekst); assert(f.vinnere.every((s) => s in g.p));
    }
  });
}
test('går alle fra, spiller arenaen seg selv ferdig', () => {
  for (let seed = 1; seed <= 20; seed++) assert(A.ferdig(spill(seed, 3, false, false)));
});
test('samme frø og samme valg gir samme spill', () => {
  assert.deepEqual(spill(7, 4, false), spill(7, 4, false));
});
test('starten: 24 deltakere og lagene etter oppsettet', () => {
  for (let n = 2; n <= 8; n++) {
    const g = A.ny(n, navn(n), { par: false }), d = Object.values(g.p).map((p) => p.d);
    assert.equal(A.igjen(g), 24); assert.equal(new Set(d).size, n);
    const par = A.ny(n, navn(n), { par: true });
    assert.equal(new Set(Object.values(par.p).map((p) => p.d)).size, Math.ceil(n / 2));
  }
});
test('spillisten og hjelperne', () => {
  assert(LISTE.length); for (const s of LISTE) assert.equal(SPILL[s.info.id], s);
  assert.equal(vekta(() => 0.99, [['a', 1], ['b', 1]]), 'b'); assert.equal(klem(9, 0, 5), 5);
  assert.equal(esc('<b a="1">&'), '&lt;b a=&quot;1&quot;&gt;&amp;'); assert(hjerter(-1, 3).includes('♥♥♥')); assert.equal(hash('abc'), hash('abc'));
});
