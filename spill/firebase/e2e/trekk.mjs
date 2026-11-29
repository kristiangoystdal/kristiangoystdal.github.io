// Logikken bak uendelige runder og egen modus: node --test e2e/trekk.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../../felles/trekk.js';
import * as E from '../../felles/egen.js';
import { GAMES, TASKS } from '../../felles/packs.js';

const seeded = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
const pakke = (s) => { try { return JSON.parse(readFileSync(new URL(`../../felles/pakker/${T.pakkeNavn(s)}.json`, import.meta.url))); } catch { return []; } };

test('alle spill har innhold i felles format, med stabile og gyldige id-er', () => {
  for (const g of GAMES.filter((x) => !x.egen)) {
    const u = T.utvalg(g.id, pakke(g.id));
    assert(u.length > 5, g.id);
    assert.equal(new Set(u.map((t) => t.id)).size, u.length);
    for (const t of u) { assert.match(t.id, /^[a-zA-Z0-9~]{1,80}$/); assert.equal(t.spill, g.id); assert(t.innhold.tekst); assert(['tekst', 'liste', 'mal'].includes(t.type)); assert.equal(t.kilde, 'innebygd'); }
  }
  assert(TASKS.every((t) => T.fraTask(t).id === t.id), 'gamle id-er beholdes');
});
test('ingen gjentakelser før utvalget er brukt opp, og sperrede trekkes aldri', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rand = seeded(seed), pool = T.utvalg('men'), no = [pool[0].id, pool[3].id];
    let brukt = [], seen = new Set();
    for (let i = 0; i < pool.length - 2; i++) { const r = T.trekk(pool, brukt, no, rand); assert(!r.nytt); assert(!seen.has(r.oppgave.id)); assert(!no.includes(r.oppgave.id)); seen.add(r.oppgave.id); brukt = r.brukt; }
    const last = brukt[brukt.length - 1], r = T.trekk(pool, brukt, no, rand);
    assert(r.nytt); assert.equal(r.brukt.length, 1); assert.notEqual(r.oppgave.id, last);
  }
  assert.equal(T.trekk([], [], []), null);
  const one = T.utvalg('men').slice(0, 1);
  assert.equal(T.trekk(one, [], [one[0].id]), null);
});
test('store lister: åtte ulike ting, ingen gjentas før spillet begynner på nytt, og samme id gir samme runde', () => {
  for (const spill of Object.keys(T.LISTER)) for (let seed = 1; seed <= 10; seed++) {
    const rand = seeded(seed), pool = T.utvalg(spill, pakke(spill)), kat = pool.filter((t) => t.ting), total = pool.length - kat.length + kat.reduce((m, k) => m + k.runder, 0);
    let brukt = []; const ting = new Map(), vinkler = new Set(), ids = new Set();
    for (let i = 0; i < total; i++) {
      const r = T.trekk(pool, brukt, [], rand), t = r.oppgave; brukt = r.brukt;
      assert(!r.nytt); assert(!ids.has(t.id)); ids.add(t.id); assert.match(t.id, /^[a-zA-Z0-9~]{1,80}$/);
      assert.equal(t.innhold.items.length, T.LISTER[spill]); assert.equal(new Set(t.innhold.items).size, T.LISTER[spill]);
      assert(t.innhold.tekst); assert.equal(Boolean(t.innhold.top && t.innhold.bottom), ['ranking', 'blind', 'skjult', 'kart'].includes(spill)); assert.equal(Boolean(t.innhold.left && t.innhold.right), spill === 'kart'); assert(!t.ting && !t.vinkler);
      if (t.type !== 'liste') continue;
      const [, id, fro, n] = t.id.split('~'), k = kat.find((x) => x.id === `${spill}~${id}`), set = ting.get(id) || new Set();
      assert.deepEqual(T.rundeFra(k, parseInt(fro, 36), Number(n)), t);
      assert(!vinkler.has(t.innhold.tekst)); vinkler.add(t.innhold.tekst);
      for (const x of t.innhold.items) { assert(!set.has(x)); set.add(x); }
      ting.set(id, set);
    }
    for (const k of kat) assert.equal(ting.get(k.id.split('~')[1]).size, k.runder * T.LISTER[spill]);
    const ny = T.trekk(pool, brukt, [], rand); assert(ny.nytt); assert.equal(ny.brukt.length, 1);
  }
});
test('store lister: alle kategoriene er innom før en kommer igjen, og 👎 sperrer kategorien', () => {
  const rand = seeded(5), pool = T.utvalg('blind', pakke('blind')).filter((t) => t.ting); let brukt = [];
  for (let i = 0; i < pool.length; i++) brukt = T.trekk(pool, brukt, [], rand).brukt;
  assert.equal(new Set(brukt.map((x) => x.split('~')[1])).size, pool.length);
  for (let i = 0; i < 300; i++) { const r = T.trekk(pool, brukt, [brukt[0]], rand); assert(!r.oppgave.id.startsWith(brukt[0].split('~').slice(0, 2).join('~') + '~')); }
  assert.equal(T.trekk(pool.slice(0, 1), [], [`${pool[0].id}~abc~0`], rand), null);
});
test('oppgavene for par er bare med når de skal', () => {
  for (const g of GAMES.filter((x) => !x.egen && !x.hjerne)) {
    const alle = T.utvalg(g.id, pakke(g.id)), uten = T.utvalg(g.id, pakke(g.id), false);
    assert(alle.filter((t) => t.par).length >= 4, g.id); assert(!uten.some((t) => t.par)); assert.equal(uten.length, alle.filter((t) => !t.par).length);
  }
});
test('👎 fra minst halvparten sperrer', () => {
  assert(T.sperres({ a: '-1' }, ['a', 'b'])); assert(!T.sperres({ a: '-1' }, ['a', 'b', 'c'])); assert(T.sperres({ a: '-1', b: '-1' }, ['a', 'b', 'c'])); assert(!T.sperres({ a: '1' }, ['a', 'b'])); assert(!T.sperres({}, []));
});
test('lengde: flest stemmer, uavgjort gir middels', () => {
  assert.equal(E.velgLengde([]), 'middels'); assert.equal(E.velgLengde(['kort', 'kort', 'lang']), 'kort'); assert.equal(E.velgLengde(['kort', 'lang']), 'middels'); assert.equal(E.velgLengde(['middels', 'lang']), 'middels');
});
test('Men-runder trekkes 0–2, 0–3 og 0–4', () => {
  for (const l of E.LENGDER) { const seen = new Set(); for (let i = 0; i < 400; i++) seen.add(E.trekkMen(l.id, seeded(i + 1) )); for (const x of seen) assert(x >= 0 && x <= l.men); const r = seeded(7), s2 = new Set(); for (let i = 0; i < 400; i++) s2.add(E.trekkMen(l.id, r)); assert.equal(s2.size, l.men + 1); }
});
test('antall per spiller følger formelen', () => {
  for (const l of E.LENGDER) for (let n = 0; n <= l.men; n++) for (let p = 2; p <= 8; p++) assert.deepEqual(E.antall(l.id, n, p), { o: Math.ceil((l.runder - n) * 1.5 / p), f: n ? n + 1 : 0, u: n ? n + 1 : 0 });
  assert.deepEqual(E.antall('kort', 2, 2, { o: 100, f: 100, u: 100 }), { o: 0, f: 0, u: 0 });
  assert.deepEqual(E.antall('kort', 2, 2, { o: 2, f: 3, u: 0 }), { o: 2, f: 2, u: 3 });
});
test('feltene deles jevnt ut, og bytt gir et annet spill', () => {
  const d = E.delUt(['a', 'b', 'c'], 5, seeded(3)), all = Object.values(d).flat(), n = E.SPILL.map((s) => all.filter((x) => x === s).length);
  assert.equal(all.length, 15); assert(Math.max(...n) - Math.min(...n) <= 1); assert(!all.includes('men'));
  for (const s of E.SPILL) for (let i = 1; i < 30; i++) assert.notEqual(E.bytt(s, seeded(i)), s);
});
test('sjekken finner tomme, like, lange og ukjente', () => {
  const x = { o: [{ s: 'flagg', t: 'Synger' }, { s: 'dom', t: ' synger! ' }, { s: 'tull', t: 'A1' }, { s: 'dom', t: 'x'.repeat(111) }, { s: 'dom', t: ' ' }], f: ['Du kan fly', 'x'.repeat(61)], u: ['bare opp'] };
  assert.deepEqual(E.sjekk(x, { o: 5, f: 2, u: 2 }), { o1: 'lik', o2: 'spill', o3: 'lang', o4: 'tom', f1: 'lang', u1: 'tom' });
  assert.deepEqual(E.sjekk({ o: [{ s: 'flagg', t: 'Synger' }], f: [], u: [] }, { o: 1, f: 0, u: 0 }, [{ o: [{ s: 'dom', t: 'SYNGER' }], f: [], u: [] }]), { o0: 'lik' });
});
test('potten: riktig rekke, hver fordel og ulempe én gang, og flere runder fra det ubrukte', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rand = seeded(seed), l = E.LENGDER[seed % 3], n = E.trekkMen(l.id, rand), seats = 'abcdefgh'.slice(0, 2 + seed % 7).split(''), k = E.antall(l.id, n, seats.length);
    const bidrag = Object.fromEntries(seats.map((s) => [s, { o: Array.from({ length: k.o }, (_, i) => ({ s: 'dom', t: `${s}o${i}` })), f: Array.from({ length: k.f }, (_, i) => `${s}f${i}`), u: Array.from({ length: k.u }, (_, i) => `${s}u${i}`) }]));
    const pott = E.lagPott(bidrag, [], rand), rekke = E.lagRekke(pott, l.runder, n, rand);
    for (const k of ['o', 'f', 'u']) assert(pott[k].every((x, i) => x.id === `e~0~${k}${i}`), 'id-en røper ikke forfatteren');
    assert.equal(rekke.length, l.runder); assert.equal(rekke.filter((x) => x === 'm').length, n);
    let brukt = { o: 0, m: 0 }; const tekster = new Set();
    const spill = (r) => r.forEach((slag) => { const x = E.oppgave(pott, slag, brukt); brukt = x.brukt; assert.match(x.oppgave.id, /^[a-zA-Z0-9~]{1,80}$/); assert(!JSON.stringify(x.oppgave).includes('"by"')); assert(!tekster.has(x.oppgave.innhold.tekst)); tekster.add(x.oppgave.innhold.tekst); });
    spill(rekke);
    const igjen = E.ubrukt(pott, brukt); let mer = 0;
    for (let r; (r = E.flere(pott, brukt, 6, rand)).length;) { assert(r.length <= 6); spill(r); mer += r.length; }
    assert.equal(mer, igjen); assert.equal(E.ubrukt(pott, brukt), 0);
  }
});
test('Men-teksten blir én setning', () => {
  assert.equal(E.menTekst('du kan fly.', 'Men bare i gangfart'), 'Du kan fly, men bare i gangfart'); assert.equal(E.menTekst('Du får hus', 'NAV ringer'), 'Du får hus, men NAV ringer');
});
test('pakker: uten forfattere, hopper over ugyldig, like og brukt', () => {
  const pott = E.lagPott({ a: { o: [{ s: 'dom', t: 'En' }, { s: 'dom', t: 'To' }], f: ['F'], u: ['U'] } }, [], seeded(1)), raw = JSON.stringify(E.pakkeFra(pott));
  assert(!raw.includes('"by"') && !raw.includes('e~a'));
  const p = E.lesPakke('ABCDEFGHJK', raw); assert.equal(p.o.length, 2); assert.equal(p.f.length, 1);
  assert.equal(E.lesPakke('ABCDEFGHJK', raw, new Set([p.o[0].id])).o.length, 1);
  assert.equal(E.lesPakke('ABCDEFGHJK', '{"o":[{"s":"tull","t":"x1"},{"s":"dom","t":""},{"s":"dom","t":"ok"},{"s":"dom","t":"OK!"}]}').o.length, 1);
  assert.equal(E.lesPakke('ABCDEFGHJK', 'ikke json'), null);
  assert(E.gyldigKode(E.nyKode(new Uint8Array(10).fill(200)))); assert(!E.gyldigKode('ABC'));
});
