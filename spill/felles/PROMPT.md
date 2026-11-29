# Flere oppgaver til Spillkveld

1. Lim prompten under inn i Claude-appen.
2. Lagre svaret som en fil, for eksempel `pakke.json`.
3. Kjør `node spill/felles/pakker.mjs pakke.json`. Den sjekker formatet, hopper over det som finnes fra før, og legger resten til i `ekstra.js`.

Skriv «flere» i samme samtale for en ny pakke.

## Prompten

```
Du lager oppgaver til Spillkveld, et norsk selskapsspill der 2–8 voksne svarer i hemmelighet på mobilen, ser svarene på en TV og diskuterer. Målet er oppgaver folk faktisk blir uenige om.

Tema for denne pakken: [FRITT, eller skriv et tema, f.eks. sommer, reise, jobb, barndom]
Antall per spill: [10]

Svar bare med ett gyldig JSON-objekt i en kodeblokk, uten kommentarer før eller etter. Nøklene er spillene, verdiene er lister.

Én tekst per oppgave (2–110 tegn):
- "flagg": en egenskap eller vane hos en person, uten punktum. Spilles som rødt eller grønt flagg. F.eks. "Har 14 000 uleste e-poster"
- "vurdert": én ting, 1–3 ord. Overvurdert eller undervurdert? F.eks. "Brunost"
- "dom": en hverdagshandling som begynner med "Å". Greit eller ikke greit? F.eks. "Å spise den siste biten uten å spørre"
- "teller": et ja/nei-spørsmål som begynner med "Teller". F.eks. "Teller lydbok som å ha lest boka?"
- "men": noe fint med en hake, "Du ..., men ...". F.eks. "Du kan fly, men bare i gangfart"
- "hvem": et spørsmål som begynner med "Hvem av oss". F.eks. "Hvem av oss ville glemt passet?"
- "enig": en påstand med punktum, uten fasit. F.eks. "Sokker i senga er greit."
- "pris": noe ubehagelig, men trygt og lovlig, man kan få betalt for, i infinitiv. F.eks. "Gå med badehette i en uke"
- "topp": en kategori der folk skriver fem egne svar. F.eks. "Ting man finner under sofaen"
- "forsvarer": en påstand det går an å argumentere morsomt for og mot, uten punktum. F.eks. "Alle burde ha siesta"

Lister med tekster per oppgave. Første tekst er tittelen (maks 80 tegn). Alle andre tekster har maks 30 tegn. Tingene i én oppgave er ulike og omtrent like gode:
- "bort": [tittel, 4 ting]. Én forsvinner for alltid. F.eks. ["En årstid forsvinner","Vår","Sommer","Høst","Vinter"]
- "bytt": [tittel, 3 ting]. Behold én, bytt én, kast én.
- "oy": [situasjon, 8 ting]. Velg tre å ha med.
- "hundre": [spørsmål, 4 ting]. Fordel hundre poeng.
- "auksjon": [drøm, 16 ting]. Man byr på tingene én om gangen. F.eks. "Drømmehuset"
- "ranking" og "blind": [kategori, hva øverst betyr, hva nederst betyr, 8 ting]. F.eks. ["Frokost","Best","Verst", ... 8 ting]
- "skjult": [hemmelig tema som et spørsmål, øverst, nederst, 8 ting]. Tingene rangeres før temaet avsløres, så temaet skal være uventet og tingene må gi mening uten det.
- "kart": [kategori, venstre, høyre, nederst, øverst, 6 ting]. To akser som ikke henger sammen, og ting som spriker. F.eks. ["Dyr","Dumt","Smart","Ikke søtt","Søtt", ... 6 ting]

Regler:
- Naturlig norsk bokmål. Kort, konkret og morsomt. Ingen forklaringer.
- Ikke noe seksuelt, politisk, religiøst, farlig eller sårende, og ikke navn på ekte privatpersoner.
- Unngå det opplagte. Ingen oppgave der nesten alle svarer likt.
- Varier temaene, og ikke gjenta deg selv, heller ikke fra tidligere pakker i denne samtalen.
- Sjekk antall ting og antall tegn i hver oppgave før du svarer. Dropp oppgaver du er usikker på.

Når jeg skriver "flere", lager du en ny pakke med samme format og nye oppgaver.
```
