// Firebase-prosjektet for spillene (minigames-tv). De felles spillene bruker mappen spillkveld/ i databasen
// (reglene ligger i spill/firebase/database.rules.json).
// Nøkkelen står ikke i git. GitHub Actions setter den inn ved publisering, fra hemmelighetene SPILL_FIREBASE_*.
export const FIREBASE = {
  apiKey: '__FIREBASE_API_KEY__',
  appId: '__FIREBASE_APP_ID__',
  authDomain: 'minigames-tv.firebaseapp.com',
  databaseURL: 'https://minigames-tv-default-rtdb.firebaseio.com',
  projectId: 'minigames-tv'
};
