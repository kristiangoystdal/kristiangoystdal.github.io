// Samme grensesnitt som sync.js, men rommene ligger i localStorage. Brukes med ?mem i adressen, så to faner i samme
// nettleser kan spille mot hverandre uten Firebase (til testing).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const validCode = (t) => /^[A-Z0-9]{4}$/.test(t);
const KEY = (c) => 'arena-mem-' + c;
const lesRom = (c) => { try { return JSON.parse(localStorage.getItem(KEY(c))); } catch { return null; } };
const lagre = (c, v) => { if (v) localStorage.setItem(KEY(c), JSON.stringify(v)); else localStorage.removeItem(KEY(c)); };
let uid = null;
const lyttere = [];
export const myUid = () => uid;
export async function connect() {
  uid = uid || sessionStorage.getItem('arena-mem-uid') || 'u' + Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem('arena-mem-uid', uid);
  return uid;
}
const varsle = (c) => lyttere.forEach((l) => l.c === c && l.cb(lesRom(c)));
window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('arena-mem-') && !e.key.endsWith('uid')) varsle(e.key.slice(10)); });
const endre = (c, f) => { const r = lesRom(c); if (!r) return; f(r); lagre(c, r); varsle(c); };
export async function createRoom(state, onsket) {
  const c = onsket && validCode(onsket) ? onsket : Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
  lagre(c, { host: uid, created: Date.now(), state: JSON.stringify(state) });
  return c;
}
export const roomHost = async (c) => (lesRom(c) ? lesRom(c).host : null);
export function watch(c, cb) { const l = { c, cb }; lyttere.push(l); setTimeout(() => cb(lesRom(c)), 0); return () => lyttere.splice(lyttere.indexOf(l), 1); }
export const writeState = async (c, s) => endre(c, (r) => { r.state = JSON.stringify(s); });
export const writePlayer = async (c, p) => endre(c, (r) => { (r.players = r.players || {})[uid] = JSON.stringify(p); });
export const writeMove = async (c, r0, m) => endre(c, (r) => { (r.moves = r.moves || {})[uid] = JSON.stringify({ r: r0, m }); });
export const clearMoves = async (c) => endre(c, (r) => { delete r.moves; });
export const deleteRoom = async (c) => { lagre(c, null); varsle(c); };

export const isLocked = () => false;
export const lockCode = async () => {};
export const roomState = async (c) => (lesRom(c) ? lesRom(c).state : null);
export const watchConnection = () => () => {};
export const migrate1210 = async () => [];

const pk = (c) => 'arena-mem-poeng-' + c;
const les = (c) => { try { return JSON.parse(localStorage.getItem(pk(c))) || {}; } catch (e) { return {}; } };
export const writePoints = async (c, spill, t) => { const o = les(c); o[spill] = t; localStorage.setItem(pk(c), JSON.stringify(o)); };
export const writeReplay = async (c, id, d) => { localStorage.setItem('arena-mem-replay-' + c + '-' + id, JSON.stringify(d)); };
export const readReplay = async (c, id) => { try { return JSON.parse(localStorage.getItem('arena-mem-replay-' + c + '-' + id)); } catch (e) { return null; } };
export const watchPoints = (c, cb) => { cb(les(c)); const i = setInterval(() => cb(les(c)), 1000); return () => clearInterval(i); };
