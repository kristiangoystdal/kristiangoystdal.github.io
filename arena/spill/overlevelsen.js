// Overlevelsen: samarbeid. To mot arenaen i ti dager. Spaneren ser hele farekalenderen, men bare grovt hva dere har.
// Pakkeren ser forsyningene nøyaktig, men ikke hva som kommer. Ressurser må bygges opp til riktig tid.
import { rng, velg, klem, esc, hjerter, tall } from '../kjerne.js';
import { lag, stat, nivaa } from '../dagmotor.js';

const HP = 10;
const DAGER = 10;
const FARER = { kulde: 'Kuldeperiode', toerke: 'Tørke', jegere: 'Jegere', gass: 'Giftig tåke', flom: 'Flom', ro: 'Rolig vær' };
const KRAV = {
  kulde: 'Trenger ly 2 og bål (1 ved), ellers −2 liv til begge.',
  toerke: 'Dere drikker dobbelt i dag.',
  jegere: 'Trenger feller satt ut, eller vakt (pakkeren holder vakt i stedet for andre oppgaver), ellers −3 liv til begge.',
  gass: 'Dere må være på høyt terreng, ellers −2 liv til begge. Ly 3 gir −1 i stedet.',
  flom: 'Uten høyt terreng eller hule: dere mister halve maten og ly går ned 1.',
  ro: 'Ingenting truer. En god dag å bygge opp.',
};
const spaner = (g) => g.sp;
const pakker = (g) => (g.sp === 'a' ? 'b' : 'a');

function plan(r) {
  // En kalender med bestemte farer. Faste ankre sørger for at forberedelse lønner seg.
  const k = Array(DAGER).fill(null);
  const typer = ['kulde', 'jegere', 'gass', 'flom', 'toerke', 'kulde', 'jegere'];
  const plasser = [2, 3, 4, 5, 6, 7, 8, 9].sort(() => r() - 0.5);
  typer.forEach((t, i) => { k[plasser[i]] = t; });
  for (let i = 0; i < DAGER; i++) if (!k[i]) k[i] = 'ro';
  k[0] = 'ro'; k[1] = r() < 0.5 ? 'ro' : 'toerke';
  return k;
}
function valg(g, s) {
  const f = g.f, fl = g.flagg, v = [];
  const dagenHar = g.plan[Math.min(g.dag, DAGER) - 1];
  if (s === spaner(g)) {
    v.push({ id: 'ved', tekst: 'Samle ved', hint: 'Gir 2 ved. Bål krever ved.' });
    v.push({ id: 'vann', tekst: 'Hente vann', hint: fl.bekk ? 'Gir 3 vann (bekken hjelper).' : 'Gir 2 vann.' });
    v.push({ id: 'jakt', tekst: 'Jakte', hint: dagenHar === 'jegere' ? 'Gir 3 mat, men jegerne er ute i dag.' : 'Gir 3 mat.' });
    v.push({ id: 'feller', tekst: 'Sette feller', hint: 'Fellene holder i to dager. Krever 1 utstyr.', av: f.utstyr < 1 });
    v.push({ id: 'hoeyde', tekst: 'Flytte leiren til høyt terreng i dag', hint: 'Trygt mot flom og tåke i dag, men uten ly: −1 liv ved kulde.' });
    v.push({ id: 'utforsk', tekst: 'Utforske', hint: fl.bekk && fl.hule ? 'Det er ikke mer å finne her.' : 'Finner noe nytt hver gang, i en fast rekkefølge.', av: fl.bekk && fl.hule && fl.kart });
    if (fl.kart && !fl.tunnel) v.push({ id: 'kartlegg', tekst: 'Følge kartskissen', hint: 'Bruker hele dagen. Kartet peker et sted.' });
    if (f.moral <= 3) v.push({ id: 'mot', tekst: 'Samle motet', hint: '+2 mot. Gjør ingenting annet.' });
    if (fl.tunnel) v.push({ id: 'roemme', tekst: 'Gå inn i tunnelen', hint: 'Krever at pakkeren gjør det samme.' });
  } else {
    v.push({ id: 'rasjon', tekst: 'Vanlig rasjon', hint: '2 mat og 2 vann per dag.' });
    v.push({ id: 'halv', tekst: 'Halv rasjon', hint: 'Bruker 1 av hver, men −1 mot.' });
    v.push({ id: 'ly', tekst: 'Bygge ly', hint: `Ly ${f.ly}/3. Koster 1 utstyr.`, av: f.utstyr < 1 || f.ly >= 3 });
    v.push({ id: 'baal', tekst: 'Tenne bål', hint: 'Koster 1 ved. Varme i kveld.', av: f.ved < 1 });
    v.push({ id: 'vakt', tekst: 'Holde vakt', hint: 'Tryggere mot jegere og tyver. Ingenting annet blir gjort.' });
    v.push({ id: 'sanke', tekst: 'Sanke bær og urter', hint: 'Gir 2 mat og 1 urt.' });
    v.push({ id: 'saar', tekst: 'Stelle sårene', hint: 'Koster 1 utstyr. +3 liv til begge, hvis noen er skadd.', av: f.utstyr < 1 || (f.hp.a >= HP && f.hp.b >= HP) });
    v.push({ id: 'hvile', tekst: 'La alle hvile', hint: '+1 liv til begge og +1 mot.' });
    v.push({ id: 'lager', tekst: 'Reparere og lage utstyr', hint: 'Gir 1 utstyr, men tar tid: dere hviler ikke.' });
    if (fl.hule && !fl.iHule) v.push({ id: 'flytt', tekst: 'Flytte inn i hulen', hint: 'Ly 3 for godt, men bål røyker inne (−1 liv).' });
    if (fl.feber) v.push({ id: 'urter', tekst: 'Koke urtete mot feber', hint: 'Koster 2 urter.', av: f.urter < 2 });
    if (fl.tunnel) v.push({ id: 'roemme', tekst: 'Gå inn i tunnelen', hint: 'Krever at spaneren gjør det samme.' });
  }
  return v;
}

export default lag({
  info: { id: 'overlevelsen', navn: 'Overlevelsen', hjelp: 'Samarbeid mot arenaen: spaneren ser hva som kommer, pakkeren ser hva dere har. Planlegg før kalenderen når dere.', lengde: '10 dager · ca. 12 min' },
  dager: DAGER,
  start(r) {
    const sp = r() < 0.5 ? 'a' : 'b';
    return { sp, plan: plan(r), f: { mat: 6, vann: 5, ved: 1, utstyr: 2, ly: 0, urter: 0, moral: 6, hp: { a: HP, b: HP } }, flagg: {}, funnet: 0, sist: '' };
  },
  sporsmal: (g, s) => (s === spaner(g) ? 'Hva gjør du som spaner i dag?' : 'Hva gjør du som pakker i dag?'),
  valg,
  los(n, T, r, ev, g) {
    const f = n.f, fl = n.flagg, S = spaner(g), P = pakker(g), ts = T[S], tp = T[P];
    const alle = ['a', 'b'];
    const dag = g.plan[Math.min(g.dag, DAGER) - 1];
    const skade = (v, t, grunn) => { alle.forEach((x) => { f.hp[x] -= v; }); n.sist = grunn; ev.push(`${t} (−${v} liv til begge).`); };
    fl.hoyde = false; fl.felleDag = Math.max(0, (fl.felleDag || 0) - 1);
    // spaneren
    if (ts === 'ved') { f.ved += 2; ev.push('Du samlet 2 ved.'); }
    else if (ts === 'vann') { const m = fl.bekk ? 3 : 2; f.vann += m; ev.push(`Du hentet ${m} vann.`); }
    else if (ts === 'jakt') { f.mat += 3; ev.push('Jakten ga 3 mat.'); }
    else if (ts === 'feller') { f.utstyr -= 1; fl.felleDag = 2; ev.push('Fellene er satt ut for to dager.'); }
    else if (ts === 'hoeyde') { fl.hoyde = true; ev.push('Dere flyttet til høyt terreng for dagen.'); }
    else if (ts === 'utforsk') {
      const rekke = ['bekk', 'hule', 'kart'].filter((k) => !fl[k]);
      const k = rekke[0];
      if (k === 'bekk') { fl.bekk = true; ev.push('Du fant en bekk. Vannhenting gir nå 3.'); }
      else if (k === 'hule') { fl.hule = true; ev.push('Du fant en tørr hule i fjellsiden.'); }
      else if (k === 'kart') { fl.kart = true; ev.push('Du fant en gammel kartskisse.'); }
    }
    else if (ts === 'kartlegg') { fl.tunnel = true; ev.push('Kartet førte deg til en gammel tunnel under fjellet.'); }
    else if (ts === 'mot') { f.moral += 2; ev.push('Dere snakket ut (+2 mot).'); }
    // pakkeren
    let hvilet = false;
    if (tp === 'halv') { f.moral -= 1; fl.halv = true; ev.push('Halv rasjon.'); } else fl.halv = false;
    if (tp === 'ly') { f.utstyr -= 1; f.ly = Math.min(3, f.ly + 1); ev.push(`Lyet ble bedre (ly ${f.ly}/3).`); }
    else if (tp === 'baal') { f.ved -= 1; fl.baal = true; ev.push('Bålet brenner.'); if (fl.iHule) { skade(1, 'Røyk i hulen', 'røyk'); } } else fl.baal = false;
    if (tp === 'vakt') ev.push('Pakkeren holdt vakt.');
    else if (tp === 'sanke') { f.mat += 2; f.urter += 1; ev.push('Du sanket 2 mat og 1 urt.'); }
    else if (tp === 'saar') { f.utstyr -= 1; alle.forEach((x) => { f.hp[x] = Math.min(HP, f.hp[x] + 3); }); fl.saar = false; ev.push('Sårene ble stelt (+3 liv til begge).'); }
    else if (tp === 'hvile') { hvilet = true; alle.forEach((x) => { f.hp[x] = Math.min(HP, f.hp[x] + 1); }); f.moral += 1; ev.push('Dere hvilte (+1 liv, +1 mot).'); }
    else if (tp === 'lager') { f.utstyr += 1; ev.push('Du lagde 1 utstyr.'); }
    else if (tp === 'flytt') { fl.iHule = true; f.ly = 3; ev.push('Dere flyttet inn i hulen. Ly 3 for godt.'); }
    else if (tp === 'urter') { f.urter -= 2; fl.feber = false; ev.push('Teen tok feberen.'); }
    if (ts === 'roemme' && tp === 'roemme') { fl.roemt = true; ev.push('Dere gikk inn i tunnelen sammen.'); }
    else if (ts === 'roemme' || tp === 'roemme') ev.push('Dere ble ikke enige om tunnelen. Ingen gikk.');
    // spising
    const m = fl.halv ? 1 : 2, v = fl.halv ? 1 : (dag === 'toerke' ? 4 : 2);
    f.mat -= m; f.vann -= v;
    if (fl.bekk) f.vann += 1;
    if (f.mat < 0) { skade(1, 'Sulten tærer', 'sult'); f.mat = 0; f.moral -= 1; }
    if (f.vann < 0) { skade(1, 'Tørsten tærer', 'tørst'); f.vann = 0; f.moral -= 1; }
    // dagens fare
    const varme = f.ly >= 2 && (fl.baal);
    const vakt = tp === 'vakt';
    if (dag === 'kulde') {
      if (varme && !fl.hoyde) ev.push('Kulden nådde ikke dere.');
      else skade(fl.hoyde && varme ? 1 : 2, 'Kulden bet', 'kulde');
    } else if (dag === 'jegere') {
      if (fl.felleDag > 0) { ev.push('Jegerne gikk i fellene og trakk seg tilbake.'); f.moral += 1; }
      else if (vakt) ev.push('Vakten oppdaget jegerne i tide. De trakk seg tilbake.');
      else { skade(3, 'Jegerne fant dere', 'jegere'); fl.saar = true; }
    } else if (dag === 'gass') {
      if (fl.hoyde) ev.push('Tåken lå under dere.');
      else skade(f.ly >= 3 ? 1 : 2, 'Giftig tåke', 'giftig tåke');
    } else if (dag === 'flom') {
      if (fl.hoyde || fl.iHule) ev.push('Flommen gikk forbi.');
      else { f.mat = Math.floor(f.mat / 2); f.ly = Math.max(0, f.ly - 1); ev.push('Flommen tok halve maten og skadet lyet.'); }
    } else if (dag === 'toerke') ev.push('Tørken tærte på vannet.');
    else { f.moral += 1; ev.push('Rolig vær. Dere pustet ut (+1 mot).'); }
    if (fl.saar && !hvilet && g.dag % 3 === 0) { fl.feber = true; ev.push('Et sår har betent seg. Noen har feber.'); }
    if (fl.feber) { alle.forEach((x) => { f.hp[x] -= 1; }); n.sist = 'feber'; ev.push('Feberen tar 1 liv fra begge.'); }
    f.moral = klem(f.moral, 0, 8);
    if (f.moral <= 0) n.sist = 'motløshet';
  },
  morgen() {},
  slutt(g, ute) {
    const f = g.f, a = f.hp.a, b = f.hp.b, d = Math.min(g.dag - 1, DAGER);
    if (g.flagg.roemt) return { vinner: 'begge', tittel: 'Veien ut', tekst: `Tunnelen førte dere ut av arenaen på dag ${d}.` };
    if (a <= 0 && b <= 0) return { vinner: 'ingen', tittel: 'Begge falt', tekst: `Dere gikk under på dag ${d}. Det siste som tok dere: ${g.sist || 'arenaen'}.` };
    if (a <= 0 || b <= 0) { const v = a <= 0 ? 'a' : 'b'; return { vinner: 'ingen', tittel: 'Ett tap er ett for mye', tekst: `${g.navn[v]} falt på dag ${d} (${g.sist || 'arenaen'}).` }; }
    if (f.moral <= 0) return { vinner: 'ingen', tittel: 'Motet tok slutt', tekst: `Dere ga opp på dag ${d}.` };
    if (!ute) return null;
    const hp = a + b;
    if (g.flagg.iHule && hp >= 14) return { vinner: 'begge', tittel: 'Hulens folk', tekst: `Dere overlevde alle ti dager, trygt i fjellet, med ${a} og ${b} liv.` };
    if (f.moral >= 6) return { vinner: 'begge', tittel: 'Sterkere sammen', tekst: `Dere kom ut av ti dager med høyt mot og ${a} og ${b} liv.` };
    if (hp <= 6) return { vinner: 'begge', tittel: 'På tynn tråd', tekst: `Dere overlevde, men så vidt: ${a} og ${b} liv.` };
    return { vinner: 'begge', tittel: 'Overlevde', tekst: `Alle ti dager er over. ${g.navn.a} har ${a} liv, ${g.navn.b} har ${b}.` };
  },
  visning(g, s) {
    const f = g.f, tv = s === 'tv', sp = s === spaner(g), pk = s === pakker(g);
    const rolle = (x) => (x === spaner(g) ? 'spaner' : 'pakker');
    const liv = (x) => stat(`${g.navn[x]} (${rolle(x)})`, `<span class="liv">${hjerter(f.hp[x], HP)}</span>`);
    const over = f.hp.a <= 0 || f.hp.b <= 0 || g.dag > DAGER || f.moral <= 0 || g.flagg.roemt;
    if (over) return `<div class="stater">${liv('a')}${liv('b')}</div>`;
    const idag = g.plan[g.dag - 1];
    const dagen = `<div class="gave"><span class="liten">Dag ${g.dag} av ${DAGER}</span><strong>${sp ? FARER[idag] : tv ? 'Faren er skjult' : 'Faren i dag: ukjent for deg'}</strong><span>${sp ? esc(KRAV[idag]) : tv ? 'Spaneren ser faren, pakkeren ser forsyningene.' : 'Spaneren kan fortelle deg hva som kommer.'}</span></div>`;
    const kal = sp ? `<div class="stat"><b>Kalenderen (kun du ser den)</b><span>${g.plan.map((t, i) => `<span class="${i + 1 === g.dag ? 'advar' : ''}">${i + 1}: ${FARER[t].toLowerCase()}</span>`).slice(g.dag - 1, g.dag + 3).join(' · ')}</span></div>` : '';
    const forr = tv ? stat('Forsyninger', 'Se mobilene for tallene.') : pk
      ? stat('Forsyninger (du ser alt)', `Mat <strong>${f.mat}</strong> · Vann <strong>${f.vann}</strong> · Ved <strong>${f.ved}</strong>`, `Utstyr <strong>${f.utstyr}</strong> · Ly <strong>${f.ly}/3</strong> · Urter <strong>${f.urter}</strong>`, `Mot <strong>${f.moral}</strong>/8`)
      : stat('Forsyninger (du gjetter)', `Mat: ${nivaa(f.mat)} · Vann: ${nivaa(f.vann)}`, `Ved: ${nivaa(f.ved)} · Utstyr: ${nivaa(f.utstyr)}`, `Ly: ${f.ly >= 2 ? 'godt' : f.ly === 1 ? 'litt' : 'ingen'} · Mot: ${f.moral <= 2 ? 'lavt' : f.moral <= 5 ? 'greit' : 'høyt'}`);
    const fl = g.flagg, nytt = [];
    if (fl.bekk) nytt.push('en bekk');
    if (fl.hule && !fl.iHule) nytt.push('en hule');
    if (fl.kart && !fl.tunnel) nytt.push('en kartskisse');
    if (fl.tunnel) nytt.push('en tunnel');
    return `${dagen}<div class="stater">${liv('a')}${liv('b')}</div><div class="stater">${forr}${kal}</div>${nytt.length ? `<p class="liten">Dere kjenner til: ${nytt.join(', ')}.${fl.felleDag > 0 ? ' Fellene står ute.' : ''}</p>` : ''}`;
  },
});
