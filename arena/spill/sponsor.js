// Sponsorpoeng: åtte gaver på auksjon. Alle gavene er kjent på forhånd, ingen terninger. Dere byr hemmelig og velger en stil
// publikum vil se. Gavene gir sett, hver av dere har et hemmelig oppdrag, og gunsten dere ikke bruker blir til poeng.
import { rng, velg, annen, esc, kopi } from '../kjerne.js';

export const info = { id: 'sponsor', navn: 'Sponsorpoeng', hjelp: 'Auksjon uten terninger: åtte gaver kjent på forhånd, sett som gir bonus og et hemmelig oppdrag hver. Spar eller bruk?', lengde: '8 runder · ca. 10 min' };
const MAKS = 8;
const START = 30;
export const STILER = ['Heltemodig', 'Sjarmerende', 'Skummel'];
const KAT = { mat: 'Mat', vaapen: 'Våpen', utstyr: 'Utstyr' };
const GAVER = [
  ['Vannflaske', 2, 'mat'], ['Brødskive', 2, 'mat'], ['Hermetikk', 3, 'mat'], ['Tørket kjøtt', 4, 'mat'], ['Bær og nøtter', 1, 'mat'],
  ['Kniv', 3, 'vaapen'], ['Bue og piler', 5, 'vaapen'], ['Slynge', 2, 'vaapen'], ['Spyd', 4, 'vaapen'],
  ['Tennstål', 3, 'utstyr'], ['Varmt teppe', 3, 'utstyr'], ['Nattkikkert', 4, 'utstyr'], ['Kart', 2, 'utstyr'], ['Tau', 1, 'utstyr'], ['Førstehjelpsskrin', 4, 'utstyr'],
];
const SETT = 4;
const OPPDRAG = 5;
function oppdrag(r) {
  const t = velg(r, ['mange', 'sparer', 'kat']);
  if (t === 'kat') return { t, k: velg(r, Object.keys(KAT)) };
  return { t };
}
export const oppdragTekst = (o) => (o.t === 'mange' ? `Vinn minst 4 gaver (+${OPPDRAG})` : o.t === 'sparer' ? `Avslutt med minst 9 gunst igjen (+${OPPDRAG})` : `Vinn minst to gaver innen ${KAT[o.k].toLowerCase()} (+${OPPDRAG})`);
export function ny(seed, navn) {
  const r = rng(seed);
  const gaver = [];
  while (gaver.length < MAKS) {
    const x = velg(r, GAVER);
    if (!gaver.some((q) => q[0] === x[0])) gaver.push(x);
  }
  const oa = oppdrag(r);
  let ob = oppdrag(r);
  for (let i = 0; i < 20 && JSON.stringify(ob) === JSON.stringify(oa); i++) ob = oppdrag(r);
  return { seed, navn, runde: 1, gaver, gunst: { a: START, b: START }, vunnet: { a: [], b: [] }, oppdrag: { a: oa, b: ob }, krav: velg(r, [0, 1, 2]), historikk: [] };
}
export const hvem = () => ['a', 'b'];
// Publikum vil ha stilen som ble sett minst forrige runde (begge teller). Ved likt: den som ikke ble valgt av noen, ellers rekkefølgen.
export function etterspurt(g) {
  if (!g.historikk.length) return g.krav;
  const sist = g.historikk[g.historikk.length - 1];
  const teller = [0, 0, 0];
  teller[sist.a.stil]++; teller[sist.b.stil]++;
  const min = Math.min(...teller);
  const kand = [0, 1, 2].filter((i) => teller[i] === min);
  if (kand.length === 1) return kand[0];
  return kand[(g.runde - 1) % kand.length];
}
function normaliser(g, s, t) {
  const bud = Math.max(0, Math.min(g.gunst[s], Math.floor(Number(t && t.bud) || 0)));
  const stil = [0, 1, 2].includes(Number(t && t.stil)) ? Number(t.stil) : 0;
  return { bud, stil };
}
const poengFra = (g, s) => g.vunnet[s].reduce((p, i) => p + g.gaver[i][1], 0);
function settBonus(g, s) {
  const tell = { mat: 0, vaapen: 0, utstyr: 0 };
  g.vunnet[s].forEach((i) => { tell[g.gaver[i][2]]++; });
  return Object.values(tell).filter((v) => v >= 3).length * SETT;
}
function oppdragOk(g, s) {
  const o = g.oppdrag[s];
  if (o.t === 'mange') return g.vunnet[s].length >= 4;
  if (o.t === 'sparer') return g.gunst[s] >= 9;
  return g.vunnet[s].filter((i) => g.gaver[i][2] === o.k).length >= 2;
}
export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const T = { a: normaliser(g, 'a', trekk.a), b: normaliser(g, 'b', trekk.b) };
  const [navn, verdi, kat] = g.gaver[g.runde - 1];
  const vil = etterspurt(g);
  ev.push(`Budene: ${g.navn.a} ${T.a.bud}, ${g.navn.b} ${T.b.bud}. Gaven var ${navn.toLowerCase()} (${verdi} poeng, ${KAT[kat].toLowerCase()}).`);
  if (T.a.bud === T.b.bud) {
    ['a', 'b'].forEach((s) => { if (T[s].bud > 0) n.gunst[s] -= 1; });
    ev.push(T.a.bud === 0 ? 'Ingen ville ha gaven.' : 'Likt bud: gaven gikk tapt, og begge betalte 1.');
  } else {
    const v = T.a.bud > T.b.bud ? 'a' : 'b';
    n.gunst[v] -= T[v].bud;
    n.vunnet[v].push(g.runde - 1);
    ev.push(`${g.navn[v]} vant gaven og betalte ${T[v].bud}.`);
  }
  const valgt = [T.a.stil, T.b.stil];
  ev.push(`Publikum ville ha ${STILER[vil].toLowerCase()}.`);
  if (valgt[0] === vil && valgt[1] === vil) { n.gunst.a += 1; n.gunst.b += 1; ev.push('Begge ga publikum det de ville ha (+1 hver).'); }
  else if (valgt[0] === vil) { n.gunst.a += 3; ev.push(`${g.navn.a} ga publikum det de ville ha alene (+3).`); }
  else if (valgt[1] === vil) { n.gunst.b += 3; ev.push(`${g.navn.b} ga publikum det de ville ha alene (+3).`); }
  else ev.push('Ingen ga publikum det de ville ha.');
  n.historikk = [...g.historikk, { r: g.runde, a: T.a, b: T.b, vil }].slice(-3);
  n.runde = g.runde + 1;
  return { g: n, hendelser: ev };
}
export const poeng = (g, s) => poengFra(g, s) + settBonus(g, s) + (oppdragOk(g, s) ? OPPDRAG : 0) + Math.floor(g.gunst[s] / 3);
export function ferdig(g) {
  if (g.runde <= MAKS) return null;
  const a = poeng(g, 'a'), b = poeng(g, 'b');
  const detalj = (s) => `${g.navn[s]}: gaver ${poengFra(g, s)}${settBonus(g, s) ? `, sett ${settBonus(g, s)}` : ''}${oppdragOk(g, s) ? `, oppdrag ${OPPDRAG}` : ''}, gunst ${Math.floor(g.gunst[s] / 3)} = ${poeng(g, s)}`;
  const txt = `${detalj('a')}. ${detalj('b')}. Oppdragene var: ${g.navn.a}: ${oppdragTekst(g.oppdrag.a).replace(/ \(\+5\)/, '')}. ${g.navn.b}: ${oppdragTekst(g.oppdrag.b).replace(/ \(\+5\)/, '')}.`;
  if (a === b) return { vinner: 'uavgjort', tittel: 'Like gode', tekst: txt };
  const v = a > b ? 'a' : 'b';
  const tittel = settBonus(g, v) ? 'Settsamler' : oppdragOk(g, v) && !oppdragOk(g, annen(v)) ? 'Oppdraget gikk i boks' : g.gunst[v] >= 15 ? 'Sparsommelig vinner' : g.vunnet[v].length >= 5 ? 'Den ivrige' : 'Smalt vinner';
  return { vinner: v, tittel, tekst: txt };
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  const eg = tv ? null : sete;
  const [navn, verdi, kat] = g.gaver[Math.min(g.runde, MAKS) - 1];
  const vil = etterspurt(g);
  const rad = (s, t) => {
    const tell = { mat: 0, vaapen: 0, utstyr: 0 };
    g.vunnet[s].forEach((i) => { tell[g.gaver[i][2]]++; });
    return `<div class="stat"><b>${esc(t)}</b><span>Gunst igjen: <strong>${g.gunst[s]}</strong></span><span>Gaver: ${g.vunnet[s].length} (${poengFra(g, s)} poeng) · mat ${tell.mat}, våpen ${tell.vaapen}, utstyr ${tell.utstyr}</span></div>`;
  };
  const kommende = g.gaver.slice(Math.min(g.runde, MAKS)).map((x) => `${x[0]} (${x[1]}, ${KAT[x[2]].toLowerCase()})`);
  const oppdr = eg ? `<div class="melding">Ditt hemmelige oppdrag: ${esc(oppdragTekst(g.oppdrag[eg]))}${oppdragOk(g, eg) ? ' ✓ oppfylt så langt' : ''}</div>` : '';
  const rekke = tv ? ['a', 'b'] : [eg, annen(eg)];
  return `<div class="gave"><span class="liten">Gave ${Math.min(g.runde, MAKS)} av ${MAKS}</span><strong>${esc(navn)}</strong><span>${verdi} poeng · ${esc(KAT[kat].toLowerCase())}</span></div>${oppdr}<div class="stater">${rekke.map((s) => rad(s, tv ? g.navn[s] : s === eg ? 'Deg' : g.navn[s])).join('')}</div><p class="liten">Publikum vil ha: <strong>${STILER[vil].toLowerCase()}</strong>. Valgt alene gir det +3 gunst, valgt av begge +1 hver. Tre gaver i samme kategori gir +${SETT}. Hver tredje gunst du har igjen blir 1 poeng.</p>${kommende.length ? `<p class="liten">Kommer: ${esc(kommende.join(' · '))}</p>` : ''}`;
}
export function trekkUI(g, sete) {
  const maks = g.gunst[sete];
  return `<fieldset class="valgliste"><legend>Hvor mye byr du?</legend><div class="bud"><input type="range" name="bud" min="0" max="${maks}" value="${Math.min(maks, 3)}" aria-label="Bud"><output name="vis">${Math.min(maks, 3)}</output></div></fieldset>
<fieldset class="valgliste"><legend>Hva spiller du for galleriet?</legend>${STILER.map((t, i) => `<label class="valg"><input type="radio" name="stil" value="${i}"${i === 0 ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
}
export function etterVisning(el) {
  const r = el.querySelector('input[name=bud]'), o = el.querySelector('output[name=vis]');
  if (r && o) r.addEventListener('input', () => { o.textContent = r.value; });
}
export function les(el) {
  const b = el.querySelector('input[name=bud]'), s = el.querySelector('input[name=stil]:checked');
  return b && s ? { bud: Number(b.value), stil: Number(s.value) } : null;
}
export const runder = (g) => `Gave ${Math.min(g.runde, MAKS)} av ${MAKS}`;
export const taktikker = () => [{ id: 'ingen' }];
