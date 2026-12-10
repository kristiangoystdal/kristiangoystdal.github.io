// Sponsorpoeng: åtte runder med en gave på spill. Dere byr hemmelig, og velger en stil publikum kanskje liker.
import { rng, velg, annen, esc, kopi } from '../kjerne.js';

export const info = { id: 'sponsor', navn: 'Sponsorpoeng', hjelp: 'By på gavene og spill for galleriet. Mest poeng etter åtte runder vinner.', lengde: '8 runder · ca. 6 min' };
const MAKS = 8;
const START = 20;
const BONUS = 3;
export const STILER = ['Heltemodig', 'Sjarmerende', 'Skummel'];
const GAVER = [
  ['Vannflaske', 2], ['Brødskive', 2], ['Førstehjelpsskrin', 4], ['Kniv', 3], ['Tennstål', 3], ['Varmt teppe', 3],
  ['Nattkikkert', 4], ['Bue og piler', 5], ['Hermetikk', 2], ['Tau', 1], ['Gryte', 1], ['Kart', 3], ['Regnfrakk', 2], ['Stor sekk', 1],
];
export function ny(seed, navn) {
  const r = rng(seed);
  const gaver = [];
  while (gaver.length < MAKS) {
    const x = velg(r, GAVER);
    if (gaver.filter((q) => q[0] === x[0]).length < 1) gaver.push(x);
  }
  return { seed, navn, runde: 1, gaver, gunst: { a: START, b: START }, poeng: { a: 0, b: 0 }, brukt: [], historikk: [] };
}
export const hvem = () => ['a', 'b'];
function normaliser(g, s, t) {
  const bud = Math.max(0, Math.min(g.gunst[s], Math.floor(Number(t && t.bud) || 0)));
  const stil = [0, 1, 2].includes(Number(t && t.stil)) ? Number(t.stil) : 0;
  return { bud, stil };
}
export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const T = { a: normaliser(g, 'a', trekk.a), b: normaliser(g, 'b', trekk.b) };
  const [navn, verdi] = g.gaver[g.runde - 1];
  const r = rng(g.seed * 7 + g.runde);
  const vekt = [0, 1, 2].map((i) => (g.brukt.includes(i) ? 1 : 3));
  let trekkTall = r() * vekt.reduce((p, q) => p + q, 0), stemning = 0;
  for (let i = 0; i < 3; i++) { if (trekkTall < vekt[i]) { stemning = i; break; } trekkTall -= vekt[i]; }
  ev.push(`Budene: ${g.navn.a} ${T.a.bud}, ${g.navn.b} ${T.b.bud}. Gaven var ${navn.toLowerCase()} (${verdi}).`);
  if (T.a.bud === T.b.bud) {
    ['a', 'b'].forEach((s) => { const pris = T[s].bud > 0 ? 1 : 0; n.gunst[s] -= pris; });
    ev.push(T.a.bud === 0 ? 'Ingen ville ha gaven.' : 'Likt bud: gaven gikk tapt, og begge betalte 1.');
  } else {
    const v = T.a.bud > T.b.bud ? 'a' : 'b';
    n.gunst[v] -= T[v].bud;
    n.poeng[v] += verdi;
    ev.push(`${g.navn[v]} vant gaven og betalte ${T[v].bud}.`);
  }
  ev.push(`Publikum ville ha ${STILER[stemning].toLowerCase()}.`);
  ['a', 'b'].forEach((s) => {
    if (T[s].stil === stemning) { n.gunst[s] += BONUS; ev.push(`${g.navn[s]} traff stemningen (+${BONUS} gunst).`); }
  });
  n.brukt = [...new Set([T.a.stil, T.b.stil])];
  n.historikk = [...g.historikk, { r: g.runde, a: T.a, b: T.b, stemning }];
  n.runde = g.runde + 1;
  return { g: n, hendelser: ev };
}
export const sum = (g, s) => g.poeng[s] + Math.floor(g.gunst[s] / 4);
export function ferdig(g) {
  if (g.runde <= MAKS) return null;
  const a = sum(g, 'a'), b = sum(g, 'b');
  const txt = `Sluttsum: ${g.navn.a} ${a}, ${g.navn.b} ${b} (gavepoeng pluss en fjerdedel av gjenværende gunst).`;
  if (a === b) return { vinner: 'uavgjort', tekst: txt };
  return { vinner: a > b ? 'a' : 'b', tekst: txt };
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  if (tv) sete = 'a';
  const mot = annen(sete);
  const [navn, verdi] = g.gaver[Math.min(g.runde, MAKS) - 1];
  const rad = (s, t) => `<div class="stat"><b>${esc(t)}</b><span>Gunst igjen: <strong>${g.gunst[s]}</strong></span><span>Gavepoeng: <strong>${g.poeng[s]}</strong></span></div>`;
  const brukt = g.brukt.length ? `Publikum har nettopp sett: ${g.brukt.map((i) => STILER[i].toLowerCase()).join(' og ')}. De blir fort lei.` : 'Publikum har ikke sett noe ennå.';
  return `<div class="gave"><span class="liten">Gave ${Math.min(g.runde, MAKS)} av ${MAKS}</span><strong>${esc(navn)}</strong><span>Verdt ${verdi} poeng</span></div><div class="stater">${rad(sete, tv ? g.navn[sete] : 'Deg')}${rad(mot, g.navn[mot])}</div><p class="liten">${brukt}</p>`;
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
