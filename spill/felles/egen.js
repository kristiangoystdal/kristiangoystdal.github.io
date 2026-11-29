// Egen modus: spillerne skriver oppgavene. Ren logikk, uten Vue og Firebase.
export const LENGDER = [{ id: 'kort', navn: 'Kort', runder: 6, men: 2 }, { id: 'middels', navn: 'Middels', runder: 12, men: 3 }, { id: 'lang', navn: 'Lang', runder: 18, men: 4 }];
export const LENGDE = Object.fromEntries(LENGDER.map((l) => [l.id, l]));
/** Spillene som deles ut (Men... har egne lister). */
export const SPILL = ['flagg', 'vurdert', 'dom', 'teller', 'hvem', 'forsvarer', 'enig', 'pris'];
export const MAKS = { oppgave: 110, del: 60, navn: 40, pakke: 400 };
export const HINT = {
  flagg: ['Skriv en vane eller egenskap hos en person', 'Klapper når flyet lander'],
  vurdert: ['Skriv én ting', 'Brunost'],
  dom: ['Skriv noe folk gjør, som er greit eller ikke greit', 'Å ta den siste biten'],
  teller: ['Skriv et spørsmål som begynner med «Teller»', 'Teller suppe som middag?'],
  hvem: ['Skriv et spørsmål som begynner med «Hvem av oss»', 'Hvem av oss ville glemt passet?'],
  forsvarer: ['Skriv en påstand det går an å forsvare', 'Alle burde ha siesta'],
  enig: ['Skriv en påstand man kan være mer eller mindre enig i', 'Sokker i senga er greit'],
  pris: ['Skriv noe man kan få betalt for å gjøre', 'Gå med badehette i en uke']
};
export const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9æøåäöéü]/g, '');
export const rens = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Lengden flest stemte på. Uavgjort: middels om den er med eller ligger mellom, ellers den korteste. */
export function velgLengde(stemmer) {
  const n = (id) => stemmer.filter((x) => x === id).length, most = Math.max(...LENGDER.map((l) => n(l.id)));
  if (!most) return 'middels';
  const top = LENGDER.filter((l) => n(l.id) === most).map((l) => l.id);
  return top.length === 1 ? top[0] : top.includes('middels') || top.length === 2 ? 'middels' : top[0];
}
export const trekkMen = (lengde, rand = Math.random) => Math.floor(rand() * (LENGDE[lengde].men + 1));
/** Hvor mye hver spiller skriver. fra: det som allerede ligger i pakkene { o, f, u }. */
export function antall(lengde, n, spillere, fra = { o: 0, f: 0, u: 0 }) {
  const oppgaver = Math.max(0, (LENGDE[lengde].runder - n) * 1.5 - fra.o), deler = (har) => (n ? Math.max(0, Math.ceil((spillere * (n + 1) - har) / spillere)) : 0);
  return { o: Math.ceil(oppgaver / spillere), f: deler(fra.f), u: deler(fra.u) };
}
/** Spillene til hvert felt, jevnt fordelt. */
export function delUt(plasser, each, rand = Math.random) {
  const total = plasser.length * each, bag = [];
  while (bag.length < total) bag.push(...shuffle(SPILL, rand));
  const cut = shuffle(bag.slice(0, total), rand);
  return Object.fromEntries(plasser.map((p, i) => [p, cut.slice(i * each, (i + 1) * each)]));
}
export const bytt = (spill, rand = Math.random) => { const o = SPILL.filter((s) => s !== spill); return o[Math.floor(rand() * o.length)]; };

/**
 * Sjekker det en spiller har skrevet: { o: [{ s, t }], f: [], u: [] }. Gir feil per felt: { 'o0': 'tom', 'f1': 'lik', 'u0': 'lang' }.
 * andre: tekster fra de andre spillerne, samme form.
 */
export function sjekk(skrevet, krav, andre = []) {
  const feil = {}, seen = { o: new Set(), f: new Set(), u: new Set() };
  for (const x of andre) { x.o.forEach((y) => seen.o.add(norm(y.t))); x.f.forEach((y) => seen.f.add(norm(y))); x.u.forEach((y) => seen.u.add(norm(y))); }
  for (const k of ['o', 'f', 'u']) for (let i = 0; i < krav[k]; i++) {
    const raw = (skrevet[k] || [])[i], text = rens(k === 'o' ? raw && raw.t : raw), key = norm(text), max = k === 'o' ? MAKS.oppgave : MAKS.del;
    if (!key) feil[k + i] = 'tom';
    else if (text.length > max) feil[k + i] = 'lang';
    else if (k === 'o' && !SPILL.includes(raw.s)) feil[k + i] = 'spill';
    else if (seen[k].has(key)) feil[k + i] = 'lik';
    seen[k].add(key);
  }
  return feil;
}
/** Det en spiller har sendt, eller null om det ikke kan leses. */
export function les(raw) {
  try {
    const v = JSON.parse(raw);
    const strings = (l) => (Array.isArray(l) ? l.map(rens) : []);
    return { o: (Array.isArray(v.o) ? v.o : []).map((x) => ({ s: String(x && x.s), t: rens(x && x.t) })), f: strings(v.f), u: strings(v.u) };
  } catch (e) { return null; }
}
/**
 * Potten: alt som er skrevet, stokket. bidrag: { plass: skrevet }, pakker: [{ kode, o, f, u }]. Ting fra pakker har by: null.
 * Id-ene settes etter stokkingen, så de ikke røper hvem som skrev hva.
 */
export function lagPott(bidrag, pakker, rand = Math.random, merke = '0') {
  const o = [], f = [], u = [];
  for (const [by, x] of Object.entries(bidrag)) { x.o.forEach((y) => o.push({ s: y.s, t: y.t, by })); x.f.forEach((t) => f.push({ t, by })); x.u.forEach((t) => u.push({ t, by })); }
  for (const p of pakker) { p.o.forEach((y) => o.push({ ...y, by: null })); p.f.forEach((y) => f.push({ ...y, by: null })); p.u.forEach((y) => u.push({ ...y, by: null })); }
  const ferdig = (l, k) => shuffle(l, rand).map((x, i) => ({ ...x, id: x.id || `e~${merke}~${k}${i}` }));
  return { o: ferdig(o, 'o'), f: ferdig(f, 'f'), u: ferdig(u, 'u') };
}
/** Rekkefølgen: n Men-runder på tilfeldige plasser blant de andre. Kortere enn ønsket hvis potten er for liten. */
export function lagRekke(pott, runder, n, rand = Math.random) {
  const men = Math.min(n, pott.f.length, pott.u.length), rest = Math.min(runder - men, pott.o.length);
  return shuffle([...Array(men).fill('m'), ...Array(rest).fill('o')], rand);
}
/** Flere runder av det ubrukte: opptil antallet, med Men... blandet inn tilfeldig. */
export function flere(pott, brukt, antallRunder, rand = Math.random) {
  const m = Math.min(pott.f.length, pott.u.length) - brukt.m, o = pott.o.length - brukt.o;
  return shuffle([...Array(Math.max(0, m)).fill('m'), ...Array(Math.max(0, o)).fill('o')], rand).slice(0, antallRunder);
}
export const ubrukt = (pott, brukt) => Math.max(0, pott.o.length - brukt.o) + Math.max(0, Math.min(pott.f.length, pott.u.length) - brukt.m);
const stor = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** Setter sammen en fordel og en ulempe: «Du kan fly, men ...». */
export function menTekst(f, u) {
  const a = rens(f).replace(/[.,;!]+$/, ''), b = rens(u).replace(/^men\s+/i, '');
  return `${stor(a)}, men ${/^[A-ZÆØÅ][a-zæøå]/.test(b) ? b.charAt(0).toLowerCase() + b.slice(1) : b}`;
}
/** Oppgaven til neste plass i rekken. Forfatterne holdes utenfor oppgaven til runden er over. */
export function oppgave(pott, slag, brukt) {
  if (slag === 'm') {
    const f = pott.f[brukt.m], u = pott.u[brukt.m];
    return { oppgave: { id: `${f.id}~${u.id}`.slice(0, 80), spill: 'men', type: 'mal', innhold: { tekst: menTekst(f.t, u.t) }, kilde: 'egen' }, av: [f.by, u.by], brukt: { ...brukt, m: brukt.m + 1 } };
  }
  const x = pott.o[brukt.o];
  return { oppgave: { id: x.id, spill: x.s, type: 'tekst', innhold: { tekst: x.t }, kilde: 'egen' }, av: [x.by], brukt: { ...brukt, o: brukt.o + 1 } };
}

/* ---------- Lagrede pakker ---------- */
const BOKSTAVER = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const nyKode = (bytes) => Array.from(bytes, (b) => BOKSTAVER[b % BOKSTAVER.length]).join('');
export const rensKode = (t) => String(t || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10);
export const gyldigKode = (t) => /^[A-HJKMNP-Z]{10}$/.test(t);
/** Innholdet i en pakke: alt i potten, uten forfattere. */
export const pakkeFra = (pott) => ({ o: pott.o.map(({ s, t }) => ({ s, t })), f: pott.f.map((x) => x.t), u: pott.u.map((x) => x.t) });
/** Leser en pakke. Ugyldige og like tekster hoppes over. Id-ene følger plassen, så brukt og 👎 huskes på tvers av kvelder. */
export function lesPakke(kode, raw, hopp = new Set()) {
  const v = les(raw);
  if (!v) return null;
  const take = (l, k, get, ok, max) => { const seen = new Set(); return l.slice(0, MAKS.pakke).map((x, i) => ({ x, id: `k~${kode}~${k}${i}` })).filter(({ x, id }) => { const t = get(x), n = norm(t); if (!n || t.length > max || seen.has(n) || !ok(x) || hopp.has(id)) return false; seen.add(n); return true; }); };
  return {
    kode,
    o: take(v.o, 'o', (x) => x.t, (x) => SPILL.includes(x.s), MAKS.oppgave).map(({ x, id }) => ({ id, s: x.s, t: x.t })),
    f: take(v.f, 'f', (x) => x, () => true, MAKS.del).map(({ x, id }) => ({ id, t: x })),
    u: take(v.u, 'u', (x) => x, () => true, MAKS.del).map(({ x, id }) => ({ id, t: x }))
  };
}
