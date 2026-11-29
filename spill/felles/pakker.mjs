// Nye oppgaver til Spillkveld: node spill/felles/pakker.mjs <fil.json>   (- leser fra stdin)
// Sjekker formatet, hopper over det som finnes fra før, og legger resten til i ekstra.js.
// Oppgavene får id etter plassen i listen, så det legges bare til på slutten. Fjern eller flytt aldri en oppgave.
// Formatet og prompten til Claude står i PROMPT.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EKSTRA } from './ekstra.js';
import { FORMAT, TASKS } from './packs.js';

const key = (s) => s.toLowerCase().replace(/[^a-z0-9æøå]/g, '');
/** Feilene i én oppgave. */
export function problems(spill, row) {
  const f = FORMAT[spill];
  if (!f) return [`ukjent spill «${spill}»`];
  if (f === 1) return typeof row === 'string' && row.trim().length >= 2 && row.length <= 110 ? [] : ['skal være én tekst på 2–110 tegn'];
  const out = [];
  if (!Array.isArray(row) || row.length !== f.head + f.items) return [`skal ha ${f.head + f.items} tekster`];
  if (!row.every((x) => typeof x === 'string' && x.trim())) return ['tom tekst'];
  if (row[0].length > 80) out.push('tittelen er for lang (80)');
  if (row.slice(1).some((x) => x.length > 30)) out.push('ting og akser kan ha 30 tegn');
  if (new Set(row.slice(f.head).map(key)).size !== f.items) out.push('to ting er like');
  return out;
}
export function merge(extra, pack) {
  const have = new Set(TASKS.map((t) => t.spill + key(t.tekst))), next = structuredClone(extra), log = { nye: 0, finnes: 0, feil: [] };
  for (const [spill, rows] of Object.entries(pack)) for (const row of Array.isArray(rows) ? rows : [rows]) {
    const bad = problems(spill, row), title = Array.isArray(row) ? row[0] : row;
    if (bad.length) { log.feil.push(`${spill}: ${String(title).slice(0, 60)}: ${bad.join(', ')}`); continue; }
    const k = spill + key(title);
    if (have.has(k)) { log.finnes++; continue; }
    have.add(k); (next[spill] ??= []).push(Array.isArray(row) ? row.map((x) => x.trim()) : row.trim()); log.nye++;
  }
  return { next, log };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Bruk: node spill/felles/pakker.mjs <fil.json>');
  const raw = readFileSync(process.argv[2] === '-' ? 0 : process.argv[2], 'utf8').replace(/^[^{]*```(?:json)?/s, '').replace(/```[^}]*$/s, '');
  const { next, log } = merge(EKSTRA, JSON.parse(raw));
  const body = Object.entries(next).map(([g, rows]) => `  ${g}: [\n${rows.map((r) => '    ' + JSON.stringify(r)).join(',\n')}\n  ]`).join(',\n');
  writeFileSync(new URL('./ekstra.js', import.meta.url), `// Laget av pakker.mjs. Legg bare til på slutten, for id-ene følger plassen i listen.\nexport const EKSTRA = {\n${body}\n};\n`);
  console.log(`Nye: ${log.nye}. Fantes fra før: ${log.finnes}. Feil: ${log.feil.length}.`);
  log.feil.forEach((x) => console.log('  ' + x));
  if (log.feil.length) process.exitCode = 1;
}
