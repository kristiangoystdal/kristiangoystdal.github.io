// Alt som snakker med Firebase. Et rom ligger i rangeringshatten/<KODE>:
//   host      uid-en til Mac-en som laget rommet (bare den kan endre state)
//   created   når rommet ble laget
//   state     JSON: fase, runde, kategorier, felles liste og ferdige lister
//   players   <uid>: JSON { name, at }      (hver telefon skriver bare sin egen)
//   rankings  r<runde>/<uid>: JSON [rekkefølge]  (hver telefon skriver bare sin egen)
//   seats     a og b: uid, bare i det faste rommet
// Koden er fire bokstaver. Fire tall er et fast rom for to: det slettes aldri, og bare TV-en og de to mobilene på
// plassene kan lese det (se databasereglene).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import { getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, onValue, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';

const ROOT = 'rangeringshatten';
// Bare bokstaver, uten I, L og O, som er lette å forveksle når koden leses opp fra TV-en.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const isLocked = (c) => /^\d{4}$/.test(c);
export const validCode = (t) => isLocked(t) || new RegExp('^[' + ALPHABET + ']{' + CODE_LENGTH + '}$').test(t);
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => ALPHABET[b % ALPHABET.length]).join('');

const TIMEOUT = 12000;
const withTimeout = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Fikk ikke kontakt med databasen. Sjekk nettet og prøv igjen.')), TIMEOUT))]);

const isDenied = (e) => /permission.denied/i.test(((e && e.code) || '') + ' ' + ((e && e.message) || ''));
const tryWrite = async (p) => { try { await withTimeout(p); return true; } catch (e) { if (isDenied(e)) return false; throw e; } };

let db = null;
let uid = null;

/** Kobler til og logger inn anonymt. ?emu i adressen bruker Firebase-emulatoren (for testene). */
export async function connect() {
  if (uid) return uid;
  const emu = new URLSearchParams(location.search).has('emu');
  const cfg = emu
    ? { apiKey: 'demo-key', projectId: 'demo-minigames', databaseURL: 'http://127.0.0.1:9000?ns=demo-minigames-default-rtdb' }
    : Object.fromEntries(Object.entries(RH.FIREBASE).filter(([, v]) => !String(v).startsWith('__')));
  if (!cfg.apiKey) throw new Error('Firebase-nøkkelen mangler. Den settes inn når siden publiseres, så åpne den publiserte siden.');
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

/** Lager et nytt rom med en ledig kode. */
export async function createRoom(state) {
  for (let i = 0; i < 8; i++) {
    const code = newCode();
    const taken = await withTimeout(get(room(code, 'host')));
    if (taken.exists()) continue;
    await withTimeout(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }));
    return code;
  }
  throw new Error('Fant ingen ledig kode. Prøv igjen.');
}

/** Rommet, null om det ikke finnes, eller false om vi ikke har lov til å se det. */
async function readRoom(code) {
  try { return (await withTimeout(get(room(code)))).val(); } catch (e) { if (isDenied(e)) return false; throw e; }
}

/** Åpner det faste rommet på TV-en: fortsett som vert, lag det første gang, eller ta over en frigjort TV-plass. */
export async function openLocked(code, state) {
  const val = await readRoom(code);
  if (val && val.host === uid) return;
  if (!val && await tryWrite(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }))) return;
  if (await tryWrite(set(room(code, 'host'), uid))) return;
  throw new Error(`Koden ${code} virker ikke på denne skjermen. Hører rommet til en annen TV, kan en av mobilene frigjøre den.`);
}

/** Tar en ledig plass i det faste rommet, eller beholder den vi har. */
export async function takeSeat(code) {
  const val = await readRoom(code);
  if (val && val.seats && Object.values(val.seats).includes(uid)) return;
  for (const s of ['a', 'b']) if (await tryWrite(set(room(code, 'seats', s), uid))) return;
  throw new Error(`Koden ${code} virker ikke på denne mobilen. Er det deres faste rom, kan TV-en frigjøre plassen din.`);
}
export const freeHost = (code) => withTimeout(set(room(code, 'host'), ''));

/** Uid-en til verten, eller null om rommet ikke finnes. */
export async function roomHost(code) {
  const snap = await withTimeout(get(room(code, 'host')));
  return snap.exists() ? snap.val() : null;
}

/** Følger hele rommet. cb får rommet (eller null når det er borte). Returnerer en funksjon som stopper. */
export function watch(code, cb) {
  return onValue(room(code), (snap) => cb(snap.val()), () => cb(null));
}

export const writeState = (code, state) => withTimeout(set(room(code, 'state'), JSON.stringify(state)));
export const writePlayer = (code, player) => withTimeout(set(room(code, 'players', uid), JSON.stringify(player)));
/** Fjerner en spiller. I det faste rommet blir plassen også ledig. */
export async function kickPlayer(code, who) {
  if (isLocked(code)) {
    const seats = ((await readRoom(code)) || {}).seats || {};
    for (const [s, id] of Object.entries(seats)) if (id === who) await withTimeout(remove(room(code, 'seats', s)));
  }
  await withTimeout(remove(room(code, 'players', who)));
}
export const writeRanking = (code, round, order) => withTimeout(set(room(code, 'rankings', 'r' + round, uid), order ? JSON.stringify(order) : null));
/** Verten fjerner listene for en runde (når kategorien byttes eller spillet starter på nytt). */
export const clearRankings = (code, rounds) => withTimeout(update(room(code, 'rankings'), Object.fromEntries(rounds.map((r) => ['r' + r, null]))));
export const clearAllRankings = (code) => withTimeout(remove(room(code, 'rankings')));
export const deleteRoom = (code) => withTimeout(remove(room(code)));
