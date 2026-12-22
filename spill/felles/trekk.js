// Felles innholdsformat og trekkmotor. Ren logikk, uten Vue og Firebase.
// En oppgave: { id, spill, type, innhold, kilde }.
//   type     tekst (ferdig), liste (fra en lang liste) eller mal (satt sammen av deler)
//   innhold  det spillet viser: { tekst, items, top, bottom, left, right }
//   kilde    innebygd eller egen
// Id-ene er stabile og kan brukes som nøkler i databasen.
import { TASKS, JULTASKS } from './packs.js';
import { MALER } from './maler.js';

/** Spillene som har en pakkefil i pakker/<spill>.json. */
export const PAKKER = ['flagg', 'vurdert', 'dom', 'teller', 'men', 'hvem', 'enig', 'pris', 'topp', 'forsvarer', 'kjenner', 'tegning', 'midt'];
/** Spillene som trekker ting fra de store listene i pakker/lister.json, og hvor mange ting en runde har. */
export const LISTER = { ranking: 8, blind: 8, skjult: 8, bort: 4, bytt: 3, oy: 8, hundre: 4, auksjon: 16, kart: 6 };
/** Filen innholdet ligger i, eller null. */
export const pakkeNavn = (spill) => (LISTER[spill] ? 'lister' : PAKKER.includes(spill) ? spill : null);
const innebygd = (id, spill, type, innhold) => ({ id, spill, type, innhold, kilde: 'innebygd' });
export const fraTask = ({ id, spill, ...innhold }) => innebygd(id, spill, 'tekst', innhold);
/** En rad er en tekst, en liste med teksten og valgene, eller { par: raden } når den er laget for et par. Id-en følger plassen i filen. */
const innhold = (r) => (Array.isArray(r) ? { tekst: r[0], items: r.slice(1) } : { tekst: r });
export const fraPakke = (spill, rader) => rader.map((r, i) => ({ ...innebygd(`${spill}~p${i + 1}`, spill, spill === 'vurdert' ? 'liste' : 'tekst', innhold(r.par || r)), ...(r.par ? { par: true } : {}) }));
/** Alle kombinasjoner av deler som har et felles merke. */
export function fraMal(spill) {
  const out = [];
  for (const m of MALER[spill] || []) m.a.forEach(([a, ...ma], i) => m.b.forEach(([b, ...mb], j) => {
    if (ma.some((x) => mb.includes(x))) out.push(innebygd(`${spill}~${m.id}~${i + 1}~${j + 1}`, spill, 'mal', m.items ? { tekst: m.tekst(a, b), items: [a, b] } : { tekst: m.tekst(a, b) }));
  }));
  return out;
}
/** Tilfeldige tall som alltid blir de samme for samme frø. */
function froRand(n) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function stokk(list, fro) {
  const out = list.slice(), rand = froRand(fro);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** En kategori per stor liste. Den deles i runder når den trekkes, se rundeFra. Vinklene er [tekst], [tekst, øverst, nederst] eller [tekst, venstre, høyre, nederst, øverst].
 * Hver vinkel brukes én gang før spillet begynner på nytt. */
export const fraLister = (spill, lister) => lister.filter((l) => l[spill]).map((l) => ({
  id: `${spill}~${l.id}`, spill, type: 'liste', kilde: 'innebygd', innhold: { tekst: l[spill][0][0] }, ting: l.ting, vinkler: l[spill], runder: Math.min(l[spill].length, Math.floor(l.ting.length / LISTER[spill])), ...(l.par ? { par: true } : {})
}));
/** Runde n i en kategori: neste bit av den stokkede listen, og neste vinkel. Id-en er kategori, frø og n. */
export function rundeFra(kat, fro, n) {
  const k = LISTER[kat.spill], [tekst, ...v] = stokk(kat.vinkler, fro + 1)[n % kat.vinkler.length];
  const ender = v.length === 4 ? { left: v[0], right: v[1], bottom: v[2], top: v[3] } : v.length ? { top: v[0], bottom: v[1] } : {};
  return innebygd(`${kat.id}~${fro.toString(36)}~${n}`, kat.spill, 'liste', { tekst, ...ender, items: stokk(kat.ting, fro).slice(n * k, (n + 1) * k) });
}
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9æøå]/g, '');
/** Alt innhold i ett spill, uten like tekster. pakke er innholdet i filen til spillet. par: også oppgavene for par. */
export function utvalg(spill, pakke = [], par = true) {
  const passer = (t) => par || !t.par;
  if (LISTER[spill]) return [...TASKS.filter((t) => t.spill === spill).map(fraTask), ...fraLister(spill, pakke).filter(passer)];
  const seen = new Set();
  return [...TASKS.filter((t) => t.spill === spill).map(fraTask), ...fraPakke(spill, pakke), ...fraMal(spill)].filter(passer).filter((t) => {
    const k = norm(t.innhold.tekst) + norm((t.innhold.items || []).join());
    return seen.has(k) ? false : seen.add(k);
  });
}
/** Juleutgaven: bare juleoppgavene til spillet. */
export const juleutvalg = (spill) => JULTASKS.filter((t) => t.spill === spill).map(fraTask);
export const erJul = (id) => id.includes('~jul');
const pick = (list, rand) => list[Math.floor(rand() * list.length)];
/**
 * Trekker en oppgave som ikke er brukt eller sperret. Er alt brukt, begynner spillet på nytt (nytt: true).
 * Malene og listene er mange flere enn de ferdige, så typen trekkes først.
 * Lister: kategoriene som er brukt minst, kommer først, og tingene i en kategori gjentas ikke før spillet begynner på nytt.
 * 👎 på en runde fra en liste sperrer hele kategorien, for de samme tingene kommer uansett ikke sammen igjen.
 */
export function trekk(pool, brukt, sperret, rand = Math.random) {
  const used = new Set(brukt), no = new Set(sperret), last = brukt[brukt.length - 1] || '';
  const av = (t, ids) => ids.filter((id) => id.startsWith(t.id + '~'));
  const ok = pool.filter((t) => (t.ting ? !av(t, sperret).length : !no.has(t.id)));
  let left = ok.filter((t) => (t.ting ? av(t, brukt).length < t.runder : !used.has(t.id)));
  const nytt = !left.length;
  if (nytt) left = ok.length > 1 ? ok.filter((t) => t.id !== last && !last.startsWith(t.id + '~')) : ok;
  if (!left.length) return null;
  const slag = (t) => (t.ting ? 'ting' : t.type === 'mal' ? 'mal' : 'ferdig');
  const type = pick([...new Set(left.map(slag))], rand);
  let valg = left.filter((t) => slag(t) === type);
  const n = (t) => (nytt ? 0 : av(t, brukt).length);
  if (type === 'ting') { const min = Math.min(...valg.map(n)); valg = valg.filter((t) => n(t) === min); }
  let oppgave = pick(valg, rand);
  if (oppgave.ting) {
    // Den første runden i en kategori bestemmer frøet, så de neste tar resten av den samme stokkede listen.
    const for_ = nytt ? [] : av(oppgave, brukt), fro = for_.length ? parseInt(for_[0].slice(oppgave.id.length + 1), 36) : Math.floor(rand() * 2147483647);
    oppgave = rundeFra(oppgave, fro, for_.length);
  }
  return { oppgave, nytt, brukt: nytt ? [oppgave.id] : [...brukt, oppgave.id] };
}
/** 👎 fra minst halvparten av spillerne i runden sperrer oppgaven. */
export const sperres = (stemmer, spillere) => spillere.length > 0 && 2 * spillere.filter((s) => stemmer[s] === '-1').length >= spillere.length;
