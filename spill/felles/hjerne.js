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
/** Alle har svart. Mer enn halvparten på samme ord er nok, så med to må begge ha det. svar: { plass: ord } */
export function neste(h, svar) {
  const seats = Object.keys(svar), antall = new Map();
  for (const s of seats) { const k = norm(svar[s]); antall.set(k, { ord: antall.has(k) ? antall.get(k).ord : svar[s], n: (antall.get(k) || { n: 0 }).n + 1 }); }
  const topp = [...antall.values()].sort((x, y) => y.n - x.n), klart = topp[0].n > seats.length / 2;
  const historie = [...h.historie, { ord: h.ord, svar }], brukt = [...new Set([...h.brukt, ...antall.keys()])];
  if (klart || h.steg >= MAKS) return { ...h, historie, brukt, ferdig: true, klart, fasit: klart ? topp[0].ord : null };
  return { ...h, historie, brukt, steg: h.steg + 1, ord: topp.slice(0, 2).map((x) => x.ord) };
}
/** Dere mente det samme, for eksempel «bil» og «biler». Gjelder siste forsøk. */
export function godkjenn(h) {
  const sist = h.historie[h.historie.length - 1];
  return sist && !h.klart ? { ...h, ferdig: true, klart: true, fasit: Object.values(sist.svar)[0] } : h;
}
