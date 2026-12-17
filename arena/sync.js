// Alt som snakker med Firebase. Et rom ligger i rom/<KODE>/arena:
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


export async function createRoom(state, onsket) {
  if (onsket && validCode(onsket)) {
    // Et rom som finnes fra før (låst rom), fortsetter vi i: verten blir den nye enheten.
    try {
      await guarded(onsket, async () => {
        const g = await withTimeout(get(room(onsket, 'state')));
        if (g.exists()) await withTimeout(set(room(onsket, 'host'), uid));
        else await withTimeout(set(room(onsket), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }));
      });
    } catch (e) {
      if (denied(e)) throw new Error(`Rommet ${onsket} finnes og hører til en annen skjerm. Lås det med passord (pins/${onsket} i databasen, eller «lag et låst rom»), så kan den som kan passordet, overta.`);
      throw e;
    }
    return onsket;
  }
  for (let i = 0; i < 8; i++) {
    const code = newCode();
    if ((await withTimeout(get(room(code, 'host')))).exists()) continue;
    await withTimeout(set(room(code), { host: uid, created: serverTimestamp(), state: JSON.stringify(state) }));
    return code;
  }
  throw new Error('Fant ingen ledig kode. Prøv igjen.');
}
export async function roomHost(code) {
  const snap = await guarded(code, () => withTimeout(get(room(code, 'host'))));
  return snap.exists() ? snap.val() : null;
}
/** Verten overtar et låst rom som allerede finnes (og får se tilstanden som den var). */
export async function roomState(code) {
  const snap = await guarded(code, () => withTimeout(get(room(code, 'state'))));
  return snap.exists() ? snap.val() : null;
}
export const watch = (code, cb) => onValue(room(code), (snap) => cb(snap.val()), () => cb(null));
export const writeState = (code, state) => withTimeout(set(room(code, 'state'), JSON.stringify(state)));
export const writePlayer = (code, p) => withTimeout(set(room(code, 'players', uid), JSON.stringify(p)));
export const writeMove = (code, r, m) => withTimeout(set(room(code, 'moves', uid), JSON.stringify({ r, m })));
export const clearMoves = (code) => withTimeout(remove(room(code, 'moves')));
export const deleteRoom = async (code) => { if (isLocked(code)) return; await withTimeout(remove(room(code))); };

/** Gir beskjed når kontakten med databasen går og kommer. */
export const watchConnection = (cb) => onValue(ref(db, '.info/connected'), (snap) => cb(!!snap.val()));

/** Flytter den gamle dataen i rom 1210 (spillkveld/1210 osv.) til rom/1210/<spill>. Rører bare spill som ikke har data i det nye rommet. */
export async function migrate1210() {
  const strip = { spillkveld: ['players'], rangeringshatten: [], hollowbell: ['players', 'input', 'inputs'] };
  return guarded('1210', async () => {
    const flyttet = [];
    for (const g of Object.keys(strip)) {
      const ny = ref(db, `rom/1210/${g}`);
      if ((await withTimeout(get(ny))).exists()) continue;
      let gammel;
      try { gammel = await withTimeout(get(ref(db, `${g}/1210`))); } catch (e) { continue; }
      if (!gammel.exists()) continue;
      const d = gammel.val();
      strip[g].forEach((k) => delete d[k]);
      d.host = uid;
      await withTimeout(set(ny, d));
      flyttet.push(g);
    }
    return flyttet;
  });
}

/** Poengene i rommet: hvert spill skriver sin egen del (navn -> poeng som JSON), og forsiden summerer. */
const poengRef = (code, ...p) => ref(db, ['rom', code, 'poeng', ...p].join('/'));
export const writePoints = (code, spill, tabell) => guarded(code, () => withTimeout(set(poengRef(code, spill), JSON.stringify(tabell))));
/** Hele spillet som tekst (replay): rom/<kode>/replay/<id>, lastes først når noen åpner det. */
const replayRef = (code, id) => ref(db, `rom/${code}/replay/${id}`);
export const writeReplay = (code, id, data) => guarded(code, () => withTimeout(set(replayRef(code, id), JSON.stringify(data))));
export const readReplay = async (code, id) => { const s = await withTimeout(get(replayRef(code, id))); try { return JSON.parse(s.val()); } catch (e) { return null; } };
export const watchPoints = (code, cb) => onValue(poengRef(code), (snap) => {
  const ut = {};
  Object.entries(snap.val() || {}).forEach(([k, v]) => { try { ut[k] = JSON.parse(v); } catch (e) {} });
  cb(ut);
}, () => cb({}));
