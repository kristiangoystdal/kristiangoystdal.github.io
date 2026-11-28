// Spillene og oppgavene. Fase 1 er Valg-motoren, fase 2 er rangeringsmotoren (rang: true).
// Hvert spill: id, navn, hjelp (én linje), spørsmål over valgene, og valg (tekstene på mobilen).
// valg: 'personer' bytter ut valgene med de to spillerne. duell: true er Forsvareren.
// Oppgavene har en fast id, så brukte oppgaver huskes selv om listen endres. Bytt aldri en id.
export const GAMES = [
  { id: 'flagg', navn: 'Rødt eller grønt flagg', hjelp: 'Er det sjarmerende, eller bør man løpe?', valg: ['Rødt flagg', 'Grønt flagg'] },
  { id: 'vurdert', navn: 'Overvurdert eller undervurdert', hjelp: 'Får den for mye ros, eller for lite?', valg: ['Overvurdert', 'Undervurdert'] },
  { id: 'dom', navn: 'Hverdagsdomstolen', hjelp: 'Dere er dommerne i små, viktige saker.', valg: ['Greit', 'Ikke greit'] },
  { id: 'teller', navn: 'Teller det?', hjelp: 'Definisjonene som ødelegger middager.', valg: ['Ja, det teller', 'Nei'] },
  { id: 'men', navn: 'Men ...', hjelp: 'Du får noe fint, men det følger noe med.', valg: ['Ja, gjerne', 'Nei takk'] },
  { id: 'hvem', navn: 'Hvem av oss?', hjelp: 'Pek på en av dere to.', valg: 'personer' },
  { id: 'blind', navn: 'Blindranking', hjelp: 'Åtte ting, én om gangen. Plassen låses.', rang: true },
  { id: 'skjult', navn: 'Skjult tema', hjelp: 'Ranger først. Få vite hva det gjaldt etterpå.', rang: true },
  { id: 'forsvarer', navn: 'Forsvareren', hjelp: 'Forsvar en tilfeldig side i 30 sekunder.', valg: ['Overbevist', 'Ikke overbevist'], duell: true }
];

// Rangeringer: tekst, øverst, nederst og nøyaktig åtte ting. I Skjult tema er teksten det hemmelige temaet.
const ranks = (spill, rader) => rader.map(([tekst, top, bottom, ...items], i) => ({ id: `${spill}${i + 1}`, spill, tekst, top, bottom, items }));
const list = (spill, tekster) => tekster.map((tekst, i) => ({ id: `${spill}${i + 1}`, spill, tekst }));

export const TASKS = [
  ...list('flagg', [
    'Svarer alltid på meldinger innen ett minutt',
    'Har aldri sett en eneste sesong av en serie ferdig',
    'Er bestevenn med eksen sin',
    'Bestiller mat for begge uten å spørre',
    'Har full kontroll på alle utgifter i et regneark',
    'Snakker til hunder før mennesker',
    'Kommer alltid et kvarter for tidlig',
    'Tar med egen saus på restaurant',
    'Har 14 000 uleste e-poster',
    'Ringer moren sin hver dag',
    'Sover uten pute',
    'Feirer halvårsdagen sin',
    'Leser slutten av boka først',
    'Lar kelneren bestemme hva de skal spise'
  ]),
  ...list('vurdert', [
    'Brunost', 'Nyttårsaften', 'Å bade i havet', 'Frokost på hotell', 'Spontane planer', 'Festivaler', 'Grandiosa',
    'Morgenmennesker', 'Bursdager', 'Hyttetur uten strøm', 'Kino', 'Sushi', 'Påskekrim', 'Å sove middag'
  ]),
  ...list('dom', [
    'Å spise den siste biten uten å spørre',
    'Å se neste episode alene og late som man ikke har sett den',
    'Å legge på telefonen uten å si ha det',
    'Å gi bort en gave man selv har fått',
    'Å si «jeg er straks der» før man har gått hjemmefra',
    'Å skru opp varmen i smug',
    'Å google svaret midt i en quiz hjemme',
    'Å bruke den andres håndkle',
    'Å ta vindussetet når billetten sier midtsetet',
    'Å sette en nesten tom melkekartong tilbake i kjøleskapet',
    'Å snakke høyt i telefonen på toget',
    'Å droppe en fest fordi sofaen er god',
    'Å spoile en film som er over ti år gammel',
    'Å spise pizza med kniv og gaffel'
  ]),
  ...list('teller', [
    'Teller det som å ha vært i et land hvis du bare var på flyplassen?',
    'Teller lydbok som å ha lest boka?',
    'Teller det som trening å bære handleposer opp fire etasjer?',
    'Teller det som hjemmelaget hvis kaken er fra pose?',
    'Teller suppe som middag?',
    'Teller det som å ha badet hvis håret er tørt?',
    'Teller det som en konsert hvis du bare hørte den utenfra?',
    'Teller det som å ha sett filmen hvis du sovnet før slutten?',
    'Teller pølse i brød som en sandwich?',
    'Teller «haha» som et svar?',
    'Teller det som en fjelltur hvis dere tok gondolen opp?',
    'Teller tomat som en frukt når du lager fruktsalat?',
    'Teller det som å sove ute hvis teltet står i hagen?',
    'Teller det som en ferie hvis du sjekket jobbmailen hver dag?'
  ]),
  ...list('men', [
    'Du kan fly, men bare i gangfart',
    'Du får ti millioner, men du må alltid gå med truger',
    'Du kan snakke med dyr, men alle dyr er sure på deg',
    'Du trenger aldri å sove, men må ligge i senga åtte timer hver natt',
    'Du får gratis reiser resten av livet, men koffertene kommer alltid en dag for sent',
    'Du kan alle språk, men du må hviske',
    'Du får drømmehuset, men naboen øver på trompet hver morgen klokka seks',
    'Du blir aldri syk, men du hikker ti minutter om dagen',
    'Du kan spise hva du vil, men alt er lunkent',
    'Du får en personlig kokk, men velger aldri selv hva dere skal ha',
    'Du kan reise i tid, men bare til tirsdager',
    'Du får en privat strand, men bare om vinteren',
    'Du vinner alltid i brettspill, men ingen vil spille med deg mer enn én gang',
    'Du husker alt du leser, men glemmer alle navn'
  ]),
  ...list('hvem', [
    'Hvem av oss ville klart seg lengst på en øde øy?',
    'Hvem av oss bruker lengst tid på å bestemme seg?',
    'Hvem av oss ville vunnet et realityprogram?',
    'Hvem av oss er flinkest til å late som ingenting?',
    'Hvem av oss ville først snakket med et spøkelse?',
    'Hvem av oss tåler minst å tape?',
    'Hvem av oss ville glemt passet?',
    'Hvem av oss er mest sannsynlig å adoptere en ekstra katt?',
    'Hvem av oss ville blitt den beste detektiven?',
    'Hvem av oss ler først når det er upassende?',
    'Hvem av oss bruker flest unnskyldninger for å slippe å trene?',
    'Hvem av oss ville bestått førerprøven på nytt i morgen?',
    'Hvem av oss kan holde på en hemmelighet lengst?',
    'Hvem av oss ville spist noe rart for hundre kroner?'
  ]),
  ...list('forsvarer', [
    'Mandag er ukas beste dag',
    'Alle burde ha siesta',
    'Ketchup passer til alt',
    'Det burde være forbudt å synge bursdagssang på restaurant',
    'Sommeren er for lang',
    'Katter er bedre kolleger enn mennesker',
    'Man bør alltid kle seg pent på fly',
    'Julepynten kan godt stå til påske',
    'Det er bedre å være bakpå enn å være forberedt',
    'Alle møter kunne vært en melding',
    'Dessert bør komme før middagen',
    'Det er uhøflig å ringe uten å varsle først',
    'Rulletrapper er for folk som ikke har det travelt',
    'Regn er bedre enn sol'
  ]),
  ...ranks('blind', [
    ['Pizzafyll', 'Best', 'Verst', 'Pepperoni', 'Ananas', 'Sopp', 'Biff', 'Oliven', 'Skinke', 'Rucola', 'Bacon'],
    ['Kjæledyr', 'Vil ha', 'Vil ikke ha', 'Hund', 'Katt', 'Kanin', 'Papegøye', 'Skilpadde', 'Gullfisk', 'Geit', 'Slange'],
    ['Husarbeid', 'Gjør gjerne', 'Hater', 'Støvsuge', 'Vaske badet', 'Ta oppvasken', 'Brette klær', 'Lage middag', 'Pusse vinduer', 'Ta ut søpla', 'Skifte på senga'],
    ['Ferietyper', 'Drømmen', 'Nei takk', 'Storby', 'Strand', 'Interrail', 'Hytte', 'Cruise', 'Skitur', 'Bilferie', 'Telttur'],
    ['Superkrefter', 'Best', 'Verst', 'Usynlighet', 'Flyge', 'Lese tanker', 'Stoppe tiden', 'Puste under vann', 'Superstyrke', 'Teleportere', 'Snakke med dyr'],
    ['Frokost', 'Best', 'Verst', 'Pannekaker', 'Havregrøt', 'Egg og bacon', 'Yoghurt', 'Brødskive', 'Croissant', 'Smoothie', 'Frokostblanding'],
    ['Godteri', 'Best', 'Verst', 'Sjokolade', 'Lakris', 'Skumgodt', 'Seigmenn', 'Karamell', 'Sure slanger', 'Marsipan', 'Tyggegummi'],
    ['Ting som irriterer', 'Verst', 'Helt greit', 'Treg internettlinje', 'Smatting', 'Kø', 'Våte sokker', 'Vekkerklokka', 'Forsinket tog', 'Tomt batteri', 'Folk som går sakte'],
    ['Årets dager', 'Best', 'Verst', 'Julaften', 'Nyttårsaften', '17. mai', 'Sankthans', 'Første feriedag', 'Bursdagen din', 'Fredag før langhelg', 'Første snødag'],
    ['Middager', 'Best', 'Verst', 'Taco', 'Lasagne', 'Fiskekaker', 'Sushi', 'Hamburger', 'Fårikål', 'Pad thai', 'Suppe'],
    ['Sjangre', 'Se hver kveld', 'Aldri', 'Krim', 'Romantisk komedie', 'Skrekk', 'Science fiction', 'Dokumentar', 'Reality', 'Animasjon', 'Western'],
    ['Transport', 'Best', 'Verst', 'Tog', 'Fly', 'Bil', 'Sykkel', 'Buss', 'Båt', 'Elsparkesykkel', 'Til fots']
  ]),
  ...ranks('skjult', [
    ['Hva vil du ha med på en øde øy?', 'Først', 'Sist', 'Kniv', 'Gitar', 'Solkrem', 'Fyrstikker', 'Bok', 'Hengekøye', 'Sjokolade', 'Fiskestang'],
    ['Hvem skal sitte ved siden av deg på en tolv timers flytur?', 'Først', 'Sist', 'En klovn', 'En professor', 'En baby', 'En kjendiskokk', 'En tryllekunstner', 'En selger', 'En operasanger', 'En astronaut'],
    ['Hva vil du helst bli jaget av?', 'Helst', 'Minst', 'En gås', 'En and', 'Hundre maur', 'En struts', 'En geit', 'En sint katt', 'En ku', 'En bisverm'],
    ['Hva skal dere spise hver dag i et år?', 'Først', 'Sist', 'Ris', 'Poteter', 'Egg', 'Pasta', 'Tomat', 'Ost', 'Epler', 'Brød'],
    ['Hvor vil du være når strømmen går?', 'Helst', 'Minst', 'Kino', 'Heis', 'Kjøpesenter', 'Svømmehall', 'Bibliotek', 'Museum', 'Restaurant', 'Fornøyelsespark'],
    ['Hva vil du helst bære en hel dag?', 'Helst', 'Minst', 'Vannmelon', 'Stige', 'Katt', 'Paraply', 'Bowlingkule', 'Kaktus', 'Gardinstang', 'Koffert uten håndtak'],
    ['Hvilken lyd vil du våkne til resten av livet?', 'Først', 'Sist', 'Hane', 'Trompet', 'Regn', 'Latter', 'Måker', 'Tog', 'Trommer', 'Kirkeklokker'],
    ['Hva skal være tema i stua i ti år?', 'Først', 'Sist', 'Havet', 'Jungelen', 'Verdensrommet', 'Middelalderen', 'Sirkus', 'Nordpolen', 'Ørkenen', '1980-tallet']
  ])
];
