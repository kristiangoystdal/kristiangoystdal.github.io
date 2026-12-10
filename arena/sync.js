// Alt som snakker med Firebase. Et rom ligger i arena/<KODE>:
//   host     uid-en til den som laget rommet (bare verten kan endre state)
//   created  når rommet ble laget
//   state    JSON: hovedmeny eller pågående spill
//   players  <uid>: JSON { navn }        (hver mobil skriver bare sin egen)
//   moves    <uid>: JSON { r, m }        (siste trekk fra hver mobil, r er runden trekket gjelder)
// Koden er fire tegn (bokstaver eller tall). Tilfeldige koder er bokstaver uten I, L og O; verten kan også velge en fast kode.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import { getDatabase, connectDatabaseEmulator, ref, get, set, remove, onValue, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';

const ROOT = 'arena';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const validCode = (t) => /^[A-Z0-9]{4}$/.test(t);
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => ALPHABET[b % ALPHABET.length]).join('');
const TIMEOUT = 12000;
const withTimeout = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Fikk ikke kontakt med databasen. Sjekk nettet og prøv igjen.')), TIMEOUT))]);

let db = null;
let uid = null;
export const myUid = () => uid;

export async function connect() {
  if (uid) return uid;
  const emu = new URLSearchParams(location.search).has('emu');
  const cfg = emu
    ? { apiKey: 'demo-key', projectId: 'demo-minigames', databaseURL: 'http://127.0.0.1:9000?ns=demo-minigames-default-rtdb' }
    : Object.fromEntries(Object.entries(window.ARENA.FIREBASE).filter(([, v]) => !String(v).startsWith('__')));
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

export async function createRoom(state, onsket) {
  if (onsket && validCode(onsket)) { await withTimeout(set(room(onsket), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) })); return onsket; }
  for (let i = 0; i < 8; i++) {
    const code = newCode();
    if ((await withTimeout(get(room(code, 'host')))).exists()) continue;
    await withTimeout(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }));
    return code;
  }
  throw new Error('Fant ingen ledig kode. Prøv igjen.');
}
export async function roomHost(code) {
  const snap = await withTimeout(get(room(code, 'host')));
  return snap.exists() ? snap.val() : null;
}
export const watch = (code, cb) => onValue(room(code), (snap) => cb(snap.val()), () => cb(null));
export const writeState = (code, state) => withTimeout(set(room(code, 'state'), JSON.stringify(state)));
export const writePlayer = (code, p) => withTimeout(set(room(code, 'players', uid), JSON.stringify(p)));
export const writeMove = (code, r, m) => withTimeout(set(room(code, 'moves', uid), JSON.stringify({ r, m })));
export const clearMoves = (code) => withTimeout(remove(room(code, 'moves')));
export const deleteRoom = (code) => withTimeout(remove(room(code)));
