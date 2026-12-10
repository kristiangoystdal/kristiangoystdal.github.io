// Alliansen: samarbeid med en skjult forræder. Hver natt blir noe stjålet, og dere må finne ut hvem som gjør det.
// Diplomaten kan spørre medlemmer, kvartermesteren leser nattens spor. Ingen terninger: forræderen lyver konsekvent.
import { velg, klem, esc, hjerter } from '../kjerne.js';
import { lag, stat } from '../dagmotor.js';

const HP = 10;
const DAGER = 9;
const MEDL = ['Fenris', 'Kaja', 'Rune', 'Vilde', 'Odd'];
const STED = ['Matlageret', 'Vannposten', 'Våpenskuret', 'Vaktteltet', 'Sykeleiren'];
const VARE = { 'Matlageret': 'mat', 'Vannposten': 'vann', 'Våpenskuret': 'våpen', 'Vaktteltet': 'moral', 'Sykeleiren': 'medisin' };
const dipl = (g) => g.dip;
const kvm = (g) => (g.dip === 'a' ? 'b' : 'a');
const lev = (g) => g.med.filter((m) => m.med);

function valg(g, s) {
  const v = [];
  const f = g.f;
  if (s === dipl(g)) {
    v.push({ id: 'ro', tekst: 'Holde freden', hint: 'Ingen samtale i dag. Alliansen er rolig (+1 tillit).' });
    lev(g).forEach((m) => v.push({ id: 'spor:' + m.id, tekst: `Spørre ${m.navn} hvor de var i natt`, hint: 'Svaret er ikke alltid sant. Spørsmålet gjør medlemmet litt mistenksom.' }));
    v.push({ id: 'forhandle', tekst: 'Forhandle med nabogruppen', hint: 'Gir 2 mat mot 1 våpen, hvis dere har et våpen.', av: f.vaapen < 1 });
    lev(g).forEach((m) => v.push({ id: 'jag:' + m.id, tekst: `Anklage ${m.navn} og kaste ut`, hint: 'Hvis feil, mister dere to tillit og en rolig natt.', av: g.dag < 2 }));
  } else {
    v.push({ id: 'jakt', tekst: 'Skaffe mat', hint: '+3 mat.' });
    v.push({ id: 'vann', tekst: 'Skaffe vann', hint: '+3 vann.' });
    v.push({ id: 'vakt', tekst: 'Overvåke ett sted i natt', hint: 'Du velger et sted etter dette. Du ser hvem som kommer dit.' });
    v.push({ id: 'laas', tekst: 'Låse ett sted', hint: 'Det blir ikke stjålet derfra i natt, og tyven går et annet sted.' });
    v.push({ id: 'smi', tekst: 'Smi et våpen', hint: '+1 våpen. Koster 2 mat.', av: f.mat < 2 });
    v.push({ id: 'bygg', tekst: 'Forsterke leiren', hint: 'Skade fra trusler går ned 2 neste gang. Koster 1 mat.', av: f.mat < 1 });
    v.push({ id: 'hvile', tekst: 'Stelle de som er slitne', hint: '+2 liv til begge, +1 tillit.' });
  }
  return v;
}

// Kvartermesteren velger sted for vakt/lås gjennom et andre felt: 'vakt@Sted'. Vi legger stedene inn som egne valg.
function valgMedSted(g, s) {
  const v = valg(g, s);
  if (s === kvm(g)) {
    const ut = [];
    v.forEach((o) => {
      if (o.id === 'vakt' || o.id === 'laas') STED.forEach((st) => ut.push({ id: `${o.id}@${st}`, tekst: `${o.tekst}: ${st}`, hint: o.hint }));
      else ut.push(o);
    });
    return ut;
  }
  return v;
}

export default lag({
  info: { id: 'alliansen', navn: 'Alliansen', hjelp: 'Samarbeid med en skjult forræder. Diplomaten stiller spørsmål, kvartermesteren leser sporene. Dere må finne ut hvem som lyver.', lengde: '9 dager · ca. 12 min' },
  dager: DAGER,
  start(r) {
    const navn = [];
    while (navn.length < 5) { const n = velg(r, MEDL); if (!navn.includes(n)) navn.push(n); }
    const med = navn.map((n, i) => ({ id: 'm' + i, navn: n, med: true, mist: 0 }));
    const forr = Math.floor(r() * 5);
    med[forr].forr = true;
    const dip = r() < 0.5 ? 'a' : 'b';
    // forræderens faste favorittsted og to «kamuflasjer»
    const fav = Math.floor(r() * STED.length);
    const stjal = Array.from({ length: DAGER }, (_, i) => (i % 3 === 2 ? (fav + 1) % STED.length : fav));
    return { dip, med, f: { mat: 6, vann: 6, vaapen: 1, moral: 5, medisin: 2, tillit: 4, hp: { a: HP, b: HP } }, stjal, hint: {}, flagg: {}, sist: '', spor: {}, utkastet: [] };
  },
  sporsmal: (g, s) => (s === dipl(g) ? 'Hva gjør du som diplomat i dag?' : 'Hva gjør du som kvartermester i dag?'),
  valg: valgMedSted,
  los(n, T, r, ev, g) {
    const f = n.f, D = dipl(g), K = kvm(g), td = T[D], tk = T[K];
    const [k, arg] = td.split(':');
    const [kk, sted] = tk.split('@');
    const alle = ['a', 'b'];
    const forr = n.med.find((m) => m.forr && m.med);
    const mistet = () => alle.forEach((x) => { f.hp[x] -= 1; });
    n.spor = n.spor || {};
    n.spor[D] = null; n.spor[K] = null;
    // kvartermester
    if (tk === 'jakt') { f.mat += 3; ev.push('Du skaffet 3 mat.'); }
    else if (tk === 'vann') { f.vann += 3; ev.push('Du skaffet 3 vann.'); }
    else if (tk === 'smi') { f.mat -= 2; f.vaapen += 1; ev.push('Du smidde et våpen.'); }
    else if (tk === 'bygg') { f.mat -= 1; n.flagg.bygd = true; ev.push('Leiren er forsterket.'); }
    else if (tk === 'hvile') { alle.forEach((x) => { f.hp[x] = Math.min(HP, f.hp[x] + 2); }); f.tillit += 1; ev.push('Dere hvilte (+2 liv, +1 tillit).'); }
    // diplomat
    if (k === 'ro') { f.tillit += 1; ev.push('Det var en rolig dag i leiren (+1 tillit).'); }
    else if (k === 'forhandle') { f.vaapen -= 1; f.mat += 2; ev.push('Nabogruppen tok et våpen og ga 2 mat.'); }
    else if (k === 'spor') {
      const m = n.med.find((q) => q.id === arg);
      if (m && m.med) {
        m.mist = (m.mist || 0) + 1;
        const sant = STED[n.stjal[g.dag - 1]];
        const annet = STED[(n.stjal[g.dag - 1] + 2) % STED.length];
        // Forræderen sier alltid at den var et annet sted; ærlige sier at de sov.
        n.spor[D] = { navn: m.navn, svar: m.forr ? `«Jeg var ved ${annet}.»` : '«Jeg lå i teltet hele natten.»' };
        ev.push(`${m.navn} svarte på spørsmålet ditt.`);
      }
    }
    // nattens tyveri
    let stedet = STED[n.stjal[g.dag - 1]];
    if (kk === 'laas' && sted === stedet) { stedet = STED[(n.stjal[g.dag - 1] + 1) % STED.length]; ev.push('Låsen holdt, så tyven gikk et annet sted.'); }
    const vare = VARE[stedet];
    n.flagg.stedet = stedet;
    if (forr) {
      if (vare === 'mat') f.mat = Math.max(0, f.mat - 1); else if (vare === 'vann') f.vann = Math.max(0, f.vann - 1); else if (vare === 'vaapen') f.vaapen = Math.max(0, f.vaapen - 1); else if (vare === 'våpen') f.vaapen = Math.max(0, f.vaapen - 1); else if (vare === 'moral') f.tillit -= 1; else if (vare === 'medisin') f.medisin = Math.max(0, f.medisin - 1);
      ev.push(`I natt ble det stjålet fra ${stedet.toLowerCase()}.`);
      // Kvartermesterens spor: to navn, den ene er forræderen. Samme to hver gang den skyldige er til stede.
      const uskyldig = n.med.filter((m) => m.med && !m.forr);
      const annen = uskyldig[(g.dag + n.med.indexOf(forr)) % uskyldig.length];
      if (kk === 'vakt' && sted === stedet) n.spor[K] = { sett: [forr.navn, annen.navn].sort() };
      else if (kk === 'vakt') n.spor[K] = { sett: [] };
    } else {
      ev.push('I natt ble ingenting stjålet.');
    }
    // anklage
    if (k === 'jag') {
      const m = n.med.find((q) => q.id === arg);
      if (m && m.med) {
        m.med = false; n.utkastet.push(m.navn);
        if (m.forr) { f.tillit += 2; ev.push(`${m.navn} ble kastet ut. Det var forræderen!`); }
        else { f.tillit -= 2; n.flagg.ro = true; ev.push(`${m.navn} var uskyldig. Alliansen mistet 2 tillit og én rolig natt.`); }
      }
    }
    // trusler: hver tredje dag kommer arenaen
    if (g.dag % 3 === 0) {
      const sk = n.flagg.bygd ? 1 : 2;
      if (f.vaapen >= 1) { f.vaapen -= 1; ev.push('Et angrep ble slått tilbake med et våpen.'); }
      else { alle.forEach((x) => { f.hp[x] -= sk; }); ev.push(`Arenaen slo til og dere hadde ingen våpen (−${sk} liv til begge).`); n.sist = 'angrepet'; }
      n.flagg.bygd = false;
    }
  },
  morgen(n, r, ev, g) {
    const f = n.f, alle = ['a', 'b'];
    f.mat -= 1; f.vann -= 1;
    if (f.mat < 0) { f.mat = 0; alle.forEach((x) => { f.hp[x] -= 1; }); n.sist = 'sult'; ev.push('Sulten tok 1 liv fra begge.'); }
    if (f.vann < 0) { f.vann = 0; alle.forEach((x) => { f.hp[x] -= 1; }); n.sist = 'tørst'; ev.push('Tørsten tok 1 liv fra begge.'); }
    if (f.tillit <= 1) { alle.forEach((x) => { f.hp[x] -= 1; }); n.sist = 'mistillit'; ev.push('Mistilliten i leiren gikk ut over begge (−1 liv).'); }
    f.tillit = klem(f.tillit, 0, 8);
    n.sist = n.sist || '';
  },
  slutt(g, ute) {
    const f = g.f, d = Math.min(g.dag - 1, DAGER);
    const forrNaa = g.med.find((m) => m.forr);
    if (f.hp.a <= 0 || f.hp.b <= 0) return { vinner: 'ingen', tittel: f.hp.a <= 0 && f.hp.b <= 0 ? 'Alliansen gikk under' : 'Alliansen mistet en av sine', tekst: `Dere falt på dag ${d} (${g.sist || 'arenaen'}).` };
    if (f.tillit <= 0) return { vinner: 'ingen', tittel: 'Alliansen falt fra hverandre', tekst: `Tilliten tok slutt på dag ${d}.` };
    if (!ute) return null;
    const avslort = !forrNaa.med;
    const hp = f.hp.a + f.hp.b;
    if (avslort && g.utkastet.length === 1) return { vinner: 'begge', tittel: 'Rett mann på første forsøk', tekst: `Dere kastet ut ${forrNaa.navn}, og det var riktig. Dere overlevde med ${f.hp.a} og ${f.hp.b} liv.` };
    if (avslort) return { vinner: 'begge', tittel: 'Forræderen avslørt', tekst: `${forrNaa.navn} ble avslørt etter å ha kostet ${g.utkastet.length - 1} uskyldige plassen sin.` };
    if (hp >= 14) return { vinner: 'begge', tittel: 'Overlevde uten å vite', tekst: `Dere overlevde, men forræderen var ${forrNaa.navn} hele tiden. Dere avslørte ham ikke.` };
    return { vinner: 'begge', tittel: 'Så vidt', tekst: `Dere kom gjennom, men forræderen var ${forrNaa.navn} hele tiden.` };
  },
  visning(g, s) {
    const f = g.f, tv = s === 'tv';
    const D = dipl(g), over = f.hp.a <= 0 || f.hp.b <= 0 || f.tillit <= 0 || g.dag > DAGER;
    const liv = (x) => stat(`${g.navn[x]} (${x === D ? 'diplomat' : 'kvartermester'})`, `<span class="liv">${hjerter(f.hp[x], HP)}</span>`);
    if (over) return `<div class="stater">${liv('a')}${liv('b')}</div>${over && g.dag > DAGER ? '' : ''}`;
    const dagen = `<div class="gave"><span class="liten">Dag ${g.dag} av ${DAGER}</span><strong>${g.flagg.stedet ? `Sist ble det stjålet fra ${g.flagg.stedet.toLowerCase()}` : 'Ingen tyveri ennå'}</strong><span>Hver tredje dag kommer arenaen med et angrep. Ha et våpen klart eller forsterk leiren.</span></div>`;
    const med = `<ul class="seter">${g.med.map((m) => `<li class="${m.med ? '' : 'ledig'}">${esc(m.navn)}${m.med ? '' : ' (kastet ut)'}</li>`).join('')}</ul>`;
    const forr = tv ? stat('Leiren', `Mat ${f.mat} · Vann ${f.vann}`, `Våpen ${f.vaapen} · Tillit ${f.tillit}/8`) : stat('Leiren', `Mat ${f.mat} · Vann ${f.vann} · Medisin ${f.medisin}`, `Våpen ${f.vaapen} · Tillit ${f.tillit}/8`);
    const sp = !tv && g.spor && g.spor[s] ? (g.spor[s].svar ? `<div class="melding">${esc(g.spor[s].navn)}: ${esc(g.spor[s].svar)}</div>` : g.spor[s].sett && g.spor[s].sett.length ? `<div class="melding">Vakten så ${g.spor[s].sett.map(esc).join(' og ')} ved stedet.</div>` : `<div class="melding">Vakten så ingen ved stedet.</div>`) : '';
    return `${dagen}<div class="stater">${liv('a')}${liv('b')}</div>${forr}${med}${sp}`;
  },
});
