// Felles innholdsformat og trekkmotor. Ren logikk, uten Vue og Firebase.
// En oppgave: { id, spill, type, innhold, kilde }.
//   type     tekst (ferdig), liste (fra en lang liste) eller mal (satt sammen av deler)
//   innhold  det spillet viser: { tekst, items, top, bottom, left, right }
//   kilde    innebygd eller egen
// Id-ene er stabile og kan brukes som nøkler i databasen.
import { TASKS } from './packs.js';
import { MALER } from './maler.js';

/** Spillene som har en pakkefil i pakker/<spill>.json. */
export const PAKKER = ['vurdert', 'hvem', 'dom', 'forsvarer'];
const innebygd = (id, spill, type, innhold) => ({ id, spill, type, innhold, kilde: 'innebygd' });
export const fraTask = ({ id, spill, ...innhold }) => innebygd(id, spill, 'tekst', innhold);
export const fraPakke = (spill, tekster) => tekster.map((tekst, i) => innebygd(`${spill}~p${i + 1}`, spill, spill === 'vurdert' ? 'liste' : 'tekst', { tekst }));
/** Alle kombinasjoner av deler som har et felles merke. */
export function fraMal(spill) {
  const out = [];
  for (const m of MALER[spill] || []) m.a.forEach(([a, ...ma], i) => m.b.forEach(([b, ...mb], j) => {
    if (ma.some((x) => mb.includes(x))) out.push(innebygd(`${spill}~${m.id}~${i + 1}~${j + 1}`, spill, 'mal', { tekst: m.tekst(a, b) }));
  }));
  return out;
}
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9æøå]/g, '');
/** Alt innhold i ett spill, uten like tekster. */
export function utvalg(spill, pakke = []) {
  const seen = new Set();
  return [...TASKS.filter((t) => t.spill === spill).map(fraTask), ...fraPakke(spill, pakke), ...fraMal(spill)].filter((t) => {
    const k = norm(t.innhold.tekst) + norm((t.innhold.items || []).join());
    return seen.has(k) ? false : seen.add(k);
  });
}
const pick = (list, rand) => list[Math.floor(rand() * list.length)];
/**
 * Trekker en oppgave som ikke er brukt eller sperret. Er alt brukt, begynner spillet på nytt (nytt: true).
 * Malene er mange flere enn de ferdige, så typen trekkes først.
 */
export function trekk(pool, brukt, sperret, rand = Math.random) {
  const used = new Set(brukt), no = new Set(sperret), ok = pool.filter((t) => !no.has(t.id));
  let left = ok.filter((t) => !used.has(t.id));
  const nytt = !left.length;
  if (nytt) left = ok.length > 1 ? ok.filter((t) => t.id !== brukt[brukt.length - 1]) : ok;
  if (!left.length) return null;
  const types = [...new Set(left.map((t) => (t.type === 'mal' ? 'mal' : 'ferdig')))];
  const type = pick(types, rand);
  const oppgave = pick(left.filter((t) => (t.type === 'mal' ? 'mal' : 'ferdig') === type), rand);
  return { oppgave, nytt, brukt: nytt ? [oppgave.id] : [...brukt, oppgave.id] };
}
/** 👎 fra minst halvparten av spillerne i runden sperrer oppgaven. */
export const sperres = (stemmer, spillere) => spillere.length > 0 && 2 * spillere.filter((s) => stemmer[s] === '-1').length >= spillere.length;
