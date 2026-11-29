// Validerer alt innebygd innhold: node spill/felles/valider.mjs   (kjøres i CI)
// Skriver bare antall og id-er, aldri teksten, så ingen får sett oppgavene på forhånd.
import { readFileSync } from 'node:fs';
import { GAMES } from './packs.js';
import { PAKKER, utvalg, fraPakke, fraMal, fraTask } from './trekk.js';
import { TASKS } from './packs.js';
import { MALER } from './maler.js';

const START = { hvem: /^Hvem av oss .+\?$/, dom: /^Å .+[^.]$/, forsvarer: /[^.?]$/, vurdert: /[^.?]$/ };
const words = (s) => s.toLowerCase().replace(/[^a-z0-9æøå ]/g, ' ').split(/\s+/).filter(Boolean);
const norm = (s) => words(s).join('');
/** Redigeringsavstand med tak, for små skrivefeil. */
function close(a, b) {
  const max = a.length < 14 ? 0 : 2;
  if (Math.abs(a.length - b.length) > max) return false;
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length] <= max;
}
export function problemer() {
  const feil = [], advarsler = [], antall = {};
  for (const g of GAMES.filter((x) => !x.egen)) {
    let pakke = [];
    if (PAKKER.includes(g.id)) {
      pakke = JSON.parse(readFileSync(new URL(`./pakker/${g.id}.json`, import.meta.url), 'utf8'));
      if (!Array.isArray(pakke)) { feil.push(`${g.id}: pakken er ikke en liste`); continue; }
    }
    const ferdige = [...TASKS.filter((t) => t.spill === g.id).map(fraTask), ...fraPakke(g.id, pakke)], seen = new Map(), bags = new Map();
    for (const t of ferdige) {
      const s = t.innhold.tekst;
      if (typeof s !== 'string' || s !== s.trim() || s.length < 2 || s.length > 110 || /[<>\n]/.test(s)) { feil.push(`${t.id}: format`); continue; }
      if (START[g.id] && t.id.includes('~p') && !START[g.id].test(s)) feil.push(`${t.id}: form`);
      if (t.innhold.items) continue;
      const k = norm(s), bag = words(s).sort().join(' ');
      if (seen.has(k)) feil.push(`${t.id}: lik ${seen.get(k)}`);
      else if (bags.has(bag)) feil.push(`${t.id}: samme ord som ${bags.get(bag)}`);
      else { const c = [...seen].find(([o]) => close(o, k)); if (c) advarsler.push(`${t.id}: nesten lik ${c[1]}`); }
      seen.set(k, t.id); bags.set(bag, t.id);
    }
    for (const m of MALER[g.id] || []) for (const side of ['a', 'b']) m[side].forEach(([text, ...tags], i) => {
      if (!tags.length || typeof text !== 'string' || !text.trim()) feil.push(`${g.id}~${m.id}~${side}${i + 1}: mangler merke`);
      const o = side === 'a' ? 'b' : 'a';
      if (!m[o].some(([, ...t]) => t.some((x) => tags.includes(x)))) feil.push(`${g.id}~${m.id}~${side}${i + 1}: passer ikke med noe`);
      if (m[side].findIndex(([t]) => norm(t) === norm(text)) !== i) feil.push(`${g.id}~${m.id}~${side}${i + 1}: lik en annen del`);
    });
    antall[g.id] = { ferdige: ferdige.length, maler: fraMal(g.id).length, total: utvalg(g.id, pakke).length };
  }
  return { feil, advarsler, antall };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\/(?=[^/]+$)/, ''))) {
  const { feil, advarsler, antall } = problemer();
  for (const [g, n] of Object.entries(antall)) console.log(`${g.padEnd(10)} ${n.ferdige} ferdige, ${n.maler} fra maler, ${n.total} til sammen`);
  advarsler.forEach((x) => console.log('Sjekk: ' + x));
  feil.forEach((x) => console.log('FEIL: ' + x));
  console.log(feil.length ? `${feil.length} feil` : 'Innholdet er gyldig.');
  if (feil.length) process.exitCode = 1;
}
