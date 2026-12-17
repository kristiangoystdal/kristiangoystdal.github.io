// Arenaen: 24 deltakere, 2–8 av dem er dere. Du starter alliert med distriktet ditt og kan alliere deg med flere. Spilles som en historie: du velger hva du gjør, alle andre flytter på seg samtidig.
// Ingen terninger i kamp. Du ser bare stedet du står på (kikkert viser nabostedene) og går ett sted om gangen (løpesko to).
// Rekkefølgen i en runde: angrep fra dere, så svar fra de andre, så flytting. Derfor får du alltid reagere før noen slår deg.
import { rng, velg, annen, esc, kopi, hjerter } from '../kjerne.js';
import { SCENER, FOLGER } from './historier.js?v=20';

export const info = { id: 'arenaen', navn: 'Arenaen', hjelp: '24 deltakere, 2–8 spillere. Hold sammen med distriktet, bygg allianser og bli den siste.', lengde: 'ca. 15 min' };

const HP = 14;
const TORST = 4; // runder uten vann før det koster liv
const SIDERUNDE = 19; // etter dette tar arenaen liv overalt
const GRUPPE = 4; // største allianse
export const SETER = 'abcdefgh'.split('');

// Kartet er 19 sekskanter. x og y er midten av ruta, i prosent. Naboer er rutene som ligger inntil.
const sted = (navn, kort, rad, x, tekst, mer = {}) => ({ navn, kort, x, y: 12.5 + rad * 18.75, tekst, ...mer });
export const STEDER = {
  gran: sted('Granskogen', 'Gran', 0, 30, 'Gamle graner står tett. Barnålene demper alle skritt.', { skog: true }),
  foss: sted('Fossen', 'Foss', 0, 50, 'Vannet dundrer så høyt at du ikke hører noen komme.', { vann: true }),
  ur: sted('Steinura', 'Ur', 0, 70, 'Store, løse steiner som vipper under føttene.'),
  dyp: sted('Dypskogen', 'Dypskog', 1, 20, 'Så mørkt at du knapt ser hånden foran deg.', { skog: true }),
  skog: sted('Skogen', 'Skog', 1, 40, 'Tette graner. Et vepsebol henger lavt i en gren.', { skog: true, veps: true }),
  fjell: sted('Fjellet', 'Fjell', 1, 60, 'Bratte knauser med utsikt over hele arenaen.', { hoyde: true }),
  topp: sted('Toppen', 'Topp', 1, 80, 'Det høyeste punktet. Vinden river i klærne.', { hoyde: true }),
  myr: sted('Myra', 'Myr', 2, 10, 'Bløt mose og brune vannhull.', { vann: true }),
  lund: sted('Bjørkelunden', 'Lund', 2, 30, 'Lyse bjørker med god plass mellom stammene.', { skog: true }),
  midt: sted('Overflødighetshornet', 'Hornet', 2, 50, 'Det gylne hornet står midt på en åpen slette. Alle kan se deg her.'),
  klippe: sted('Klippene', 'Klippe', 2, 70, 'En smal hylle med utsikt til alle kanter.', { hoyde: true }),
  hule: sted('Hulene', 'Hule', 2, 90, 'Kjølige ganger. Her kan du hvile ordentlig.', { hvile: true }),
  elv: sted('Elva', 'Elv', 3, 20, 'En stri elv med steinete bredder.', { vann: true }),
  vann: sted('Innsjøen', 'Innsjø', 3, 40, 'Klart vann og siv langs bredden.', { vann: true }),
  eng: sted('Enga', 'Eng', 3, 60, 'Høyt gress som bølger i vinden.'),
  ruin: sted('Ruinene', 'Ruiner', 3, 80, 'Sammenraste murer. Gode steder å legge en felle.', { ruin: true }),
  sump: sted('Sumpen', 'Sump', 4, 30, 'Stillestående vann og skyer av mygg.', { vann: true }),
  aaker: sted('Åkeren', 'Åker', 4, 50, 'Gule aks som rekker deg til skuldrene.'),
  gruve: sted('Gruva', 'Gruve', 4, 70, 'En forlatt gruvegang, tørr og lun.', { hvile: true }),
};
const NABO = Object.fromEntries(Object.entries(STEDER).map(([k, a]) => [k, Object.keys(STEDER).filter((o) => {
  const dx = Math.abs(a.x - STEDER[o].x), dy = Math.abs(a.y - STEDER[o].y);
  return (dy === 0 && dx === 20) || (dy === 18.75 && dx === 10);
})]));
// Arenaen krymper utenfra og inn: stedene stenges i denne runden, varslet to runder før.
const STENGES = Object.fromEntries([[7, 'gran foss ur dyp topp hule'], [10, 'myr elv ruin sump aaker gruve'], [13, 'skog fjell klippe'], [16, 'lund vann eng']]
  .flatMap(([runde, l]) => l.split(' ').map((k) => [k, runde])));

export const TING = {
  kniv: { navn: 'Kniv', skade: 1, hva: 'slår 3' },
  bue: { navn: 'Bue', skade: 2, hva: 'slår 4, og skyter til nabosteder du ser' },
  sverd: { navn: 'Sverd', skade: 3, hva: 'slår 5' },
  kikkert: { navn: 'Kikkert', hva: 'du ser nabostedene' },
  sko: { navn: 'Løpesko', hva: 'du kan gå to steder' },
  flaske: { navn: 'Vannflaske', hva: 'holder dobbelt så lenge uten vann' },
  mat: { navn: 'Mat', hva: 'spis for +3 liv', bruk: 3 },
  medisin: { navn: 'Medisin', hva: 'bruk for +6 liv', bruk: 6 },
};
const VAPEN = ['sverd', 'bue', 'kniv'];

const NAVN = ['Marvel', 'Glimra', 'Cato', 'Klara', 'Rev', 'Tresk', 'Rue', 'Mira', 'Jens', 'Sol', 'Brage', 'Ilse', 'Tore', 'Fenris', 'Kaja', 'Rune', 'Vilde', 'Odd', 'Nora', 'Ask', 'Eira', 'Bjarne'];
const TYPE = { jeger: 'jeger', redd: 'forsiktig', sanker: 'sanker' };

const lever = (g) => g.n.filter((x) => x.hp > 0);
const seter = (g) => Object.keys(g.p);
const levende = (g) => seter(g).filter((s) => g.p[s].hp > 0);
export const igjen = (g) => lever(g).length + levende(g).length;
/** NPC-ene som går sammen med spilleren. */
const folge = (g, s) => lever(g).filter((x) => x.led === s);
const gruppe = (g, al) => lever(g).filter((x) => x.al === al).length + levende(g).filter((s) => g.p[s].al === al).length;
/** Alle som lever er i samme allianse. */
const bareOss = (g) => new Set([...lever(g).map((x) => x.al), ...levende(g).map((s) => g.p[s].al)]).size === 1;
const har = (p, t) => (p.ting[t] || 0) > 0;
const vapen = (p) => VAPEN.find((t) => har(p, t));
/** Det som kan brukes opp kan du ha flere av. Resten trenger du bare én av. */
const nyttig = (p, t) => !!TING[t].bruk || !har(p, t);
export const styrke = (p) => 2 + (vapen(p) ? TING[vapen(p)].skade : 0);
const stengt = (g, st, runde = g.runde) => STENGES[st] !== undefined && runde >= STENGES[st];
const torstGrense = (p) => (har(p, 'flaske') ? TORST * 2 : TORST);

function avstand(fra, til) {
  if (fra === til) return 0;
  const sett = new Set([fra]);
  let ko = [fra];
  for (let d = 1; ko.length; d++) {
    const neste = [];
    for (const k of ko) for (const n of NABO[k]) {
      if (n === til) return d;
      if (!sett.has(n)) { sett.add(n); neste.push(n); }
    }
    ko = neste;
  }
  return 99;
}

export function serSted(g, s, st) {
  const p = g.p[s];
  return st === p.st || g.speid[s] || (har(p, 'kikkert') && NABO[p.st].includes(st));
}
/** Brann ses over hele arenaen. Andre farer merkes bare på stedet og nabostedene (eller når du speider). */
const kjennerFare = (g, s) => !!g.fare && (g.fare.overalt || (!!g.p[s] && g.p[s].hp > 0 && (serSted(g, s, g.fare.st) || NABO[g.p[s].st].includes(g.fare.st))));
/** En annen spiller, hvis du kan se hvor hen er. */
function serSpiller(g, s, o) {
  const m = g.p[o];
  if (o === s || m.hp <= 0) return false;
  return m.al === g.p[s].al || (!m.gjemt && serSted(g, s, m.st));
}
const herNpc = (g, st) => lever(g).filter((x) => x.st === st);
/** NPC-er på stedet som ikke er i alliansen din. */
const fremmede = (g, s, st = g.p[s].st) => herNpc(g, st).filter((x) => x.al !== g.p[s].al && !(x.led && g.p[x.led].gjemt));
const slag = (g, s) => styrke(g.p[s]) + folge(g, s).filter((x) => x.st === g.p[s].st).reduce((t, x) => t + x.s, 0);

// ---------- oppsett ----------
export function ny(seed, navn, opt = {}) {
  const r = rng(seed);
  const stokk = (l) => l.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const ids = SETER.filter((s) => navn[s]);
  // distriktene trekkes: enten hvert sitt, eller to og to (da trekkes også hvem som havner sammen)
  const trukket = stokk(Array.from({ length: 12 }, (_, i) => i + 1));
  const dist = Object.fromEntries(stokk(ids).map((s, i) => [s, trukket[opt.par ? Math.floor(i / 2) : i]]));
  const plasser = [];
  for (let d = 1; d <= 12; d++) {
    const tatt = ids.filter((s) => dist[s] === d).length;
    for (let k = tatt; k < 2; k++) plasser.push(d);
  }
  // distrikt 1 og 2 er karrierene: alltid jegere, og allierte til feltet blir lite
  const typer = stokk([...Array(3).fill('jeger'), ...Array(9).fill('redd'), ...Array(8).fill('sanker')]);
  const nv = stokk(NAVN);
  let ti = 0;
  const n = plasser.map((d, i) => {
    const t = d <= 2 ? 'jeger' : typer[ti++ % typer.length];
    const med = ids.find((s) => dist[s] === d);
    // en distriktspartner er en god alliert
    const sty = med ? 3 : t === 'jeger' ? 3 : t === 'sanker' ? 2 : 1;
    const hp = med ? 7 : t === 'jeger' ? 6 : 4;
    return { n: nv[i], d, t, s: sty, hp, st: 'midt', al: med ? 'd' + d : d <= 2 ? 'K' : 'd' + d, led: med || null };
  });
  const loot = Object.fromEntries(Object.entries({
    midt: 'sverd medisin bue sverd', gran: 'bue', foss: 'mat medisin', ur: 'sverd', dyp: 'bue medisin', skog: 'mat kniv mat',
    fjell: 'kikkert mat', topp: 'bue kikkert', myr: 'mat sko', lund: 'mat kniv', klippe: 'kniv mat', hule: 'medisin kniv',
    elv: 'mat kikkert', vann: 'flaske mat', eng: 'sko mat', ruin: 'sverd mat', sump: 'medisin', aaker: 'mat mat kniv', gruve: 'sverd flaske',
  }).map(([k, l]) => [k, stokk(l.split(' '))]));
  const p = {}, priv = {}, speid = {};
  ids.forEach((s) => { p[s] = { st: 'midt', hp: HP, ting: {}, torst: 0, gjemt: false, drept: 0, d: dist[s], al: 'd' + dist[s] }; priv[s] = []; speid[s] = false; });
  return { seed, navn, runde: 0, p, n, loot, felle: {}, brukt: {}, speid, priv, fallne: [], fare: null, skjerm: null, plass: {}, scene: {}, sett: {}, minne: {}, karrierer: true };
}
export const hvem = (g) => levende(g);

// ---------- valgene ----------
const START = [
  { id: 'start:sverd', tekst: 'Løp inn til hornet og grip et sverd', hint: 'Du får sverd, men må slåss deg ut: −4 liv.', st: 'midt', ting: ['sverd'], skade: 4 },
  { id: 'start:sekk', tekst: 'Løp inn til hornet og ta en sekk', hint: 'Medisin, mat og kniv: −3 liv.', st: 'midt', ting: ['medisin', 'mat', 'kniv'], skade: 3 },
  { id: 'start:skog', tekst: 'Løp til skogen', hint: 'Trygt. Du finner en kniv på veien.', st: 'skog', ting: ['kniv'], skade: 0 },
  { id: 'start:vann', tekst: 'Løp til innsjøen', hint: 'Trygt. Vann og en vannflaske.', st: 'vann', ting: ['flaske'], skade: 0 },
  { id: 'start:fjell', tekst: 'Løp opp i fjellet', hint: 'Trygt. Du får med deg en kikkert.', st: 'fjell', ting: ['kikkert'], skade: 0 },
  { id: 'start:eng', tekst: 'Løp ut på enga', hint: 'Trygt. Du får med deg løpesko.', st: 'eng', ting: ['sko'], skade: 0 },
];

/** Om en NPC vil bli med deg, og hva det koster. */
function svar(g, s, x) {
  const p = g.p[s];
  if (x.led) return { ja: false, hvorfor: `Går allerede sammen med ${g.navn[x.led]}.` };
  if (gruppe(g, p.al) >= GRUPPE) return { ja: false, hvorfor: `Alliansen er full (${GRUPPE}).` };
  if (x.t === 'jeger') return styrke(p) >= 5 ? { ja: true, hvorfor: 'Jegeren respekterer våpenet ditt.' } : { ja: false, hvorfor: 'Jegere blir bare med en som slår 5 (sverd).' };
  if (x.t === 'sanker') return har(p, 'mat') ? { ja: true, mat: true, hvorfor: 'Koster 1 mat.' } : { ja: false, hvorfor: 'Vil ha mat for å bli med.' };
  return p.drept < 2 ? { ja: true, hvorfor: 'Søker beskyttelse og sier ja.' } : { ja: false, hvorfor: 'Tør ikke, du har tatt ut for mange.' };
}
function malTekst(g, s, navn, hp, tilbake) {
  const sk = slag(g, s);
  const hjelp = sk > styrke(g.p[s]) ? ' med allierte' : '';
  return sk >= hp ? `Dere slår ${sk}${hjelp} og ${navn} har ${hp} liv: ${navn} faller.` : `Dere slår ${sk}${hjelp}, ${navn} har ${hp} liv. Svaret er ${tilbake}.`;
}

export function valg(g, s) {
  if (g.runde === 0) return START.map((o) => ({ ...o, grp: 'Gongen går. Hva gjør du?' }));
  const sc = sceneFor(g, s);
  if (sc) return sc.valg.map(([tekst, hint], i) => ({ grp: 'Hva gjør du?', id: 'story:' + i, tekst: fyll(tekst, sc.navn), hint: fyll(hint, sc.navn) }));
  const p = g.p[s], v = [];
  const her = fremmede(g, s);
  const andre = levende(g).filter((o) => o !== s && serSpiller(g, s, o));

  her.forEach((x) => {
    const flere = !p.gjemt && her.some((q) => q !== x && q.t === 'jeger') ? ' En annen jeger her kan også slå.' : '';
    v.push({ grp: 'Her hos deg', id: 'slaa:' + x.n, tekst: `Angrip ${x.n} (distrikt ${x.d})`, hint: malTekst(g, s, x.n, x.hp, x.s) + flere });
    const sv = svar(g, s, x);
    v.push({ grp: 'Her hos deg', id: 'spor:' + x.n, tekst: `Be ${x.n} bli med deg`, hint: sv.hvorfor, av: !sv.ja });
  });
  andre.filter((o) => g.p[o].st === p.st).forEach((o) => {
    const venn = g.p[o].al === p.al;
    if (!venn) v.push({ grp: 'Her hos deg', id: 'allier:' + o, tekst: `Foreslå allianse med ${g.navn[o]}`, hint: gruppe(g, p.al) + gruppe(g, g.p[o].al) > GRUPPE ? `Blir for stor allianse (maks ${GRUPPE}).` : 'Gjelder hvis dere velger hverandre i samme runde.', av: gruppe(g, p.al) + gruppe(g, g.p[o].al) > GRUPPE });
    v.push({ grp: venn ? 'Svik' : 'Her hos deg', id: 'slaa:@' + o, tekst: venn ? `Svik ${g.navn[o]}` : `Angrip ${g.navn[o]}`, hint: malTekst(g, s, g.navn[o], g.p[o].hp, `${styrke(g.p[o])} hvis ${g.navn[o]} slår tilbake`) });
  });
  if (bareOss(g)) herNpc(g, p.st).forEach((x) => v.push({ grp: 'Svik', id: 'slaa:' + x.n, tekst: `Svik ${x.n}`, hint: `Du slår ${styrke(p)}, ${x.n} har ${x.hp} liv.` }));
  if (har(p, 'bue')) {
    NABO[p.st].filter((st) => serSted(g, s, st)).forEach((st) => {
      fremmede(g, s, st).forEach((x) => v.push({ grp: 'Skyt med buen', id: 'skyt:' + x.n, tekst: `Skyt ${x.n} i ${STEDER[st].kort.toLowerCase()}`, hint: `Du slår ${styrke(p)}, ${x.n} har ${x.hp} liv. Ingen svar.` }));
      andre.filter((o) => g.p[o].st === st && g.p[o].al !== p.al).forEach((o) => v.push({ grp: 'Skyt med buen', id: 'skyt:@' + o, tekst: `Skyt ${g.navn[o]} i ${STEDER[st].kort.toLowerCase()}`, hint: `Du slår ${styrke(p)}, ${g.navn[o]} har ${g.p[o].hp} liv.` }));
    });
  }

  const rekke = har(p, 'sko') ? 2 : 1;
  const farlig = her.some((x) => x.t === 'jeger') ? ' Jegeren her rekker et halvt slag etter deg.' : '';
  Object.keys(STEDER).filter((st) => st !== p.st && avstand(p.st, st) <= rekke && !stengt(g, st, g.runde)).forEach((st) => {
    const merk = [];
    if (STEDER[st].vann) merk.push('vann');
    if (serSted(g, s, st)) { const l = fremmede(g, s, st); merk.push(l.length ? `der er ${l.map((x) => x.n).join(', ')}` : 'ingen fiender å se'); }
    if (kjennerFare(g, s) && g.fare.st === st) merk.push(`⚠ ${g.fare.navn} slår til nå`);
    if (g.skjerm && g.skjerm.st === st) merk.push('🪂 fallskjerm');
    if (stengt(g, st, g.runde + 1)) merk.push('⚠ stenger nå');
    v.push({ grp: 'Gå til', id: 'ga:' + st, tekst: STEDER[st].navn, hint: (merk.join(' · ') + farlig).trim() });
  });

  const g2 = 'Bli her';
  if (g.skjerm && g.skjerm.st === p.st) v.push({ grp: g2, id: 'skjerm', tekst: 'Åpne fallskjermen', hint: 'Gaven fra sponsorene.' });
  if (g.loot[p.st].some((t) => nyttig(p, t))) v.push({ grp: g2, id: 'let', tekst: 'Let etter utstyr', hint: 'Det ligger noe her.' });
  if (!p.gjemt) v.push({ grp: g2, id: 'gjem', tekst: 'Gjem deg', hint: 'Ingen jegere finner deg, og du er usynlig neste runde.' });
  Object.keys(TING).filter((t) => TING[t].bruk && har(p, t) && p.hp < HP).forEach((t) => v.push({ grp: g2, id: 'bruk:' + t, tekst: t === 'mat' ? 'Spis' : 'Bruk medisinen', hint: `+${TING[t].bruk} liv.` }));
  if (STEDER[p.st].veps && !g.brukt.veps && her.length) v.push({ grp: g2, id: 'veps', tekst: 'Slipp ned vepsebolet', hint: 'Alle utenfor alliansen din her tar 4 skade. Du tar 1.' });
  if (STEDER[p.st].hoyde) v.push({ grp: g2, id: 'speid', tekst: 'Klatre til toppen og speid', hint: 'Du ser hele arenaen neste runde.' });
  if (STEDER[p.st].ruin && !g.felle[p.st]) v.push({ grp: g2, id: 'felle', tekst: 'Legg en felle', hint: 'Neste fiende som kommer hit tar 5 skade.' });
  v.push({ grp: g2, id: 'hvil', tekst: 'Hvil', hint: STEDER[p.st].hvile ? '+3 liv i ly her.' : '+1 liv.' });
  return v;
}

// ---------- en runde ----------
export function avgjor(g, trekk) {
  const res = enRunde(g, trekk);
  if (levende(res.g).length) return res;
  let n = res.g;
  while (igjen(n) > 1) n = enRunde(n, {}).g;
  const x = lever(n)[0];
  res.hendelser.push(`🏆 ${x.n} fra distrikt ${x.d} vant arenaen.`);
  return { g: n, hendelser: res.hendelser };
}
function enRunde(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const S = levende(g);
  const priv = Object.fromEntries(seter(g).map((s) => [s, []]));
  const r = rng(g.seed * 31 + g.runde * 977 + 3);
  const T = {};
  S.forEach((s) => {
    const k = trekk[s] && trekk[s].id;
    const lov = valg(g, s).some((o) => o.id === k && !o.av);
    T[s] = lov ? k : g.runde === 0 ? 'start:skog' : 'hvil';
  });
  const nv = (s) => n.navn[s];
  const fall = (x, hvordan) => {
    x.hp = 0;
    n.fallne.push(x.n);
    ev.push(`💥 Kanonskudd: ${x.n} fra distrikt ${x.d}${hvordan ? ' ' + hvordan : ''}.`);
    seter(n).filter((s) => n.p[s].al === x.al && n.p[s].hp > 0).forEach((s) => priv[s].push(`Du mistet ${x.n} fra alliansen.`));
  };
  const skadNpc = (x, v, hvordan) => { if (x.hp <= 0) return false; x.hp -= v; if (x.hp <= 0) { fall(x, hvordan); return true; } return false; };
  const skad = (s, v, hva) => { if (v <= 0 || n.p[s].hp <= 0) return; n.p[s].hp -= v; n.p[s].sist = hva; priv[s].push(`−${v} liv: ${hva}.`); };
  /** Et slag mot spilleren. En alliert ved siden av med mer liv tar støyten. */
  const mot = (s, v, hva) => {
    if (v <= 0) return;
    if (v >= 3) v -= 1; // hardere slag svekkes litt: det skal ikke gå fort å dø
    const vakt = folge(n, s).filter((x) => x.st === g.p[s].st && x.hp > n.p[s].hp).sort((a, b) => b.hp - a.hp)[0];
    if (!vakt) return skad(s, v, hva);
    priv[s].push(`${vakt.n} tok imot slaget for deg (−${v}).`);
    skadNpc(vakt, v, 'mens hen forsvarte en alliert');
  };
  const nyAllianse = (s, al) => { folge(n, s).forEach((x) => { x.al = al; }); n.p[s].al = al; };

  const verktoy = { skad, skadNpc, priv, ev };
  if (g.runde === 0) {
    S.forEach((s) => {
      const v = START.find((o) => o.id === T[s]);
      const p = n.p[s];
      p.st = v.st;
      folge(n, s).forEach((x) => { x.st = v.st; });
      v.ting.forEach((t) => { p.ting[t] = 1; });
      priv[s].push(`Du fikk: ${v.ting.map((t) => TING[t].navn.toLowerCase()).join(', ')}.`);
      skad(s, v.skade, 'kampen ved hornet');
    });
    // blodbadet: noen av dem som løp inn faller, resten sprer seg distriktsvis
    const offer = n.n.filter((x) => x.t !== 'jeger' && !x.led).map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).slice(0, 7).map((x) => x[1]);
    offer.forEach((x) => { x.hp = 0; n.fallne.push(x.n); });
    ev.push(`Blodbadet ved hornet: ${offer.length} kanonskudd (${offer.map((x) => x.n).join(', ')}).`);
    const ute = Object.keys(STEDER).filter((k) => k !== 'midt');
    const hjem = { K: 'midt' };
    lever(n).filter((x) => !x.led).forEach((x) => { hjem[x.al] = hjem[x.al] || velg(r, ute); x.st = hjem[x.al]; });
  } else {
    // 1) angrep: alt regnes ut fra hvordan det sto da dere valgte
    const angrepet = new Map(); // navn -> spillere som slo
    S.forEach((s) => {
      const [k, mal] = T[s].split(':');
      if ((k !== 'slaa' && k !== 'skyt') || mal[0] === '@') return;
      if (!angrepet.has(mal)) angrepet.set(mal, []);
      angrepet.get(mal).push({ s, naer: k === 'slaa' });
    });
    angrepet.forEach((fra, mal) => {
      const x = n.n.find((q) => q.n === mal);
      if (!x) return;
      // svik mot en NPC i egen allianse
      fra.filter((f) => n.p[f.s].al === x.al).forEach((f) => { x.led = null; x.al = 'x' + x.n; priv[f.s].push(`Du sviktet ${mal}.`); });
      const sum = fra.reduce((t, f) => t + (f.naer ? slag(g, f.s) : styrke(g.p[f.s])), 0);
      fra.forEach((f) => priv[f.s].push(`Du angrep ${mal}.`));
      if (skadNpc(x, sum, '')) fra.forEach((f) => { n.p[f.s].drept++; priv[f.s].push(`${mal} falt.`); });
      else fra.filter((f) => f.naer).forEach((f) => mot(f.s, x.s, `${mal} slo tilbake`));
    });
    S.forEach((s) => {
      const [k, mal] = T[s].split(':');
      if ((k !== 'slaa' && k !== 'skyt') || mal[0] !== '@') return;
      const o = mal.slice(1);
      if (n.p[s].al === n.p[o].al) { nyAllianse(s, 'x' + s + g.runde); ev.push(`🗡 ${nv(s)} sviktet ${nv(o)}!`); }
      let sk = k === 'slaa' ? slag(g, s) : styrke(g.p[s]);
      if (T[o].startsWith('ga:')) sk = Math.ceil(sk / 2);
      mot(o, sk, `${nv(s)} ${k === 'skyt' ? 'skjøt deg' : 'angrep deg'}`);
      priv[s].push(`Du traff ${nv(o)} (${sk}).`);
    });
    // allianser mellom spillere: begge må velge hverandre
    S.forEach((s) => {
      const [k, o] = T[s].split(':');
      if (k !== 'allier') return;
      if (T[o] !== 'allier:' + s) { priv[o].push(`${nv(s)} foreslo en allianse.`); return; }
      if (n.p[s].al === n.p[o].al || gruppe(n, n.p[s].al) + gruppe(n, n.p[o].al) > GRUPPE) return;
      nyAllianse(o, n.p[s].al);
      ev.push(`🤝 ${nv(s)} og ${nv(o)} har slått seg sammen.`);
    });
    // verving av NPC-er
    S.forEach((s) => {
      const [k, mal] = T[s].split(':');
      if (k !== 'spor') return;
      const x = n.n.find((q) => q.n === mal);
      if (!x || x.hp <= 0) return;
      if (x.led || x.al === n.p[s].al) { priv[s].push(`${mal} har allerede valgt side.`); return; }
      const sv = svar(n, s, x);
      if (!sv.ja) { priv[s].push(`${mal} sa nei. ${sv.hvorfor}`); return; }
      if (sv.mat) n.p[s].ting.mat--;
      x.al = n.p[s].al; x.led = s;
      priv[s].push(`${mal} ble med deg og slår sammen med deg.`);
    });

    // 2) fremmede jegere som står hos deg og ikke ble angrepet, slår
    const slatt = new Set();
    S.forEach((s) => {
      if (T[s] === 'gjem' || g.p[s].gjemt) return;
      const jeger = fremmede(n, s, g.p[s].st).filter((x) => x.t === 'jeger' && !angrepet.has(x.n) && !slatt.has(x.n)).sort((a, b) => b.s - a.s)[0];
      if (!jeger) return;
      slatt.add(jeger.n);
      const flyktet = T[s].startsWith('ga:');
      mot(s, flyktet ? Math.floor(jeger.s / 2) : jeger.s, flyktet ? `${jeger.n} traff deg da du løp` : `${jeger.n} angrep deg`);
    });

    // 3) dine andre handlinger
    S.forEach((s) => {
      const p = n.p[s];
      const [k, arg] = T[s].split(':');
      p.gjemt = false;
      n.speid[s] = false;
      if (p.hp <= 0) return;
      if (k === 'ga') { p.st = arg; priv[s].push(`Du gikk til ${STEDER[arg].navn.toLowerCase()}.`); if (n.felle[arg] && n.p[n.felle[arg]].al !== p.al) { delete n.felle[arg]; skad(s, 5, 'en felle'); } }
      else if (k === 'let') { const i = n.loot[p.st].findIndex((x) => nyttig(p, x)); const t = i < 0 ? null : n.loot[p.st].splice(i, 1)[0]; if (t) { p.ting[t] = (p.ting[t] || 0) + 1; priv[s].push(`Du fant ${TING[t].navn.toLowerCase()}: ${TING[t].hva}.`); } else priv[s].push('Noen kom deg i forkjøpet.'); }
      else if (k === 'gjem') { p.gjemt = true; priv[s].push('Du gjemte deg.'); }
      else if (k === 'bruk' && har(p, arg)) { p.ting[arg]--; p.hp = Math.min(HP, p.hp + TING[arg].bruk); priv[s].push(`+${TING[arg].bruk} liv.`); }
      else if (k === 'hvil') { p.hp = Math.min(HP, p.hp + (STEDER[p.st].hvile ? 3 : 1)); priv[s].push('Du hvilte.'); }
      else if (k === 'speid') { n.speid[s] = true; priv[s].push('Fra toppen ser du alle.'); }
      else if (k === 'felle') { n.felle[p.st] = s; priv[s].push('Fellen er lagt.'); }
      else if (k === 'story') historie(n, s, +arg, verktoy);
      else if (k === 'veps') {
        n.brukt.veps = true;
        fremmede(n, s).forEach((x) => skadNpc(x, 4, 'av vepsene'));
        levende(n).filter((o) => o !== s && n.p[o].st === p.st && n.p[o].al !== p.al).forEach((o) => skad(o, 4, 'vepsene'));
        skad(s, 1, 'vepsene');
      } else if (k === 'skjerm' && n.skjerm && n.skjerm.st === p.st) {
        const t = n.skjerm.t;
        p.ting[t] = (p.ting[t] || 0) + 1;
        if (t === 'medisin') p.hp = HP;
        priv[s].push(`Fallskjermen: ${TING[t].navn.toLowerCase()}${t === 'medisin' ? ' (du er helt frisk igjen)' : ''}.`);
        ev.push('🪂 Noen tok fallskjermen.');
        n.skjerm = null;
      } else if (k === 'skjerm') priv[s].push('Noen kom deg i forkjøpet.');
      if (k !== 'story') kanskjeFolge(n, s, k === 'skyt' ? 'slaa' : k, verktoy);
      // alliansen din går der du går
      folge(n, s).forEach((x) => { x.st = p.st; });
    });

    flyttNpc(n, r);
    // feller mot NPC-ene
    Object.keys(n.felle).forEach((st) => {
      const eier = n.felle[st];
      const x = herNpc(n, st).find((q) => q.al !== n.p[eier].al);
      if (!x) return;
      delete n.felle[st];
      if (skadNpc(x, 5, 'i en felle')) n.p[eier].drept++;
    });
    // de andre slåss seg imellom, men bare der dere ikke er
    Object.keys(STEDER).forEach((st) => {
      if (levende(n).some((s) => n.p[s].st === st)) return;
      const l = herNpc(n, st).sort((a, b) => b.s - a.s || b.hp - a.hp);
      l.forEach((x, i) => {
        if (x.hp <= 0 || (x.t !== 'jeger' && g.runde < 4)) return;
        const offer = l.slice(i + 1).filter((q) => q.hp > 0 && q.al !== x.al).sort((a, b) => a.hp - b.hp)[0];
        if (offer && !skadNpc(offer, x.s + 1, x.t === 'jeger' ? 'for en jeger' : 'i et oppgjør')) skadNpc(x, offer.s, 'i et oppgjør');
      });
    });
  }

  // 4) faren, stengte steder, tørst
  const runde = g.runde;
  if (g.fare) {
    levende(n).forEach((s) => { if (n.p[s].st === g.fare.st) skad(s, 4, g.fare.navn.toLowerCase()); });
    herNpc(n, g.fare.st).forEach((x) => skadNpc(x, 4, 'da faren slo til'));
  }
  levende(n).forEach((s) => {
    const p = n.p[s];
    if (stengt(n, p.st, runde)) skad(s, 3, `${STEDER[p.st].navn.toLowerCase()} er stengt`);
    if (STEDER[p.st].vann) p.torst = 0; else if (Object.keys(STEDER).some((k) => STEDER[k].vann && !stengt(n, k, runde))) p.torst++;
    if (p.torst > torstGrense(p)) skad(s, 1, 'tørst');
    if (runde >= SIDERUNDE) skad(s, 2, 'arenaen kollapser');
  });
  lever(n).forEach((x) => {
    if (stengt(n, x.st, runde)) skadNpc(x, 3, 'utenfor grensen');
    if (runde >= SIDERUNDE) skadNpc(x, 2, 'da arenaen kollapset');
  });
  // det skal alltid stå én igjen: faller alle samtidig, overlever den som hadde mest liv
  if (!igjen(n)) {
    const best = [...levende(g).map((s) => ({ s, hp: g.p[s].hp, navn: nv(s) })), ...lever(g).map((x) => ({ hp: x.hp, navn: x.n }))].sort((a, b) => b.hp - a.hp)[0];
    if (best.s) n.p[best.s].hp = 1;
    else { n.n.find((x) => x.n === best.navn).hp = 1; n.fallne = n.fallne.filter((x) => x !== best.navn); }
    const bort = ev.findIndex((e) => e.startsWith(`💥 Kanonskudd: ${best.navn} `));
    if (bort >= 0) ev.splice(bort, 1);
  }
  // en alliert uten leder går sine egne veier
  n.n.forEach((x) => { if (x.led && n.p[x.led].hp <= 0) x.led = null; });
  const antall = igjen(n);
  seter(n).forEach((s) => { if (n.p[s].hp <= 0 && !n.plass[s]) { n.plass[s] = antall + 1; ev.push(`💥 Kanonskudd: ${nv(s)} fra distrikt ${n.p[s].d}.`); } });
  if (n.karrierer && antall <= 9) { n.karrierer = false; if (lever(n).some((x) => x.al === 'K')) { lever(n).filter((x) => x.al === 'K').forEach((x) => { x.al = 'd' + x.d; }); ev.push('🗡 Karrierealliansen har sprukket.'); } }

  // 5) neste runde: varsler
  n.runde = runde + 1;
  nyeVarsler(n, r, ev, priv);
  nyeScener(n);
  n.priv = priv;
  ev.push(`${igjen(n)} av 24 er igjen.`);
  return { g: n, hendelser: ev };
}

function flyttNpc(n, r) {
  const folk = {};
  lever(n).forEach((x) => { folk[x.st] = (folk[x.st] || 0) + 1; });
  levende(n).forEach((s) => { const p = n.p[s]; if (!p.gjemt) folk[p.st] = (folk[p.st] || 0) + 1; });
  const trygt = (st) => !stengt(n, st, n.runde) && !(n.fare && n.fare.st === st);
  const valgt = {}; // allianser uten spiller går samlet
  lever(n).filter((x) => !x.led).forEach((x) => {
    if (x.holdt) { delete x.holdt; return; }
    if (valgt[x.al] && (valgt[x.al].fra === x.st)) { x.st = valgt[x.al].til; return; }
    const fra = x.st;
    // en jeger blir stående hos et bytte
    const bytte = x.t === 'jeger' && levende(n).some((s) => n.p[s].st === x.st && !n.p[s].gjemt && n.p[s].al !== x.al);
    if (!bytte) {
      const mulig = [x.st, ...NABO[x.st]].filter(trygt);
      const verdi = (st) => {
        const andre = (folk[st] || 0) - (st === x.st ? 1 : 0);
        if (x.t === 'jeger') return andre * 2 + r() * 2;
        if (x.t === 'redd') return -andre - herNpc(n, st).filter((q) => q.t === 'jeger' && q.al !== x.al).length * 3 + r() * 3;
        return (STEDER[st].vann ? 1.5 : 0) + (st === x.st ? 0 : 1) + r() * 2;
      };
      x.st = mulig.length ? mulig.map((st) => [verdi(st), st]).sort((a, b) => b[0] - a[0])[0][1] : naermest(fra);
    }
    valgt[x.al] = { fra, til: x.st };
  });
}
const naermest = (fra) => NABO[fra].slice().sort((a, b) => avstand(a, 'midt') - avstand(b, 'midt'))[0];

function nyeVarsler(n, r, ev, priv) {
  const aapne = Object.keys(STEDER).filter((k) => !stengt(n, k, n.runde));
  n.fare = null;
  const utkant = aapne.filter((k) => k !== 'midt');
  if (n.runde % 3 === 2 && utkant.length) {
    const st = velg(r, utkant);
    const brann = !!STEDER[st].skog;
    n.fare = { st, navn: brann ? 'Skogbrann' : velg(r, ['Flom', 'Gasståke', 'Steinras']), overalt: brann };
    const varsel = `⚠ ${n.fare.navn} treffer ${STEDER[st].navn.toLowerCase()} ved slutten av denne runden.`;
    if (brann) ev.push(varsel);
    else levende(n).filter((s) => kjennerFare(n, s)).forEach((s) => priv[s].push(varsel));
  }
  if (n.skjerm && stengt(n, n.skjerm.st, n.runde)) n.skjerm = null;
  const gaver = { 3: 'bue', 6: 'medisin', 12: 'sverd' };
  if (gaver[n.runde] && !(n.skjerm && n.skjerm.fra >= n.runde - 1)) { // en fersk gave får ligge
    const st = n.runde === 12 ? 'midt' : velg(r, utkant);
    n.skjerm = { st, t: gaver[n.runde] };
    ev.push(`🪂 En fallskjerm med ${TING[n.skjerm.t].navn.toLowerCase()} har landet i ${STEDER[st].navn.toLowerCase()}.`);
  }
  const snart = Object.keys(STENGES).filter((k) => STENGES[k] === n.runde + 2);
  if (snart.length) ev.push(`📢 Om to runder stenges ${snart.map((k) => STEDER[k].navn.toLowerCase()).join(', ')}.`);
  if (n.runde === SIDERUNDE) ev.push('📢 Arenaen kollapser. Alle tar skade hver runde.');
}

// ---------- historievalg ----------
/** Bare når det er rolig: ingen fremmede hos deg, ingen fare, og du trenger ikke komme deg unna. */
function rolig(g, s) {
  const p = g.p[s];
  return g.runde < SIDERUNDE && !g.speid[s] && p.torst < torstGrense(p) - 1 && !stengt(g, p.st, g.runde + 1)
    && !(g.fare && g.fare.st === p.st) && !(g.skjerm && g.skjerm.st === p.st) && !fremmede(g, s).length
    && !levende(g).some((o) => o !== s && g.p[o].al !== p.al && g.p[o].st === p.st);
}
const fyll = (t, navn) => t.replace(/\{(venn|nabo|annen|partner)\}/g, (_, k) => navn[k] || 'noen');
function sceneFor(g, s) {
  const v = g.scene[s];
  return v ? { ...SCENER.find((h) => h.id === v.id), navn: v.navn } : null;
}
/** Det hendelsene bryr seg om: stedet, alliansen, hvem som er rundt deg og hva du har gjort. */
function omgivelser(g, s, r) {
  const p = g.p[s], st = STEDER[p.st];
  const venner = lever(g).filter((x) => x.al === p.al && x.st === p.st);
  const naboer = lever(g).filter((x) => x.al !== p.al && !x.led && NABO[p.st].includes(x.st));
  const andre = levende(g).filter((o) => o !== s && g.p[o].al !== p.al);
  const venn = venner.length ? velg(r, venner) : null;
  const nabo = naboer.length ? velg(r, naboer) : null;
  const annen = andre.length ? velg(r, andre) : null;
  const partner = lever(g).find((x) => x.d === p.d && x.al === p.al && x.st === p.st);
  const ap = annen && g.p[annen];
  return {
    hp: p.hp, torst: p.torst, drept: p.drept, vapen: !!vapen(p), antallTing: Object.values(p.ting).filter((v) => v > 0).length, distrikt: p.d,
    partner: partner && partner.n,
    mistetPartner: !lever(g).some((x) => x.d === p.d) && !levende(g).some((o) => o !== s && g.p[o].d === p.d),
    stor: gruppe(g, p.al) >= 3,
    naboType: nabo && nabo.t, naboSterk: !!nabo && nabo.s > styrke(p), naboHp: nabo && nabo.hp,
    annenHp: ap ? ap.hp : 99, annenVapen: !!ap && !!vapen(ap), annenDrept: ap ? ap.drept : 0, annenNaer: !!ap && avstand(p.st, ap.st) <= 1,
    igjen: igjen(g), karrierer: !!g.karrierer,
    skog: !!st.skog, vann: !!st.vann, hoyde: !!st.hoyde, hvile: !!st.hvile, ruin: !!st.ruin, midt: p.st === 'midt', aapen: !st.skog && !st.vann && !st.hoyde && !st.hvile,
    runde: g.runde, alene: gruppe(g, p.al) === 1, venn: venn && venn.n, nabo: nabo && nabo.n, annen: annen && g.navn[annen], annenSete: annen,
    har: (t) => har(p, t), husket: (m) => (g.minne[s] || []).includes(m),
  };
}
const sett = (g, s) => g.sett[s] || (g.sett[s] = []);

function nyeScener(g) {
  const forrige = g.scene;
  g.scene = {};
  levende(g).forEach((s) => {
    const r = rng(g.seed * 7 + g.runde * 131 + SETER.indexOf(s) * 53 + 11);
    // sjelden to runder på rad, så du får flyttet deg
    if ((forrige[s] && r() > 0.3) || !rolig(g, s) || r() > 0.85) return;
    const c = omgivelser(g, s, r);
    const passer = SCENER.filter((h) => !sett(g, s).includes(h.id) && h.nar(c));
    if (!passer.length) return;
    // det du har gjort før og de du har rundt deg teller mest
    let t = r() * passer.reduce((sum, h) => sum + h.vekt, 0);
    const h = passer.find((x) => (t -= x.vekt) < 0) || passer[passer.length - 1];
    g.scene[s] = { id: h.id, navn: { venn: c.venn, nabo: c.nabo, annen: c.annen, partner: c.partner } };
    sett(g, s).push(h.id);
  });
}

function utfor(g, s, v, navn, c, r, { skad, skadNpc, priv, ev }) {
  const p = g.p[s], meg = priv[s];
  const npc = (hvem) => lever(g).find((x) => x.n === hvem);
  const nabo = npc(navn.nabo), venn = npc(navn.venn);
  const gi = (t, antall = 1) => { p.ting[t] = (p.ting[t] || 0) + antall; meg.push(`Du fikk ${TING[t].navn.toLowerCase()}.`); };
  if (v.husk) g.minne[s] = [...new Set([...(g.minne[s] || []), v.husk])];
  if (v.glem) g.minne[s] = (g.minne[s] || []).filter((m) => m !== v.glem);
  if (v.vann) p.torst = 0;
  if (v.torst) p.torst += 2;
  if (v.se) g.speid[s] = true;
  if (v.mist) {
    const mine = Object.keys(p.ting).filter((t) => p.ting[t] > 0);
    const t = v.mist === true ? mine.length && velg(r, mine) : mine.includes(v.mist) && v.mist;
    if (t) { p.ting[t]--; meg.push(`Du mistet ${TING[t].navn.toLowerCase()}.`); }
  }
  if (v.ting) gi(nyttig(p, v.ting) ? v.ting : 'mat', v.antall); // har du den fra før, får du mat i stedet
  if (v.liv > 0) { p.hp = Math.min(HP, p.hp + v.liv); meg.push(`+${v.liv} liv.`); }
  if (v.vennliv && venn) skadNpc(venn, v.vennliv, '');
  const forlat = (x) => { if (x && x.hp > 0 && x.al === p.al) { x.led = null; x.al = 'x' + x.n; } };
  if (v.vennbort) forlat(venn);
  if (v.partnerbort) forlat(npc(navn.partner));
  if (v.venn) {
    const ledig = v.venn === 'nabo' ? [nabo].filter((x) => x && x.hp > 0 && !x.led && x.al !== p.al) : lever(g).filter((x) => !x.led && x.al !== p.al && x.al !== 'K' && x.t !== 'jeger');
    if (ledig.length && gruppe(g, p.al) < GRUPPE) {
      const x = velg(r, ledig);
      Object.assign(x, { al: p.al, led: s, st: p.st });
      meg.push(`${x.n} fra distrikt ${x.d} går sammen med deg nå.`);
    } else { gi('mat'); meg.push('Ingen ble med likevel, men du fikk litt mat.'); }
  }
  if (v.nabodmg && nabo) { if (skadNpc(nabo, v.nabodmg, '')) p.drept++; }
  if (v.lokk) {
    // {nabo}, eller hvem som helst i nærheten, kommer til deg
    const x = nabo && nabo.hp > 0 && !nabo.led && nabo.al !== p.al ? nabo : velg(r, lever(g).filter((q) => !q.led && q.al !== p.al && avstand(p.st, q.st) <= 2));
    if (x && x.al !== p.al) { x.st = p.st; x.holdt = true; meg.push(`${x.n} er her nå.`); }
    else meg.push('Men ingen rakk helt frem til deg.');
  }
  if (v.jag) {
    lever(g).filter((x) => !x.led && x.al !== p.al && NABO[p.st].includes(x.st)).forEach((x) => {
      const bort = NABO[x.st].filter((k) => k !== p.st && !stengt(g, k, g.runde + 1));
      if (bort.length) x.st = velg(r, bort);
    });
  }
  if (v.liv < 0) skad(s, -v.liv, 'det som skjedde');
  if (v.flytt && p.hp > 0) {
    const trygge = NABO[p.st].filter((k) => !stengt(g, k, g.runde + 1) && !(g.fare && g.fare.st === k));
    if (trygge.length) { p.st = velg(r, trygge); meg.push(`Du er nå ved ${STEDER[p.st].navn.toLowerCase()}.`); }
  }
  const o = c.annenSete;
  if (v.si && o && g.p[o].hp > 0) priv[o].push(v.si);
  if (v.spor && o && g.p[o].hp > 0) meg.push(`${g.navn[o]} er ved ${STEDER[g.p[o].st].navn.toLowerCase()}.`);
  if (v.alle) ev.push('📣 ' + v.alle);
  if (v.gave) {
    if (!g.skjerm) { g.skjerm = { st: p.st, t: v.gave, fra: g.runde }; meg.push('🪂 En fallskjerm daler ned der du er.'); }
    else { meg.push('🪂 En liten pakke lander rett i hendene dine.'); gi(nyttig(p, v.gave) ? v.gave : 'mat'); } // det ligger alt en skjerm ute
  }
  if (v.felle) { g.felle[p.st] = s; meg.push('Du har en felle her.'); }
}
/** Vektene kan avhenge av situasjonen. */
const trekkUtfall = (r, utfall, c) => {
  const vekt = (u) => (typeof u[0] === 'function' ? u[0](c) : u[0]);
  let t = r() * utfall.reduce((sum, u) => sum + vekt(u), 0);
  return utfall.find((u) => (t -= vekt(u)) < 0) || utfall[utfall.length - 1];
};

function historie(g, s, i, verktoy) {
  const sc = sceneFor(g, s);
  const r = rng(g.seed * 13 + g.runde * 389 + SETER.indexOf(s) * 71 + i * 7 + 1);
  const c = omgivelser(g, s, r);
  const [, tekst, v] = trekkUtfall(r, sc.valg[i][2], c);
  const andre = levende(g).find((o) => g.navn[o] === sc.navn.annen);
  if (andre) c.annenSete = andre;
  verktoy.priv[s].push(fyll(tekst, sc.navn));
  utfor(g, s, v, sc.navn, c, r, verktoy);
}
/** Etter et vanlig valg kan det skje noe ekstra. */
function kanskjeFolge(g, s, valgt, verktoy) {
  if (g.p[s].hp <= 0) return;
  const r = rng(g.seed * 17 + g.runde * 613 + SETER.indexOf(s) * 97 + 29);
  if (r() > 0.6) return;
  const c = omgivelser(g, s, r);
  const passer = FOLGER.filter((f) => f.etter === valgt && !sett(g, s).includes(f.id) && f.nar(c));
  if (!passer.length) return;
  let t = r() * passer.reduce((sum, f) => sum + f.vekt, 0);
  const f = passer.find((x) => (t -= x.vekt) < 0) || passer[passer.length - 1];
  sett(g, s).push(f.id);
  const navn = { venn: c.venn, nabo: c.nabo, annen: c.annen, partner: c.partner };
  verktoy.priv[s].push(fyll(f.tekst, navn));
  utfor(g, s, f.v, navn, c, r, verktoy);
}

export function ferdig(g) {
  if (igjen(g) > 1) return null;
  const alle = seter(g);
  const falne = alle.filter((s) => g.p[s].hp <= 0).sort((a, b) => g.plass[a] - g.plass[b]).map((s) => `${g.navn[s]} ble nr. ${g.plass[s]} av 24.`).join(' ');
  const v = levende(g)[0];
  if (v) return { vinner: v, vinnere: [v], tittel: `${g.navn[v]} vant arenaen`, tekst: `Den siste i live. ${falne}`.trim() };
  const x = lever(g)[0];
  // En NPC står igjen: spillere i samme allianse (distrikt) deler seieren, også om de selv er falt.
  const medvinnere = alle.filter((s) => g.p[s].al === x.al);
  const vinner = medvinnere[0] || 'ingen';
  return { vinner, vinnere: medvinnere, tittel: `${x.n} vant arenaen`, tekst: `Distrikt ${x.d} tok seieren${medvinnere.length ? `, og ${medvinnere.map((s) => g.navn[s]).join(' og ')} ${medvinnere.length > 1 ? 'delte' : 'delte'} den` : ''}. ${falne}` };
}

// ---------- visning ----------
function kart(g, s) {
  const tv = s === 'tv';
  const noder = Object.entries(STEDER).map(([k, st]) => {
    const kl = ['sted', st.vann ? 'blaatt' : st.skog ? 'gront' : st.hoyde ? 'graatt' : 'brunt'];
    if (stengt(g, k)) kl.push('stengt');
    else if (stengt(g, k, g.runde + 2)) kl.push('snart');
    const fare = g.fare && g.fare.st === k && (tv ? g.fare.overalt : kjennerFare(g, s));
    if (fare) kl.push('fare');
    const merker = [];
    if (st.vann) merker.push('💧');
    if (g.skjerm && g.skjerm.st === k) merker.push('🪂');
    if (fare) merker.push('⚠');
    const folk = [];
    if (!tv) {
      if (g.p[s].st === k) { kl.push('her'); folk.push('<b class="du">Du</b>'); }
      seter(g).filter((o) => serSpiller(g, s, o) && g.p[o].st === k).forEach((o) => folk.push(`<b class="${g.p[o].al === g.p[s].al ? 'venn' : 'mot'}">${esc(g.navn[o])}</b>`));
      if (serSted(g, s, k)) { const l = fremmede(g, s, k).length; if (l) folk.push(`<b class="npc">${l}</b>`); } else kl.push('ukjent');
    }
    return `<div class="${kl.join(' ')}" style="left:${st.x}%;top:${st.y}%"><span>${st.kort}${merker.length ? ' ' + merker.join('') : ''}</span>${folk.length ? `<em>${folk.join('')}</em>` : ''}</div>`;
  }).join('');
  return `<div class="kart" role="img" aria-label="Kart over arenaen">${noder}</div>`;
}

function felles(g) {
  const spillere = seter(g).map((s) => `<div class="stat"><b>${esc(g.navn[s])} · D${g.p[s].d}</b>${g.p[s].hp > 0 ? `<span class="liv">${hjerter(g.p[s].hp, HP)}</span>` : `<span>Falt, nr. ${g.plass[s]}</span>`}</div>`).join('');
  return `<div class="gave"><span class="liten">${g.runde ? `Runde ${g.runde}` : 'Gongen går'}</span><strong>${igjen(g)} av 24 igjen</strong><span>Hvor dere er, ser dere bare på mobilen.</span></div>${kart(g, 'tv')}<div class="stater">${spillere}</div><p class="liten">Falne: ${g.fallne.length ? esc(g.fallne.join(', ')) : 'ingen ennå'}.</p>`;
}

export function brett(g, sete) {
  const p = g.p[sete];
  if (!p) return felles(g);
  const hendte = g.priv[sete].length ? `<div class="melding">${g.priv[sete].map(esc).join(' ')}</div>` : '';
  if (p.hp <= 0) return `${hendte}<p class="liten">Du er ute. Følg med på resten.</p>${felles(g)}`;
  const allierte = [
    ...levende(g).filter((o) => o !== sete && g.p[o].al === p.al).map((o) => `${esc(g.navn[o])} (${STEDER[g.p[o].st].kort.toLowerCase()}, ${g.p[o].hp} liv)`),
    ...lever(g).filter((x) => x.al === p.al).map((x) => `${esc(x.n)}${x.d === p.d ? ' fra distriktet ditt' : ''} (${x.st === p.st ? 'her' : STEDER[x.st].kort.toLowerCase()}, slår ${x.s}, ${x.hp} liv)`),
  ];
  const alliste = `<p class="liten">Alliansen: ${allierte.length ? allierte.join(' · ') : 'bare deg'}.</p>`;
  if (g.runde === 0) return `<div class="fortelling"><h3>Distrikt ${p.d}</h3><p>Du står på plattformen sammen med 23 andre. Midt på sletta glinser hornet, fullt av våpen. Rundt ligger skog, vann og fjell. Arenaen krymper utenfra og inn.</p>${alliste}<p class="liten">Fiender angriper aldri før du har fått velge, men arenaen kan overraske deg. Du ser bare stedet du står på, og går ett sted om gangen.</p></div>`;
  const st = STEDER[p.st];
  const folk = fremmede(g, sete).map((x) => `<li><b>${esc(x.n)}</b> <span class="liten">distrikt ${x.d} · ${TYPE[x.t]} · slår ${x.s} · ${x.hp} liv</span></li>`);
  levende(g).filter((o) => serSpiller(g, sete, o) && g.p[o].al !== p.al && g.p[o].st === p.st).forEach((o) => folk.unshift(`<li><b>${esc(g.navn[o])}</b> <span class="liten">distrikt ${g.p[o].d} · slår ${styrke(g.p[o])} · ${g.p[o].hp} liv</span></li>`));
  const ting = Object.entries(p.ting).filter(([, v]) => v > 0).map(([t, v]) => `${TING[t].navn}${v > 1 && TING[t].bruk ? ` ×${v}` : ''}`);
  const tor = p.torst >= torstGrense(p) ? '<span class="advar">Du må ha vann nå.</span>' : p.torst >= torstGrense(p) - 1 ? '<span class="advar">Du begynner å bli tørst.</span>' : '';
  const sc = sceneFor(g, sete);
  const sted = `<div class="fortelling"><h3>${st.navn}</h3><p>${st.tekst}</p>${folk.length ? `<ul class="folk">${folk.join('')}</ul>` : '<p class="liten">Ingen fiender her.</p>'}</div>`;
  const stat = `<div class="stat"><b><span class="liv">${hjerter(p.hp, HP)}</span></b><span>Du slår ${styrke(p)}${slag(g, sete) > styrke(p) ? `, ${slag(g, sete)} med allierte` : ''}. ${ting.length ? 'Utstyr: ' + esc(ting.join(', ')) : 'Ingen utstyr.'}</span>${tor}</div>`;
  // i et historievalg skal valgene stå øverst, så resten pakkes sammen
  if (sc) return `${hendte}${stat}<details class="mer"><summary>${st.navn}: kart og allianse</summary>${alliste}${kart(g, sete)}</details>`;
  return `${hendte}${sted}${stat}${alliste}${kart(g, sete)}`;
}

export function trekkUI(g, sete) {
  const grupper = {};
  valg(g, sete).forEach((o) => { (grupper[o.grp] = grupper[o.grp] || []).push(o); });
  const sc = sceneFor(g, sete);
  const scene = sc ? `<div class="fortelling scene"><h3>${esc(fyll(sc.tittel, sc.navn))}</h3><p>${esc(fyll(sc.tekst, sc.navn))}</p></div>` : '';
  return scene + Object.entries(grupper).map(([t, l]) => `<fieldset class="valgliste${t === 'Gå til' ? ' to' : ''}"><legend>${esc(t)}</legend>${l.map((o) => `<label class="valg${o.av ? ' av' : ''}"><input type="radio" name="t" value="${esc(o.id)}"${o.av ? ' disabled' : ''}><span>${esc(o.tekst)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')}</fieldset>`).join('');
}
export function les(el) {
  const c = el.querySelector('input[name=t]:checked');
  return c ? { id: c.value } : null;
}
export const runder = (g) => (g.runde ? `Runde ${g.runde} · ${igjen(g)} igjen` : 'Start');
