// Alliansen: samarbeid. Dere leder en liten allianse av deltakere mot arenaen. Diplomaten ser hvem som er til å stole på, kvartermesteren ser forrådet.
import { velg, vekta, sjanse, tall, klem, esc, hjerter } from '../kjerne.js';
import { lag, stat, nivaa } from '../dagmotor.js';

const NAVN = ['Mira', 'Jens', 'Sol', 'Brage', 'Ilse', 'Tore', 'Runa', 'Odd'];
const dip = (g) => g.dip;
const kvm = (g) => (g.dip === 'a' ? 'b' : 'a');
const levende = (g) => g.medl.filter((x) => x.lever && !x.ute);

function valg(g, s) {
  const v = [], fl = g.flagg, lev = levende(g);
  if (s === dip(g)) {
    v.push({ id: 'gaver', tekst: 'Dele ut gaver til alliansen', hint: 'Koster mat, gir lojalitet.' });
    v.push({ id: 'snakk', tekst: 'Snakke med hver enkelt', hint: 'Du får et inntrykk. Ikke alltid riktig.' });
    v.push({ id: 'avtale', tekst: 'Forhandle med fiendene', hint: 'Kan minske trusselen, kan også gå galt.' });
    v.push({ id: 'verv', tekst: 'Verve en ny deltaker', hint: 'En til i alliansen, men også en til å mette.' });
    v.push({ id: 'moete', tekst: 'Kalle sammen alle til felles møte', hint: 'Mot opp, men alle hører hva dere planlegger.' });
    if (fl.mistanke) v.push({ id: 'konfronter', tekst: 'Konfrontere den du mistenker', hint: 'Hvis du tar feil, mister du tillit.' });
    if (fl.spion) v.push({ id: 'lur', tekst: 'Sende ut en av dine for å lure fienden', hint: 'Du har noen som kan klare det.' });
    if (lev.some((x) => x.lojal <= 2)) v.push({ id: 'avslutt', tekst: 'Vise en av dem ut av alliansen', hint: 'Den dere velger kan ha vært uskyldig.' });
  } else {
    v.push({ id: 'jakt', tekst: 'Sende ut jegere', hint: 'Mat, men noen kan komme skadd hjem.' });
    v.push({ id: 'vann', tekst: 'Hente vann', hint: 'Trygt og sikkert, men lite.' });
    v.push({ id: 'vaapen', tekst: 'Lage våpen', hint: 'Alliansens styrke øker.' });
    v.push({ id: 'vakt', tekst: 'Sette vakter', hint: 'Beskytter forrådet og leiren.' });
    v.push({ id: 'rasjon', tekst: 'Dele ut ekstra rasjoner', hint: 'Mer mot, mindre mat.' });
    v.push({ id: 'skjul', tekst: 'Gjemme forråd et annet sted', hint: 'Mindre å stjele, men også mindre å bruke.' });
    if (g.f.skjult > 0) v.push({ id: 'hent', tekst: 'Hente det skjulte forrådet', hint: 'Det er trygt hvis ingen har funnet det.' });
    if (fl.spor) v.push({ id: 'spor', tekst: 'Følge sporene fra forrådet', hint: 'Noen har vært der.' });
  }
  return v;
}

function nyTrussel(r, n) {
  return { styrke: tall(r, 2, 4) + Math.floor(n.dag / 4), kanon: n.dag >= 7 };
}

export default lag({
  info: { id: 'alliansen', navn: 'Alliansen', hjelp: 'Samarbeid: bygg en allianse, hold den sammen og unngå svik. En av dem er ikke til å stole på.', lengde: '10 dager · ca. 12 min' },
  dager: 10,
  start(r) {
    const navn = [];
    while (navn.length < 4) { const x = velg(r, NAVN); if (!navn.includes(x)) navn.push(x); }
    const medl = navn.map((nn, i) => ({ id: 'm' + i, navn: nn, lojal: tall(r, 3, 5), styrke: tall(r, 2, 4), lever: true, ute: false, svik: false }));
    medl[Math.floor(r() * medl.length)].svik = true;
    const dip = r() < 0.5 ? 'a' : 'b';
    return { dip, medl, f: { mat: 10, vann: 8, vaapen: 3, mot: 6, skjult: 0, hp: 8 }, flagg: {}, trussel: { styrke: 3, kanon: false }, innsikt: {}, sist: '' };
  },
  sporsmal: (g, s) => (s === dip(g) ? 'Hva gjør du som diplomat?' : 'Hva gjør du som kvartermester?'),
  valg,
  los(n, T, r, ev, g) {
    const f = n.f, fl = n.flagg, D = dip(g), K = kvm(g), td = T[D], tk = T[K];
    const lev = () => levende(n);
    n.innsikt = {};
    fl.vakt = tk === 'vakt';
    // kvartermesteren
    if (tk === 'jakt') {
      const m = tall(r, 1, 4);
      f.mat += m; ev.push(`Jegerne kom hjem med mat (+${m}).`);
      if (sjanse(r, 0.2) && lev().length) { const x = velg(r, lev()); x.styrke = Math.max(1, x.styrke - 1); ev.push(`${x.navn} kom skadd hjem (styrke −1).`); }
    } else if (tk === 'vann') { f.vann += 2; ev.push('Vannet ble hentet (+2).'); }
    else if (tk === 'vaapen') { const v = sjanse(r, 0.8) ? 1 : 0; f.vaapen += v; ev.push(v ? 'Nye våpen er laget (+1).' : 'Materialene holdt ikke. Ingen nye våpen.'); }
    else if (tk === 'vakt') ev.push('Vaktene sto sine poster.');
    else if (tk === 'rasjon') { f.mat -= 1; f.mot += 1; ev.push('Ekstra rasjoner ga mot (+1), men kostet mat.'); }
    else if (tk === 'skjul') { const m = Math.min(3, f.mat); f.mat -= m; f.skjult += m; ev.push(`${m} mat ble gjemt et annet sted.`); }
    else if (tk === 'hent') { f.mat += f.skjult; ev.push(`Dere hentet det skjulte forrådet (+${f.skjult} mat).`); f.skjult = 0; }
    else if (tk === 'spor') {
      const sv = lev().find((x) => x.svik);
      if (sv && sjanse(r, 0.6)) { fl.mistanke = true; n.innsikt[K] = sv.id; ev.push('Sporene peker mot en i alliansen. Du sier ikke hvem, men du har en mistanke.'); }
      else ev.push('Sporene tok slutt i vann.');
      fl.spor = false;
    }
    // diplomaten
    if (td === 'gaver') {
      if (f.mat >= Math.ceil(lev().length / 2)) { f.mat -= Math.ceil(lev().length / 2); lev().forEach((x) => { x.lojal = klem(x.lojal + 1, 0, 6); }); ev.push('Alle fikk en gave. Lojaliteten steg.'); }
      else { f.mat = 0; ev.push('Dere hadde ikke nok mat til alle. Gavene ble knappe.'); lev().forEach((x) => { if (sjanse(r, 0.5)) x.lojal = Math.max(0, x.lojal - 1); }); }
    } else if (td === 'snakk') {
      lev().forEach((x) => { const lugn = sjanse(r, 0.8) ? x.lojal : klem(x.lojal + tall(r, -2, 2), 0, 6); n.innsikt[x.id] = lugn; });
      ev.push('Du hørte på alle. Du har nå et inntrykk av hver enkelt.');
    } else if (td === 'avtale') {
      if (sjanse(r, 0.55)) { n.trussel.styrke = Math.max(1, n.trussel.styrke - 2); ev.push('Fienden ble litt mer forsiktig (trussel −2).'); }
      else { f.mot -= 1; n.trussel.styrke += 1; ev.push('Forhandlingene sprakk. Fienden har fått et nytt syn på dere (trussel +1).'); }
    } else if (td === 'verv') {
      if (lev().length >= 6) ev.push('Dere har ikke plass til flere.');
      else if (sjanse(r, 0.65)) {
        const nytt = { id: 'm' + n.medl.length, navn: velg(r, NAVN.filter((x) => !n.medl.some((y) => y.navn === x)).concat(['Elva'])), lojal: tall(r, 2, 4), styrke: tall(r, 2, 4), lever: true, ute: false, svik: sjanse(r, 0.2) && !n.medl.some((y) => y.svik) };
        n.medl.push(nytt); ev.push(`${nytt.navn} ble med i alliansen.`);
      } else ev.push('Ingen ville bli med i dag.');
    } else if (td === 'moete') { f.mot += 2; ev.push('Et felles møte. Alle er klare (+2 mot).'); if (sjanse(r, 0.3)) { n.trussel.styrke += 1; ev.push('Planene ble hørt. Fienden vet nå mer (trussel +1).'); } }
    else if (td === 'konfronter') {
      const sv = lev().find((x) => x.svik);
      if (sv && sjanse(r, 0.85)) { sv.ute = true; fl.mistanke = false; ev.push(`${sv.navn} innrømmet svik og ble kastet ut. Alliansen pustet ut (+2 mot).`); f.mot += 2; }
      else { lev().forEach((x) => { x.lojal = Math.max(0, x.lojal - 1); }); f.mot -= 1; fl.mistanke = false; ev.push('Dere tok feil. Mistilliten spredte seg (−1 lojalitet, −1 mot).'); }
    } else if (td === 'lur') { n.trussel.styrke = Math.max(1, n.trussel.styrke - 1); fl.spion = false; ev.push('Et lurt bedrag svekket fienden (trussel −1).'); }
    else if (td === 'avslutt') {
      const x = lev().sort((p, q) => p.lojal - q.lojal)[0];
      if (x) { x.ute = true; f.mot -= 1; ev.push(x.svik ? `${x.navn} ble vist ut. Dere hadde rett.` : `${x.navn} ble vist ut. Det var ikke et godt tegn for de andre (−1 mot).`); }
    }
  },
  morgen(n, r, ev, g) {
    const f = n.f, fl = n.flagg, lev = levende(n);
    // sveket
    const sv = lev.find((x) => x.svik);
    if (sv) {
      if (sv.lojal >= 4 && sjanse(r, 0.15)) { sv.lojal -= 1; }
      if (n.dag >= 4 && (sv.lojal <= 2 || sjanse(r, 0.1))) {
        const nv = sjanse(r, 0.5);
        if (fl.vakt && sjanse(r, 0.6)) ev.push(`${sv.navn} prøvde å stjele forrådet, men vaktene så det.`);
        else if (nv) { const t = Math.min(f.mat, 4); f.mat -= t; sv.ute = true; ev.push(t ? `${sv.navn} stakk av med ${t} mat og forlot alliansen.` : `${sv.navn} forlot alliansen i natten.`); f.mot -= 1; }
        else { fl.mistanke = true; fl.spor = true; ev.push('Noe av forrådet er borte. Det finnes spor.'); }
      }
    }
    // lojalitet drifter
    lev.forEach((x) => { if (f.mat < lev.length && sjanse(r, 0.5)) x.lojal = Math.max(0, x.lojal - 1); });
    lev.forEach((x) => { if (x.lojal <= 0 && !x.svik && sjanse(r, 0.5)) { x.ute = true; ev.push(`${x.navn} forlot alliansen i protest.`); } });
    // trusselen kommer
    const t = n.trussel;
    const forsvar = levende(n).reduce((s, x) => s + x.styrke, 0) + f.vaapen * 2 + (fl.vakt ? 3 : 0) + f.mot * 0.5 + r() * 4;
    const angrep = t.styrke * 3 + r() * 4;
    f.mat -= Math.ceil(levende(n).length / 2); f.vann -= 1 + (n.dag % 2);
    if (f.mat < 0) { f.hp -= 1; f.mat = 0; n.sist = 'sult'; f.mot -= 1; ev.push('Maten tok slutt. Alliansen svekkes (−1 liv, −1 mot).'); }
    if (f.vann < 0) { f.hp -= 1; f.vann = 0; n.sist = 'tørst'; ev.push('Vannet tok slutt (−1 liv).'); }
    if (n.dag % 2 === 0 || t.kanon) {
      if (forsvar >= angrep) { ev.push('Et angrep kom, men alliansen holdt stand.'); f.mot += 1; }
      else {
        const skade = forsvar >= angrep - 3 ? 1 : 2; f.hp -= skade; n.sist = 'et angrep'; f.mot -= 1;
        const x = levende(n).sort(() => r() - 0.5)[0];
        if (x && sjanse(r, 0.3 + skade * 0.1)) { x.lever = false; ev.push(`Et angrep rammet alliansen (−${skade} liv). ${x.navn} falt.`); } else ev.push(`Et angrep rammet alliansen (−${skade} liv).`);
      }
    }
    if (sjanse(r, 0.3)) { const k = velg(r, ['mat', 'vann', 'vaapen']); f[k] += 1; ev.push(`Noen la igjen ${k === 'vaapen' ? 'våpen' : k} ved leiren (+1).`); }
    if (sjanse(r, 0.1) && !fl.spion && lev.length) { fl.spion = true; ev.push('En av dere viser seg å være god til å lure fienden.'); }
    f.mot = klem(f.mot, 0, 8);
    n.trussel = nyTrussel(r, { dag: g.dag + 1 });
    n.trussel.styrke = Math.max(1, Math.min(8, Math.round((t.styrke + n.trussel.styrke) / 2)));
  },
  slutt(g, ute) {
    const f = g.f, d = Math.min(g.dag - 1, 10), l = levende(g);
    if (f.hp <= 0) return { vinner: 'ingen', tittel: 'Alliansen falt', tekst: `Alliansen brøt sammen på dag ${d} (${g.sist || 'arenaen'}).` };
    if (!l.length) return { vinner: 'ingen', tittel: 'Ingen igjen', tekst: `Alle medlemmene er borte. Dere sto alene på dag ${d}.` };
    if (f.mot <= 0) return { vinner: 'ingen', tittel: 'Mistilliten vant', tekst: `Alliansen ble borte på dag ${d}, ikke fra fiendene, men fra hverandre.` };
    if (!ute) return null;
    const sv = g.medl.find((x) => x.svik);
    const svikOk = sv && (sv.ute || !sv.lever);
    if (l.length >= 4 && f.mot >= 5) return { vinner: 'begge', tittel: 'En familie', tekst: `Alliansen er intakt etter ti dager. ${l.length} er igjen og motet er høyt.` };
    if (svikOk) return { vinner: 'begge', tittel: 'Svikeren avslørt', tekst: `Dere overlevde, og svikeren ble funnet. ${l.length} står igjen.` };
    if (sv && !svikOk) return { vinner: 'begge', tittel: 'Svik i kulissene', tekst: `Dere overlevde, men ${sv.navn} var hele tiden en risiko. Dere var heldige.` };
    return { vinner: 'begge', tittel: 'Overlevde sammen', tekst: `${l.length} står igjen etter ti dager.` };
  },
  visning(g, s) {
    const f = g.f, tv = s === 'tv', d = s === dip(g), k = s === kvm(g);
    const lev = levende(g);
    const rader = lev.map((x) => {
      const dd = d ? (g.innsikt[x.id] != null ? `inntrykk ${g.innsikt[x.id]}/6` : 'ukjent lojalitet') : '';
      const kk = k ? `styrke ${x.styrke}` : '';
      return `<li class="inne"><span class="prikk"></span>${esc(x.navn)}${tv ? '' : ` (${[dd, kk].filter(Boolean).join(', ')})`}</li>`;
    }).join('');
    const trussel = `<div class="gave"><span class="liten">Dag ${Math.min(g.dag, 10)} av 10</span><strong>Fienden har styrke ${g.trussel.styrke}</strong><span>${g.dag % 2 === 0 || g.trussel.kanon ? 'Et angrep er ventet i kveld.' : 'Ingen angrep ventet i kveld.'}</span></div>`;
    const status = tv ? stat('Alliansen', `${lev.length} medlemmer`, 'Mobilene viser tallene.')
      : k ? stat('Forrådet (du ser alt)', `Mat: <strong>${f.mat}</strong> · Vann: <strong>${f.vann}</strong>`, `Våpen: <strong>${f.vaapen}</strong>${f.skjult ? ` · Gjemt: ${f.skjult}` : ''}`, `Mot: <strong>${f.mot}</strong> · Liv: <strong>${f.hp}</strong>`)
      : stat('Forrådet (du gjetter)', `Mat: ${nivaa(f.mat)}`, `Vann: ${nivaa(f.vann)}`, `Mot: ${f.mot <= 2 ? 'lavt' : f.mot <= 5 ? 'greit' : 'høyt'}`);
    return `${trussel}<div class="stater">${status}</div><ul class="seter">${rader}</ul>${g.flagg.mistanke && !tv ? '<p class="liten">Noe stemmer ikke i alliansen.</p>' : ''}`;
  },
});
