// Turspillene: Draftduellen (rundgang) og 20 $-draften (auksjon). Ren logikk, uten Vue og Firebase.
// Verten regner ut hver tur. Mobilen svarer med «<tur>:<valg>», så et gammelt svar aldri gjelder en ny tur.
export const MONEY = 20;
export const POOL = 16;
/** Hvor mange ting hver får: fire, eller færre når dere er mange. */
export const perPlayer = (n) => Math.min(4, Math.floor(POOL / n));
export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const range = (n) => [...Array(n).keys()];
const empty = (order) => Object.fromEntries(order.map((s) => [s, []]));
/** «7:3» på tur 7 gir '3', ellers null. */
export function readTurn(raw, turn) {
  const m = /^(\d+):(.+)$/.exec(raw || '');
  return m && Number(m[1]) === turn ? m[2] : null;
}

/* ---------- Draft ---------- */
export function newDraft(seats, rand) {
  const order = shuffle(seats, rand);
  return { order, per: perPlayer(seats.length), turn: 0, teams: empty(order), left: range(POOL) };
}
/** Den som skal velge: den med færrest ting, i rekkefølgen. null når draften er ferdig. */
export function draftSeat(d) {
  const open = d.order.filter((s) => d.teams[s].length < d.per);
  if (!open.length || !d.left.length) return null;
  return open.reduce((best, s) => (d.teams[s].length < d.teams[best].length ? s : best));
}
export function draftPick(d, seat, item) {
  if (draftSeat(d) !== seat || !d.left.includes(item)) return null;
  return { ...d, turn: d.turn + 1, left: d.left.filter((x) => x !== item), teams: { ...d.teams, [seat]: [...d.teams[seat], item] } };
}
export const draftWithout = (d, seat) => ({ ...d, turn: d.turn + 1, order: d.order.filter((s) => s !== seat) });

/* ---------- Auksjon ---------- */
export function newAuction(seats, rand) {
  const order = shuffle(seats, rand), per = perPlayer(seats.length);
  return nextItem({ order, per, turn: 0, opener: 0, money: Object.fromEntries(order.map((s) => [s, MONEY])), teams: empty(order), queue: shuffle(range(POOL), rand).slice(0, per * order.length), item: null, high: null, passed: [], seat: null, last: null });
}
const open = (a) => a.order.filter((s) => a.teams[s].length < a.per);
/** Det meste en spiller kan by: alltid minst 1 $ igjen til hver tomme plass. */
export const maxBid = (a, seat) => a.money[seat] - (a.per - a.teams[seat].length - 1);
const give = (a, seat, item, price) => ({ ...a, money: { ...a.money, [seat]: a.money[seat] - price }, teams: { ...a.teams, [seat]: [...a.teams[seat], { item, price }] }, last: { seat, item, price } });
/** Neste etter seat i rekkefølgen blant de som er med. */
function after(a, seat, among) {
  const i = a.order.indexOf(seat);
  for (let k = 1; k <= a.order.length; k++) { const s = a.order[(i + k) % a.order.length]; if (among.includes(s)) return s; }
  return null;
}
function nextItem(a) {
  a = { ...a, high: null, passed: [], seat: null, item: null };
  // Bare én igjen: resten for 1 $ per ting.
  while (open(a).length === 1 && a.queue.length) { const s = open(a)[0]; a = { ...give(a, s, a.queue[0], 1), queue: a.queue.slice(1) }; }
  if (!open(a).length || !a.queue.length) return a;
  const start = after(a, a.order[(a.opener + a.order.length - 1) % a.order.length], open(a));
  return { ...a, item: a.queue[0], queue: a.queue.slice(1), seat: start, opener: (a.order.indexOf(start) + 1) % a.order.length };
}
export const auctionDone = (a) => a.item === null;
function settle(a) {
  const inn = open(a).filter((s) => !a.passed.includes(s));
  if (a.high) {
    const rivals = inn.filter((s) => s !== a.high.seat && maxBid(a, s) > a.high.amount);
    if (!rivals.length) return nextItem(give(a, a.high.seat, a.item, a.high.amount));
    return { ...a, seat: after(a, a.seat, rivals) };
  }
  if (inn.length === 1) return nextItem(give(a, inn[0], a.item, 1));
  return { ...a, seat: after(a, a.seat, inn) };
}
/** Et bud (tall) eller 'pass'. null om det ikke er lov. */
export function auctionMove(a, seat, move) {
  if (a.item === null || a.seat !== seat) return null;
  const next = { ...a, turn: a.turn + 1 };
  if (move === 'pass') return settle({ ...next, passed: [...a.passed, seat] });
  const amount = Number(move);
  if (!Number.isInteger(amount) || amount <= (a.high ? a.high.amount : 0) || amount > maxBid(a, seat)) return null;
  return settle({ ...next, high: { seat, amount } });
}
/** En spiller har gått. Tingene beholdes ikke, og auksjonen går videre uten dem. */
export function auctionWithout(a, seat) {
  const order = a.order.filter((s) => s !== seat);
  if (order.length < 2) return { ...a, order, item: null, seat: null, turn: a.turn + 1 };
  const b = { ...a, order, opener: a.opener % order.length, turn: a.turn + 1, passed: a.passed.filter((s) => s !== seat) };
  // Hadde den som gikk høyeste bud, budes tingen ut på nytt.
  if (a.high && a.high.seat === seat) return nextItem({ ...b, queue: [a.item, ...b.queue] });
  return a.seat === seat ? settle({ ...b, seat: a.order[(a.order.indexOf(seat) + a.order.length - 1) % a.order.length] }) : settle({ ...b, seat: order[(order.indexOf(a.seat) + order.length - 1) % order.length] });
}
