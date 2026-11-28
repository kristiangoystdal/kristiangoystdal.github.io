// Motorene i fase 3: Skala (skala, pris), Plukk (bytt, oy) og Poeng (hundre). Ren logikk, uten Vue og Firebase.
// Hvert svar er JSON fra mobilen. read() gir svaret om det er gyldig, ellers null.
export const ROLES = ['Behold', 'Bytt', 'Kast'];
export const PICKS = 3;
export const STEP = 5;
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const int = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const distinct = (a) => new Set(a).size === a.length;

export function read(motor, raw, task) {
  const v = raw === undefined ? null : parse(raw);
  if (v === null || v === undefined) return null;
  switch (motor) {
    case 'skala': return int(v.own, 0, 10) && int(v.guess, 0, 10) ? { own: v.own, guess: v.guess } : null;
    // Kroner. -1 betyr ikke for noen pris.
    case 'pris': return int(v, -1, 1e9) ? v : null;
    // roles[i] = hva som skjer med ting i
    case 'bytt': return Array.isArray(v) && v.length === 3 && v.every((x) => int(x, 0, 2)) && distinct(v) ? v : null;
    case 'oy': return Array.isArray(v) && v.length === PICKS && v.every((x) => int(x, 0, task.items.length - 1)) && distinct(v) ? v : null;
    case 'hundre': return Array.isArray(v) && v.length === task.items.length && v.every((x) => int(x, 0, 100) && x % STEP === 0) && v.reduce((t, x) => t + x, 0) === 100 ? v : null;
    default: return null;
  }
}
/** Hvor like to svar er, 0–100 %. */
export function similarity(motor, a, b) {
  switch (motor) {
    case 'skala': return 100 - 10 * Math.abs(a.own - b.own);
    case 'pris':
      if (a === b) return 100;
      if (a < 0 || b < 0) return 0;
      return Math.round(100 * Math.min(a, b) / Math.max(a, b));
    case 'bytt': return Math.round(100 * a.filter((x, i) => x === b[i]).length / 3);
    case 'oy': return Math.round(100 * a.filter((x) => b.includes(x)).length / PICKS);
    case 'hundre': return 100 - a.reduce((t, x, i) => t + Math.abs(x - b[i]), 0) / 2;
    default: return 0;
  }
}
/** Poeng for å gjette tallet (snittet når det er flere): 3 for blink, 2 for én unna, 1 for to unna. */
export const guessPoints = (guess, real) => Math.max(0, 3 - Math.round(Math.abs(guess - real)));
/** Snittet av fn for alle par. */
export function pairMean(list, fn) {
  let n = 0, sum = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { sum += fn(list[i], list[j]); n++; }
  return n ? Math.round(sum / n) : 100;
}
export const kroner = (n) => (n < 0 ? 'Ikke for noen pris' : n === 0 ? 'Gratis' : `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} kr`);
