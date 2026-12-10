// Sponsorpoeng: åtte runder med en gave på spill. Dere byr hemmelig og velger en stil publikum kanskje liker.
// Stilene bygger rykte over tid, og ryktet åpner nye grep. Gavene kan vise seg å være noe annet enn de ser ut til.
import { rng, velg, vekta, sjanse, tall, klem, annen, esc, kopi, hash } from '../kjerne.js';

export const info = { id: 'sponsor', navn: 'Sponsorpoeng', hjelp: 'By på gavene og spill for galleriet. Rykte åpner nye grep, og gavene er ikke alltid det de ser ut til.', lengde: '8 runder · ca. 8 min' };
const MAKS = 8;
const START = 20;
const BONUS = 3;
export const STILER = ['Heltemodig', 'Sjarmerende', 'Skummel'];
const MET = ['helt', 'sjarm', 'skum'];
const GAVER = [
  ['Vannflaske', 2], ['Brødskive', 2], ['Førstehjelpsskrin', 4], ['Kniv', 3], ['Tennstål', 3], ['Varmt teppe', 3],
  ['Nattkikkert', 4], ['Bue og piler', 5], ['Hermetikk', 2], ['Tau', 1], ['Gryte', 1], ['Kart', 3], ['Regnfrakk', 2], ['Stor sekk', 1],
];
export function ny(seed, navn) {
  const r = rng(seed);
  const gaver = [];
  while (gaver.length < MAKS) {
    const x = velg(r, GAVER);
    if (!gaver.some((q) => q[0] === x[0])) gaver.push([x[0], x[1], vekta(r, [['vanlig', 6], ['defekt', 2], ['ekstra', 2]])]);
  }
  const m = () => ({ helt: 0, sjarm: 0, skum: 0 });
  return { seed, navn, runde: 1, gaver, gunst: { a: START, b: START }, poeng: { a: 0, b: 0 }, brukt: [], met: { a: m(), b: m() }, tapt: { a: 0, b: 0 }, hvisket: { a: false, b: false }, historikk: [] };
}
export const hvem = () => ['a', 'b'];
export function taktikker(g, s) {
  const o = annen(s), m = g.met[s], v = [{ id: 'ingen', tekst: 'Ingenting ekstra', hint: '' }];
  v.push({ id: 'hviske', tekst: 'Hviske til sponsorene', hint: 'Gratis. Kan gi gunst, kan slå feil.' });
  v.push({ id: 'deling', tekst: 'Foreslå å dele gaven', hint: 'Skjer bare hvis begge foreslår det. Ingen betaler.' });
  if (g.runde >= 2) v.push({ id: 'sabotasje', tekst: 'Sabotere motstanderens bud', hint: 'Koster 2 gunst. Kan avsløres.' });
  if (m.helt >= 3) v.push({ id: 'heltedaad', tekst: 'Gjøre en heltedåd', hint: 'Koster 3 gunst. Lønner seg bare hvis galleriet vil ha mot.' });
  if (m.sjarm >= 3) v.push({ id: 'beundrer', tekst: 'Be beundrerne om en gave', hint: 'Du har bygget et rykte som sjarmør.' });
  if (m.skum >= 3) v.push({ id: 'frykt', tekst: 'Spre frykt om deg selv', hint: `${g.navn[o]} tør ikke by over 3 i denne runden.` });
  return v;
}
function normaliser(g, s, t) {
  const bud = Math.max(0, Math.min(g.gunst[s], Math.floor(Number(t && t.bud) || 0)));
  const stil = [0, 1, 2].includes(Number(t && t.stil)) ? Number(t.stil) : 0;
  let takt = taktikker(g, s).some((x) => x.id === (t && t.takt)) ? t.takt : 'ingen';
  const pris = { sabotasje: 2, heltedaad: 3 }[takt] || 0;
  if (pris > g.gunst[s] - bud) takt = 'ingen';
  return { bud, stil, takt };
}
export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const T = { a: normaliser(g, 'a', trekk.a), b: normaliser(g, 'b', trekk.b) };
  const [navn, verdi, kval] = g.gaver[g.runde - 1];
  const r = rng(g.seed * 7 + g.runde * 11 + hash(JSON.stringify(T)));
  const vekt = [0, 1, 2].map((i) => (g.brukt.includes(i) ? 1 : 3) + r() * 1.5);
  let tt = r() * vekt.reduce((p, q) => p + q, 0), stemning = 0;
  for (let i = 0; i < 3; i++) { if (tt < vekt[i]) { stemning = i; break; } tt -= vekt[i]; }
  const eff = { a: T.a.bud, b: T.b.bud };
  const betalt = { a: 0, b: 0 };
  // taktikker
  ['a', 'b'].forEach((s) => {
    const o = annen(s), t = T[s].takt;
    if (t === 'hviske') {
      const x = r();
      if (x < 0.5) { n.gunst[s] += 1; ev.push(`${g.navn[s]} hvisket til sponsorene (+1 gunst).`); }
      else if (x < 0.8) ev.push(`${g.navn[s]} hvisket, men ingen lyttet.`);
      else { n.gunst[s] -= 1; ev.push(`${g.navn[s]} hvisket noe som ble overhørt (−1 gunst).`); }
    } else if (t === 'sabotasje') {
      n.gunst[s] -= 2;
      if (sjanse(r, 0.6)) { eff[o] = Math.floor(eff[o] * 0.5); ev.push(`${g.navn[s]} saboterte ${g.navn[o]}s bud, som ble halvert.`); }
      else { n.gunst[s] -= 2; ev.push(`${g.navn[s]} ble avslørt i å sabotere (−2 ekstra).`); n.met[s].skum = Math.max(0, n.met[s].skum - 1); }
    } else if (t === 'frykt') { eff[o] = Math.min(eff[o], 3); ev.push(`${g.navn[o]} turte ikke by mer enn 3 etter ${g.navn[s]}s rykte.`); }
    else if (t === 'beundrer') { n.poeng[s] += 2; ev.push(`En beundrer sendte ${g.navn[s]} en gave verdt 2 poeng.`); }
  });
  ev.push(`Budene: ${g.navn.a} ${T.a.bud}, ${g.navn.b} ${T.b.bud}. Gaven var ${navn.toLowerCase()} (${verdi}).`);
  let tildelt = null;
  if (T.a.takt === 'deling' && T.b.takt === 'deling') {
    const h = Math.ceil(verdi / 2);
    n.poeng.a += h; n.poeng.b += h;
    ev.push(`De delte gaven i fred (${h} poeng hver). Ingen betalte.`);
    tildelt = 'begge';
  } else if (eff.a === eff.b) {
    ['a', 'b'].forEach((s) => { const pris = eff[s] > 0 ? 1 : 0; n.gunst[s] -= pris; betalt[s] = pris; });
    ev.push(eff.a === 0 ? 'Ingen ville ha gaven.' : 'Likt bud: gaven gikk tapt, og begge betalte 1.');
  } else {
    const v = eff.a > eff.b ? 'a' : 'b';
    const pris = Math.min(eff[v], T[v].bud);
    n.gunst[v] -= pris; betalt[v] = pris;
    let p = verdi + (kval === 'ekstra' ? 2 : 0) - (kval === 'defekt' ? verdi : 0);
    n.poeng[v] += p;
    ev.push(`${g.navn[v]} vant gaven og betalte ${pris}.${kval === 'ekstra' ? ' Gaven viste seg å være ekstra god (+2).' : kval === 'defekt' ? ' Gaven var ødelagt. Ingen poeng.' : ''}`);
    tildelt = v;
  }
  ev.push(`Publikum ville ha ${STILER[stemning].toLowerCase()}.`);
  ['a', 'b'].forEach((s) => {
    n.met[s][MET[T[s].stil]] += 1;
    if (T[s].stil === stemning) { n.gunst[s] += BONUS; ev.push(`${g.navn[s]} traff stemningen (+${BONUS} gunst).`); }
    if (T[s].takt === 'heltedaad') {
      n.gunst[s] -= 3;
      if (stemning === 0) { n.gunst[s] += 7; ev.push(`${g.navn[s]}s heltedåd begeistret galleriet (+7 gunst).`); } else ev.push(`${g.navn[s]}s heltedåd ble ikke satt pris på.`);
      n.met[s].helt = Math.max(0, n.met[s].helt - 2);
    }
    if (T[s].takt === 'beundrer') n.met[s].sjarm = Math.max(0, n.met[s].sjarm - 2);
    if (T[s].takt === 'frykt') n.met[s].skum = Math.max(0, n.met[s].skum - 2);
  });
  // sympati: tapte to ganger på rad gir støtte
  ['a', 'b'].forEach((s) => {
    const tapte = tildelt !== s && tildelt !== 'begge' && T[s].bud > 0;
    n.tapt[s] = tapte ? g.tapt[s] + 1 : 0;
    if (n.tapt[s] >= 2) { n.gunst[s] += 3; n.tapt[s] = 0; ev.push(`Galleriet syntes synd på ${g.navn[s]} (+3 gunst).`); }
  });
  n.gunst.a = Math.max(0, n.gunst.a); n.gunst.b = Math.max(0, n.gunst.b);
  n.brukt = [...new Set([T.a.stil, T.b.stil])];
  n.historikk = [...g.historikk, { r: g.runde, a: T.a, b: T.b, stemning }].slice(-3);
  n.runde = g.runde + 1;
  return { g: n, hendelser: ev };
}
export const sum = (g, s) => g.poeng[s] + Math.floor(g.gunst[s] / 4);
export function ferdig(g) {
  if (g.runde <= MAKS) return null;
  const a = sum(g, 'a'), b = sum(g, 'b');
  const txt = `Sluttsum: ${g.navn.a} ${a}, ${g.navn.b} ${b} (gavepoeng pluss en fjerdedel av gjenværende gunst).`;
  if (a === b) return { vinner: 'uavgjort', tittel: 'Like gode', tekst: txt };
  const v = a > b ? 'a' : 'b';
  const m = g.met[v];
  const dom = MET.reduce((p, q) => (m[q] > m[p] ? q : p), 'helt');
  const tittel = g.poeng[v] >= 14 ? 'Rikeste samler' : g.gunst[v] >= 16 ? 'Sparsommelig vinner' : dom === 'helt' && m.helt >= 2 ? 'Folkets helt' : dom === 'sjarm' && m.sjarm >= 2 ? 'Sjarmør' : dom === 'skum' && m.skum >= 2 ? 'Skrekkens mester' : 'Smalt vinner';
  return { vinner: v, tittel, tekst: txt };
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  if (tv) sete = 'a';
  const mot = annen(sete);
  const [navn, verdi] = g.gaver[Math.min(g.runde, MAKS) - 1];
  const rad = (s, t) => `<div class="stat"><b>${esc(t)}</b><span>Gunst igjen: <strong>${g.gunst[s]}</strong></span><span>Gavepoeng: <strong>${g.poeng[s]}</strong></span><span>Rykte: heltemot ${g.met[s].helt} · sjarm ${g.met[s].sjarm} · frykt ${g.met[s].skum}</span></div>`;
  const brukt = g.brukt.length ? `Publikum har nettopp sett: ${g.brukt.map((i) => STILER[i].toLowerCase()).join(' og ')}. De blir fort lei.` : 'Publikum har ikke sett noe ennå.';
  return `<div class="gave"><span class="liten">Gave ${Math.min(g.runde, MAKS)} av ${MAKS}</span><strong>${esc(navn)}</strong><span>Verdt ${verdi} poeng · stand ukjent</span></div><div class="stater">${rad(sete, tv ? g.navn[sete] : 'Deg')}${rad(mot, g.navn[mot])}</div><p class="liten">${brukt}</p>`;
}
export function trekkUI(g, sete) {
  const maks = g.gunst[sete];
  return `<fieldset class="valgliste"><legend>Hvor mye byr du?</legend><div class="bud"><input type="range" name="bud" min="0" max="${maks}" value="${Math.min(maks, 3)}" aria-label="Bud"><output name="vis">${Math.min(maks, 3)}</output></div></fieldset>
<fieldset class="valgliste"><legend>Hva spiller du for galleriet?</legend>${STILER.map((t, i) => `<label class="valg"><input type="radio" name="stil" value="${i}"${i === 0 ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>
<fieldset class="valgliste"><legend>Noe ekstra?</legend>${taktikker(g, sete).map((o, i) => `<label class="valg"><input type="radio" name="takt" value="${o.id}"${i === 0 ? ' checked' : ''}><span>${esc(o.tekst)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')}</fieldset>`;
}
export function etterVisning(el) {
  const r = el.querySelector('input[name=bud]'), o = el.querySelector('output[name=vis]');
  if (r && o) r.addEventListener('input', () => { o.textContent = r.value; });
}
export function les(el) {
  const b = el.querySelector('input[name=bud]'), s = el.querySelector('input[name=stil]:checked'), t = el.querySelector('input[name=takt]:checked');
  return b && s ? { bud: Number(b.value), stil: Number(s.value), takt: t ? t.value : 'ingen' } : null;
}
export const runder = (g) => `Gave ${Math.min(g.runde, MAKS)} av ${MAKS}`;
