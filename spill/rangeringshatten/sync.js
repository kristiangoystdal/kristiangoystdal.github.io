// Alt som snakker med Firebase. Et rom ligger i rangeringshatten/<KODE>:
//   host      uid-en til Mac-en som laget rommet (bare den kan endre state)
//   created   når rommet ble laget
//   state     JSON: fase, runde, kategorier, felles liste og ferdige lister
//   players   <uid>: JSON { name, at }      (hver telefon skriver bare sin egen)
//   rankings  r<runde>/<uid>: JSON [rekkefølge]  (hver telefon skriver bare sin egen)
//             r998: hvem som er klare, r999: beskjeder til TV-en
// Koden er fire bokstaver. Fire tall er det faste rommet: det slettes aldri, og bare TV-en og mobilene som har plass i
// det faste rommet i Spillkveld (spill/), kommer inn (se databasereglene).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import { getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, onValue, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';

const ROOT = 'rangeringshatten';
// Bare bokstaver, uten I, L og O, som er lette å forveksle når koden leses opp fra TV-en.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const validCode = (t) => /^[A-Z0-9]{4}$/.test(t);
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


/** Lager et nytt rom med en ledig kode. */
export async function createRoom(state, onsket) {
  for (let i = 0; i < 8; i++) {
    const code = i === 0 && onsket && validCode(onsket) && !isLocked(onsket) ? onsket : newCode();
    const taken = await withTimeout(get(room(code, 'host')));
    if (taken.exists()) continue;
    await withTimeout(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }));
    return code;
  }
  throw new Error('Fant ingen ledig kode. Prøv igjen.');
}

/** Rommet, null om det ikke finnes, eller false om vi ikke har lov til å se det. */
async function readRoom(code) {
  try { return await guarded(code, async () => (await withTimeout(get(room(code)))).val()); } catch (e) { if (isDenied(e)) return false; throw e; }
}

const NO_SEAT = (code) => new Error(`Fikk ikke tilgang til rommet ${code}. Sjekk passordet.`);

/** Åpner det faste rommet på TV-en: fortsett som vert, lag det første gang, eller ta over når TV-en er byttet i Spillkveld. */
export async function openLocked(code, state) {
  const val = await readRoom(code);
  if (val === false) throw NO_SEAT(code);
  if (val && val.host === uid) return;
  const ok = val ? await tryWrite(set(room(code, 'host'), uid)) : await tryWrite(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }));
  if (!ok) throw NO_SEAT(code);
}
/** Sjekker at mobilen har plass i det faste rommet, og at TV-en har åpnet det. */
export async function checkSeat(code) {
  const val = await readRoom(code);
  if (val === false) throw NO_SEAT(code);
  if (!val) throw new Error('Åpne det faste rommet på TV-en først.');
}

/** Uid-en til verten, eller null om rommet ikke finnes. */
export async function roomHost(code) {
  const snap = await withTimeout(get(room(code, 'host')));
  return snap.exists() ? snap.val() : null;
}

/** Følger hele rommet. cb får rommet (eller null når det er borte). Returnerer en funksjon som stopper. */
export function watch(code, cb) {
  let stop = null, dead = false;
  (async () => {
    try { if (pws()[code] && !claimed.has(code)) await claim(code, false); } catch (e) { /* feil passord: onValue gir avslag */ }
    if (!dead) stop = onValue(room(code), (snap) => cb(snap.val()), () => cb(null));
  })();
  return () => { dead = true; if (stop) stop(); };
}

export const writeState = (code, state) => withTimeout(set(room(code, 'state'), JSON.stringify(state)));
export async function writePlayer(code, player, ask) {
  if (isLocked(code)) {
    // Låst rom: en ny mobil (tom cache) overtar plassen til gammel enhet med samme navn.
    const norm = (x) => String(x || '').trim().toLowerCase();
    const cur = (await readRoom(code)) || {};
    const gamle = [];
    for (const [u, raw] of Object.entries(cur.players || {})) {
      let p = null; try { p = JSON.parse(raw); } catch (e) { /* ignorer */ }
      if (u !== uid && p && norm(p.name) === norm(player.name)) gamle.push([u, p]);
    }
    // En annen enhet har allerede dette navnet: spør før plassen overtas.
    if (gamle.length && ask && !(await ask(gamle[0][1].name, gamle[0][1].at))) throw new Error('Avbrutt. Bruk et annet navn hvis du er en annen enn ' + gamle[0][1].name + '.');
    for (const [u] of gamle) await withTimeout(remove(room(code, 'players', u)));
  }
  return withTimeout(set(room(code, 'players', uid), JSON.stringify(player)));
}
export const kickPlayer = (code, who) => withTimeout(remove(room(code, 'players', who)));
export const writeRanking = (code, round, order) => withTimeout(set(room(code, 'rankings', 'r' + round, uid), order ? JSON.stringify(order) : null));
export const writeNote = (code, round, text) => withTimeout(set(room(code, 'rankings', 'r' + round, uid), text));
/** Verten fjerner listene for en runde (når kategorien byttes eller spillet starter på nytt). */
/** Poengene til dette spillet i rommet (navn -> poeng). Forsiden summerer alle spillene. */
export const writePoints = (code, tabell) => guarded(code, () => withTimeout(set(ref(db, `rom/${code}/poeng/rangeringshatten`), JSON.stringify(tabell))));
export const clearRankings = (code, rounds) => withTimeout(update(room(code, 'rankings'), Object.fromEntries(rounds.map((r) => ['r' + r, null]))));
export const clearAllRankings = (code) => withTimeout(remove(room(code, 'rankings')));
export const deleteRoom = async (code) => { if (isLocked(code)) return; await withTimeout(remove(room(code))); };
