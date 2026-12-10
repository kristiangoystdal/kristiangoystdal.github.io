// Firebase-prosjektet for spillene (minigames-tv). Arena bruker bare mappen arena/ i databasen
// (reglene ligger i spill/firebase/database.rules.json).
// Nøkkelen står ikke i git. GitHub Actions setter den inn ved publisering, fra hemmelighetene SPILL_FIREBASE_*.
window.ARENA = window.ARENA || {};
ARENA.FIREBASE = {
  apiKey: '__FIREBASE_API_KEY__',
  appId: '__FIREBASE_APP_ID__',
  authDomain: 'minigames-tv.firebaseapp.com',
  databaseURL: 'https://minigames-tv-default-rtdb.firebaseio.com',
  projectId: 'minigames-tv'
};
