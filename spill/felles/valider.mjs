// Validerer alt innebygd innhold: node spill/felles/valider.mjs   (kjøres i CI)
// Skriver bare antall og id-er, aldri teksten, så ingen får sett oppgavene på forhånd.
import { readFileSync } from 'node:fs';
import { GAMES } from './packs.js';
import { PAKKER, LISTER, pakkeNavn, utvalg, juleutvalg, fraPakke, fraMal, fraTask, fraLister } from './trekk.js';
import { TASKS, FORMAT } from './packs.js';
import { MALER } from './maler.js';

const START = { kjenner: /\?$/, tegning: /[^.?]$/,  enig: /\.$/, pris: /[^.?]$/, topp: /[^.?]$/, teller: /^Teller .+\?$/, men: /^Du .+, men .+[^.]$/, flagg: /[^.?]$/,  hvem: /^Hvem av oss .+\?$/, dom: /^Å .+[^.]$/, forsvarer: /[^.?]$/, vurdert: /[^.?]$/ };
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
const HODE = { ranking: 3, blind: 3, skjult: 3, kart: 5, bort: 1, bytt: 1, oy: 1, hundre: 1, auksjon: 1 };
/** De store listene: ting uten gjentakelser, og nok vinkler. */
export function listeFeil(lister, feil) {
  const ids = new Set(), tekst = (s, max) => typeof s === 'string' && s === s.trim() && s.length > 1 && s.length <= max && !/[<>\n]/.test(s), titler = new Map();
  for (const l of lister) {
    if (!/^[a-z]{2,20}$/.test(l.id) || ids.has(l.id)) feil.push(`lister ${l.id}: id`);
    ids.add(l.id);
    l.ting.forEach((t, i) => {
      if (!tekst(t, 30)) feil.push(`lister ${l.id} ting ${i + 1}: format`);
      const j = l.ting.findIndex((x) => norm(x) === norm(t) || close(norm(x), norm(t)));
      if (j !== i) feil.push(`lister ${l.id} ting ${i + 1}: lik ${j + 1}`);
    });
    for (const spill of Object.keys(l).filter((k) => !['id', 'ting', 'par'].includes(k))) {
      const k = LISTER[spill];
      if (!k) { feil.push(`lister ${l.id}: ukjent spill ${spill}`); continue; }
      if (l.ting.length < k) feil.push(`lister ${l.id}: for få ting til ${spill}`);
      if (k === 8 && spill !== 'oy' && l[spill].length < l.ting.length / k) feil.push(`lister ${l.id} ${spill}: for få vinkler`);
      l[spill].forEach((v, i) => {
        const navn = `lister ${l.id} ${spill} ${i + 1}`, key = spill + norm(String(v[0]));
        if (v.length !== HODE[spill] || !tekst(v[0], 80) || !v.slice(1).every((x) => tekst(x, 30)) || new Set(v).size !== v.length) feil.push(`${navn}: format`);
        if (spill === 'skjult' && !/\?$/.test(v[0])) feil.push(`${navn}: form`);
        if (titler.has(key)) feil.push(`${navn}: lik ${titler.get(key)}`);
        titler.set(key, navn);
      });
    }
  }
}
export function problemer() {
  const feil = [], advarsler = [], antall = {};
  for (const g of GAMES.filter((x) => !x.egen)) {
    let pakke = [];
    if (pakkeNavn(g.id)) {
      pakke = JSON.parse(readFileSync(new URL(`./pakker/${pakkeNavn(g.id)}.json`, import.meta.url), 'utf8'));
      if (!Array.isArray(pakke)) { feil.push(`${g.id}: pakken er ikke en liste`); continue; }
    }
    const ferdige = [...TASKS.filter((t) => t.spill === g.id).map(fraTask), ...(PAKKER.includes(g.id) ? fraPakke(g.id, pakke) : [])], seen = new Map(), bags = new Map();
    for (const t of ferdige) {
      const s = t.innhold.tekst;
      if (typeof s !== 'string' || s !== s.trim() || s.length < 2 || s.length > 110 || /[<>\n]/.test(s)) { feil.push(`${t.id}: format`); continue; }
      if (START[g.id] && t.id.includes('~p') && !START[g.id].test(s)) feil.push(`${t.id}: form`);
      if (g.id === 'kjenner' || g.id === 'midt') { const it = t.innhold.items, n = g.id === 'midt' ? 2 : 4; if (it.length !== n || new Set(it.map(norm)).size !== n || it.some((x) => typeof x !== 'string' || x !== x.trim() || !x || x.length > 30)) feil.push(`${t.id}: valg`); }
      else if (t.innhold.items) continue;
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
    antall[g.id] = { ferdige: ferdige.length, maler: fraMal(g.id).length, lister: LISTER[g.id] ? fraLister(g.id, pakke).reduce((m, k) => m + k.runder, 0) : 0 };
    antall[g.id].total = utvalg(g.id, pakke).filter((t) => !t.ting).length + antall[g.id].lister;
  }
  for (const g of GAMES.filter((x) => !x.egen)) {
    const jul = juleutvalg(g.id);
    if (!jul.length) feil.push(`${g.id}: mangler juleoppgaver`);
    for (const t of jul) {
      const { tekst, items } = t.innhold, f = FORMAT[g.id];
      if (typeof tekst !== 'string' || tekst.length < 2 || tekst.length > 110) feil.push(`${t.id}: format`);
      if (START[g.id] && !START[g.id].test(tekst)) feil.push(`${t.id}: form`);
      const n = g.id === 'hjerne' ? 2 : f && f !== 1 ? f.items : 0;
      if (n && (!items || items.length !== n || new Set(items.map(norm)).size !== n || items.some((x) => !x || x.length > 30))) feil.push(`${t.id}: valg`);
    }
  }
  listeFeil(JSON.parse(readFileSync(new URL('./pakker/lister.json', import.meta.url), 'utf8')), feil);
  return { feil, advarsler, antall };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\/(?=[^/]+$)/, ''))) {
  const { feil, advarsler, antall } = problemer();
  for (const [g, n] of Object.entries(antall)) console.log(`${g.padEnd(10)} ${n.ferdige} ferdige, ${n.maler} fra maler, ${n.lister} fra lister, ${n.total} til sammen`);
  advarsler.forEach((x) => console.log('Sjekk: ' + x));
  feil.forEach((x) => console.log('FEIL: ' + x));
  console.log(feil.length ? `${feil.length} feil` : 'Innholdet er gyldig.');
  if (feil.length) process.exitCode = 1;
}
