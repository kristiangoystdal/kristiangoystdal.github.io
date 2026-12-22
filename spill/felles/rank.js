// Rangeringsmotoren: Blindranking, Skjult tema og vriene. Ren logikk, uten Vue og Firebase.
// En liste er en rekkefølge: list[plass] = ting (0–7). Svaret fra mobilen i blindrangeringen er plassene i den
// rekkefølgen tingene ble vist: placed[k] = plassen til ting order[k].
export const SIZE = 8;
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const isSlot = (x) => Number.isInteger(x) && x >= 0 && x < SIZE;

export function shuffled(rand = Math.random) {
  const a = [...Array(SIZE).keys()];
  for (let i = SIZE - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Plassene så langt, eller [] om svaret er ugyldig. */
export function readPlaced(s) {
  const p = parse(s);
  return Array.isArray(p) && p.length <= SIZE && p.every(isSlot) && new Set(p).size === p.length ? p : [];
}
export function readList(s) {
  const p = readPlaced(s);
  return p.length === SIZE ? p : null;
}
export function toList(order, placed) {
  const list = Array(SIZE).fill(null);
  placed.forEach((slot, k) => { list[slot] = order[k]; });
  return list;
}
/** Hvor like to lister er, 0–100 %: 100 er helt like, 0 er helt motsatt. Som i Rangeringshatten. */
export function similarity(a, b) {
  return Math.round(100 * (1 - distance(a, b) / (SIZE * SIZE / 2)));
}
/** Hvor mange plasser tingene har flyttet seg til sammen. */
export function distance(a, b) {
  let d = 0;
  for (let i = 0; i < SIZE; i++) d += Math.abs(a.indexOf(i) - b.indexOf(i));
  return d;
}
/** Tingen dere er mest uenige om. */
export function biggestFight(lists) {
  let best = { item: 0, gap: -1 };
  for (let i = 0; i < SIZE; i++) {
    const at = lists.map((l) => l.indexOf(i)), gap = Math.max(...at) - Math.min(...at);
    if (gap > best.gap) best = { item: i, gap };
  }
  return best;
}
export function move(list, from, to) {
  const l = list.slice();
  l.splice(to, 0, l.splice(from, 1)[0]);
  return l;
}
/** Ett bytte: { item, to } som faktisk flytter tingen, eller null. */
export function readSwap(s, list) {
  const p = parse(s);
  return p && isSlot(p.item) && isSlot(p.to) && list.indexOf(p.item) !== p.to ? { item: p.item, to: p.to } : null;
}

/** Den felles listen: tingene sortert etter snittplasseringen. Likt snitt avgjøres av den første listen. */
export function consensus(lists) {
  const avg = (item) => lists.reduce((t, o) => t + o.indexOf(item), 0) / lists.length;
  return [...Array(SIZE).keys()].sort((x, y) => avg(x) - avg(y) || lists[0].indexOf(x) - lists[0].indexOf(y));
}

/** Poeng (0–4) etter hvor nær en liste er snittplasseringen til alle. */
export function nearAverage(list, lists) {
  let d = 0;
  for (let i = 0; i < SIZE; i++) d += Math.abs(list.indexOf(i) - lists.reduce((t, l) => t + l.indexOf(i), 0) / lists.length);
  return Math.max(0, Math.round(4 * (1 - d / (SIZE * SIZE / 2))));
}
