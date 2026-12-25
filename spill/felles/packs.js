// Spillene og oppgavene. Fase 1 er Valg-motoren, fase 2 er rangeringsmotoren (rang: true).
// Fase 3 har en egen motor hver (motor, se forms.js), unntatt Ett må bort, som er Valg med valg i hver oppgave.
// Hvert spill: id, mappe (adressen, spill/<mappe>/), navn, hjelp (én linje), spørsmål over valgene, og valg (tekstene på mobilen).
// valg: 'personer' bytter ut valgene med de to spillerne. duell: true er Forsvareren.
// Fase 4: tur er auksjon (se turn.js), liste og kart er motorer i forms.js.
// Oppgavene har en fast id, så brukte oppgaver huskes selv om listen endres. Bytt aldri en id.
import { EKSTRA } from './ekstra.js';
import { JUL } from './jul.js';
export const GAMES = [
  { id: 'flagg', mappe: 'rode-flagg', navn: 'Rødt eller grønt flagg', hjelp: 'Er det sjarmerende, eller bør man løpe?', valg: ['Rødt flagg', 'Grønt flagg'] },
  { id: 'vurdert', mappe: 'overvurdert', navn: 'Overvurdert eller undervurdert', hjelp: 'Får den for mye ros, eller for lite?', valg: ['Overvurdert', 'Undervurdert'] },
  { id: 'dom', mappe: 'hverdagsdomstolen', navn: 'Hverdagsdomstolen', hjelp: 'Dere er dommerne i små, viktige saker.', valg: ['Greit', 'Ikke greit'] },
  { id: 'teller', mappe: 'teller-det', navn: 'Teller det?', hjelp: 'Definisjonene som ødelegger middager.', valg: ['Ja, det teller', 'Nei'] },
  { id: 'men', mappe: 'men', navn: 'Men ...', hjelp: 'Du får noe fint, men det følger noe med.', valg: ['Ja, gjerne', 'Nei takk'] },
  { id: 'hvem', mappe: 'hvem-av-oss', navn: 'Hvem av oss?', hjelp: 'Pek på en av dere.', valg: 'personer' },
  { id: 'ranking', mappe: 'ranking', navn: 'Ranking', hjelp: 'Åtte ting. Ranger alle, og sammenlign.', rang: true },
  { id: 'blind', mappe: 'blindranking', navn: 'Blindranking', hjelp: 'Åtte ting, én om gangen. Plassen låses.', rang: true },
  { id: 'skjult', mappe: 'skjult-tema', navn: 'Skjult tema', hjelp: 'Ranger først. Få vite hva det gjaldt etterpå.', rang: true },
  { id: 'enig', mappe: 'hvor-enig', navn: 'Hvor enig?', hjelp: 'Ett tall for deg, og gjett de andres.', motor: 'skala' },
  { id: 'pris', mappe: 'hva-ma-du-ha', navn: 'Hva må du ha?', hjelp: 'Hvor mye må du få betalt?', motor: 'pris' },
  { id: 'bort', mappe: 'ett-ma-bort', navn: 'Ett må bort', hjelp: 'Fire ting. Én forsvinner for alltid.', valg: 'oppgave' },
  { id: 'bytt', mappe: 'behold-bytt-kast', navn: 'Behold, bytt, kast', hjelp: 'Tre ting, tre skjebner.', motor: 'bytt' },
  { id: 'oy', mappe: 'ode-oy', navn: 'Øde øy', hjelp: 'Velg tre av åtte.', motor: 'oy' },
  { id: 'hundre', mappe: 'hundre-poeng', navn: 'Hundre poeng', hjelp: 'Fordel hundre poeng på fire ting.', motor: 'hundre' },
  { id: 'auksjon', mappe: '20-dollar-draften', navn: '20 $-draften', hjelp: 'By på tingene. Dere har 20 $ hver.', tur: 'auksjon' },
  { id: 'topp', mappe: 'topp-fem', navn: 'Topp fem', hjelp: 'Skriv fem ting. Hvor mange er like?', motor: 'liste' },
  { id: 'kart', mappe: 'kartet', navn: 'Kartet', hjelp: 'Plasser seks ting på to akser.', motor: 'kart' },
  { id: 'forsvarer', mappe: 'forsvareren', navn: 'Forsvareren', hjelp: 'Forsvar en tilfeldig side i 30 sekunder.', valg: ['Overbevist', 'Ikke overbevist'], duell: true },
  { id: 'kjenner', mappe: 'kjenner-du-meg', navn: 'Kjenner du meg?', hjelp: 'Svar for deg selv, og gjett hva den andre svarer.', motor: 'kjenner' },
  { id: 'hjerne', mappe: 'samme-hjerne', navn: 'Samme hjerne', hjelp: 'Skriv ordet som binder to ord sammen, til dere skriver det samme.', hjerne: true },
  { id: 'tegning', mappe: 'halv-tegning', navn: 'Halv tegning', hjelp: 'Tegn hver deres del av samme figur uten å se den andres.', motor: 'tegn' },
  { id: 'midt', mappe: 'midt-imellom', navn: 'Midt imellom', hjelp: 'Én ser et hemmelig punkt og skriver et hint. De andre gjetter.', midt: true },
  { id: 'egen', mappe: 'egen', navn: 'Egen modus', hjelp: 'Dere skriver oppgavene selv, i hemmelighet.', egen: true }
];

// Rangeringer: tekst, øverst, nederst og nøyaktig åtte ting. I Skjult tema er teksten det hemmelige temaet.
const ranks = (spill, rader) => rader.map(([tekst, top, bottom, ...items], i) => ({ id: `${spill}${i + 1}`, spill, tekst, top, bottom, items }));
const sets = (spill, rader) => rader.map(([tekst, ...items], i) => ({ id: `${spill}${i + 1}`, spill, tekst, items }));
// Kartet: tekst, venstre, høyre, nederst, øverst og seks ting.
const maps = (spill, rader) => rader.map(([tekst, left, right, bottom, top, ...items], i) => ({ id: `${spill}${i + 1}`, spill, tekst, left, right, bottom, top, items }));
const list = (spill, tekster) => tekster.map((tekst, i) => ({ id: `${spill}${i + 1}`, spill, tekst }));

/** Formatet i ekstra.js: 1 er én tekst, ellers antall tekster først (tittel, øverst/nederst, akser) og antall ting. */
export const FORMAT = {
  ...Object.fromEntries(['flagg', 'vurdert', 'dom', 'teller', 'men', 'hvem', 'enig', 'pris', 'topp', 'forsvarer', 'tegning'].map((g) => [g, 1])),
  kjenner: { head: 1, items: 4 }, midt: { head: 1, items: 2 },
  bort: { head: 1, items: 4 }, bytt: { head: 1, items: 3 }, oy: { head: 1, items: 8 }, hundre: { head: 1, items: 4 }, auksjon: { head: 1, items: 16 },
  ranking: { head: 3, items: 8 }, blind: { head: 3, items: 8 }, skjult: { head: 3, items: 8 }, kart: { head: 5, items: 6 }
};
function extra() {
  const out = [];
  for (const [spill, rows] of Object.entries(EKSTRA)) rows.forEach((row, i) => {
    const f = FORMAT[spill], t = { id: `${spill}x${i + 1}`, spill, tekst: Array.isArray(row) ? row[0] : row };
    if (f !== 1) t.items = row.slice(f.head);
    if (f.head === 3) Object.assign(t, { top: row[1], bottom: row[2] });
    if (f.head === 5) Object.assign(t, { left: row[1], right: row[2], bottom: row[3], top: row[4] });
    out.push(t);
  });
  return out;
}

export const TASKS = [
  ...sets('kjenner', [
    ['Hva gjør du helst på en regnværsdag?', 'Ser film', 'Baker', 'Går tur likevel', 'Sover'],
    ['Hva irriterer deg mest?', 'Kø', 'Smatting', 'Folk som er sene', 'Rot'],
    ['Hva ville du brukt en uventet tusenlapp på?', 'Mat', 'Klær', 'Opplevelse', 'Sparekonto'],
    ['Hvilken årstid er din?', 'Vår', 'Sommer', 'Høst', 'Vinter'],
    ['Hva er du mest redd for?', 'Høyder', 'Edderkopper', 'Mørket', 'Å tale foran folk'],
    ['Hva slags ferie vil du helst ha?', 'Strand', 'Storby', 'Fjell', 'Hjemme'],
    ['Hva ville du tatt med på en øde øy?', 'Bok', 'Kniv', 'Gitar', 'Hengekøye'],
    ['Når på dagen er du best?', 'Tidlig morgen', 'Formiddag', 'Kveld', 'Midt på natta'],
    ['Hva gjør du når du er sur?', 'Blir stille', 'Sier fra', 'Går tur', 'Spiser'],
    ['Hva ville du helst vært kjent for?', 'Humor', 'Klokskap', 'Mot', 'Snillhet']
  ]),
  ...sets('midt', [
    ['Fra iskaldt til glovarmt', 'Iskaldt', 'Glovarmt'],
    ['Fra kjedelig jobb til drømmejobb', 'Kjedelig jobb', 'Drømmejobb'],
    ['Fra dårlig date til perfekt date', 'Dårlig date', 'Perfekt date'],
    ['Fra skikkelig skummelt til skikkelig koselig', 'Skikkelig skummelt', 'Skikkelig koselig'],
    ['Fra ubrukelig oppfinnelse til genial oppfinnelse', 'Ubrukelig oppfinnelse', 'Genial oppfinnelse'],
    ['Fra overvurdert til undervurdert', 'Overvurdert', 'Undervurdert'],
    ['Fra umulig å like til umulig å mislike', 'Umulig å like', 'Umulig å mislike'],
    ['Fra billig moro til dyr moro', 'Billig moro', 'Dyr moro']
  ]),
  ...list('tegning', [
    'En pirat hos tannlegen', 'En drage på ferie', 'En robot i bryllup', 'En ku på månen', 'En superhelt i pysjamas',
    'Et troll på kontoret', 'En pingvin på stranda', 'En sjørøverkatt', 'En konge på sparkesykkel', 'Et spøkelse på trening'
  ]),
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
  ]),
  ...list('enig', [
    'Ananas på pizza er undervurdert.',
    'Det er bedre å komme 20 minutter for tidlig enn 5 for sent.',
    'Bok er alltid bedre enn film.',
    'Sokker i senga er greit.',
    'Ferie med plan slår ferie uten.',
    'Frokost til middag er helt topp.',
    'Man kan ha for mange puter.',
    'Det er lov å le av sin egen vits.',
    'Alle bør bo alene en gang i livet.',
    'En god gave trenger ikke å koste noe.',
    'Det er best å ta den vanskelige samtalen med en gang.',
    'Radio er bedre enn spillelister.',
    'Håndskrevne lapper er mer romantisk enn blomster.',
    'Man bør smake på alt minst én gang.'
  ]),
  ...list('pris', [
    'Gå med badehette i en uke',
    'Sove en natt alene på et museum',
    'Ikke spise sjokolade på et år',
    'Synge høyt på bussen hele veien til jobb',
    'Bytte telefon med sjefen din en dag',
    'Bade i havet første januar',
    'Barbere av øyenbrynene',
    'Klare deg uten internett i en måned',
    'Spise samme middag hver dag i tre måneder',
    'Tatovere naboens navn på foten',
    'Holde en tale i bryllupet til noen du ikke kjenner',
    'Bo i telt i to uker i november',
    'Bare snakke på rim i tre dager',
    'La et barn bestemme klærne dine i en måned'
  ]),
  ...sets('bort', [
    ['Ett krydder forsvinner', 'Hvitløk', 'Pepper', 'Kanel', 'Chili'],
    ['En årstid forsvinner', 'Vår', 'Sommer', 'Høst', 'Vinter'],
    ['En app forsvinner', 'Kart', 'Musikk', 'Kamera', 'Værmelding'],
    ['Et møbel forsvinner', 'Sofa', 'Spisebord', 'Kommode', 'Lenestol'],
    ['En høytid forsvinner', 'Jul', 'Påske', 'Nyttår', '17. mai'],
    ['En drikke forsvinner', 'Kaffe', 'Te', 'Brus', 'Juice'],
    ['Et kjøkkenredskap forsvinner', 'Ovn', 'Vannkoker', 'Mikrobølgeovn', 'Brødrister'],
    ['Et dessertvalg forsvinner', 'Is', 'Kake', 'Vafler', 'Sjokolademousse'],
    ['Et kjøretøy forsvinner', 'Bil', 'Sykkel', 'Tog', 'Fly'],
    ['En hverdagsting forsvinner', 'Dyne', 'Håndkle', 'Paraply', 'Tannbørste'],
    ['Et tilbehør forsvinner', 'Ketchup', 'Majones', 'Smør', 'Ost'],
    ['En lyd forsvinner', 'Fuglesang', 'Regn', 'Musikk', 'Latter']
  ]),
  ...sets('bytt', [
    ['Middagskvelden', 'Taco på fredag', 'Pizza på lørdag', 'Gryterett på søndag'],
    ['Kveldskosen', 'Film', 'Brettspill', 'Kveldstur'],
    ['Feriestedene', 'Paris', 'Roma', 'London'],
    ['Morgenen', 'Kaffe i senga', 'Lang dusj', 'Ti minutter ekstra søvn'],
    ['Lørdagsgodteriet', 'Sjokolade', 'Chips', 'Is'],
    ['Teknologien', 'Mobilen', 'TV-en', 'PC-en'],
    ['Ferieformen', 'Hytte', 'Storby', 'Strand'],
    ['Tradisjonene', 'Adventskalender', 'Bursdagskake', 'Påskeegg'],
    ['Hobbyene', 'Lese', 'Trene', 'Lage mat'],
    ['Frokosten', 'Brød', 'Egg', 'Frukt'],
    ['Hjemmet', 'Stor stue', 'Stort kjøkken', 'Stor balkong'],
    ['Kvelden ute', 'Konsert', 'Restaurant', 'Kino']
  ]),
  ...sets('oy', [
    ['Alene på en øde øy', 'Kniv', 'Tau', 'Presenning', 'Fyrstikker', 'Gryte', 'Speil', 'Fiskesnøre', 'Førstehjelpsskrin'],
    ['Fast i en hytte i snøstorm', 'Kortstokk', 'Stearinlys', 'Ullteppe', 'Sjokolade', 'Radio', 'Spade', 'God bok', 'Kaffe'],
    ['Ett år på en romstasjon', 'Fotoalbum', 'Gitar', 'Krydder', 'Dagbok', 'Treningsstrikk', 'Tegnesaker', 'Egen pute', 'Plante'],
    ['På roadtrip uten mobil', 'Papirkart', 'Termos', 'Solbriller', 'Spilleliste på CD', 'Kamera', 'Snacks', 'Nakkepute', 'Verktøykasse'],
    ['Tidsreise til vikingtiden', 'Lighter', 'Såpe', 'Lommelykt', 'Kikkert', 'Regnjakke', 'Historiebok', 'Salt', 'Joggesko'],
    ['På festival i regnvær', 'Støvler', 'Telt', 'Poncho', 'Ørepropper', 'Campingstol', 'Tørre sokker', 'Plaster', 'Våtservietter'],
    ['Låst inne i et kjøpesenter om natten', 'Seng', 'Pizzaovn', 'Kino', 'Sparkesykkel', 'Bokhandel', 'Godteributikk', 'Spillehall', 'Massasjestol'],
    ['Inn i et slott med drage', 'Skjold', 'Rustning', 'Fløyte', 'Stige', 'Hest', 'Sekk med mat', 'Kart', 'En modig venn']
  ]),
  ...sets('hundre', [
    ['Hva er en god ferie?', 'Mat', 'Vær', 'Opplevelser', 'Ro'],
    ['Hva er et godt hjem?', 'Plass', 'Beliggenhet', 'Lys', 'Stemning'],
    ['Hva gjør en god fest?', 'Folkene', 'Musikken', 'Maten', 'Stedet'],
    ['Hva er viktigst i en jobb?', 'Lønn', 'Kolleger', 'Mening', 'Fritid'],
    ['Hva er viktigst på en restaurant?', 'Maten', 'Servicen', 'Prisen', 'Utsikten'],
    ['Hva gjør en film god?', 'Historien', 'Skuespillerne', 'Musikken', 'Slutten'],
    ['Hva skal en fridag brukes til?', 'Søvn', 'Venner', 'Natur', 'Skjerm'],
    ['Hva gjør en god venn?', 'Humor', 'Ærlighet', 'Tid', 'Lojalitet'],
    ['Hva bruker du en uventet bonus på?', 'Reise', 'Sparing', 'Ting', 'Gi bort'],
    ['Hva er viktigst i en bursdag?', 'Kake', 'Gaver', 'Gjester', 'Overraskelser']
  ]),
  ...ranks('ranking', [
    ['Byer dere vil besøke', 'Først', 'Sist', 'Tokyo', 'New York', 'Roma', 'Cape Town', 'Reykjavik', 'Bangkok', 'Lisboa', 'Buenos Aires'],
    ['Egenskaper hos en reisevenn', 'Viktigst', 'Minst viktig', 'Tålmodig', 'Morsom', 'Planlegger', 'Eventyrlysten', 'Rolig', 'Sparsommelig', 'Nysgjerrig', 'Punktlig'],
    ['Helgeplaner', 'Best', 'Verst', 'Sofa', 'Fjelltur', 'Brunsj', 'Museum', 'Fest', 'Oppussing', 'Besøk', 'Trening'],
    ['Rom i huset', 'Viktigst', 'Minst viktig', 'Stua', 'Kjøkkenet', 'Soverommet', 'Badet', 'Gangen', 'Balkongen', 'Boden', 'Kontoret'],
    ['Snacks på film', 'Best', 'Verst', 'Popkorn', 'Chips', 'Nøtter', 'Sjokolade', 'Druer', 'Nachos', 'Smågodt', 'Ostepop'],
    ['Årets måneder', 'Best', 'Verst', 'Januar', 'Mars', 'Mai', 'Juni', 'Juli', 'September', 'Oktober', 'Desember'],
    ['Ting å bruke penger på', 'Verdt det', 'Bortkastet', 'God seng', 'Reiser', 'Restaurant', 'Klær', 'Elektronikk', 'Konserter', 'Interiør', 'Taxi'],
    ['Sporter å se på', 'Best', 'Verst', 'Fotball', 'Langrenn', 'Tennis', 'Håndball', 'Svømming', 'Sykling', 'Kunstløp', 'Dart'],
    ['Lyder', 'Fineste', 'Verste', 'Bølger', 'Katt som maler', 'Regn på tak', 'Kirkeklokker', 'Barnelatter', 'Peis', 'Måker', 'Støvsuger'],
    ['Brettspillkvelden', 'Best', 'Verst', 'Samarbeid', 'Strategi', 'Quiz', 'Kortspill', 'Tegning', 'Bløff', 'Terninger', 'Ordspill']
  ]),
  ...sets('auksjon', [
    ['Drømmeferien', 'Privat strand', 'Egen kokk', 'Businessclass', 'Spa', 'Utsikt til fjell', 'Solgaranti', 'Guide', 'Båt', 'Boblebad', 'Ingen telefon', 'Lokale matkurs', 'Safari', 'Ekstra uke', 'Rom med balkong', 'Romservice', 'Dykking'],
    ['Drømmehuset', 'Peis', 'Utsikt', 'Stort kjøkken', 'Badekar', 'Hage', 'Garasje', 'Kinorom', 'Walk-in-skap', 'Takterrasse', 'Hjemmekontor', 'Badstue', 'Bibliotek', 'Stille naboer', 'Nær sentrum', 'Basseng', 'Gjesterom'],
    ['Det perfekte livet', 'Mer fritid', 'Høy lønn', 'God helse', 'Morsom jobb', 'Nære venner', 'Reise mye', 'Kort arbeidsvei', 'Talent for musikk', 'Alltid uthvilt', 'Berømmelse', 'Hytte', 'Hund', 'Snakke fem språk', 'Trygg økonomi', 'Fint vær', 'Stor familie'],
    ['Drømmebursdagen', 'Overraskelsesfest', 'Konsert hjemme', 'Frokost på senga', 'Weekendtur', 'Alle vennene', 'Stor kake', 'Spadag', 'Fridag', 'Fyrverkeri', 'Luftballong', 'Middag på toppen', 'Håndskrevet brev', 'Karaoke', 'Nytt antrekk', 'Teatertur', 'Gave du ønsker deg'],
    ['Supermaten for livet', 'Pizza', 'Taco', 'Sushi', 'Is', 'Pasta', 'Burger', 'Sjokolade', 'Ost', 'Nybakt brød', 'Frukt', 'Kaffe', 'Pannekaker', 'Suppe', 'Chips', 'Kebab', 'Curry'],
    ['Evner i hverdagen', 'Lese tanker', 'Stoppe tiden', 'Fly', 'Aldri trøtt', 'Perfekt hukommelse', 'Alltid heldig', 'Lage mat som en kokk', 'Synge perfekt', 'Teleportere', 'Snakke med dyr', 'Usynlighet', 'Spå været', 'Alltid morsom', 'Fikse alt', 'Lære på en time', 'Aldri syk']
  ]),
  ...list('topp', [
    'Ting man alltid pakker for mye av', 'Pizzafyll', 'Ting i en norsk matboks', 'Dyr i en dyrehage', 'Unnskyldninger for å komme for sent', 'Ting man roper på tribunen', 'Filmer alle har sett',
    'Land man vil besøke', 'Ting i en hyttebod', 'Lyder som gjør deg glad', 'Ting bestemødre sier', 'Ting som forsvinner i vaskemaskinen', 'Grunner til å bli hjemme', 'Ting man kjøper uten å trenge'
  ]),
  ...maps('kart', [
    ['Mat', 'Usunt', 'Sunt', 'Ikke godt', 'Godt', 'Pizza', 'Brokkoli', 'Brunost', 'Sushi', 'Smoothie', 'Pølse'],
    ['Aktiviteter', 'Slitsomt', 'Avslappende', 'Kjedelig', 'Gøy', 'Løping', 'Yoga', 'Shopping', 'Fjelltur', 'Quiz', 'Vaske bil'],
    ['Dyr', 'Dumt', 'Smart', 'Ikke søtt', 'Søtt', 'Måke', 'Katt', 'Delfin', 'Sau', 'Blekksprut', 'Kanin'],
    ['Reisemål', 'Dyrt', 'Billig', 'Rolig', 'Spennende', 'Paris', 'Svalbard', 'Syden', 'Tokyo', 'Danmark', 'Hytta'],
    ['Gaver', 'Lite personlig', 'Personlig', 'Unyttig', 'Nyttig', 'Sokker', 'Gavekort', 'Dikt', 'Kaffetrakter', 'Blomster', 'Lysestake'],
    ['Jobber', 'Trygg', 'Farlig', 'Kjedelig', 'Spennende', 'Pilot', 'Regnskapsfører', 'Dyrepasser', 'Kokk', 'Fyrvokter', 'Stuntmann'],
    ['Høytider', 'Stress', 'Ro', 'Overvurdert', 'Undervurdert', 'Jul', 'Påske', 'Nyttår', '17. mai', 'Sankthans', 'Halloween'],
    ['Transport', 'Tregt', 'Raskt', 'Ubehagelig', 'Behagelig', 'Buss', 'Tog', 'Fly', 'Sykkel', 'Ferge', 'Elsparkesykkel'],
    ['Hverdagsting', 'Billig', 'Dyrt', 'Unødvendig', 'Livsviktig', 'Kaffemaskin', 'Pute', 'Paraply', 'Mobil', 'Pyntelys', 'Dostol'],
    ['Personligheter', 'Rolig', 'Intens', 'Irriterende', 'Sjarmerende', 'Klassens klovn', 'Planleggeren', 'Drømmeren', 'Debattanten', 'Værfanatikeren', 'Den som alltid synger']
  ]),
  ...extra()
];

/** Juleoppgavene, i samme form som TASKS. De holdes utenfor TASKS, så de bare trekkes i juleutgaven. */
export const JULTASKS = Object.entries(JUL).flatMap(([spill, rows]) => rows.map((row, i) => {
  const t = { id: `${spill}~jul${i + 1}`, spill, tekst: Array.isArray(row) ? row[0] : row };
  if (spill === 'hjerne') return { ...t, tekst: row.join(' + '), items: row };
  const f = FORMAT[spill];
  if (f !== 1) t.items = row.slice(f.head);
  if (f.head === 3) Object.assign(t, { top: row[1], bottom: row[2] });
  if (f.head === 5) Object.assign(t, { left: row[1], right: row[2], bottom: row[3], top: row[4] });
  return t;
}));

/** Reglene mobilene kan lese før de velger: hvordan man spiller, og hva som gir poeng. */
const VALG = 'Poeng: 2 til hver i flertallet. Står det likt, får ingen.';
const RANG = 'Poeng (0–4) etter hvor nær du er snittet. Blir dere enige om en felles liste, gjelder den i stedet.';
const STRENGT = ' Bare svært like svar gir mye: 4 poeng krever nesten helt likt.';
const GJETT = 'Er dere to, gjetter dere også hva den andre svarte, og får 0–4 poeng etter hvor nær dere er. Med flere gis poeng for å svare likt.';
export const REGLER = {
  flagg: ['Alle velger i hemmelighet om egenskapen er et rødt eller grønt flagg.', VALG],
  vurdert: ['Alle velger om tingen er overvurdert eller undervurdert.', VALG],
  dom: ['Dere dømmer en hverdagssak: greit eller ikke greit.', VALG],
  teller: ['Alle svarer ja eller nei på om det teller.', VALG],
  men: ['Dere får et tilbud med en hake. Ville dere sagt ja?', VALG],
  hvem: ['Alle peker i hemmelighet på den det passer best på.', VALG],
  ranking: ['Sorter åtte ting fra øverst til nederst, og sammenlign listene.', RANG],
  blind: ['Tingene kommer én om gangen. Plasser hver av dem uten å vite hva som kommer. Plassen kan ikke endres.', RANG],
  skjult: ['Ranger tingene først. Etterpå får dere vite hva rangeringen egentlig gjaldt.', RANG],
  enig: ['Si med et tall hvor enig du er, og gjett hva de andre svarer.', 'Poeng: 4 for blink, 3 for én unna, 1 for to unna.'],
  pris: ['Si hvor mye du må få betalt for å gjøre det.', GJETT],
  bort: ['Fire ting. Velg den som skal forsvinne for alltid.', VALG],
  bytt: ['Tre ting: behold én, bytt én og kast én.', GJETT],
  oy: ['Velg tre av åtte ting dere vil ha med.', GJETT],
  hundre: ['Fordel hundre poeng på fire ting etter hva som betyr mest.', GJETT + STRENGT],
  auksjon: ['Tingene dukker opp én om gangen. Dere har 20 $ hver og byr for å bygge deres eget utvalg.', 'Poeng: 4 til alle når auksjonen er ferdig.'],
  topp: ['Alle skriver fem svar i samme kategori. Målet er å skrive det samme som de andre.', 'Poeng etter hvor like listene er.'],
  kart: ['Plasser seks ting på et kart med to akser.', 'Er dere to, lager dere etterpå et felles kart og får 0–4 poeng etter hvor nær ditt eget var. Med flere gis poeng for å svare likt. Bare svært like kart gir mye.'],
  forsvarer: ['Én får en tilfeldig side og forsvarer den i 30 sekunder. De andre avgjør om de ble overbevist.', 'Poeng: 4 til forsvareren hvis flertallet ble overbevist.'],
  kjenner: ['Svar for deg selv, og gjett hva en annen svarer.', 'Poeng: 4 for riktig gjetting.'],
  hjerne: ['Skriv ordet som binder to ord sammen. De nye ordene blir neste runde, til dere skriver det samme. Maks 8 forsøk.', 'Alle må skrive det samme for å vinne. Poeng: 4 til alle ved treff, ellers 1. Skriver noen likt underveis, får de 1 poeng hver.', 'Bøyninger (bil og biler) og små skrivefeil regnes som samme ord. Ordoppslag: ordbøkene.no, Språkrådet og Universitetet i Bergen (CC BY 4.0).'],
  tegning: ['Dere tegner hver deres del av samme figur uten å se den andres.', 'Poeng: 4 til alle.'],
  midt: ['Én ser et hemmelig punkt på en skala og skriver et hint uten tall. De andre gjetter punktet.', 'Poeng med én gjetter: 4 innen 5, 3 innen 10. Med flere: nærmest får 4, andre innen 5 får 3 og innen 10 får 2. Hintgiveren får opptil 4, etter hvor mange som er innen 10.'],
  egen: ['Dere skriver oppgavene selv i hemmelighet, og spiller dem etterpå.', 'Poeng etter reglene til spillet oppgaven hører til.']
};
