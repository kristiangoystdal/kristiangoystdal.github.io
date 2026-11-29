// Maler: to deler som settes sammen. Deler kobles bare når de har et felles merke, så oppgaven gir mening.
// Id-en følger plassen i listene, så deler legges bare til på slutten og fjernes aldri.
export const MALER = {
  men: [{
    id: 'm', tekst: (a, b) => `${a}, men ${b}`,
    a: [
      ['Du kan fly', 'evne', 'ute'], ['Du kan bli usynlig', 'evne'], ['Du kan lese tanker', 'evne'], ['Du kan stoppe tiden', 'evne'], ['Du kan teleportere', 'evne', 'ute'], ['Du kan snakke med dyr', 'evne', 'ute'], ['Du kan gå gjennom vegger', 'evne'], ['Du kan puste under vann', 'evne', 'ute'], ['Du kan se inn i fremtiden', 'evne'], ['Du kan løfte hva som helst', 'evne'], ['Du kan helbrede alt', 'evne'], ['Du kan alle språk', 'evne'],
      ['Du får drømmehuset', 'bolig'], ['Du får et slott', 'bolig'], ['Du får en hytte ved havet', 'bolig', 'ute'], ['Du får en penthouse midt i byen', 'bolig'], ['Du får en gård med dyr', 'bolig', 'ute'], ['Du får et trehus på to hundre kvadrat', 'bolig', 'ute'],
      ['Du får ti millioner', 'penger'], ['Du får dobbel lønn', 'penger', 'jobb'], ['Du slipper å betale skatt', 'penger'], ['Du vinner i lotto hvert år', 'penger'], ['Du får gratis mat livet ut', 'penger', 'mat'], ['Du får betalt for å sove', 'penger', 'jobb'],
      ['Du får drømmejobben', 'jobb'], ['Du jobber bare to dager i uka', 'jobb'], ['Du blir sjef for hele firmaet', 'jobb'], ['Du får hjemmekontor for alltid', 'jobb', 'bolig'],
      ['Du får reise jorda rundt', 'reise'], ['Du får fri flyreise når du vil', 'reise'], ['Du får bo på luksushotell', 'reise', 'bolig'], ['Du får en egen yacht', 'reise', 'ute'], ['Du får sommer hele året', 'ute', 'reise'],
      ['Du kan spise hva du vil uten å legge på deg', 'mat', 'kropp'], ['Du får en privat kokk', 'mat', 'bolig'], ['Du får gratis is hver dag', 'mat'], ['Du trenger aldri å lage middag igjen', 'mat'],
      ['Du blir aldri syk', 'kropp'], ['Du trenger bare to timer søvn', 'kropp'], ['Du får perfekt hår hver dag', 'kropp'], ['Du blir aldri eldre', 'kropp'], ['Du er alltid i toppform', 'kropp']
    ],
    b: [
      ['du nyser hver gang', 'evne', 'kropp'], ['bare i ti minutter om dagen', 'evne'], ['bare når du er barbeint', 'evne'], ['du må synge mens du gjør det', 'evne', 'jobb'], ['alle ser på', 'evne'], ['bare på mandager', 'evne'], ['du lukter løk resten av dagen', 'evne', 'kropp', 'mat'], ['du blir svimmel etterpå', 'evne'], ['du må spørre naboen om lov først', 'evne', 'bolig'], ['du får hikke i en time', 'evne', 'kropp'], ['du mister begge sokkene hver gang', 'evne'], ['bare hvis noen klapper', 'evne'],
      ['naboen øver på trompet hver morgen', 'bolig'], ['det spøker litt på badet', 'bolig'], ['svigerfamilien bor i kjelleren', 'bolig'], ['alle veggene er knallrosa', 'bolig'], ['det finnes ingen dører', 'bolig'], ['det er alltid elleve grader inne', 'bolig'], ['du deler det med tretti høner', 'bolig'], ['det er turister på omvisning hver lørdag', 'bolig'],
      ['du må si nei til det i offentligheten først', 'penger'], ['alt kommer i småmynter', 'penger'], ['alle vet nøyaktig hva du har', 'penger'], ['du må bruke opp alt hver måned', 'penger'], ['du må ha på flosshatt når du handler', 'penger'], ['halvparten går til en du ikke liker', 'penger'], ['du kan aldri kjøpe noe på salg', 'penger'],
      ['sjefen er ti år gammel', 'jobb'], ['alle møter holdes klokka fem om morgenen', 'jobb'], ['du må ha på dressjakke og badeshorts', 'jobb', 'reise'], ['kontoret ligger i en heis', 'jobb'], ['du får aldri vite hva firmaet lager', 'jobb'], ['kollegene snakker bare på rim', 'jobb'],
      ['kofferten kommer alltid en dag for sent', 'reise'], ['du får alltid midtsetet', 'reise'], ['du må ha med deg en geit', 'reise', 'ute'], ['du kan ikke ta bilder', 'reise'], ['du reiser alltid med et kor', 'reise'], ['du får aldri velge hvor', 'reise'],
      ['det er fullt av mygg', 'ute'], ['det regner akkurat der du er', 'ute'], ['måkene følger etter deg', 'ute'], ['du må ha på redningsvest', 'ute'], ['du må gå i truger', 'ute'],
      ['alt er lunkent', 'mat'], ['du må spise med pinner', 'mat'], ['det smaker svakt av tannkrem', 'mat'], ['noen ser på deg mens du spiser', 'mat'], ['du må spise alene i mørket', 'mat'], ['du kan aldri få påfyll', 'mat'],
      ['du må gå baklengs om kvelden', 'kropp'], ['du gjesper hele tiden', 'kropp'], ['du kan bare ha på deg oransje', 'kropp'], ['du må stå på ett bein når du ringer', 'kropp'], ['stemmen din blir veldig lys', 'kropp', 'evne']
    ]
  }],
  flagg: [{
    id: 'f', tekst: (a, b) => `${a} ${b}`,
    a: [
      ['Synger høyt', 'lyd'], ['Nynner', 'lyd'], ['Snakker med seg selv', 'lyd'], ['Plystrer', 'lyd'], ['Ler av egne vitser', 'lyd'], ['Spiller av talemeldinger på høyttaler', 'lyd'],
      ['Sjekker mobilen', 'sosial'], ['Tar bilde av alle', 'sosial'], ['Forteller samme historie', 'sosial'], ['Gir klem til alle', 'sosial'], ['Snakker om været', 'sosial'], ['Kommer en time for tidlig', 'sosial'], ['Går uten å si ha det', 'sosial'],
      ['Deler gjerne mat', 'mat'], ['Spør om å smake', 'mat'], ['Tar med egen saus', 'mat'], ['Spiser desserten først', 'mat'], ['Salter maten før de har smakt', 'mat'], ['Tar med rester hjem', 'mat'],
      ['Pakker to uker i forveien', 'reise'], ['Lager regneark', 'reise', 'hjem'], ['Bestemmer alt i siste liten', 'reise'], ['Leser hele guideboka høyt', 'reise'], ['Blir venn med alle de møter', 'reise', 'sosial'],
      ['Rydder', 'hjem'], ['Flytter på møblene', 'hjem'], ['Tenner stearinlys', 'hjem'], ['Vasker vinduene', 'hjem'], ['Snakker med plantene', 'hjem']
    ],
    b: [
      ['på bussen', 'lyd'], ['i heisen', 'lyd', 'sosial'], ['i dusjen klokka seks', 'lyd'], ['på biblioteket', 'lyd'], ['i køen på butikken', 'lyd', 'sosial'], ['midt i filmen', 'lyd', 'sosial'],
      ['på første date', 'sosial', 'mat'], ['i andres bryllup', 'sosial', 'lyd', 'mat'], ['på hver eneste fest', 'sosial'], ['på jobbmøter', 'sosial', 'lyd'], ['når de møter svigerfamilien', 'sosial', 'mat'], ['i begravelser', 'sosial'],
      ['på fin restaurant', 'mat', 'lyd'], ['på buffet', 'mat'], ['hjemme hos andre', 'mat', 'sosial'], ['på første besøk', 'mat'],
      ['før hver helgetur', 'reise', 'hjem'], ['på jentetur og guttetur', 'reise'], ['når dere skal på hytta', 'reise', 'mat'], ['på familieferien', 'reise'],
      ['når de ikke får sove', 'hjem'], ['hver søndag klokka åtte', 'hjem', 'lyd'], ['når de er sure', 'hjem', 'lyd'], ['hver gang det kommer besøk', 'hjem'], ['i stedet for å snakke om følelser', 'hjem', 'sosial']
    ]
  }],
  teller: [{
    id: 't', tekst: (a, b) => `Teller ${a} som ${b}?`,
    a: [
      ['suppe', 'mat'], ['grøt', 'mat'], ['popkorn', 'mat'], ['en smoothie', 'mat'], ['fire knekkebrød', 'mat'], ['en pølse på bensinstasjonen', 'mat'], ['nachos', 'mat'], ['en stor is', 'mat'], ['rester rett fra boksen', 'mat'], ['ostefat', 'mat'],
      ['å bære handleposer', 'trening'], ['å danse på kjøkkenet', 'trening'], ['å rydde boden', 'trening'], ['å løpe til bussen', 'trening'], ['å gå på kjøpesenter', 'trening'], ['å bowle', 'trening'], ['å leke med en hund', 'trening'], ['å stå på konsert', 'trening', 'kultur'], ['å gå ned trapper', 'trening'],
      ['en dagstur', 'reise'], ['en natt på hotell i egen by', 'reise'], ['en uke på hytta', 'reise'], ['et jobbseminar', 'reise'], ['et cruise med tre timer i land', 'reise'], ['en mellomlanding', 'reise'], ['en tur til svigerfamilien', 'reise'],
      ['å høre lydbok', 'kultur'], ['å se filmen etter boka', 'kultur'], ['å se en dokumentar på dobbel fart', 'kultur'], ['å lese sammendraget', 'kultur'], ['å gå gjennom museumsbutikken', 'kultur'], ['å sove gjennom en opera', 'kultur'],
      ['å sende emoji', 'vennskap'], ['å like alle bildene', 'vennskap'], ['å spille på nett sammen', 'vennskap'], ['å nikke til naboen', 'vennskap'], ['å være i samme gruppechat', 'vennskap'], ['å møtes én gang i året', 'vennskap'],
      ['å flytte rotet til et annet rom', 'hjem'], ['å sette oppvasken i bløt', 'hjem'], ['å åpne et vindu', 'hjem'], ['å brette klær og legge dem på en stol', 'hjem'], ['å tømme halve oppvaskmaskinen', 'hjem']
    ],
    b: [
      ['middag', 'mat'], ['et skikkelig måltid', 'mat'], ['å ha laget mat', 'mat'],
      ['trening', 'trening'], ['en treningsøkt', 'trening'], ['å ha vært aktiv i dag', 'trening'],
      ['ferie', 'reise'], ['å ha vært på reise', 'reise'], ['et eventyr', 'reise'],
      ['å være kulturell', 'kultur'], ['å ha lest eller sett det', 'kultur'],
      ['å holde kontakten', 'vennskap'], ['å være venner', 'vennskap'], ['et sosialt liv', 'vennskap'],
      ['å ha ryddet', 'hjem'], ['husarbeid', 'hjem'], ['å ha gjort sin del', 'hjem']
    ]
  }],
  pris: [{
    id: 'h', tekst: (a, b) => `${a} ${b}`,
    a: [
      ['Gå i klovnesko', 'lek', 'ute'], ['Snakke som Yoda', 'lek', 'tale'], ['Ha på fullt ridderutstyr', 'lek', 'ute'], ['Kle deg som en banan', 'lek', 'ute'], ['Gå med svømmeføtter', 'lek', 'ute'], ['Ha en papegøye på skulderen', 'lek', 'ute'], ['Ha på flosshatt og monokkel', 'lek', 'ute'],
      ['Bare synge i stedet for å snakke', 'tale', 'lek'], ['Snakke om deg selv i tredjeperson', 'tale'], ['Ikke si et eneste ord', 'tale', 'avhold'], ['Bare svare med spørsmål', 'tale'], ['Snakke med fransk aksent', 'tale'], ['Avslutte alle setninger med «min herre»', 'tale'],
      ['Klare deg uten mobil', 'avhold'], ['Klare deg uten kaffe og brus', 'avhold'], ['Klare deg uten varmtvann', 'avhold'], ['Ikke bruke strøm', 'avhold'], ['Ikke spise noe søtt', 'avhold'], ['Ikke se på en skjerm', 'avhold'],
      ['Bare spise havregrøt', 'mat', 'avhold'], ['Bare spise mat som er grønn', 'mat', 'avhold'], ['Bare spise babymat', 'mat', 'avhold'], ['Spise alt med en spade', 'mat'], ['Drikke all drikke fra en støvel', 'mat'],
      ['Sove på en benk', 'bo'], ['Sove i et badekar med is rundt', 'bo'], ['Bo i et telt', 'bo'], ['Bo med en struts', 'bo'], ['Bo på en øy uten andre folk', 'bo'], ['Bo i et spøkelseshus', 'bo'], ['Bo i et butikkvindu', 'bo'],
      ['Være bussjåfør', 'yrke'], ['Være statue på torget', 'yrke'], ['Være hushjelp for eksen din', 'yrke'], ['Være assistenten til en sint kokk', 'yrke'], ['Være guide i en by du aldri har vært i', 'yrke']
    ],
    b: [
      ['en hel dag', 'lek', 'tale', 'avhold', 'mat', 'yrke'], ['en uke', 'lek', 'tale', 'avhold', 'mat', 'bo', 'yrke'], ['en måned', 'lek', 'tale', 'avhold', 'mat', 'bo', 'yrke'], ['et halvt år', 'avhold', 'bo', 'yrke'],
      ['på jobbmøter i en uke', 'lek', 'tale'], ['i et bryllup', 'lek', 'tale', 'mat'], ['i en begravelse', 'lek', 'tale'], ['på første date', 'lek', 'tale', 'mat'], ['på direktesendt TV', 'lek', 'tale'], ['hver mandag i et år', 'lek', 'tale', 'avhold', 'mat'],
      ['på 17. mai', 'lek', 'tale', 'yrke'], ['på en fin restaurant', 'lek', 'tale', 'mat'], ['på en fjelltopp', 'ute'], ['gjennom hele flyplassen', 'ute'], ['i to uker i januar', 'bo', 'avhold', 'mat'], ['hele sommeren', 'bo', 'yrke', 'avhold'], ['uten å fortelle noen hvorfor', 'lek', 'tale', 'bo']
    ]
  }],
  // Samme hjerne: to ord som ikke har noe med hverandre å gjøre.
  hjerne: [{
    id: 'o', items: true, tekst: (a, b) => `${a} og ${b.toLowerCase()}`,
    a: [['Fjell', 'ord'], ['Kaffe', 'ord'], ['Bestemor', 'ord'], ['Robot', 'ord'], ['Sykkel', 'ord'], ['Fotball', 'ord'], ['Måne', 'ord'], ['Torsk', 'ord'], ['Konge', 'ord'], ['Gitar', 'ord'], ['Sand', 'ord'], ['Torden', 'ord'], ['Bibliotek', 'ord'], ['Sjokolade', 'ord'], ['Ninja', 'ord'], ['Tog', 'ord'], ['Katt', 'ord'], ['Vulkan', 'ord'], ['Bryllup', 'ord'], ['Tannlege', 'ord'], ['Hage', 'ord'], ['Fly', 'ord'], ['Ost', 'ord'], ['Drage', 'ord'], ['Skole', 'ord'], ['Hav', 'ord'], ['Klovn', 'ord'], ['Paraply', 'ord'], ['Pizza', 'ord'], ['Skog', 'ord'], ['Fyr', 'ord'], ['Kamera', 'ord'], ['Slott', 'ord'], ['Bille', 'ord'], ['Jul', 'ord'], ['Elg', 'ord'], ['Motor', 'ord'], ['Pute', 'ord'], ['Sirkus', 'ord'], ['Is', 'ord']],
    b: [['Havfrue', 'ord'], ['Biff', 'ord'], ['Brev', 'ord'], ['Snø', 'ord'], ['Vampyr', 'ord'], ['Stige', 'ord'], ['Lampe', 'ord'], ['Regnbue', 'ord'], ['Hammer', 'ord'], ['Opera', 'ord'], ['Banan', 'ord'], ['Spion', 'ord'], ['Kjøleskap', 'ord'], ['Ballong', 'ord'], ['Dinosaur', 'ord'], ['Trapp', 'ord'], ['Hatt', 'ord'], ['Kompass', 'ord'], ['Bie', 'ord'], ['Dans', 'ord'], ['Marked', 'ord'], ['Saks', 'ord'], ['Tiger', 'ord'], ['Kake', 'ord'], ['Radio', 'ord'], ['Elv', 'ord'], ['Sokk', 'ord'], ['Pirat', 'ord'], ['Klokke', 'ord'], ['Nøkkel', 'ord'], ['Suppe', 'ord'], ['Strand', 'ord'], ['Trompet', 'ord'], ['Vindu', 'ord'], ['Tåke', 'ord'], ['Skilpadde', 'ord'], ['Brannbil', 'ord'], ['Speil', 'ord'], ['Gull', 'ord'], ['Telt', 'ord']]
  }]
};
