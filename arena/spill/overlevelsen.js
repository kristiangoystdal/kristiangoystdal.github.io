// Overlevelsen: samarbeid. To mot arenaen i ti dager. Spaneren ser hva som kommer, pakkeren ser hva dere har. Ingen ser alt.
import { velg, vekta, sjanse, tall, klem, esc, hjerter } from '../kjerne.js';
import { lag, stat, nivaa } from '../dagmotor.js';

const HP = 10;
const FARER = { kulde: 'Kulde', toerke: 'Tørke', jegere: 'Jegere', gass: 'Giftig tåke', flom: 'Flom', ro: 'Rolig vær' };

const spaner = (g) => g.sp;
const pakker = (g) => (g.sp === 'a' ? 'b' : 'a');
const navnPå = (g, s) => g.navn[s];

function nyFare(r, n) {
  const v = [['kulde', 3], ['toerke', 2], ['jegere', 3], ['gass', 2], ['flom', 2], ['ro', 2]];
  if (n.flagg.feller > 0) v.find((x) => x[0] === 'jegere')[1] += 1;
  if (n.flagg.roeyk) v.find((x) => x[0] === 'jegere')[1] += 3;
  return { t: vekta(r, v), s: tall(r, 1, 2) };
}

function valg(g, s) {
  const f = g.f, fl = g.flagg, v = [];
  if (s === spaner(g)) {
    v.push({ id: 'speid', tekst: 'Speide fremover', hint: 'Du ser hva som venter i morgen. Kanskje blir dere sett.' });
    v.push({ id: 'vann', tekst: 'Lete etter vann', hint: 'Kan gi mye, men ikke alt vann er trygt.' });
    v.push({ id: 'jakt', tekst: 'Jakte', hint: 'Mat, men du kan komme skadd hjem.' });
    v.push({ id: 'feller', tekst: 'Sette feller', hint: 'Holder i noen dager og kan skremme bort uvelkomne.' });
    v.push({ id: 'hoeyde', tekst: 'Lede dere til høyere terreng', hint: 'Trygt mot flom og tåke i dag, men dere sover kaldt.' });
    v.push({ id: 'utforsk', tekst: 'Utforske vekk fra leiren', hint: 'Du kan finne noe som endrer hele opplegget. Eller gå deg bort.' });
    if (fl.kart && !fl.tunnel) v.push({ id: 'kartlegg', tekst: 'Følge den gamle kartskissen', hint: 'Kartet peker mot noe.' });
    if (fl.tunnel) v.push({ id: 'roemme', tekst: 'Gå inn i tunnelen', hint: 'Det er ikke sikkert dere kommer tilbake.' });
    if (f.moral <= 2) v.push({ id: 'mot', tekst: 'Samle motet og snakke ut', hint: 'Dere trenger det.' });
  } else {
    v.push({ id: 'rasjon', tekst: 'Fordele rasjoner som vanlig', hint: 'Én mat og ett vann til hver.' });
    v.push({ id: 'halv', tekst: 'Halv rasjon', hint: 'Sparer forsyninger, men dere blir slitne.' });
    v.push({ id: 'ly', tekst: 'Bygge ly', hint: 'Bruker utstyr. Ikke alltid det holder.' });
    v.push({ id: 'baal', tekst: 'Tenne bål', hint: 'Varme i natt. Røyk kan sees langt unna.' });
    v.push({ id: 'saar', tekst: 'Behandle sår', hint: 'Krever utstyr hvis det skal virke.' });
    v.push({ id: 'sanke', tekst: 'Sanke bær og urter', hint: 'Litt mat, litt urter, kanskje noe uspiselig.' });
    v.push({ id: 'hvile', tekst: 'La alle hvile', hint: 'Mer mot og litt helbredelse.' });
    if (fl.hule && !fl.iHule) v.push({ id: 'flytt', tekst: 'Flytte inn i hulen', hint: 'Fast ly, men bålrøyken blir fanget.' });
    if (fl.feber) v.push({ id: 'urter', tekst: 'Koke urtete mot feber', hint: 'Bruker urter. Du vet ikke om det er nok.' });
    if (fl.tunnel) v.push({ id: 'roemme', tekst: 'Gå inn i tunnelen', hint: 'Det er ikke sikkert dere kommer tilbake.' });
  }
  return v;
}

export default lag({
  info: { id: 'overlevelsen', navn: 'Overlevelsen', hjelp: 'Samarbeid mot arenaen: spaneren ser hva som kommer, pakkeren ser hva dere har. Snakk sammen.', lengde: '10 dager · ca. 10 min' },
  dager: 10,
  start(r, navn) {
    const sp = r() < 0.5 ? 'a' : 'b';
    const n = { sp, f: { mat: tall(r, 8, 10), vann: tall(r, 7, 9), ly: 0, utstyr: tall(r, 2, 3), urter: 0, moral: 5, hp: { a: HP, b: HP } }, flagg: {}, sist: '' };
    n.f.fare = nyFare(r, n);
    n.f.imorgen = nyFare(r, n);
    n.f.varsel = null;
    return n;
  },
  sporsmal: (g, s) => (s === spaner(g) ? 'Hva gjør du som spaner i dag?' : 'Hva gjør du som pakker i dag?'),
  valg,
  los(n, T, r, ev, g) {
    const f = n.f, fl = n.flagg, S = spaner(g), P = pakker(g), ts = T[S], tp = T[P];
    const alle = ['a', 'b'];
    const skade = (v, k, grunn) => { if (v <= 0) return; alle.forEach((x) => { f.hp[x] -= v; }); n.sist = grunn; ev.push(`${k} (−${v} liv til begge).`); };
    f.baal = false;
    f.hoyde = false;
    f.halv = false;
    // spanerens valg
    if (ts === 'speid') {
      ev.push('Du speidet fremover og ser hva som venter.');
      if (sjanse(r, 0.25)) { fl.sett = 2; ev.push('Noen så deg på åsen. Det kan få følger.'); }
    } else if (ts === 'vann') {
      const mengde = (fl.bekk ? 3 : 0) + tall(r, 0, 3);
      f.vann += mengde;
      ev.push(mengde ? `Du kom tilbake med vann (+${mengde}).` : 'Du fant ikke noe vann.');
      if (mengde && sjanse(r, 0.2)) { f.hp[P] -= 1; n.sist = 'dårlig vann'; ev.push('Noe av vannet var dårlig. Pakkeren ble syk (−1).'); }
    } else if (ts === 'jakt') {
      if (sjanse(r, 0.65)) { const m = tall(r, 1, 3); f.mat += m; ev.push(`Jakten ga mat (+${m}).`); }
      else ev.push('Jakten gikk dårlig.');
      if (sjanse(r, 0.15)) { f.hp[S] -= 2; n.sist = 'jaktskade'; ev.push('Du ble skadd på jakt (−2).'); fl.saar = true; }
    } else if (ts === 'feller') { fl.feller = 3; ev.push('Fellene er satt ut.'); }
    else if (ts === 'hoeyde') { f.hoyde = true; ev.push('Dere flyttet til høyere terreng for dagen.'); }
    else if (ts === 'utforsk') {
      const fant = vekta(r, [['bekk', fl.bekk ? 0 : 3], ['hule', fl.hule ? 0 : 3], ['kart', fl.kart ? 0 : 2], ['intet', 3], ['bortgang', 2]]);
      if (fant === 'bekk') { fl.bekk = true; ev.push('Du fant en bekk som kan gi vann hver dag.'); }
      else if (fant === 'hule') { fl.hule = true; ev.push('Du fant en tørr hule i fjellsiden.'); }
      else if (fant === 'kart') { fl.kart = true; ev.push('Du fant en gammel kartskisse i en pose.'); }
      else if (fant === 'bortgang') { f.moral -= 1; fl.sett = 2; ev.push('Du gikk deg bort og kom først i skumringen. Mot og ro tapt.'); }
      else ev.push('Du fant ikke noe nytt.');
    } else if (ts === 'kartlegg') {
      if (sjanse(r, 0.55)) { fl.tunnel = true; ev.push('Kartet førte deg til en gammel tunnel under fjellet.'); }
      else { f.moral -= 1; ev.push('Kartet ledet deg i ring. Mot tapt.'); }
    } else if (ts === 'mot') { f.moral += 2; ev.push('Dere snakket ut. Motet kom tilbake (+2).'); }
    // pakkerens valg
    if (tp === 'halv') { f.halv = true; f.moral -= 1; ev.push('Halv rasjon. Dere er slitne.'); }
    if (tp === 'ly') {
      if (f.utstyr > 0 && sjanse(r, 0.7)) { f.ly = Math.min(3, f.ly + 1); f.utstyr -= 1; ev.push('Lyet ble bedre (+1 ly, −1 utstyr).'); }
      else if (f.utstyr > 0) { f.utstyr -= 1; ev.push('Lyet raste sammen mens du bygde. Utstyr gikk tapt.'); }
      else ev.push('Dere har ikke utstyr til å bygge.');
    } else if (tp === 'baal') {
      f.baal = true;
      ev.push('Bålet brenner.');
      if (sjanse(r, fl.iHule ? 0.6 : 0.4)) { fl.roeyk = 2; ev.push('Røyken stiger over trærne. Noen kan ha sett den.'); }
    } else if (tp === 'saar') {
      if (f.utstyr > 0) { f.utstyr -= 1; alle.forEach((x) => { f.hp[x] = Math.min(HP, f.hp[x] + 2); }); fl.saar = false; ev.push('Sårene ble stelt (+2 liv til begge, −1 utstyr).'); }
      else ev.push('Uten utstyr hjelper det lite å stelle sår.');
    } else if (tp === 'sanke') {
      const m = tall(r, 0, 2), u = sjanse(r, 0.5) ? 1 : 0;
      f.mat += m; f.urter += u;
      ev.push(`Du sanket ${m} mat${u ? ' og noen urter' : ''}.`);
      if (sjanse(r, 0.15)) { f.hp[P] -= 1; n.sist = 'uspiselige bær'; ev.push('Noen av bærene var uspiselige (−1 til deg).'); }
    } else if (tp === 'hvile') { f.moral += 1; alle.forEach((x) => { f.hp[x] = Math.min(HP, f.hp[x] + 1); }); ev.push('Dere hvilte (+1 liv, +1 mot).'); }
    else if (tp === 'flytt') { fl.iHule = true; f.ly = 3; ev.push('Dere flyttet inn i hulen. Lyet er nå fast.'); }
    else if (tp === 'urter') {
      if (f.urter > 0 && sjanse(r, 0.7)) { f.urter -= 1; fl.feber = false; ev.push('Teen tok feberen.'); }
      else { f.urter = Math.max(0, f.urter - 1); ev.push('Teen hjalp ikke i dag.'); }
    }
    if (ts === 'roemme' || tp === 'roemme') {
      if (ts === 'roemme' && tp === 'roemme') { fl.roemt = true; ev.push('Dere gikk inn i tunnelen sammen.'); }
      else ev.push('Dere ble ikke enige. Ingen gikk inn i tunnelen.');
    }
    // spising
    const behov = f.halv ? 1 : 2;
    const vannBehov = f.halv ? 1 : (f.fare.t === 'toerke' ? 3 : 2);
    f.mat -= behov; f.vann -= vannBehov;
    if (fl.bekk) f.vann += 1;
    if (f.mat < 0) { skade(1, 'Sulten tærer', 'sult'); f.mat = 0; }
    if (f.vann < 0) { skade(1, 'Tørsten tærer', 'tørst'); f.vann = 0; }
    // dagens fare
    const fare = f.fare;
    const varme = f.ly + (f.baal ? 2 : 0) - (f.hoyde ? 1 : 0);
    if (fare.t === 'kulde' && varme < 3) skade(varme < 2 && fare.s === 2 ? 2 : 1, 'Kulden bet', 'kulde');
    else if (fare.t === 'kulde') ev.push('Kulden nådde dere ikke.');
    else if (fare.t === 'toerke') ev.push('Tørken tærte på vannet.');
    else if (fare.t === 'jegere') {
      if (fl.feller > 0 && sjanse(r, 0.7)) { ev.push('Jegerne gikk i fellene og trakk seg tilbake.'); f.moral += 1; }
      else if (!f.baal && !fl.sett && sjanse(r, 0.4)) ev.push('Jegerne gikk forbi uten å se dere.');
      else { skade(fare.s, 'Jegerne fant dere', 'jegere'); fl.saar = true; }
    } else if (fare.t === 'gass') {
      if (f.hoyde) ev.push('Tåken lå under dere.');
      else skade(f.ly >= 2 ? 1 : 2, 'Giftig tåke', 'giftig tåke');
    } else if (fare.t === 'flom') {
      if (f.hoyde || fl.iHule) ev.push('Flommen gikk forbi.');
      else { f.mat = Math.max(0, f.mat - 1); f.ly = Math.max(0, f.ly - 1); ev.push('Flommen tok en mat og skadet lyet.'); }
    } else { f.moral += 1; ev.push('Rolig vær. Dere pustet ut (+1 mot).'); }
    if (fl.saar && sjanse(r, 0.3)) { fl.feber = true; ev.push('Et av sårene har betent seg. Noen har feber.'); }
    if (fl.feber) { const v = velg(r, alle); f.hp[v] -= 1; n.sist = 'feber'; ev.push(`${g.navn[v]} har feber (−1).`); }
  },
  morgen(n, r, ev, g, T) {
    const f = n.f, fl = n.flagg;
    ['feller', 'roeyk', 'sett'].forEach((k) => { if (fl[k] > 0) fl[k] -= 1; });
    if (sjanse(r, 0.2)) { const g = velg(r, ['mat', 'vann', 'utstyr']); f[g] += 2; ev.push(`En gave falt ned fra himmelen: ${g === 'mat' ? 'mat' : g === 'vann' ? 'vann' : 'utstyr'} (+2).`); }
    if (sjanse(r, 0.25)) { f.moral -= 1; ev.push('Et kanonskudd runget i det fjerne (−1 mot).'); }
    f.moral = klem(f.moral, 0, 8);
    f.fare = f.imorgen;
    f.imorgen = nyFare(r, n);
    f.varsel = T[spaner(g)] === 'speid' ? f.imorgen : null;
  },
  slutt(g, ute) {
    const f = g.f, a = f.hp.a, b = f.hp.b, d = Math.min(g.dag - 1, 10);
    if (g.flagg.roemt) return { vinner: 'begge', tittel: 'Veien ut', tekst: `Tunnelen førte dere ut av arenaen på dag ${d}. Ingen hadde sett det komme.` };
    if (a <= 0 && b <= 0) return { vinner: 'ingen', tittel: 'Begge falt', tekst: `Dere gikk under på dag ${d}. Det siste som tok dere: ${g.sist || 'arenaen'}.` };
    if (a <= 0 || b <= 0) { const v = a <= 0 ? 'a' : 'b'; return { vinner: 'ingen', tittel: 'Ett tap er ett for mye', tekst: `${g.navn[v]} falt på dag ${d} (${g.sist || 'arenaen'}). Samarbeidet holdt ikke.` }; }
    if (f.moral <= 0) return { vinner: 'ingen', tittel: 'Motet tok slutt', tekst: `Dere ga opp på dag ${d}, uten at arenaen trengte å ta dere.` };
    if (!ute) return null;
    const hp = a + b;
    if (g.flagg.iHule && hp >= 12) return { vinner: 'begge', tittel: 'Hulens folk', tekst: `Dere overlevde alle ti dager, trygt i fjellet, med ${a} og ${b} liv.` };
    if (f.moral >= 6) return { vinner: 'begge', tittel: 'Sterkere sammen', tekst: `Dere kom ut av ti dager med høyt mot og ${a} og ${b} liv.` };
    if (hp <= 6) return { vinner: 'begge', tittel: 'På tynn tråd', tekst: `Dere overlevde, men så vidt: ${a} og ${b} liv.` };
    return { vinner: 'begge', tittel: 'Overlevde', tekst: `Alle ti dager er over. ${g.navn.a} har ${a} liv, ${g.navn.b} har ${b}.` };
  },
  visning(g, s) {
    const f = g.f, tv = s === 'tv', sp = s === spaner(g), pk = s === pakker(g);
    const rolle = (x) => (x === spaner(g) ? 'spaner' : 'pakker');
    const liv = (x) => stat(`${navnPå(g, x)} (${rolle(x)})`, `<span class="liv">${hjerter(f.hp[x], HP)}</span>`);
    const fareTekst = (full) => (full ? `${FARER[f.fare.t]}${f.fare.t === 'ro' ? '' : f.fare.s === 2 ? ' (sterk)' : ' (moderat)'}` : (f.fare.t === 'ro' ? 'Det ser rolig ut' : 'Noe er på vei, du vet ikke hva'));
    const varsel = sp && f.varsel ? `<p class="melding">Speidingen din: i morgen kommer ${FARER[f.varsel.t].toLowerCase()}.</p>` : '';
    const over = f.hp.a <= 0 || f.hp.b <= 0 || g.dag > 10 || f.moral <= 0 || g.flagg.roemt;
    if (over) return `<div class="stater">${liv('a')}${liv('b')}</div>`;
    const dagen = varsel + `<div class="gave"><span class="liten">Dag ${Math.min(g.dag, 10)} av 10</span><strong>${sp ? fareTekst(true) : tv ? 'Dagens fare er skjult' : fareTekst(false)}</strong><span>${sp ? 'Du ser faren. Pakkeren ser det ikke.' : tv ? 'Spaneren ser faren, pakkeren ser forsyningene.' : 'Spaneren kan fortelle deg mer.'}</span></div>`;
    const forr = tv ? stat('Forsyninger', 'Se mobilene for tallene.') : pk
      ? stat('Forsyninger (du ser alt)', `Mat: <strong>${f.mat}</strong> · Vann: <strong>${f.vann}</strong>`, `Utstyr: <strong>${f.utstyr}</strong> · Ly: <strong>${f.ly}/3</strong>`, `Urter: <strong>${f.urter}</strong> · Mot: <strong>${f.moral}</strong>`)
      : stat('Forsyninger (du gjetter)', `Mat: ${nivaa(f.mat)}`, `Vann: ${nivaa(f.vann)}`, `Mot: ${f.moral <= 2 ? 'lavt' : f.moral <= 5 ? 'greit' : 'høyt'}`);
    const fl = g.flagg, nytt = [];
    if (fl.bekk) nytt.push('en bekk');
    if (fl.hule) nytt.push('en hule');
    if (fl.kart) nytt.push('en kartskisse');
    if (fl.tunnel) nytt.push('en tunnel');
    if (fl.iHule) nytt.splice(nytt.indexOf('en hule'), 1);
    return `${dagen}<div class="stater">${liv('a')}${liv('b')}</div><div class="stater">${forr}</div>${nytt.length ? `<p class="liten">Dere kjenner til: ${nytt.join(', ')}.</p>` : ''}`;
  },
});
