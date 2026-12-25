// Samme hjerne: to ord, og alle skriver ordet som binder dem sammen. Ordene dere skrev, blir de neste to.
// Ren logikk, uten Vue og Firebase.
export const MAKS = 8; // forsøk
export const LENGDE = 20;
export const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9æøåäöéü]/g, '');
export const rens = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
export const ny = ([a, b]) => ({ steg: 1, ord: [a, b], historie: [], brukt: [norm(a), norm(b)], ferdig: false, klart: false });
/** Hva som er galt med et ord, eller null. */
export function feil(tekst, h) {
  const t = rens(tekst), n = norm(t);
  if (!n) return 'tom';
  if (t.length > LENGDE) return 'lang';
  return h.brukt.includes(n) ? 'brukt' : null;
}
/** Ordet fra en mobil på dette forsøket: { s: forsøk, t: ord }. */
export function les(raw, h) {
  try {
    const v = JSON.parse(raw);
    return v && v.s === h.steg && typeof v.t === 'string' && !feil(v.t, h) ? rens(v.t) : null;
  } catch (e) { return null; }
}
/** Alle har svart. Runden er vunnet når alle har skrevet samme ord. svar: { plass: ord } */
export function neste(h, svar, tilfeldig = Math.random, nokkel = norm) {
  const seats = Object.keys(svar), antall = new Map();
  for (const s of seats) { const k = nokkel(svar[s]); antall.set(k, { ord: antall.has(k) ? antall.get(k).ord : svar[s], n: (antall.get(k) || { n: 0 }).n + 1 }); }
  // Står det likt, trekkes det hvilke ord som går videre.
  const topp = [...antall.values()].map((x) => ({ ...x, lodd: tilfeldig() })).sort((x, y) => y.n - x.n || x.lodd - y.lodd), klart = topp[0].n === seats.length;
  const historie = [...h.historie, { ord: h.ord, svar }], brukt = [...new Set([...h.brukt, ...Object.values(svar).map(norm)])];
  if (klart || h.steg >= MAKS) return { ...h, historie, brukt, ferdig: true, klart, fasit: klart ? topp[0].ord : null };
  return { ...h, historie, brukt, steg: h.steg + 1, ord: topp.slice(0, 2).map((x) => x.ord) };
}
/** Ett poeng til hver som skrev det samme som noen andre: { plass: 1 eller 0 }. */
export function like(svar, nokkel = norm) {
  const ord = Object.values(svar).map(nokkel);
  return Object.fromEntries(Object.entries(svar).map(([s, o]) => [s, ord.filter((x) => x === nokkel(o)).length > 1 ? 1 : 0]));
}
/** Dere mente det samme, for eksempel «bil» og «biler». Gjelder siste forsøk. */
export function godkjenn(h) {
  const sist = h.historie[h.historie.length - 1];
  return sist && !h.klart ? { ...h, ferdig: true, klart: true, fasit: Object.values(sist.svar)[0] } : h;
}
