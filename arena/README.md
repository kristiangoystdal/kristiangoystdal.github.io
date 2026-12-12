# Arena

Ett spill, Arenaen (`spill/arenaen.js`): 24 deltakere, 2–8 spillere, resten styres av spillet. Alt ligger på forsiden, og spillet åpnes som et lag over den.

- En enhet (TV eller PC) lager rommet og viser kartet uten posisjoner. Den er verten og kjører spillogikken.
- Går noen fra midt i spillet, trykker man «Hopp over» på TV-en. Den som ikke har valgt, hviler den runden.
- Mobilene kobler til med koden, velger hva de gjør og ser sine egne ting.
- Rom og spillere ligger på forsiden. Trykk på Hunger Games-kortet for introsiden, der du velger oppsett (distrikter) og starter. Rommet åpner ikke spillet av seg selv.
- Distriktene trekkes tilfeldig hvert spill. Hver spiller starter alliert med distriktet sitt: en NPC-partner, eller en annen spiller med «To og to sammen» (hvem som havner sammen trekkes). En allianse har maks fire.
- Kartet er 19 sekskanter og krymper utenfra og inn (runde 7, 10, 13, 16). Spillet går til én står igjen.
- Rekkefølgen i en runde er angrep, svar, flytting. Ingen terninger i kamp.
- Hendelser ligger i `spill/historier.js`: historievalg når det er rolig, og følger etter vanlige valg. De avhenger av sted, allianse, naboer og det du har gjort før.
- `app.js` er grensesnittet (shadow root, stilene i `style.css`). Spillfilen har ren logikk (`ny`, `hvem`, `avgjor`, `ferdig`) og visning (`brett`, `trekkUI`, `les`), og kan testes i Node.
- `sync.js`: Firebase (`rom/<KODE>/arena`, regler i `spill/firebase/database.rules.json`). `sync-mem.js` er samme grensesnitt i localStorage: åpne forsiden med `?mem` i flere faner for å teste uten Firebase.
- Firebase-nøkkelen i `firebase-config.js` settes inn av GitHub Actions ved publisering.
