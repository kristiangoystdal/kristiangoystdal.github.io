// The Firebase project for the games (minigames-tv), shared with ../rangeringshatten.
// This game only uses hollowbell/<CODE> in the Realtime Database (rules: spill/firebase/database.rules.json).
// The web key and app id come from .env.local locally and from the repo secrets in GitHub Actions.
// They end up in the published page, as intended: access is controlled by the database rules.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';

const CONFIG = {
  databaseURL: 'https://minigames-tv-default-rtdb.firebaseio.com',
  projectId: 'minigames-tv',
  authDomain: 'minigames-tv.firebaseapp.com',
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) ?? '',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) ?? '',
};

/** Firebase emulator for tests (`VITE_FIREBASE_EMULATOR=127.0.0.1:9000`): a demo project, never the real database. */
const EMULATOR = import.meta.env.VITE_FIREBASE_EMULATOR as string | undefined;
if (EMULATOR) Object.assign(CONFIG, { projectId: 'demo-minigames', apiKey: 'demo-key', appId: '', databaseURL: `http://${EMULATOR}?ns=demo-minigames-default-rtdb` });

export const ROOT = 'hollowbell';
export const CODE_LENGTH = 4;
// New codes use letters without I, L and O. Any four letters or digits are accepted, so a code chosen on the front page works too.
// Must match the code pattern in the database rules.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => ALPHABET[b % ALPHABET.length]).join('');
export const cleanCode = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export const firebaseConfigured = () => !!CONFIG.apiKey;

let app: FirebaseApp | null = null;

/** Signs in anonymously (an invisible account per browser) and returns the database and uid. */
export async function connect(): Promise<{ db: Database; uid: string }> {
  const first = !app;
  app ??= initializeApp(CONFIG, 'hollow-bell');
  const auth = getAuth(app);
  const db = getDatabase(app);
  if (first && EMULATOR) {
    const [host, port] = EMULATOR.split(':');
    connectDatabaseEmulator(db, host, Number(port));
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
  return { db, uid: cred.user.uid };
}
