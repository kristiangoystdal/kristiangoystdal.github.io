// Halv tegning: hver tegner sin del av samme figur. Ren logikk, uten Vue og Firebase.
// En tegning er en liste med streker: [farge, x, y, x, y, ...] i et felt på B × H.
export const B = 300, H = 220;
export const FARGER = ['#1c1b4b', '#d8315b', '#17a673', '#3d6bff', '#f08a24'];
export const MAKS = 7600; // tegn i databasen
export const MERKER = [120, 180]; // der delene møtes
const int = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
const strek = (s) => Array.isArray(s) && s.length >= 3 && s.length % 2 === 1 && int(s[0], FARGER.length - 1) && s.slice(1).every((v, i) => int(v, i % 2 ? H : B));
/** Tegningen fra en mobil i denne runden: { r: runde, f: ferdig, s: streker }, eller null. */
export function les(raw, runde) {
  try {
    const v = JSON.parse(raw);
    return v && v.r === runde && Array.isArray(v.s) && v.s.every(strek) ? { ferdig: v.f === 1, streker: v.s } : null;
  } catch (e) { return null; }
}
export const skriv = (runde, streker, ferdig) => JSON.stringify({ r: runde, f: ferdig ? 1 : 0, s: streker });
/** Banen til en strek. Bare hele tall når hit, så den er trygg i SVG. */
export function bane([, ...p]) {
  if (p.length === 2) return `M${p[0]} ${p[1]}h.1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
  return d;
}
/** To og to sammen. Er dere et odde tall, er den siste figuren delt i tre. */
export function grupper(plasser, rand = Math.random) {
  const a = plasser.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const out = [];
  while (a.length) out.push(a.splice(0, a.length === 3 ? 3 : 2));
  return out;
}
/** Hvilken del en plass tegner. */
export function del(grupper_, plass) {
  const g = grupper_.find((x) => x.includes(plass));
  if (!g) return null;
  const i = g.indexOf(plass);
  return { i, av: g.length, forste: i === 0, siste: i === g.length - 1, navn: g.length === 2 ? ['øverste halvdel', 'nederste halvdel'][i] : ['øverste del', 'midten', 'nederste del'][i] };
}
