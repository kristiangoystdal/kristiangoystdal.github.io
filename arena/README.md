# Arena

Tre spill for to, med ett felles rom. Hovedmenyen (`index.html` + `app.js`) kobler til mobiler eller samme mobil. Spillene bruker rommet.

- `spill/*.js`: ren logikk (`ny`, `hvem`, `avgjor`, `ferdig`) pluss visning (`brett`, `trekkUI`, `les`). Kan testes i Node.
- `sync.js`: Firebase (`arena/<KODE>` i databasen, regler i `spill/firebase/database.rules.json`). Reglene må publiseres: `firebase deploy --only database`.
- `sync-mem.js`: samme grensesnitt i localStorage. Åpne siden med `?mem` i to faner for å teste uten Firebase.
- Verten (den som lager rommet) kjører spillogikken og skriver `state`. Begge skriver bare sitt eget trekk.
- Nøkkelen i `firebase-config.js` settes inn av GitHub Actions ved publisering.
