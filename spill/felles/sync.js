// Alt som snakker med Firebase. Rommet er felles for spillene under /spill/ og ligger i spillkveld/<KODE>:
//   host      uid-en til TV-en (bare den kan endre state)
//   created   når rommet ble laget
//   state     JSON: fase, oppgave, brukte oppgaver og stilling
//   players   a–h: { uid, name }          (hver mobil skriver bare sin egen plass, det faste rommet har a og b)
//   answers   r<runde>/<plass>: svaret     (hver mobil skriver bare sitt eget)
// Koden er fire bokstaver. Er den fire tall, er det et fast rom: det slettes aldri, og bare TV-en og de
// to mobilene som har tatt plassene, kan lese det (se databasereglene).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import { getDatabase, connectDatabaseEmulator, ref, get, set, remove, onValue, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import { FIREBASE } from './firebase-config.js';

const ROOT = 'spillkveld';
// Uten I, L og O, som er lette å forveksle.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
const SEATS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
/** Plassene i et rom. Det faste rommet er for to. */
export const seatsIn = (code) => (code === '1210' ? SEATS.slice(0, 2) : SEATS);
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const validCode = (c) => /^[A-Z0-9]{4}$/.test(c);
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => ALPHABET[b % ALPHABET.length]).join('');

const TIMEOUT = 12000;
const withTimeout = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Fikk ikke kontakt med databasen. Sjekk nettet og prøv igjen.')), TIMEOUT))]);
export const isDenied = (e) => /permission.denied/i.test((e && (e.code || '')) + ' ' + (e && e.message));

let db = null;
let uid = null;

/** Kobler til og logger inn anonymt. ?emu i adressen bruker Firebase-emulatoren (for testene). */
export async function connect() {
  if (uid) return uid;
  const emu = new URLSearchParams(location.search).has('emu');
  const cfg = emu
    ? { apiKey: 'demo-key', projectId: 'demo-minigames', databaseURL: 'http://127.0.0.1:9000?ns=demo-minigames-default-rtdb' }
    : FIREBASE;
  if (cfg.apiKey.startsWith('__')) throw new Error('Firebase-nøkkelen mangler. Den settes inn når siden publiseres, så åpne den publiserte siden.');
  const app = initializeApp(cfg);
  db = getDatabase(app);
  const auth = getAuth(app);
  if (emu) {
    connectDatabaseEmulator(db, '127.0.0.1', 9000);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  await withTimeout(auth.authStateReady());
  uid = auth.currentUser ? auth.currentUser.uid : (await withTimeout(signInAnonymously(auth))).user.uid;
  return uid;
}

const room = (code, ...path) => ref(db, ['rom', code, ROOT, ...path].join('/'));

// ---------- Låste rom ----------
// Et låst rom har et passord (pins/<KODE>, ingen kan lese det). Den som kan passordet, skriver uid-en sin til access/<KODE>/<uid>
// og får lese og skrive i rommet. Passordene ligger på denne enheten (felles for alle spillene på siden), så mobilen slipper å spørre igjen.
const PWKEY = 'fast-rom';
const pws = () => { try { return JSON.parse(localStorage.getItem(PWKEY)) || {}; } catch (e) { return {}; } };
const setPw = (c, p) => { try { const m = pws(); if (p) m[c] = p; else delete m[c]; localStorage.setItem(PWKEY, JSON.stringify(m)); } catch (e) {} };
const denied = (e) => /permission|denied/i.test(String((e && (e.code || e.message)) || ''));
/** Rommet har et passord her, eller er det faste rommet. */
export const isLocked = (c) => c === '1210' || !!pws()[c];
const claimed = new Set();
async function claim(code, ask) {
  let pw = pws()[code];
  if (!pw && ask) pw = (typeof prompt === 'function' ? prompt(`Rommet ${code} er låst. Passord:`) : '') || '';
  if (!pw) throw new Error(`Rommet ${code} er låst. Trenger passord.`);
  try { await withTimeout(set(ref(db, `access/${code}/${uid}`), pw)); } catch (e) { setPw(code, ''); claimed.delete(code); throw new Error(`Feil passord for rommet ${code}.`); }
  setPw(code, pw); claimed.add(code);
}
/** Kjører fn mot et rom. Er rommet låst, får enheten tilgang først (spør om passord om det trengs). */
async function guarded(code, fn) {
  if (pws()[code] && !claimed.has(code)) await claim(code, false);
  try { return await fn(); } catch (e) {
    if (!denied(e) || claimed.has(code)) throw e;
    await claim(code, true);
    return fn();
  }
}
/** Lager et låst rom: første som velger passord for en kode, eier koden. */
export async function lockCode(code, pw) {
  setPw(code, pw);
  try { await withTimeout(set(ref(db, 'pins/' + code), pw)); } catch (e) { /* koden hadde passord fra før: da må det stemme */ }
  await claim(code, false);
}

const tryWrite = async (p) => { try { await withTimeout(p); return true; } catch (e) { if (isDenied(e)) return false; throw e; } };

/** Rommet, null om det ikke finnes, eller false om vi ikke har lov til å se det. */
export async function readRoom(code) {
  try { return await guarded(code, async () => (await withTimeout(get(room(code)))).val()); } catch (e) { if (isDenied(e)) return false; throw e; }
}

/** Lager et nytt rom med en ledig kode. */
export async function createRoom(state, onsket) {
  for (let i = 0; i < 8; i++) {
    const code = i === 0 && onsket && validCode(onsket) && !isLocked(onsket) ? onsket : newCode();
    if (await readRoom(code)) continue;
    if (await tryWrite(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }))) return code;
  }
  throw new Error('Fant ingen ledig kode. Prøv igjen.');
}

/** Åpner det faste rommet på TV-en: fortsett som vert, lag det første gang, eller ta over en frigjort TV-plass. */
export async function openLocked(code, state) {
  const val = await readRoom(code);
  if (val && val.host === uid) return;
  if (!val && await tryWrite(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }))) return;
  if (await tryWrite(set(room(code, 'host'), uid))) return;
  throw new Error(`Koden ${code} virker ikke på denne skjermen. Hører rommet til en annen TV, kan en av mobilene frigjøre den.`);
}

/** Tar en ledig plass, eller går tilbake til plassen vi hadde. Returnerer plassen. */
export async function takeSeat(code, name, pref, ask) {
  const val = await readRoom(code);
  if (val === null) throw new Error(`Fant ikke rommet ${code}. Sjekk koden.`);
  if (val === false) throw new Error(`Fikk ikke tilgang til rommet ${code}.`);
  const players = (val && val.players) || {};
  const seats = seatsIn(code);
  const mine = seats.find((s) => players[s] && players[s].uid === uid);
  if (isLocked(code)) {
    // Låst rom: alle med passord kan ta plassene. En ny mobil (tom cache) overtar plassen med samme navn.
    const norm = (x) => String(x || '').trim().toLowerCase();
    const samme = seats.find((s) => players[s] && norm(players[s].name) === norm(name));
    // En annen enhet har allerede dette navnet: spør før plassen overtas.
    if (!mine && samme && ask && !(await ask(players[samme].name, players[samme].at))) throw new Error('Avbrutt. Bruk et annet navn hvis du er en annen enn ' + players[samme].name + '.');
    const target = mine || samme || (pref && seats.includes(pref) && !players[pref] ? pref : null) || seats.find((s) => !players[s]);
    if (!target) throw new Error('Alle plassene er tatt. Skriv samme navn som den du overtar etter.');
    await withTimeout(set(room(code, 'players', target), { uid, name, at: (mine && players[mine].at) || Date.now() }));
    return target;
  }
  const order = pref && seats.includes(pref) ? [pref, ...seats.filter((x) => x !== pref)] : seats;
  for (const s of mine ? [mine] : order) {
    if (await tryWrite(set(room(code, 'players', s), { uid, name, at: Date.now() }))) return s;
  }
  throw new Error('Rommet er fullt.');
}

/** Følger hele rommet. cb får rommet (eller null når det er borte eller vi ikke lenger har plass). */
export function watchRoom(code, cb) {
  let stop = null, dead = false;
  (async () => {
    try { if (pws()[code] && !claimed.has(code)) await claim(code, false); } catch (e) { /* feil passord: onValue gir avslag */ }
    if (!dead) stop = onValue(room(code), (snap) => cb(snap.val()), () => cb(null));
  })();
  return () => { dead = true; if (stop) stop(); };
}

export const writeState = (code, state) => withTimeout(set(room(code, 'state'), JSON.stringify(state)));
export const writeAnswer = (code, round, seat, value) => withTimeout(set(room(code, 'answers', 'r' + round, seat), String(value)));
export const clearAnswers = (code) => withTimeout(remove(room(code, 'answers')));
// Halv tegning: tegningene er større enn et svar, og ligger for seg selv.
export const writeDrawing = (code, seat, text) => withTimeout(set(room(code, 'tegninger', seat), text));
export const clearDrawings = (code) => withTimeout(remove(room(code, 'tegninger')));
export const freeSeat = (code, seat) => withTimeout(remove(room(code, 'players', seat)));
export const freeHost = (code) => withTimeout(set(room(code, 'host'), ''));
export const deleteRoom = async (code) => { if (isLocked(code)) return; await withTimeout(remove(room(code))); };

/* ---------- Brukte oppgaver, 👍/👎, egen modus og pakker ---------- */
/** Poengtabellen til hvert spill i rommet (navn -> poeng), ett spill per node. Forsiden summerer. */
export const writePoints = (code, spill, tabell) => guarded(code, () => withTimeout(set(ref(db, `rom/${code}/poeng/${spill}`), JSON.stringify(tabell))));
export const writeUsed = (code, spill, list) => withTimeout(set(room(code, 'brukt', spill), JSON.stringify(list)));
export const writeBlocked = (code, spill, list) => withTimeout(set(room(code, 'sperret', spill), JSON.stringify(list)));
export const clearUsed = (code) => withTimeout(remove(room(code, 'brukt')));
export const vote = (code, id, seat, v) => withTimeout(set(room(code, 'vurdert', id, seat), v));
// Egne oppgaver ligger utenfor rommet, så bare forfatteren og TV-en kan lese dem.
const own = (code, ...path) => ref(db, ['egne', code, ...path].join('/'));
export const writeOwn = (code, seat, text) => withTimeout(set(own(code, seat), text));
export const readOwn = async (code, seat) => (await withTimeout(get(own(code, seat)))).val();
export const watchOwn = (code, cb) => onValue(own(code), (s) => cb(s.val() || {}), () => cb({}));
export const writePot = (code, pott) => withTimeout(set(own(code, 'pott'), JSON.stringify(pott)));
export const clearOwn = (code) => withTimeout(remove(own(code)));
export const freeOwn = (code, seat) => withTimeout(remove(own(code, seat)));
const pack = (kode) => ref(db, 'pakker/' + kode);
export const readPack = async (kode) => (await withTimeout(get(pack(kode)))).val();
/** Lagrer en ny pakke. En pakke kan ikke endres. false om koden er tatt. */
export const createPack = (kode, navn, innhold) => tryWrite(set(pack(kode), { navn, laget: serverTimestamp(), innhold: JSON.stringify(innhold) }));
