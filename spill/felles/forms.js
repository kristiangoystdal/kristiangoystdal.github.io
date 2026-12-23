// Motorene i fase 3: Skala (skala, pris), Plukk (bytt, oy) og Poeng (hundre). Ren logikk, uten Vue og Firebase.
// Hvert svar er JSON fra mobilen. read() gir svaret om det er gyldig, ellers null.
export const ROLES = ['Behold', 'Bytt', 'Kast'];
export const PICKS = 3;
export const STEP = 5;
export const LIST = 5;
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
    case 'liste': return Array.isArray(v) && v.length === LIST && v.every((x) => typeof x === 'string' && x.trim() && x.length <= 30) ? v.map((x) => x.trim()) : null;
    // Eget svar, og gjetningen på svaret til plassen om.
    case 'kjenner': return int(v.own, 0, task.items.length - 1) && int(v.guess, 0, task.items.length - 1) && /^[a-h]$/.test(v.om) ? { own: v.own, guess: v.guess, om: v.om } : null;
    // [x, y] for hver ting, 0–100
    case 'kart': return Array.isArray(v) && v.length === task.items.length && v.every((p) => Array.isArray(p) && p.length === 2 && int(p[0], 0, 100) && int(p[1], 0, 100)) ? v : null;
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
    case 'liste': return matchLists({ a, b }, []).sim;
    case 'kart': return Math.round(100 - 100 * a.reduce((t, p, i) => t + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / a.length / Math.hypot(100, 100));
    default: return 0;
  }
}
/**
 * Poeng (0–4) for likhet. I Hundre poeng og Kartet blir selv tilfeldige svar 60–70 % like, så der teller bare
 * likheten over 60 %: 4 fra 95 %, 3 fra 85 %, 2 fra 75 %, 1 fra 65 %.
 */
export const simPoeng = (motor, sim) => (motor === 'hundre' || motor === 'kart' ? Math.max(0, Math.min(4, Math.round((sim - 60) / 10))) : Math.round(sim / 25));
/**
 * Topp fem, med godkjente par. Med to får begge det samme (minst 1), med flere etter hvor like hver var de andre.
 */
export function listePoeng(lists, merges) {
  const { group, sim } = matchLists(lists, merges), seats = Object.keys(lists);
  const of = (s) => new Set(lists[s].map((_, i) => group[s + i]));
  if (seats.length < 3) return Object.fromEntries(seats.map((s) => [s, Math.max(1, Math.round(sim / 25))]));
  return Object.fromEntries(seats.map((x) => {
    const a = of(x), andre = seats.filter((y) => y !== x);
    return [x, Math.round(andre.reduce((t, y) => t + (100 * [...of(y)].filter((g) => a.has(g)).length) / LIST, 0) / andre.length / 25)];
  }));
}
/** Kjenner du meg?: hvem du gjetter på. Alle gjetter på den neste i rekken, så med to gjetter dere på hverandre. */
export const gjetterPa = (plasser, plass) => plasser[(plasser.indexOf(plass) + 1) % plasser.length];
/** Hvem som gjettet riktig: { plass: true, false eller null når den det gjaldt, har gått }. */
export const treff = (svar) => Object.fromEntries(Object.entries(svar).map(([s, v]) => [s, svar[v.om] ? svar[v.om].own === v.guess : null]));
/** Full pott i alle spill: ingen runde gir mer enn dette til én spiller. */
export const FULL = 4;
/** Poeng for å gjette tallet (snittet når det er flere): 4 for blink, 3 for én unna, 1 for to unna. */
export const guessPoints = (guess, real) => [4, 3, 1][Math.round(Math.abs(guess - real))] || 0;
/** Snittet av fn for alle par. */
export function pairMean(list, fn) {
  let n = 0, sum = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { sum += fn(list[i], list[j]); n++; }
  return n ? Math.round(sum / n) : 100;
}
export const kroner = (n) => (n < 0 ? 'Ikke for noen pris' : n === 0 ? 'Gratis' : `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} kr`);

/* ---------- Topp fem ---------- */
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9æøåäöéü]/g, '');
/**
 * Grupperer like svar. lists: { plass: [fem svar] }, merges: par av svar («a2» er tredje svar fra a) dere har godkjent som like.
 * Gir gruppen til hvert svar, hvilke som er treff (minst to spillere), og likheten som snitt av alle par.
 */
export function matchLists(lists, merges) {
  const parent = {}, root = (x) => (parent[x] === x ? x : root(parent[x])), join = (a, b) => { if (parent[a] && parent[b]) parent[root(a)] = root(b); };
  const seen = {};
  for (const [s, l] of Object.entries(lists)) l.forEach((text, i) => { const id = s + i, k = norm(text) || id; parent[id] = id; if (seen[k]) join(id, seen[k]); else seen[k] = id; });
  merges.forEach(([a, b]) => join(a, b));
  const group = Object.fromEntries(Object.keys(parent).map((id) => [id, root(id)]));
  const of = (s) => new Set(lists[s].map((_, i) => group[s + i]));
  const hit = new Set(Object.keys(group).filter((id) => Object.keys(group).some((o) => o[0] !== id[0] && group[o] === group[id])));
  const sim = pairMean(Object.keys(lists), (x, y) => { const b = of(y); return 100 * [...of(x)].filter((g) => b.has(g)).length / LIST; });
  return { group, hit, sim };
}
