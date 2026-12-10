# Arena

Seks spill for to. Alt ligger på forsiden: romlinjen og de tre spillkortene i Arena-blokken, og spillet åpnes som et lag over forsiden. Det finnes ingen egen Arena-side.

- En enhet (TV eller PC) lager rommet og viser det felles brettet. Den er verten og kjører spillogikken.
- To mobiler kobler til med koden og er fjernkontroll: de velger spill, gjør trekkene og ser sine egne ting (mentoren ser hele kartet, deltakeren bare nærmiljøet).
- `app.js` er hele grensesnittet (i et shadow root, stilene ligger i `style.css`). Forsideblokken lages av `homepage/build.mjs` fra `homepage/pages.json`.
- `spill/*.js`: ren logikk (`ny`, `hvem`, `avgjor`, `ferdig`) pluss visning (`brett`, `trekkUI`, `les`). `brett(g, 'tv')` er det felles brettet. Kan testes i Node.
- `sync.js`: Firebase (`arena/<KODE>`, regler i `spill/firebase/database.rules.json`, må publiseres med `firebase deploy --only database`). `sync-mem.js` er samme grensesnitt i localStorage: åpne forsiden med `?mem` i flere faner for å teste uten Firebase.
- Firebase-nøkkelen i `firebase-config.js` settes inn av GitHub Actions ved publisering.
