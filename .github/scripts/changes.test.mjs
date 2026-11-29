import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, changedRules, needed } from './changes.mjs';

const on = (files, rules) => GROUPS.filter((g) => needed(files, rules)[g]);

test('forsiden, Pokémon og dokumentasjon utløser ingen tester', () => {
  assert.deepEqual(on(['index.html', 'homepage/pages.json', 'pokemon/theme.css', 'jetlag/hide-and-seek-src/README.md', 'spill/hollow-bell-src/PROGRESS.md', 'spill/firebase/.gitignore']), []);
});
test('hvert spill tester bare seg selv', () => {
  assert.deepEqual(on(['spill/felles/app.js']), ['spillkveld']);
  assert.deepEqual(on(['spill/rangeringshatten/style.css']), ['rangeringshatten']);
  assert.deepEqual(on(['spill/hollow-bell-src/src/main.ts']), ['hb', 'hb_remote']);
  assert.deepEqual(on(['spill/hollow-bell-src/tests/a.test.ts']), ['hb']);
});
test('Hide and Seek deles opp', () => {
  assert.deepEqual(on(['jetlag/hide-and-seek-src/src/geo.test.ts']), ['hs_unit']);
  assert.deepEqual(on(['jetlag/hide-and-seek-src/src/rules/rules.emu.test.ts']), ['hs_rules']);
  assert.deepEqual(on(['jetlag/hide-and-seek-src/database.rules.json']), ['hs_rules', 'hs_firebase']);
  assert.deepEqual(on(['jetlag/hide-and-seek-src/src/App.tsx']), ['hs_unit', 'hs_e2e', 'hs_firebase']);
});
test('endrede regler tester bare spillet de gjelder', () => {
  const a = '{"rules":{"spillkveld":{"x":1},"hollowbell":{"y":1}}}', b = '{"rules":{"spillkveld":{"x":2},"hollowbell":{"y":1}}}';
  assert.deepEqual(changedRules(a, b), ['spillkveld']);
  assert.deepEqual(on(['spill/firebase/database.rules.json'], changedRules(a, b)), ['regler', 'spillkveld']);
  assert.deepEqual(changedRules(null, b), ['spillkveld', 'hollowbell']);
});
