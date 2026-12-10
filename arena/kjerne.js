// Små hjelpere som alle spillene deler. Ingenting her rører siden, så logikken kan testes i Node.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const velg = (r, liste) => liste[Math.floor(r() * liste.length)];
export const klem = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const annen = (sete) => (sete === 'a' ? 'b' : 'a');
export const manh = (p, q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const kopi = (x) => JSON.parse(JSON.stringify(x));
export const hjerter = (n, maks) => '♥'.repeat(Math.max(0, n)) + '<span class="tom">' + '♥'.repeat(Math.max(0, maks - Math.max(0, n))) + '</span>';
// Tilfeldighet og flagg som flere spill deler.
export const sjanse = (r, p) => r() < p;
export const tall = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
export function vekta(r, liste) {
  let t = r() * liste.reduce((s, [, w]) => s + w, 0);
  for (const [x, w] of liste) { if (t < w) return x; t -= w; }
  return liste[liste.length - 1][0];
}
export const hash = (s) => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h >>> 0; };
