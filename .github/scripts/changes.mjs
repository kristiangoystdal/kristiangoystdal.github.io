// Finner ut hvilke tester som trengs: node .github/scripts/changes.mjs <fra-commit>
// Skriver <gruppe>=true/false (og til GITHUB_OUTPUT i CI). Uten en gyldig commit kjøres alt.
// Endringer i .md-filer utløser ingen tester. Test av seg selv: node --test .github/scripts/changes.test.mjs
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const GROUPS = ['hs_unit', 'hs_e2e', 'hs_rules', 'hs_firebase', 'hb', 'hb_remote', 'regler', 'rangeringshatten', 'spillkveld'];
const HS = 'jetlag/hide-and-seek-src/', HB = 'spill/hollow-bell-src/', FB = 'spill/firebase/';

/** files: endrede filer. rules: spillene som har fått endrede regler i spill/firebase/database.rules.json. */
export function needed(files, rules = []) {
  const on = new Set();
  const add = (...g) => g.forEach((x) => on.add(x));
  for (const f of files) {
    if (f.endsWith('.md') || /(^|\/)\.(gitignore|env\.example)$/.test(f)) continue;
    if (f.startsWith(HS)) {
      const p = f.slice(HS.length);
      if (p === 'database.rules.json' || p === 'firebase.json') add('hs_rules', 'hs_firebase');
      else if (p.startsWith('src/rules/')) add('hs_rules');
      else if (/\.test\.tsx?$/.test(p)) add('hs_unit');
      else if (p.startsWith('e2e/')) add('hs_e2e', 'hs_firebase');
      else if (/^package(-lock)?\.json$/.test(p)) add('hs_unit', 'hs_e2e', 'hs_rules', 'hs_firebase');
      else add('hs_unit', 'hs_e2e', 'hs_firebase');
    } else if (f.startsWith(HB)) {
      const p = f.slice(HB.length);
      if (p.startsWith('tests/')) add('hb');
      else add('hb', 'hb_remote');
    } else if (f.startsWith('spill/rangeringshatten/')) add('rangeringshatten');
    else if (f.startsWith('spill/felles/') || f === 'spill/index.html') add('spillkveld');
    else if (f.startsWith(FB)) {
      const p = f.slice(FB.length);
      if (p === 'e2e/spillkveld.mjs' || ['e2e/logikk.mjs', 'e2e/trekk.mjs', 'e2e/egen.mjs'].includes(p)) add('spillkveld');
      else if (p === 'e2e/rangeringshatten.mjs') add('rangeringshatten');
      else if (p === 'rules.emu.test.ts' || p === 'database.rules.json') add('regler');
      else if (p === 'firebase.json' || /^package(-lock)?\.json$/.test(p)) add('regler', 'rangeringshatten', 'spillkveld');
      if (p === 'firebase.json') add('hb_remote');
    }
  }
  const byRules = { rangeringshatten: 'rangeringshatten', spillkveld: 'spillkveld', hollowbell: 'hb_remote' };
  for (const r of rules) if (byRules[r]) add(byRules[r]);
  return Object.fromEntries(GROUPS.map((g) => [g, on.has(g)]));
}

/** Spillene som har ulike regler i to utgaver av regelfilen. */
export function changedRules(before, after) {
  const a = before ? JSON.parse(before).rules : {}, b = after ? JSON.parse(after).rules : {};
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

function main(from) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
  const show = (ref) => { try { return git('show', `${ref}:${FB}database.rules.json`); } catch { return null; } };
  let out;
  try {
    if (!from) throw new Error('ingen commit');
    git('cat-file', '-e', `${from}^{commit}`);
    const files = git('diff', '--name-only', '--no-renames', '-z', from, 'HEAD').split('\0').filter(Boolean);
    out = needed(files, changedRules(show(from), show('HEAD')));
    console.log(`Sammenlignet med ${from.slice(0, 7)}: ${files.length} endrede filer.`);
  } catch (e) {
    console.log(`Ingenting å sammenligne med (${e.message.split('\n')[0]}): kjører alle testene.`);
    out = Object.fromEntries(GROUPS.map((g) => [g, true]));
  }
  // Én bryter per jobb.
  out.hs = out.hs_unit || out.hs_e2e || out.hs_rules || out.hs_firebase;
  out.hbjob = out.hb || out.hb_remote;
  out.spill = out.regler || out.rangeringshatten || out.spillkveld;
  const lines = Object.entries(out).map(([k, v]) => `${k}=${v}`).join('\n');
  console.log(lines);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines + '\n');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv[2]);
