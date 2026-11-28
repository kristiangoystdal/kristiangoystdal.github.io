// Turspillene: Draftduellen og 20 $-draften. Ren logikk, uten Vue og Firebase.
// I begge dukker tingene opp én om gangen, og ingen vet hva som kommer etterpå.
// Verten regner ut hvert trekk. Mobilen svarer med «<tur>:<valg>», så et gammelt svar aldri gjelder en ny tur.
export const MONEY = 20;
export const POOL = 16;
/** Hvor mange ting hver får: fire, eller færre når dere er mange. */
export const perPlayer = (n) => Math.min(4, Math.floor(POOL / n));
export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** «7:3» på tur 7 gir '3', ellers null. */
export function readTurn(raw, turn) {
  const m = /^(\d+):(.+)$/.exec(raw || '');
  return m && Number(m[1]) === turn ? m[2] : null;
}

/** kind: draft (ta eller send videre) eller auksjon. Med flere enn to er auksjonen åpen: førstemann til å by. */
export function newGame(kind, seats, rand) {
  const order = shuffle(seats, rand), per = perPlayer(seats.length);
  const each = (v) => Object.fromEntries(order.map((s) => [s, v()]));
  return nextItem({
    kind, free: kind === 'auksjon' && seats.length > 2, order, per, turn: 0, opener: 0, money: kind === 'auksjon' ? each(() => MONEY) : null, teams: each(() => []),
    queue: shuffle([...Array(POOL).keys()], rand).slice(0, per * order.length), item: null, high: null, passed: [], seat: null, last: null
  });
}
export const isDone = (a) => a.item === null;
const open = (a) => a.order.filter((s) => a.teams[s].length < a.per);
/** De som fortsatt kan få tingen. */
export const stillIn = (a) => open(a).filter((s) => !a.passed.includes(s));
/** Det meste en spiller kan by: alltid minst 1 $ igjen til hver tomme plass. */
export const maxBid = (a, seat) => a.money[seat] - (a.per - a.teams[seat].length - 1);
const give = (a, seat, item, price) => ({
  ...a, money: a.money && { ...a.money, [seat]: a.money[seat] - price }, teams: { ...a.teams, [seat]: [...a.teams[seat], { item, price: a.money ? price : 0 }] }, last: { seat, item, price: a.money ? price : 0 }
});
/** Neste etter seat i rekkefølgen blant dem i among. */
function after(a, seat, among) {
  const i = a.order.indexOf(seat);
  for (let k = 1; k <= a.order.length; k++) { const s = a.order[(i + k) % a.order.length]; if (among.includes(s)) return s; }
  return null;
}
function nextItem(a) {
  a = { ...a, turn: a.turn + 1, high: null, passed: [], seat: null, item: null };
  // Bare én igjen med ledig plass: den får resten (for 1 $ per ting i auksjonen).
  while (open(a).length === 1 && a.queue.length) { const s = open(a)[0]; a = { ...give(a, s, a.queue[0], 1), queue: a.queue.slice(1) }; }
  if (!open(a).length || !a.queue.length) return a;
  const start = after(a, a.order[(a.opener + a.order.length - 1) % a.order.length], open(a));
  return { ...a, item: a.queue[0], queue: a.queue.slice(1), seat: a.free ? null : start, opener: (a.order.indexOf(start) + 1) % a.order.length };
}
function settle(a) {
  const inn = stillIn(a);
  if (a.high) {
    const rivals = inn.filter((s) => s !== a.high.seat && maxBid(a, s) > a.high.amount);
    if (!rivals.length) return nextItem(give(a, a.high.seat, a.item, a.high.amount));
    return a.free ? a : { ...a, turn: a.turn + 1, seat: after(a, a.seat, rivals) };
  }
  // Alle andre har passet: den siste får tingen.
  if (inn.length === 1) return nextItem(give(a, inn[0], a.item, 1));
  return a.free ? a : { ...a, turn: a.turn + 1, seat: after(a, a.seat, inn) };
}
/** Kan spilleren gjøre noe nå? */
export const canMove = (a, seat) => !isDone(a) && (a.free ? stillIn(a).includes(seat) && !(a.high && a.high.seat === seat) : a.seat === seat);
/** Draft: 'ta' eller 'pass'. Auksjon: et bud (tall) eller 'pass'. null om det ikke er lov. */
export function move(a, seat, what) {
  if (!canMove(a, seat)) return null;
  if (what === 'pass') return settle({ ...a, passed: [...a.passed, seat] });
  if (a.kind === 'draft') return what === 'ta' ? nextItem(give(a, seat, a.item, 0)) : null;
  const amount = Number(what);
  if (!Number.isInteger(amount) || amount <= (a.high ? a.high.amount : 0) || amount > maxBid(a, seat)) return null;
  return settle({ ...a, high: { seat, amount } });
}
/** TV-en i den åpne auksjonen: høyeste bud får tingen nå. */
export const sold = (a) => (a.free && a.high ? nextItem(give(a, a.high.seat, a.item, a.high.amount)) : null);
/** En spiller har gått. Spillet går videre uten dem. */
export function without(a, seat) {
  const order = a.order.filter((s) => s !== seat);
  const b = { ...a, order, opener: order.length ? a.opener % order.length : 0, passed: a.passed.filter((s) => s !== seat) };
  if (order.length < 2) return { ...b, turn: a.turn + 1, item: null, seat: null };
  // Var det deres bud eller tur, bys tingen ut på nytt.
  if (a.seat === seat || (a.high && a.high.seat === seat)) return nextItem({ ...b, queue: [a.item, ...b.queue] });
  const rivals = stillIn(b).filter((s) => !b.high || (s !== b.high.seat && maxBid(b, s) > b.high.amount));
  return rivals.length < (b.high ? 1 : 2) ? settle(b) : b;
}
