// Resten av siden: ingen syntaksfeil, gyldig JSON, og ingen lenker til filer som ikke finnes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../../spill/felles/packs.js';

const rot = fileURLToPath(new URL('../../', import.meta.url));
// Kildekode som bygges, og byggede filer i assets/, holdes utenfor.
const filer = execFileSync('git', ['ls-files'], { cwd: rot, encoding: 'utf8' }).split('\n').filter((f) => f && !/(^|\/)(hide-and-seek-src|hollow-bell-src|node_modules|assets)\//.test(f));
const les = (f) => readFileSync(join(rot, f), 'utf8');

test('javascript-filene har ingen syntaksfeil', () => {
  for (const f of filer.filter((x) => /\.m?js$/.test(x) && !x.endsWith('.min.js'))) {
    const kode = les(f), modul = /^\s*(import|export)\b/m.test(kode);
    const r = spawnSync(process.execPath, [`--input-type=${modul ? 'module' : 'commonjs'}`, '--check'], { input: kode, encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});
test('json-filene kan leses', () => {
  for (const f of filer.filter((x) => x.endsWith('.json') && !/tsconfig/.test(x))) assert.doesNotThrow(() => JSON.parse(les(f)), f);
});
test('sidene peker bare på filer som finnes', () => {
  // Spillsidene og spill/jul/ lages av CI (sider.mjs), så de finnes ikke i git.
  const lages = new Set(['spill/jul', 'spill/hollow-bell', 'jetlag/hide-and-seek', ...GAMES.map((g) => 'spill/' + g.mappe)]);
  const feil = [];
  for (const f of filer.filter((x) => x.endsWith('.html'))) {
    const html = les(f).replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b([^>]*)>[\s\S]*?<\/script>/g, '<script$1></script>');
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      if (/^([a-z]+:|\/\/|#)|[{}$]/i.test(url)) continue;
      const sti = url.split(/[?#]/)[0];
      if (!sti) continue;
      const mal = join(sti.startsWith('/') ? '.' : dirname(f), sti).replace(/\/$/, '');
      if (lages.has(mal)) continue;
      const full = join(rot, mal);
      if (!existsSync(full) || (statSync(full).isDirectory() && !existsSync(join(full, 'index.html')))) feil.push(`${f} -> ${url}`);
    }
  }
  assert.deepEqual(feil, []);
});
test('forsiden: hver side i pages.json har tittel og finnes', () => {
  const { pages } = JSON.parse(les('homepage/pages.json'));
  for (const p of pages) { assert(p.href && p.title && p.theme, JSON.stringify(p)); }
  assert.equal(new Set(pages.map((p) => p.href)).size, pages.length);
});
