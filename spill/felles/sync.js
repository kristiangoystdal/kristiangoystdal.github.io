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
export const seatsIn = (code) => (isLocked(code) ? SEATS.slice(0, 2) : SEATS);
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const isLocked = (c) => /^\d{4}$/.test(c);
export const validCode = (c) => isLocked(c) || new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`).test(c);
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

const room = (code, ...path) => ref(db, [ROOT, code, ...path].join('/'));
const tryWrite = async (p) => { try { await withTimeout(p); return true; } catch (e) { if (isDenied(e)) return false; throw e; } };

/** Rommet, null om det ikke finnes, eller false om vi ikke har lov til å se det. */
export async function readRoom(code) {
  try { return (await withTimeout(get(room(code)))).val(); } catch (e) { if (isDenied(e)) return false; throw e; }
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
export async function takeSeat(code, name) {
  const val = await readRoom(code);
  if (val === null) throw new Error(`Fant ikke rommet ${code}. Sjekk koden.`);
  const mine = val && seatsIn(code).find((s) => val.players && val.players[s] && val.players[s].uid === uid);
  for (const s of mine ? [mine] : seatsIn(code)) {
    if (await tryWrite(set(room(code, 'players', s), { uid, name }))) return s;
  }
  throw new Error(isLocked(code) ? `Koden ${code} virker ikke på denne mobilen. Er det deres faste rom, kan TV-en frigjøre plassen din.` : 'Rommet er fullt.');
}

/** Følger hele rommet. cb får rommet (eller null når det er borte eller vi ikke lenger har plass). */
export const watchRoom = (code, cb) => onValue(room(code), (snap) => cb(snap.val()), () => cb(null));

export const writeState = (code, state) => withTimeout(set(room(code, 'state'), JSON.stringify(state)));
export const writeAnswer = (code, round, seat, value) => withTimeout(set(room(code, 'answers', 'r' + round, seat), String(value)));
export const clearAnswers = (code) => withTimeout(remove(room(code, 'answers')));
// Halv tegning: tegningene er større enn et svar, og ligger for seg selv.
export const writeDrawing = (code, seat, text) => withTimeout(set(room(code, 'tegninger', seat), text));
export const clearDrawings = (code) => withTimeout(remove(room(code, 'tegninger')));
export const freeSeat = (code, seat) => withTimeout(remove(room(code, 'players', seat)));
export const freeHost = (code) => withTimeout(set(room(code, 'host'), ''));
export const deleteRoom = (code) => withTimeout(remove(room(code)));

/* ---------- Brukte oppgaver, 👍/👎, egen modus og pakker ---------- */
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
