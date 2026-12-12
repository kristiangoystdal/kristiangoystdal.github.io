// Hendelsene i Arenaen. To slag:
//   SCENER: et historievalg i stedet for et vanlig trekk, når det er rolig rundt deg.
//   FOLGER: noe som kan skje etter et vanlig valg.
// `nar(c)` avgjør om hendelsen passer akkurat nå: stedet, alliansen, hvem som er i nærheten og hva du har gjort før.
// {venn} er en alliert hos deg, {nabo} en fremmed på et nabosted, {annen} en spiller utenfor alliansen.
//
// `c` inneholder: sted (skog, vann, hoyde, hvile, ruin, aapen), deg (hp, torst, drept, vapen, antallTing, har, husket, distrikt),
// allianse (venn, partner, mistetPartner, alene, stor), nabo (nabo, naboType, naboHp, naboSterk),
// annen spiller (annen, annenHp, annenVapen, annenDrept, annenNaer) og runden (runde, igjen, karrierer).
//
// Utfall: [vekt, tekst, virkning]. Vekten kan være et tall eller en funksjon av `c`, så oddsen følger situasjonen. Virkning:
//   liv ±n · ting (+antall) · mist (en tilfeldig ting) · vann · torst · se (du ser hele arenaen)
//   venn (en deltaker blir med; 'nabo' = akkurat {nabo}) · vennliv n ({venn} skades) · vennbort ({venn} drar)
//   lokk ({nabo} kommer til deg) · nabodmg n · jag (fremmede rundt deg trekker unna) · flytt (du havner et annet sted)
//   husk/glem (merker som styrer senere hendelser) · si (beskjed til {annen}) · alle (kunngjøring på TV-en)
//   spor (du får vite hvor {annen} er) · gave (en fallskjerm lander hos deg) · felle (du setter en felle)

const o = (vekt, tekst, v = {}) => [vekt, tekst, v];
const valg = (tekst, hint, ...utfall) => [tekst, hint, utfall];
const scene = (id, tittel, tekst, nar, ...v) => ({ id, tittel, tekst, nar, valg: v });
const alltid = () => true;

export const SCENER = [
  // ---------- overalt ----------
  scene('rop', 'Noen roper', 'En svak stemme roper om hjelp like ved.', alltid,
    valg('Gå bort og hjelp', 'Kan gi en venn, eller være en felle.', o(4, 'Det var ekte. Du hjalp, og får følge.', { venn: true, husk: 'snill' }), o(3, 'Hen takket deg med medisin og forsvant.', { ting: 'medisin', husk: 'snill' }), o(3, 'Et bakholdsangrep! Du slapp så vidt unna.', { liv: -3 })),
    valg('Snik deg forbi', 'Tryggest.', o(7, 'Du kom deg stille forbi.', { husk: 'kald' }), o(2, 'På veien fant du en kniv.', { ting: 'kniv', husk: 'kald' }), o(1, 'Ropene stilnet. Så kom et kanonskudd.', { husk: 'kald', alle: 'Noen ropte lenge om hjelp i natt.' }))),
  scene('gave', 'En liten fallskjerm', 'En sølvfarget boks daler ned foran føttene dine.', alltid,
    valg('Åpne den', 'Sponsorene er ikke alltid snille.', o(4, 'Brød fra distriktet ditt.', { ting: 'mat' }), o(3, 'Salve mot sårene.', { liv: 4 }), o(2, 'Løpesko i riktig størrelse.', { ting: 'sko' }), o(2, 'Den smalt. Capitols lille spøk.', { liv: -2 })),
    valg('Takk kameraene først', 'Sponsorene liker et godt show.', o(5, 'Folk elsker deg. En større gave er på vei.', { gave: 'sverd', husk: 'populaer' }), o(5, 'Ingen brydde seg. Boksen var tom.'))),
  scene('natt', 'Iskald natt', 'Temperaturen stuper, og du skjelver.', alltid,
    valg('Tenn et bål', 'Varmt, men synlig.', o(5, 'Du sov godt ved varmen.', { liv: 3 }), o(3, 'Røyken lokket til seg noen.', { lokk: true, liv: 1 }), o(2, 'Noen kastet seg over leiren. Du måtte flykte.', { liv: -3, flytt: true })),
    valg('Frys deg gjennom', 'Surt, men tryggere.', o(6, 'Du holdt ut.'), o(4, 'Kulden satte seg i kroppen.', { liv: -1 }))),
  scene('spor', 'Ferske spor', 'Fotspor i gjørma. Noen har nettopp gått her.', alltid,
    valg('Følg sporene', 'Du vet ikke hvem de er.', o(3, 'Du fant et gjemmested.', { ting: 'bue' }), o(3, 'Du fant en deltaker som gjerne slår seg sammen med deg.', { venn: true }), o(4, 'Sporene endte i en snare.', { liv: -3 })),
    valg('Dekk dine egne spor', 'Sikkert.', o(8, 'Ingen finner deg så lett.'), o(2, 'Under noen blader lå en vannflaske.', { ting: 'flaske' }))),
  scene('hymne', 'Kveldens hymne', 'Bildene av de døde lyser på himmelen. Du har ikke sovet på lenge.', (c) => c.runde >= 4,
    valg('Se på alle bildene', 'Du får oversikt, men det går inn på deg.', o(6, 'Du regner ut hvem som er igjen og hvor de kan være.', { se: true }), o(4, 'Du får ikke sove etterpå.', { liv: -1 })),
    valg('Lukk øynene og sov', 'Hvile.', o(8, 'Du våkner uthvilt.', { liv: 2 }), o(2, 'Du våknet av at noen rotet i sekken.', { mist: true }))),
  scene('lek', 'Spottefuglene', 'Fuglene gjentar en melodi du kjenner hjemmefra.', alltid,
    valg('Plystre tilbake', 'Hvem som helst kan høre deg.', o(4, 'Sangen sprer seg. Hjemme i distriktet gråter de.', { gave: 'medisin', husk: 'populaer' }), o(3, 'Noen kom for å se hvem som plystret.', { lokk: true }), o(3, 'Det var bare fint.', { liv: 1 })),
    valg('Hold munn og lytt', 'Rolig.', o(5, 'Du hører hvor folk beveger seg.', { se: true }), o(5, 'Bare vind.'))),

  // ---------- skog ----------
  scene('baer', 'Mørke bær', 'En busk full av blanke, mørke bær. Du er sulten.', (c) => c.skog,
    valg('Spis en neve', 'Mye å vinne, mye å tape.', o(5, 'Søte og gode. Du får krefter.', { liv: 4 }), o(4, 'Giftige! Magen vrenger seg.', { liv: -3 }), o(1, 'Nattlås. Du spyttet dem ut i tide, og tok vare på noen.', { husk: 'natlas', liv: -1 })),
    valg('Smak på ett', 'Liten sjanse for trøbbel.', o(7, 'Det smakte greit.', { liv: 1 }), o(3, 'Bittert. Du blir uvel.', { liv: -1 })),
    valg('La dem være', 'Ingenting skjer.', o(1, 'Du lot dem henge.'))),
  scene('sekk', 'En sekk i treet', 'Høyt oppe i en gren henger en sekk noen har glemt, eller lagt der.', (c) => c.skog,
    valg('Klatre opp', 'Greina ser tynn ut.', o(3, 'I sekken lå et sverd!', { ting: 'sverd', husk: 'tyv' }), o(3, 'I sekken lå medisin.', { ting: 'medisin', husk: 'tyv' }), o((c) => (c.hp <= 4 ? 7 : 3), 'Greina knakk og du falt.', { liv: -3 })),
    valg('Kast stein til den faller', 'Tryggere, men mindre sikkert.', o(5, 'Sekken falt ned. Mat!', { ting: 'mat', husk: 'tyv' }), o(4, 'Den ble hengende.'), o(1, 'Du traff et vepsebol.', { liv: -2, flytt: true }))),
  scene('villsvin', 'Villsvin', 'Et stort villsvin roter rett foran deg og har ikke sett deg ennå.', (c) => c.skog || c.aapen,
    valg('Jag det', 'Mat til flere dager, hvis det går bra.', o((c) => (c.vapen ? 8 : 2), 'Du felte det. To porsjoner mat.', { ting: 'mat', antall: 2 }), o(5, 'Det snudde og rente deg ned.', { liv: -3 })),
    valg('Klatre unna', 'Nesten trygt.', o(6, 'Det lusket videre.'), o(2, 'Fra treet så du hele arenaen.', { se: true }), o(2, 'Villsvinet stormet videre mot noen andre.', { jag: true }))),
  scene('tre', 'Det høye treet', 'Et enormt tre rager over alt annet her.', (c) => c.skog,
    valg('Klatre helt til topps', 'Du kan få se alt, eller falle.', o(7, 'Du ser hele arenaen under deg.', { se: true }), o((c) => (c.hp <= 4 ? 7 : 2), 'Du mistet grepet.', { liv: -3 })),
    valg('Sett en snare ved stammen', 'Kan fange den som følger etter.', o(8, 'Snaren er klar.', { felle: true }), o(2, 'Du skar deg på ståltråden.', { liv: -1 }))),

  // ---------- vann ----------
  scene('glitter', 'Noe glitrer', 'Noe blinker nede i en dyp kulp.', (c) => c.vann,
    valg('Dykk etter det', 'Kaldt og mørkt.', o(3, 'En kikkert, fortsatt hel.', { ting: 'kikkert', vann: true }), o(3, 'En kniv. Og du fikk drukket.', { ting: 'kniv', vann: true }), o(3, 'Du satte deg fast og slet deg løs.', { liv: -3 })),
    valg('Bare drikk og gå', 'Sikkert.', o(8, 'Kaldt, godt vann.', { vann: true }), o(2, 'Vannet smakte metall. Capitol har gjort noe med det.', { liv: -2 }))),
  scene('fisk', 'Fisk i grunna', 'Store fisker står stille mellom steinene.', (c) => c.vann,
    valg('Prøv å fange dem', 'Tar tid, du står åpent til.', o(5, 'Du fikk fisk til to måltider.', { ting: 'mat', antall: 2, vann: true }), o(3, 'De var for raske.', { vann: true }), o(2, 'Mens du bøyde deg tok noen sekken din.', { mist: true })),
    valg('Vask sårene', 'Rolig.', o(1, 'Det kjentes godt.', { liv: 2, vann: true }))),
  scene('flate', 'En flåte', 'En liten flåte ligger halvveis oppe på land.', (c) => c.vann,
    valg('Skyv den ut og bli med', 'Du aner ikke hvor strømmen går.', o(5, 'Strømmen bar deg et nytt sted.', { flytt: true }), o(3, 'Under noen planker lå utstyr.', { ting: 'sverd', flytt: true }), o(2, 'Flåten gikk i stykker i stryket.', { liv: -3, flytt: true })),
    valg('Riv den og ta tauet', 'Tauet kan bli en snare.', o(1, 'Du satte en snare ved bredden.', { felle: true, vann: true }))),

  // ---------- høyder ----------
  scene('ras', 'Løse steiner', 'Under deg ser du en sti. En diger stein ligger og vipper.', (c) => c.hoyde && !!c.nabo,
    valg('Dytt den utfor', '{nabo} er der nede et sted.', o(5, 'Raset traff {nabo}!', { nabodmg: 5, alle: 'Et steinras buldrer over arenaen.' }), o(3, 'Du bommet, og {nabo} så hvor det kom fra.', { lokk: true }), o(2, 'Kanten ga etter under deg.', { liv: -3 })),
    valg('Bare iaktta {nabo}', 'Du lærer noe om dem.', o(6, 'Du ser hvor alle beveger seg.', { se: true }), o(4, '{nabo} gikk videre uten å se deg.'))),
  scene('orn', 'Rovfuglreir', 'Et stort reir med egg ligger på en hylle rett under deg.', (c) => c.hoyde,
    valg('Hent eggene', 'Foreldrene kan komme.', o(5, 'Næringsrik mat.', { ting: 'mat', antall: 2 }), o(3, 'Fuglen gikk til angrep.', { liv: -2 }), o(2, 'I reiret lå det en kikkert noen har mistet.', { ting: 'kikkert' })),
    valg('Gå forsiktig tilbake', 'Sikkert.', o(1, 'Du lot dem være.'))),
  scene('signal', 'Signalbål', 'Herfra kan hele arenaen se en ild.', (c) => c.hoyde && c.runde >= 3,
    valg('Tenn det og gjem deg', 'Lokker folk hit.', o(5, 'Noen kommer for å sjekke.', { lokk: true, felle: true, alle: 'Det brenner et bål høyt oppe.' }), o(3, 'Sponsorene synes du er frekk.', { gave: 'bue', alle: 'Det brenner et bål høyt oppe.' }), o(2, 'Ilden tok tak i klærne dine.', { liv: -2 })),
    valg('La det være', 'Ingenting skjer.', o(1, 'Du holdt deg skjult.'))),

  // ---------- hule, gruve, ruin ----------
  scene('morke', 'Lyder i mørket', 'Noe puster lenger inne.', (c) => c.hvile,
    valg('Gå innover', 'Det kan være hva som helst.', o(3, 'En såret deltaker. Hen vil gjerne ha selskap.', { venn: true }), o(3, 'Et gammelt lager med våpen.', { ting: 'sverd' }), o(4, 'Mutter! Du kom deg ut med bittsår.', { liv: -3, flytt: true })),
    valg('Sperr gangen og sov', 'Trygt nok.', o(8, 'Du sov som en stein.', { liv: 3 }), o(2, 'Noe stjal mat om natten.', { mist: true }))),
  scene('luke', 'En luke i gulvet', 'Under mosen ligger en rusten jernluke merket med Capitols segl.', (c) => c.ruin || c.hvile,
    valg('Åpne den', 'Dette er ikke ment for deltakerne.', o(3, 'Et forsyningsrom! Du tar det du kan bære.', { ting: 'medisin', gave: 'sverd' }), o(4, 'En alarm. Capitol sender mutter etter deg.', { liv: -3, alle: 'En sirene uler et sted i arenaen.' }), o(3, 'Skjermene der nede viser hele arenaen.', { se: true, husk: 'capitol' })),
    valg('Dekk den til', 'La Capitol være i fred.', o(1, 'Du lot som ingenting.'))),
  scene('vergen', 'Capitol husker', 'En stemme hvisker fra en høyttaler: «Vi så deg i kjelleren.»', (c) => c.husket('capitol'),
    valg('Be om unnskyldning til kameraet', 'Ydmykt.', o(6, 'Stemmen tier.', { glem: 'capitol' }), o(4, 'De ler av deg, men publikum synes synd på deg.', { gave: 'medisin', glem: 'capitol' })),
    valg('Knus høyttaleren', 'Trass.', o(5, 'Folket i distriktene jubler.', { gave: 'bue', husk: 'populaer', glem: 'capitol' }), o(5, 'Bakken åpner seg og du må løpe.', { liv: -3, flytt: true, glem: 'capitol' }))),

  // ---------- allianse ----------
  scene('deling', '{venn} er sulten', '{venn} ser lenge på sekken din.', (c) => !!c.venn && c.har('mat'),
    valg('Del maten', 'Styrker båndet.', o(7, '{venn} husker det.', { husk: 'delte', mist: 'mat' }), o(3, '{venn} viser deg et gjemmested til takk.', { ting: 'kniv', husk: 'delte', mist: 'mat' })),
    valg('Si nei', 'Du beholder alt.', o(6, '{venn} sier ingenting.', { husk: 'gjerrig' }), o((c) => (c.husket('gjerrig') ? 6 : 2), '{venn} går sin vei.', { vennbort: true }), o(2, '{venn} tok maten mens du sov og stakk.', { mist: 'mat', vennbort: true }))),
  scene('plan', '{venn} har en plan', '«Vi lurer dem. Jeg lager støy, du venter.»', (c) => !!c.venn && !!c.nabo,
    valg('Gjør som {venn} sier', 'Risiko for {venn}.', o(4, '{nabo} kom rett i fellen.', { lokk: true, felle: true }), o(3, '{nabo} ble skadet i bakholdet.', { nabodmg: 3 }), o(3, 'Det gikk galt, og {venn} ble truffet.', { vennliv: 4 })),
    valg('For farlig', 'Dere ligger lavt.', o(7, '{venn} godtar det.'), o(3, '{venn} gikk alene og kom tilbake med sår.', { vennliv: 2 }))),
  scene('hvisking', 'Hvisking om natten', 'Du hører {venn} mumle ditt navn i søvne.', (c) => !!c.venn && c.runde >= 7,
    valg('Hold vakt hele natten', 'Du stoler ikke helt.', o(6, 'Ingenting skjedde. Du er utslitt.', { liv: -1 }), o(4, '{venn} grep etter kniven. Du var våken, og hen flyktet.', { vennbort: true })),
    valg('Stol på {venn} og sov', 'Tillit.', o(6, 'Dere våkner uthvilte.', { liv: 3 }), o(2, '{venn} voktet over deg og la igjen mat.', { ting: 'mat' }), o(2, 'Du våknet alene og lettere i sekken.', { vennbort: true, mist: true }))),
  scene('gjengjeld', '{venn} vil gjengjelde', '{venn} har ikke glemt at du delte.', (c) => !!c.venn && c.husket('delte'),
    valg('Be om hjelp til sårene', 'Hen kan urter.', o(1, '{venn} lapper deg sammen.', { liv: 5, glem: 'delte' })),
    valg('Be {venn} speide', 'Informasjon.', o(8, '{venn} kommer tilbake med full oversikt.', { se: true, glem: 'delte' }), o(2, '{venn} ble oppdaget på veien.', { vennliv: 3, lokk: true, glem: 'delte' }))),
  scene('medspiller', 'Hemmelig avtale', 'Du har et øyeblikk alene med kameraet. {annen} er der ute.', (c) => !!c.annen && c.runde >= 3,
    valg('Send {annen} en beskjed', 'En fugl kan bære den.', o(5, 'Fuglen fløy av sted.', { si: 'En spottefugl hvisker: «Ikke alle er fienden din.»', spor: true }), o(5, 'Fuglen røpet hvor du er.', { si: 'En spottefugl røper hvor noen er.', husk: 'avslort' })),
    valg('Spre et falskt rykte', 'Skremmer, kanskje.', o(6, 'Ryktet nådde frem.', { si: 'Du hører at noen har lagt feller rundt deg.' }), o(4, 'Publikum liker det ikke.', { liv: -1 }))),
  scene('avslort', 'Noen har funnet deg', 'Fuglen sang for høyt. Du hører skritt som sirkler.', (c) => c.husket('avslort'),
    valg('Løp', 'Bort herfra.', o(8, 'Du slapp unna.', { flytt: true, glem: 'avslort' }), o(2, 'Du snublet på flukten.', { flytt: true, liv: -2, glem: 'avslort' })),
    valg('Ligg i bakhold', 'Møt dem.', o(5, 'Du var klar da de kom.', { lokk: true, felle: true, glem: 'avslort' }), o(5, 'De var raskere.', { liv: -3, glem: 'avslort' }))),
  scene('alene', 'Ensomheten', 'Du har ingen å dele vakten med.', (c) => c.alene && c.runde >= 4,
    valg('Rop ut i mørket', 'Hvem svarer?', o(4, 'Noen svarte, og vil slå seg sammen.', { venn: true }), o(3, 'Ingen svar.'), o(3, 'Feil person svarte.', { lokk: true, liv: -1 })),
    valg('Snakk med kameraet', 'Publikum lytter.', o(6, 'Historien din rører dem.', { gave: 'mat', husk: 'populaer' }), o(4, 'Det hjalp litt å snakke.', { liv: 1 }))),

  // ---------- folk i nærheten ----------
  scene('leir', 'En leir', 'Du ser leiren til {nabo}. Det ser ut som hen sover.', (c) => !!c.nabo,
    valg('Stjel fra leiren', 'Gevinst eller bråk.', o(4, 'Du kom unna med mat.', { ting: 'mat', husk: 'tyv' }), o(2, 'Du fikk med deg et våpen.', { ting: 'bue', husk: 'tyv' }), o((c) => (c.naboType === 'jeger' ? 8 : 3), '{nabo} våknet og kom etter deg.', { liv: -2, lokk: true, husk: 'tyv' })),
    valg('Vekk {nabo} og snakk', 'Kan bli en alliert.', o((c) => (c.naboType === 'jeger' ? (c.drept ? 4 : 1) : c.drept >= 2 ? 2 : 6), '{nabo} blir med deg.', { venn: 'nabo' }), o(3, '{nabo} trakk seg unna.', { jag: true }), o(2, '{nabo} slo før du fikk sagt noe.', { liv: -3, lokk: true }))),
  scene('hevn', 'Eieren kommer', 'Noen leter etter det du tok, og roper at de vet det var deg.', (c) => c.husket('tyv') && c.runde >= 5,
    valg('Legg igjen mat som bot', 'Fred.', o((c) => (c.har('mat') ? 7 : 0), 'Det ble stille.', { mist: 'mat', glem: 'tyv' }), o((c) => (c.har('mat') ? 3 : 0), 'Hen tok maten og slo likevel.', { mist: 'mat', liv: -2, glem: 'tyv' }), o((c) => (c.har('mat') ? 0 : 1), 'Du hadde ingen mat å legge igjen, og de fant deg.', { liv: -3, glem: 'tyv' })),
    valg('Gjem deg og vent', 'Håp det går over.', o(5, 'De gikk forbi.', { glem: 'tyv' }), o(5, 'De fant deg.', { liv: -3, glem: 'tyv' }))),
  scene('takk', 'En gammel tjeneste', 'Noen du hjalp har ikke glemt det.', (c) => c.husket('snill') && c.runde >= 5,
    valg('Ta imot det hen har', 'Utstyr.', o(5, 'Et sverd, lagt frem i gresset.', { ting: 'sverd', glem: 'snill' }), o(5, 'Medisin og et nikk.', { ting: 'medisin', glem: 'snill' })),
    valg('Be hen bli med', 'En alliert.', o(7, 'Dere går sammen nå.', { venn: true, glem: 'snill' }), o(3, 'Hen tør ikke, men peker ut hvor folk er.', { se: true, glem: 'snill' }))),
  scene('yndling', 'Publikumsyndling', 'Capitol roper navnet ditt. Sponsorene står i kø.', (c) => c.husket('populaer'),
    valg('Be om våpen', 'Offensivt.', o(1, 'En fallskjerm er på vei.', { gave: 'sverd', glem: 'populaer' })),
    valg('Be om medisin', 'Overlevelse.', o(1, 'Salven virker med en gang.', { liv: 6, glem: 'populaer' }))),
  scene('natlas', 'Bærene i lomma', 'Du har fortsatt nattlåsbærene. {nabo} har slått leir i nærheten.', (c) => c.husket('natlas') && !!c.nabo,
    valg('Legg dem i maten til {nabo}', 'Stygt, men virker det?', o(5, '{nabo} spiste dem.', { nabodmg: 9, glem: 'natlas' }), o(5, '{nabo} merket det og kom rasende.', { lokk: true, glem: 'natlas' })),
    valg('Kast dem', 'Du vil ikke vinne sånn.', o(1, 'Publikum klapper.', { husk: 'populaer', glem: 'natlas' }))),

  // ---------- hvordan det står til med deg ----------
  scene('feber', 'Feber', 'Sårene har begynt å verke, og hodet koker.', (c) => c.hp <= 4,
    valg('Legg mose og blader på', 'Gammelt husråd.', o((c) => (c.skog || c.vann ? 8 : 4), 'Det hjalp mer enn ventet.', { liv: 3 }), o(3, 'Det ble bare verre.', { liv: -1 })),
    valg('Vis kameraet hvor ille det er', 'Håp på sponsorer.', o((c) => (c.husket('populaer') || c.husket('snill') ? 8 : 3), 'En fallskjerm er på vei.', { gave: 'medisin' }), o(4, 'Ingen sender noe.'))),
  scene('rus', 'Ryktet ditt', 'Du ser deg selv i et blankt skjold og kjenner deg knapt igjen.', (c) => c.drept >= 2,
    valg('Brøl ut over arenaen', 'La dem frykte deg.', o(6, 'De rundt deg trekker seg unna.', { jag: true, alle: 'Et rått brøl runger over arenaen.' }), o(4, 'Noen tok utfordringen.', { lokk: true, alle: 'Et rått brøl runger over arenaen.' })),
    valg('Vask deg og pust', 'Finn deg selv igjen.', o(1, 'Du føler deg roligere.', { liv: 2, husk: 'snill' }))),
  scene('nevene', 'Bare nevene', 'Du har ikke noe våpen, og det vet de.', (c) => !c.vapen && c.runde >= 3,
    valg('Spikk et spyd', 'Enkelt, men noe.', o(7, 'Spissen holder som en kniv.', { ting: 'kniv' }), o(3, 'Du skar deg og fikk det ikke til.', { liv: -1 })),
    valg('Let i vrakgodset', 'Større sjanse, større risiko.', o(3, 'Et ordentlig sverd!', { ting: 'sverd' }), o(4, 'Ingenting.'), o((c) => (c.nabo ? 4 : 1), 'Noen hørte deg rote.', { lokk: true }))),
  scene('tung', 'For tung sekk', 'Sekken gnager. Du har samlet mye.', (c) => c.antallTing >= 4,
    valg('Grav ned noe', 'Lettere til beins.', o(7, 'Du gjemte noe og gikk videre med lette skritt.', { mist: true, liv: 1 }), o(3, 'Der du gravde lå det noen andres lager.', { ting: 'medisin' })),
    valg('Behold alt', 'Det er ditt.', o(6, 'Det går bra.'), o(4, 'Remmen røk uten at du merket det.', { mist: true }))),
  scene('speilbilde', 'Det flimrer', 'Tørsten får lufta til å flimre. Er det vann der borte?', (c) => c.torst >= 2 && !c.vann,
    valg('Gå mot det', 'Kanskje.', o(5, 'Et ekte vannhull!', { vann: true }), o(5, 'Det var ingenting. Du gikk deg vill.', { flytt: true, liv: -1 })),
    valg('Grav etter vann her', 'Slitsomt.', o((c) => (c.skog || c.aapen ? 6 : 2), 'Brunt vann, men vann.', { vann: true }), o(4, 'Bare tørr jord.', { liv: -1 }))),

  // ---------- allianse og distrikt ----------
  scene('hjemme', 'Hjemmefra', '{partner} begynner å snakke om hjemme i distriktet.', (c) => !!c.partner,
    valg('Lov at en av dere skal hjem', 'Et løfte.', o(1, 'Dere tar hverandre i hånden. Hjemme ser de det.', { husk: 'lofte', gave: 'mat' })),
    valg('Ikke gjør det vanskeligere', 'Hold avstand.', o(7, '{partner} nikker.'), o(3, '{partner} går for å være alene, og kommer ikke igjen.', { partnerbort: true }))),
  scene('lofte', 'Løftet', '{partner} minner deg på det dere lovet hverandre.', (c) => !!c.partner && c.husket('lofte') && c.igjen <= 12,
    valg('Hold løftet', 'Sammen til slutten.', o(1, '{partner} gir deg det siste av forrådet.', { liv: 3, ting: 'medisin', glem: 'lofte' })),
    valg('Si at alt er annerledes nå', 'Ærlig.', o(6, '{partner} går uten et ord.', { partnerbort: true, glem: 'lofte' }), o(4, '{partner} tar det med ro, men noe er borte.', { glem: 'lofte' }))),
  scene('stor', 'For mange munner', 'Alliansen er blitt stor, og det mumles om hvem som sinker de andre.', (c) => c.stor && !!c.venn,
    valg('Be {venn} gå', 'Færre å mette.', o(7, '{venn} går uten bråk.', { vennbort: true }), o(3, '{venn} tok med seg noe på vei ut.', { vennbort: true, mist: true })),
    valg('Hold gruppa samlet', 'Alle eller ingen.', o(5, 'Dere deler og klarer dere.', { liv: 1 }), o(5, 'Det ble slåsskamp om maten.', { vennliv: 2, mist: 'mat' }))),
  scene('savn', 'Tom plass', 'Distriktspartneren din er borte. Du ser fortsatt etter hen.', (c) => c.mistetPartner,
    valg('Syng for den døde', 'Åpent og farlig.', o(5, 'Hele Panem gråter med deg.', { gave: 'sverd', husk: 'populaer' }), o(3, 'Noen hørte sangen.', { lokk: true }), o(2, 'Det gjorde godt.', { liv: 2 })),
    valg('Sverg hevn', 'Kaldt.', o(1, 'Du merker deg hvor alle er.', { se: true, husk: 'hevn' }))),
  scene('hevnen', 'Spor etter drapsmannen', 'Du tror du har funnet den som tok partneren din.', (c) => c.husket('hevn') && !!c.nabo,
    valg('Slå til nå', 'Alt på ett kort.', o((c) => (c.vapen ? 7 : 3), 'Du traff hardt.', { nabodmg: 5, glem: 'hevn' }), o(4, 'Hen var klar.', { liv: -3, lokk: true, glem: 'hevn' })),
    valg('La det gå', 'Hevn gir ingen vinner.', o(1, 'Skuldrene senker seg.', { liv: 2, glem: 'hevn' }))),

  // ---------- motspillerne ----------
  scene('annen_svak', '{annen} er såret', 'Sponsorskjermen viser at {annen} nesten ikke står på beina.', (c) => !!c.annen && c.annenHp <= 4,
    valg('Finn ut hvor {annen} er', 'Jakt.', o(8, 'Du har sporet.', { spor: true }), o(2, '{annen} fikk også vite at du leter.', { spor: true, si: 'Noen leter etter deg.' })),
    valg('Send hjelp i smug', 'Koster mat, kan gi noe igjen.', o((c) => (c.har('mat') ? 10 : 0), 'Du la igjen mat med et tegn fra distriktet ditt.', { mist: 'mat', si: 'Noen har lagt igjen mat til deg. Ikke alle vil deg vondt.', husk: 'snill' }), o((c) => (c.har('mat') ? 0 : 10), 'Du har ingenting å sende.'))),
  scene('annen_naer', 'En kjent stemme', 'Du kjenner igjen stemmen til {annen}, ikke langt unna.', (c) => !!c.annen && c.annenNaer,
    valg('Rop på {annen}', 'Si at du er her.', o(6, 'Ropet nådde frem.', { si: 'Noen i nærheten ropte navnet ditt.', spor: true }), o(4, 'Andre hørte det også.', { lokk: true, si: 'Noen i nærheten ropte navnet ditt.' })),
    valg('Rigg en felle her', 'Stille.', o(1, 'Fellen er klar.', { felle: true }))),
  scene('annen_farlig', '{annen} herjer', 'Kanonene smeller, og alle snakker om {annen}.', (c) => !!c.annen && (c.annenDrept >= 2 || c.annenVapen) && c.runde >= 4,
    valg('Forbered deg', 'Skaff noe å forsvare deg med.', o(5, 'Du fant et godt våpen i et skjul.', { ting: 'bue' }), o(5, 'Du øvde til armene verket.')),
    valg('Finn ut hvor faren er', 'Så du kan unngå den.', o(8, 'Nå vet du hva du skal unngå.', { spor: true }), o(2, 'I flukten snublet du.', { flytt: true, liv: -1 }))),

  // ---------- de rundt deg ----------
  scene('jeger', 'Jegeren snuser', '{nabo} går i ring like ved og leter etter noen.', (c) => !!c.nabo && c.naboType === 'jeger',
    valg('Kast stein langt unna', 'Avled.', o(7, '{nabo} fulgte lyden.', { jag: true }), o(3, '{nabo} gjennomskuet deg.', { lokk: true })),
    valg('Utfordre {nabo}', 'Møt det.', o((c) => (c.vapen ? 8 : 3), 'Du traff først.', { nabodmg: 4, lokk: true }), o((c) => (c.naboSterk ? 7 : 3), '{nabo} traff først.', { liv: -3, lokk: true }))),
  scene('skremt', 'En skremt en', '{nabo} sitter og gråter bak en stein.', (c) => !!c.nabo && c.naboType === 'redd',
    valg('Trøst {nabo}', 'Kan få følge.', o((c) => (c.drept >= 2 ? 2 : 8), '{nabo} klamrer seg til deg.', { venn: 'nabo', husk: 'snill' }), o(3, '{nabo} flyktet i panikk.', { jag: true })),
    valg('Skrem {nabo} videre', 'Rydd området.', o(1, '{nabo} løp sin vei.', { jag: true, husk: 'kald' }))),

  // ---------- sluttspillet ----------
  scene('finale', 'Få igjen', 'Det er nesten stille nå. Capitol vil ha en avslutning.', (c) => c.igjen <= 8,
    valg('Gi dem et show', 'Premie til den modige.', o((c) => (c.husket('kald') ? 3 : 7), 'En gave faller til deg.', { gave: 'medisin' }), o(3, 'De sender noe annet: mutter.', { liv: -3 })),
    valg('Ligg lavt til det er over', 'Tålmodighet.', o(7, 'Du sparer kreftene.', { liv: 2 }), o(3, 'Spillmesteren liker ikke gjemsel.', { flytt: true }))),
  scene('karriere', 'Karrierene krangler', 'Du overhører de sterke fra distrikt 1 og 2 skrike til hverandre.', (c) => c.karrierer && !!c.nabo && c.naboType === 'jeger',
    valg('Hisse dem opp', 'Rop et rykte inn i leiren.', o(6, 'De gikk løs på hverandre.', { nabodmg: 4, alle: 'Det bråker i karriereleiren.' }), o(4, 'De ble enige om å ta deg i stedet.', { lokk: true, liv: -1 })),
    valg('Stjel mens de krangler', 'Raskt inn og ut.', o(5, 'Du fikk med deg utstyr.', { ting: 'sverd', husk: 'tyv' }), o(5, 'Du ble sett.', { liv: -2, husk: 'tyv' }))),
];


const folge = (id, etter, tekst, v, nar = alltid, vekt = 1) => ({ id, etter, tekst, v, nar, vekt });

export const FOLGER = [
  // etter at du har gått
  folge('snuble', 'ga', 'Du snublet i en rot på veien.', { liv: -1 }),
  folge('funn_vei', 'ga', 'Midt på stien lå det mat noen hadde mistet.', { ting: 'mat' }),
  folge('folge_vei', 'ga', 'Noen har fulgt etter deg og ber om å få bli med.', { venn: true }),
  folge('skygge', 'ga', 'Du så {nabo} før hen så deg, og fikk skremt hen unna.', { jag: true }, (c) => !!c.nabo),
  folge('forfulgt', 'ga', '{nabo} har fått øye på deg og følger etter.', { lokk: true }, (c) => !!c.nabo),
  folge('bekk', 'ga', 'Du krysset en liten bekk og drakk deg utørst.', { vann: true }, (c) => !c.vann),
  folge('vindfall', 'ga', 'Du gikk deg vill og endte et annet sted.', { flytt: true }, (c) => c.skog),
  // etter at du har lett
  folge('dobbel', 'let', 'Du fant enda noe under det første.', { ting: 'mat' }),
  folge('slange', 'let', 'En slange bet deg i hånden.', { liv: -2 }, (c) => c.skog || c.vann),
  folge('kart', 'let', 'Du fant en tegning over arenaen risset i stein.', { se: true }, (c) => c.ruin || c.hvile || c.hoyde),
  folge('bråk', 'let', 'Du veltet noe metall. Det hørtes langt.', { lokk: true }, (c) => !!c.nabo),
  folge('hjelper', 'let', '{venn} fant noe du overså.', { ting: 'medisin' }, (c) => !!c.venn),
  // etter hvile og gjemming
  folge('drom', 'hvil', 'Du drømte om hjemme og våknet med nytt mot.', { liv: 2 }),
  folge('tyveri', 'hvil', 'Noe manglet i sekken da du våknet.', { mist: true }),
  folge('insekter', 'hvil', 'Maur i klærne. Du fikk knapt hvilt.', { liv: -1 }),
  folge('stell', 'hvil', '{venn} stelte sårene dine mens du sov.', { liv: 3 }, (c) => !!c.venn),
  folge('krangel', 'hvil', '{venn} og du kranglet om vakten, og hen gikk.', { vennbort: true }, (c) => !!c.venn && c.husket('gjerrig'), 3),
  folge('lytte', 'gjem', 'Fra skjulet hørte du hvor {annen} er på vei.', { spor: true }, (c) => !!c.annen),
  folge('skjulested', 'gjem', 'I skjulestedet lå det noe fra et tidligere år.', { ting: 'kniv' }),
  folge('krampe', 'gjem', 'Du lå så trangt at beina sovnet.', { liv: -1 }),
  folge('forbi', 'gjem', 'Noen gikk forbi og mistet maten sin.', { ting: 'mat' }, (c) => !!c.nabo),
  // etter kamp
  folge('adrenalin', 'slaa', 'Blodet bruser. Du kjenner ikke smerten.', { liv: 2 }),
  folge('bytte', 'slaa', 'Etter kampen lå det utstyr igjen.', { ting: 'mat' }),
  folge('stoy', 'slaa', 'Kampen hørtes. {nabo} er på vei for å se.', { lokk: true }, (c) => !!c.nabo),
  folge('applaus', 'slaa', 'Publikum likte kampen.', { gave: 'medisin' }, (c) => !c.husket('populaer')),
  folge('svime', 'ga', 'Svimmel av tørst gikk du i en ring.', { flytt: true }, (c) => c.torst >= 3, 3),
  folge('saar', 'ga', 'Såret ditt åpnet seg igjen på veien.', { liv: -1 }, (c) => c.hp <= 4, 2),
  folge('rekyl', 'slaa', 'Du forstrakk skulderen i hugget.', { liv: -1 }, (c) => c.hp <= 5, 2),
  folge('frykt', 'slaa', 'Blikket ditt får de rundt til å rygge.', { jag: true }, (c) => c.drept >= 2, 3),
  folge('vakt', 'hvil', '{partner} holdt vakt hele natten og fant mat.', { ting: 'mat', liv: 1 }, (c) => !!c.partner, 2),
  folge('mareritt', 'hvil', 'Ansiktene til de døde holdt deg våken.', { liv: -1 }, (c) => c.drept >= 2 || c.mistetPartner, 2),
  folge('beundrer', 'hvil', 'En sponsor har sett deg sove og synes synd på deg.', { gave: 'mat' }, (c) => c.husket('populaer') || c.husket('snill'), 2),
  folge('uvenner', 'let', '{venn} ville ha det du fant, og tok noe annet i stedet.', { mist: true }, (c) => !!c.venn && c.husket('gjerrig'), 3),
  folge('rykte', 'slaa', 'Ryktet om deg sprer seg. De rundt deg trekker unna.', { jag: true, si: 'Kamplyder: noen er ute etter blod.' }),
];

// ---------- flere scener ----------
SCENER.push(
  // skog
  scene('sopp', 'Soppring', 'En ring av bleke sopper vokser rundt en stubbe.', (c) => c.skog,
    valg('Spis dem', 'Du kan ikke sopp.', o(4, 'De var gode og mettende.', { liv: 3 }), o(4, 'Rommet spinner. Du vandret av gårde.', { flytt: true, liv: -1 }), o(2, 'I rusen så du hele arenaen klart for deg.', { se: true })),
    valg('Smør dem på våpenet', 'Gift.', o((c) => (c.vapen ? 6 : 0), 'Neste som rører fellen din angrer.', { felle: true }), o((c) => (c.vapen ? 2 : 8), 'Du fikk det på fingrene.', { liv: -2 }))),
  scene('hulttre', 'Det hule treet', 'Stammen er stor nok til å krype inn i.', (c) => c.skog,
    valg('Kryp inn og sov', 'Skjult, men trangt.', o(6, 'Du sov trygt.', { liv: 3 }), o(2, 'Der inne lå en glemt sekk.', { ting: 'mat', antall: 2 }), o(2, 'Treet var fullt av veps.', { liv: -3 })),
    valg('Bruk det som utkikk', 'Vent og se.', o(1, 'Du så hvem som passerte.', { spor: true, se: true }))),
  scene('ulveulv', 'Ul i det fjerne', 'Noe uler, og det kommer nærmere.', (c) => c.skog && c.runde >= 5,
    valg('Klatre', 'Opp i høyden.', o(7, 'Flokken løp forbi.', { jag: true }), o(3, 'Greina var råtten.', { liv: -3 })),
    valg('Løp', 'Bort herfra.', o((c) => (c.har('sko') ? 9 : 5), 'Du løp fra dem.', { flytt: true }), o((c) => (c.har('sko') ? 1 : 5), 'De tok igjen deg.', { flytt: true, liv: -3 }))),
  scene('honning', 'Villhonning', 'Det drypper honning fra en sprekk høyt oppe.', (c) => c.skog,
    valg('Røyk ut biene', 'Krever tålmodighet.', o(6, 'Søtt og styrkende.', { liv: 4 }), o(2, 'Røyken avslørte deg.', { lokk: true }), o(2, 'Biene var raskere.', { liv: -2 })),
    valg('Ta det som har dryppet ned', 'Litt er bedre enn ingenting.', o(1, 'En liten munnfull.', { liv: 1 }))),
  scene('snarefangst', 'Noe i en snare', 'En hare spreller i en snare noen andre har satt.', (c) => c.skog || c.aapen,
    valg('Ta haren', 'Eieren kommer nok tilbake.', o(7, 'Middag.', { ting: 'mat', husk: 'tyv' }), o((c) => (c.nabo ? 5 : 1), 'Eieren sto og ventet.', { lokk: true, liv: -2 })),
    valg('Slipp den løs', 'Barmhjertig.', o(1, 'Publikum smelter.', { husk: 'snill' }), o(1, 'Den løp, og du satte din egen snare.', { felle: true }))),

  // vann
  scene('igler', 'Igler', 'Du merker noe på leggene etter å ha vasset.', (c) => c.vann,
    valg('Riv dem av', 'Fort.', o(6, 'Det blør litt.', { liv: -1 }), o(4, 'Det gikk fint.')),
    valg('Svi dem av med glør', 'Riktig måte, men synlig.', o(7, 'Borte uten et merke.', { liv: 1 }), o(3, 'Røyken lokket noen.', { lokk: true }))),
  scene('flom_gods', 'Drivgods', 'Strømmen bærer med seg en kasse fra hornet.', (c) => c.vann,
    valg('Vass ut etter den', 'Sterk strøm.', o(3, 'Et sverd i oljet papir.', { ting: 'sverd', vann: true }), o(3, 'Medisin.', { ting: 'medisin', vann: true }), o((c) => (c.hp <= 4 ? 7 : 3), 'Strømmen tok deg.', { flytt: true, liv: -2, vann: true })),
    valg('La den flyte', 'Noen andre får den.', o(1, 'Du så den forsvinne.', { vann: true }))),
  scene('speil', 'Speilblankt vann', 'Du ser ansiktet ditt for første gang på lenge.', (c) => c.vann,
    valg('Mal deg med gjørme', 'Kamuflasje.', o(7, 'Du går i ett med omgivelsene.', { jag: true }), o(3, 'Gjørmen sved i sårene.', { liv: -1 })),
    valg('Vask deg ren for kameraene', 'Se bra ut.', o(6, 'Sponsorene legger merke til deg.', { husk: 'populaer', vann: true }), o(4, 'Ingen brydde seg.', { vann: true }))),
  scene('drikkende', 'Noen drikker', '{nabo} bøyer seg ned ved vannet litt bortenfor.', (c) => c.vann && !!c.nabo,
    valg('Snik deg innpå', 'Overraskelse.', o((c) => (c.vapen ? 8 : 3), 'Du traff {nabo} før hen rakk å snu seg.', { nabodmg: 4, lokk: true }), o((c) => (c.naboType === 'jeger' ? 6 : 2), '{nabo} hadde ventet på deg.', { liv: -3, lokk: true })),
    valg('Vent til {nabo} går', 'Tålmodighet.', o(7, '{nabo} gikk sin vei.', { vann: true, jag: true }), o(3, '{nabo} glemte noe.', { ting: 'mat', vann: true }))),

  // høyder
  scene('vindkast', 'Storm på toppen', 'Vinden river så du må holde deg fast.', (c) => c.hoyde,
    valg('Hold deg fast og vent', 'Se hva stormen avslører.', o(6, 'Da det lettet så du alt.', { se: true }), o(4, 'Du ble stiv av kulde.', { liv: -2 })),
    valg('Kom deg ned', 'Ned før det blir verre.', o(7, 'Du kom deg i le.', { flytt: true }), o(3, 'Du skled.', { flytt: true, liv: -2 }))),
  scene('varde', 'En gammel varde', 'Noen har stablet stein her, med noe under.', (c) => c.hoyde,
    valg('Riv varden', 'Se hva som ligger der.', o(3, 'En bue og noen piler.', { ting: 'bue' }), o(3, 'En kikkert.', { ting: 'kikkert' }), o(2, 'Steinene raste over foten din.', { liv: -2 }), o(2, 'Bare en lapp: «Ikke stol på noen».', { husk: 'advart' })),
    valg('Legg en stein oppå', 'Respekt.', o(1, 'Det kjentes riktig.', { liv: 1 }))),
  scene('advarsel', 'Lappen hadde rett', '{venn} har vært borte litt for lenge.', (c) => c.husket('advart') && !!c.venn,
    valg('Følg etter', 'Se hva hen gjør.', o(5, '{venn} hentet bare ved.', { glem: 'advart' }), o(5, '{venn} møtte noen andre. Dere skilles.', { vennbort: true, glem: 'advart' })),
    valg('Ignorer det', 'Paranoia hjelper ingen.', o(7, 'Alt var i orden.', { liv: 1, glem: 'advart' }), o(3, '{venn} tok sekken og forsvant.', { vennbort: true, mist: true, glem: 'advart' }))),
  scene('ekko', 'Ekko', 'Stemmen din vil bære langt herfra.', (c) => c.hoyde && !!c.annen,
    valg('Rop navnet til {annen}', 'Uro dem.', o(6, 'Navnet runget over hele arenaen.', { si: 'Noen roper navnet ditt fra høydene.', alle: 'Et navn runger fra høydene.' }), o(4, 'Noen klatrer opp til deg.', { lokk: true, si: 'Noen roper navnet ditt fra høydene.' })),
    valg('Lytt etter svar', 'Stille.', o(1, 'Du fanger opp hvor folk er.', { spor: true }))),

  // hule, gruve
  scene('vegg', 'Skrift på veggen', 'En tidligere deltaker har risset inn noe.', (c) => c.hvile,
    valg('Les det nøye', 'Kanskje et hint.', o(5, 'Et kart over gjemte forråd.', { gave: 'medisin' }), o(3, 'Advarsler om mutter. Du holder vakt.', { husk: 'advart' }), o(2, 'Bare navn på døde. Tungt.', { liv: -1 })),
    valg('Risse inn ditt eget navn', 'For ettertiden.', o(1, 'Publikum blir stille.', { husk: 'populaer' }))),
  scene('vogn', 'En gruvevogn', 'En rusten vogn står på skinner som forsvinner inn i mørket.', (c) => c.hvile,
    valg('Sett deg i og slipp bremsen', 'Hvor ender den?', o(6, 'Du kom ut et helt annet sted.', { flytt: true }), o(2, 'Underveis fant du forsyninger.', { ting: 'medisin', flytt: true }), o(2, 'Den veltet.', { liv: -3 })),
    valg('Dytt den innover som lokkemat', 'Bråk et annet sted.', o(1, 'Bråket trakk folk bort fra deg.', { jag: true }))),
  scene('dryp', 'Drypp, drypp', 'Du hører vann innenfor berget.', (c) => c.hvile && c.torst >= 1,
    valg('Hogg deg inn', 'Slitsomt.', o((c) => (c.vapen ? 8 : 3), 'En liten kilde.', { vann: true }), o(3, 'Taket raste litt.', { liv: -2 })),
    valg('Samle dråpene', 'Tar hele natten.', o(1, 'Nok til å klare seg.', { vann: true }))),

  // ruin og åpne steder
  scene('klokke', 'En klokke i ruinen', 'En stor bronseklokke henger fortsatt i en bjelke.', (c) => c.ruin,
    valg('Ring med den', 'Alle vil høre det.', o(4, 'Capitol belønner dramatikken.', { gave: 'sverd', alle: 'En klokke slår over arenaen.' }), o(6, 'Folk kommer for å se.', { lokk: true, felle: true, alle: 'En klokke slår over arenaen.' })),
    valg('Kutt tauet til senere', 'Nyttig til en felle.', o(1, 'Tauet ble til en snare.', { felle: true }))),
  scene('kiste', 'En låst kiste', 'Jernbeslått og tung.', (c) => c.ruin || c.midt,
    valg('Slå opp låsen', 'Bråkete.', o((c) => (c.vapen ? 6 : 2), 'Full av forsyninger.', { ting: 'medisin' }), o(3, 'Tom.'), o((c) => (c.nabo ? 5 : 2), 'Bråket ble hørt.', { lokk: true })),
    valg('La den stå', 'Kan være en felle.', o(1, 'Du gikk videre.'))),
  scene('aksene', 'Det rasler i gresset', 'Noe beveger seg i en bue rundt deg.', (c) => c.aapen,
    valg('Stå helt stille', 'Kanskje den går.', o(7, 'Raslingen forsvant.'), o(3, 'En mutt bet deg før den stakk.', { liv: -2 })),
    valg('Sett fyr på gresset', 'Brenn den ut.', o(5, 'Alt rundt deg flyktet.', { jag: true, alle: 'Det stiger røyk fra en slette.' }), o(5, 'Ilden snudde.', { liv: -2, flytt: true, alle: 'Det stiger røyk fra en slette.' }))),
  scene('hornet', 'Ved selve hornet', 'Midten er forlatt akkurat nå. Det ligger fortsatt ting igjen.', (c) => c.midt,
    valg('Gå helt inn', 'Alle kan se deg.', o(4, 'Et sverd som ingen hadde sett.', { ting: 'sverd' }), o(3, 'Medisin nederst i en kasse.', { ting: 'medisin' }), o((c) => (c.nabo ? 6 : 2), 'Du ble sett.', { lokk: true })),
    valg('Grav ned en felle', 'La andre komme.', o(1, 'Fellen ligger klar.', { felle: true }))),

  // kroppen og utstyret
  scene('gnagsaar', 'Gnagsår', 'Føttene er i elendig forfatning.', (c) => c.runde >= 6,
    valg('Vask og forbind', 'Tar tid.', o(1, 'Mye bedre.', { liv: 2 })),
    valg('Bit tennene sammen', 'Ingen tid å miste.', o((c) => (c.har('sko') ? 9 : 4), 'Det går.'), o((c) => (c.har('sko') ? 1 : 6), 'Det ble betent.', { liv: -2 }))),
  scene('sulten', 'Skrikende sult', 'Du har ingenting å spise.', (c) => !c.har('mat') && c.runde >= 5,
    valg('Jakt', 'Bruk det du har.', o((c) => (c.vapen ? 7 : 3), 'Du fikk fatt i noe.', { ting: 'mat', antall: 2 }), o(4, 'Ingenting i dag.', { liv: -1 })),
    valg('Spis røtter og bark', 'Magert.', o(7, 'Det holder deg i gang.', { liv: 1 }), o(3, 'Feil rot.', { liv: -2 }))),
  scene('bryne', 'En flat stein', 'Perfekt til å slipe noe på.', (c) => c.vapen && !c.har('sverd'),
    valg('Slip og herd våpenet', 'Gjør deg farligere.', o(3, 'Det ble nesten som et sverd.', { ting: 'sverd' }), o(5, 'Det ble skarpere, men ikke bedre.'), o(2, 'Du skar deg.', { liv: -1 })),
    valg('La det være', 'Det duger.', o(1, 'Du hvilte i stedet.', { liv: 1 }))),
  scene('tomflaske', 'En lekkasje', 'Flasken din har fått en sprekk.', (c) => c.har('flaske'),
    valg('Tett den med kvae', 'Prøv.', o(7, 'Tett igjen.'), o(3, 'Den sprakk helt.', { mist: 'flaske' })),
    valg('Drikk opp resten nå', 'Ikke sløs.', o(1, 'Du er utørst, men flasken er ferdig.', { vann: true, mist: 'flaske' }))),
  scene('kikk', 'Gjennom kikkerten', 'Noe beveger seg langt der borte.', (c) => c.har('kikkert'),
    valg('Følg bevegelsen', 'Tar tid.', o(7, 'Du kartlegger alle.', { se: true }), o(3, 'Solen blinket i glasset og røpet deg.', { se: true, husk: 'avslort' })),
    valg('Signaliser med glasset', 'Til en spiller?', o((c) => (c.annen ? 7 : 0), 'Blinket ble sett.', { si: 'Du ser et lysblink: noen vil si at de er her.', spor: true }), o((c) => (c.annen ? 1 : 8), 'Ingen svarte.'))),
  scene('medisinbytte', 'En byttehandel', '{nabo} viser seg med hendene i været og ser på sekken din.', (c) => !!c.nabo && c.har('medisin'),
    valg('Bytt medisin mot våpen', 'Hvis hen holder ord.', o(6, 'Handelen gikk i orden.', { mist: 'medisin', ting: 'sverd' }), o(4, 'Hen tok medisinen og stakk.', { mist: 'medisin', jag: true })),
    valg('Jag {nabo} bort', 'Ingen handel.', o(7, '{nabo} trakk seg.', { jag: true }), o(3, '{nabo} gikk til angrep.', { lokk: true, liv: -2 }))),

  // allianse
  scene('vitser', 'Latter', '{venn} forteller en dårlig vits, og du klarer ikke la være å le.', (c) => !!c.venn,
    valg('Le høyt', 'Det er lenge siden sist.', o(6, 'Dere føler dere mennesker igjen.', { liv: 2, husk: 'delte' }), o((c) => (c.nabo ? 5 : 2), 'Noen hørte dere.', { lokk: true })),
    valg('Hysj', 'Ikke her.', o(1, '{venn} blir taus.'))),
  scene('saaret_venn', '{venn} blør', 'Såret ser stygt ut.', (c) => !!c.venn && c.har('medisin'),
    valg('Bruk medisinen på {venn}', 'Dyrt, men lojalt.', o(1, '{venn} glemmer ikke dette.', { mist: 'medisin', husk: 'delte' })),
    valg('Si at hen må klare seg', 'Hardt.', o(5, '{venn} biter tennene sammen.', { husk: 'gjerrig' }), o(3, 'Såret tok knekken på kreftene til {venn}.', { vennliv: 3 }), o(2, '{venn} forlot deg i natten.', { vennbort: true }))),
  scene('leder', 'Hvem bestemmer?', '{venn} mener dere går feil vei.', (c) => !!c.venn && c.runde >= 4,
    valg('La {venn} lede', 'Prøv hens vei.', o(5, 'Hen fant en snarvei til forsyninger.', { ting: 'mat', flytt: true }), o(3, 'Rett i et bakhold.', { flytt: true, liv: -2 }), o(2, 'Utsikten var verdt det.', { se: true, flytt: true })),
    valg('Hold på ditt', 'Du bestemmer.', o(7, '{venn} gir seg.'), o(3, '{venn} gikk sin egen vei.', { vennbort: true }))),
  scene('vaktskift', 'Vaktskifte', '{venn} tilbyr seg å ta første vakt.', (c) => !!c.venn,
    valg('Sov dypt', 'Du trenger det.', o((c) => (c.husket('delte') ? 10 : 6), 'Du våkner uthvilt.', { liv: 3 }), o((c) => (c.husket('gjerrig') ? 6 : 2), 'Du våknet til tom sekk.', { mist: true, vennbort: true })),
    valg('Ta vakten selv', 'Sikre deg.', o(7, 'Du så noen passere.', { spor: true, se: true }), o(3, 'Du sovnet på post.', { lokk: true }))),

  // motspillere
  scene('plakat', 'Sponsorskjermen', 'Himmelen viser et kort glimt av {annen}.', (c) => !!c.annen && c.runde >= 3,
    valg('Studer bildet', 'Kanskje du kjenner igjen stedet.', o(7, 'Du kjente igjen landskapet.', { spor: true }), o(3, 'Det gikk for fort.')),
    valg('Gjør et tegn tilbake', '{annen} kan se det.', o(1, 'Meldingen gikk ut.', { si: 'På himmelen ser du et tegn fra et annet distrikt.' }))),
  scene('sabotasje', 'Spillmesterens tilbud', 'En stemme spør: «Vil du gjøre det vanskelig for {annen}?»', (c) => !!c.annen && c.husket('populaer'),
    valg('Ja', 'Capitol hjelper de underholdende.', o(6, 'Noe er sluppet løs nær {annen}.', { si: 'Mutter uler rett bak deg.', spor: true, glem: 'populaer' }), o(4, 'Stemmen lo og sendte dem til deg.', { liv: -2, glem: 'populaer' })),
    valg('Nei', 'Du vinner ærlig.', o(1, 'Hjemme i distriktet er de stolte.', { husk: 'snill', gave: 'mat' }))),
  scene('rival', '{annen} har et sverd', 'Ryktet sier at {annen} er bedre bevæpnet enn før.', (c) => !!c.annen && c.annenVapen && !c.vapen,
    valg('Skaff deg noe tilsvarende', 'Let.', o(4, 'Du fant en kniv.', { ting: 'kniv' }), o(3, 'Du fant en bue.', { ting: 'bue' }), o(3, 'Ingenting.')),
    valg('Legg en felle i stedet', 'List slår stål.', o(1, 'Fellen er klar.', { felle: true }))),
  scene('likemann', 'Samme side?', 'Du og {annen} ser det samme faresignalet på himmelen.', (c) => !!c.annen && c.annenNaer && c.igjen <= 14,
    valg('Varsle {annen}', 'Kan redde en fremtidig venn.', o(1, 'Varselet ble sendt.', { si: 'Noen varsler deg: se deg for.', husk: 'snill' })),
    valg('La {annen} gå i fella', 'Konkurranse.', o(5, 'Du vet hvor {annen} er på vei.', { spor: true, husk: 'kald' }), o(5, 'Faren traff deg i stedet.', { liv: -2 }))),

  // de andre deltakerne
  scene('sistes_ord', 'En døende', '{nabo} ligger skadet og strekker hånden mot deg.', (c) => !!c.nabo && c.naboHp <= 3,
    valg('Sitt hos {nabo}', 'Ingen bør dø alene.', o(5, '{nabo} ga deg det hen hadde.', { ting: 'medisin', nabodmg: 9, husk: 'snill' }), o(5, 'Capitol viser det på alle skjermer.', { husk: 'populaer', nabodmg: 9 })),
    valg('Ta tingene og gå', 'Kaldt.', o(7, 'Du fikk med deg mat.', { ting: 'mat', husk: 'kald' }), o(3, '{nabo} hadde krefter igjen.', { liv: -2, husk: 'kald' }))),
  scene('forfolger', 'Du blir fulgt', '{nabo} har gått i sporene dine lenge.', (c) => !!c.nabo && c.runde >= 3,
    valg('Snu og møt {nabo}', 'Avklar det.', o((c) => (c.naboType === 'jeger' ? 1 : 6), '{nabo} ville bare ha følge.', { venn: 'nabo' }), o((c) => (c.naboType === 'jeger' ? 7 : 2), '{nabo} gikk rett til angrep.', { lokk: true, liv: -2 }), o(2, '{nabo} flyktet.', { jag: true })),
    valg('Rist {nabo} av deg', 'Omvei.', o(8, 'Du ble kvitt hen.', { flytt: true }), o(2, 'Du gikk deg inn i noe verre.', { flytt: true, liv: -2 }))),

  // sent i spillet
  scene('jubileum', 'Festmåltidet', 'Capitol lover mat til den som svarer riktig.', (c) => c.runde >= 8,
    valg('Svar på gåten', 'Du må rope svaret.', o(6, 'Riktig! Maten kommer.', { gave: 'medisin' }), o(4, 'Feil. De straffer deg.', { liv: -2, alle: 'Capitol ler høyt over arenaen.' })),
    valg('Nekt å leke', 'Trass.', o((c) => (c.husket('populaer') ? 7 : 4), 'Publikum heier på deg.', { gave: 'sverd', glem: 'populaer' }), o(4, 'Stillhet.'))),
  scene('minner', 'Hjemme', 'Du ser distriktet ditt for deg, tydeligere enn noen gang.', (c) => c.runde >= 10,
    valg('Hent styrke i det', 'Kjemp videre.', o(1, 'Beina bærer igjen.', { liv: 3 })),
    valg('Skyv det bort', 'Ingen distraksjoner.', o(1, 'Blikket blir skarpt.', { se: true, husk: 'kald' }))),
  scene('skjelv', 'Bakken rister', 'Spillmesteren omformer arenaen.', (c) => c.runde >= 7,
    valg('Hold deg fast der du er', 'Ri det ut.', o(7, 'Det roet seg.'), o(3, 'Noe falt over deg.', { liv: -3 })),
    valg('Løp mot midten', 'Der det er tryggest.', o(6, 'Du kom deg unna.', { flytt: true }), o(4, 'Sprekken åpnet seg foran deg.', { liv: -2, flytt: true }))),
);

// ---------- flere følger ----------
FOLGER.push(
  folge('regn', 'ga', 'Et regnskyll fylte hendene dine med vann.', { vann: true }, (c) => c.torst >= 2),
  folge('sko_funn', 'ga', 'Ved stien sto et par forlatte løpesko.', { ting: 'sko' }, (c) => !c.har('sko')),
  folge('bakke', 'ga', 'Du rutsjet ned en skråning og slo deg.', { liv: -2 }, (c) => c.hoyde),
  folge('myrsug', 'ga', 'Myra slukte nesten sekken din.', { mist: true }, (c) => c.vann && c.antallTing >= 2),
  folge('utsikt', 'ga', 'Underveis fikk du et glimt over hele arenaen.', { se: true }, (c) => c.hoyde),
  folge('torner', 'ga', 'Tornekrattet rev deg opp.', { liv: -1 }, (c) => c.skog),
  folge('egg', 'ga', 'Du nesten tråkket på et reir med egg.', { ting: 'mat' }, (c) => c.skog || c.aapen),
  folge('varsel', 'ga', 'Fuglene tier plutselig. Du kjenner hvor {annen} er.', { spor: true }, (c) => !!c.annen),
  folge('venn_faller', 'ga', '{venn} vrikket ankelen på veien.', { vennliv: 2 }, (c) => !!c.venn),
  folge('venn_finner', 'ga', '{venn} fikk øye på noe nyttig.', { ting: 'flaske' }, (c) => !!c.venn && !c.har('flaske')),
  folge('kjede', 'let', 'Du fant et smykke fra en tidligere deltaker.', { husk: 'populaer' }, (c) => !c.husket('populaer')),
  folge('felle_funn', 'let', 'Du fant en rusten saks og satte den opp.', { felle: true }, (c) => c.ruin || c.skog || c.aapen),
  folge('stikk', 'let', 'Noe stakk deg mens du rotet.', { liv: -1 }),
  folge('vaapen_extra', 'let', 'Nederst lå en kniv.', { ting: 'kniv' }, (c) => !c.vapen),
  folge('speidet', 'let', 'Mens du lette så du bevegelse i det fjerne.', { se: true }, (c) => c.har('kikkert')),
  folge('ras_let', 'let', 'Du løsnet en stein, og den rullet mot {nabo}.', { nabodmg: 2 }, (c) => c.hoyde && !!c.nabo),
  folge('muggent', 'let', 'Du smakte på noe gammelt.', { liv: -2 }, (c) => c.hvile || c.ruin),
  folge('sol', 'hvil', 'Sola varmet, og sårene lukker seg.', { liv: 1 }, (c) => c.aapen || c.hoyde),
  folge('lekkasje', 'hvil', 'Du våknet i en vanndam.', { vann: true }, (c) => c.hvile || c.skog),
  folge('besok', 'hvil', '{nabo} snublet over leiren din.', { lokk: true }, (c) => !!c.nabo),
  folge('drom_annen', 'hvil', 'Du drømte hvor {annen} var, og det stemte kanskje.', { spor: true }, (c) => !!c.annen),
  folge('kramper', 'hvil', 'Kramper av tørst vekket deg.', { liv: -1 }, (c) => c.torst >= 3, 3),
  folge('gjenglemt', 'hvil', 'Under hodet ditt lå det noe hardt.', { ting: 'medisin' }),
  folge('prat', 'hvil', '{venn} og du snakket til langt på natt.', { husk: 'delte', liv: 1 }, (c) => !!c.venn),
  folge('jeger_snuser', 'gjem', '{nabo} sto rett ved deg og snuste, men gikk.', { jag: true }, (c) => c.naboType === 'jeger', 3),
  folge('lytt_alle', 'gjem', 'Fra skjulet kartla du alle bevegelser.', { se: true }),
  folge('gjemt_kilde', 'gjem', 'Skjulestedet hadde en liten kilde.', { vann: true }, (c) => c.torst >= 1),
  folge('oppdaget', 'gjem', 'En gren knakk. Noen hørte deg.', { lokk: true }, (c) => !!c.nabo),
  folge('mus', 'gjem', 'Mus spiste av forrådet ditt.', { mist: 'mat' }, (c) => c.har('mat')),
  folge('felle_gjem', 'gjem', 'Du brukte ventetiden til å lage en snare.', { felle: true }),
  folge('klapp', 'slaa', 'Hjemme i distriktet jubler de.', { husk: 'populaer' }, (c) => !c.husket('populaer')),
  folge('blodspor', 'slaa', 'Du etterlater et spor av blod.', { husk: 'avslort' }, (c) => c.hp <= 5),
  folge('knekk', 'slaa', 'Våpenet fikk et hakk, og du skar deg.', { liv: -1 }, (c) => c.vapen),
  folge('venn_traff', 'slaa', '{venn} fikk et slag i tumultene.', { vennliv: 2 }, (c) => !!c.venn),
  folge('venn_jubler', 'slaa', '{venn} slår deg på skulderen. Dere er et lag.', { husk: 'delte', liv: 1 }, (c) => !!c.venn),
  folge('anger', 'slaa', 'Hendene dine skjelver etterpå.', { liv: -1 }, (c) => c.drept === 1, 2),
  folge('spis', 'bruk', 'Lukten av mat bar langt.', { lokk: true }, (c) => !!c.nabo),
  folge('kreftene', 'bruk', 'Det virket bedre enn ventet.', { liv: 1 }),
  folge('del_rest', 'bruk', '{venn} så sultent på deg.', { husk: 'gjerrig' }, (c) => !!c.venn),
  folge('topp_vind', 'speid', 'Et vindkast nesten tok deg av toppen.', { liv: -2 }),
  folge('topp_funn', 'speid', 'På toppen lå det noe igjen.', { ting: 'kikkert' }, (c) => !c.har('kikkert')),
  folge('topp_sett', 'speid', 'Du var synlig mot himmelen.', { husk: 'avslort' }),
);

// jo mer en hendelse avhenger av situasjonen din, jo større sjanse når den passer
SCENER.forEach((h) => { h.vekt = h.nar === alltid ? 1 : String(h.nar).includes('husket') ? 6 : 3; });
