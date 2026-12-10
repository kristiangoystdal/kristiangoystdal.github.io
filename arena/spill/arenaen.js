// Arenaen endrer seg: to deltakere på et 7×7-brett. Hver runde varsles én fare, og begge velger hemmelig hva de gjør.
import { rng, velg, klem, annen, manh, esc, kopi, hjerter } from '../kjerne.js';

export const info = { id: 'arenaen', navn: 'Arenaen endrer seg', hjelp: 'Flytt hemmelig mens arenaen slår til. Siste på beina vinner.', lengde: '12 runder · ca. 8 min' };
const N = 7;
const MAKS = 12;
const HP = 6;
const RETN = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0], bli: [0, 0], slag: [0, 0], spis: [0, 0] };
export const HANDLINGER = [
  ['opp', 'Opp'], ['ned', 'Ned'], ['venstre', 'Venstre'], ['hoyre', 'Høyre'], ['bli', 'Bli stående'],
  ['slag', 'Slå (bruker 1 forsyning)'], ['spis', 'Spis (+2 liv, 1 forsyning)'],
];
const KOL = 'ABCDEFG';

function farceller(h) {
  const ut = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let treff = false;
    if (h.type === 'flom') treff = y === h.y;
    else if (h.type === 'brann') treff = x === h.x;
    else if (h.type === 'ras') treff = Math.abs(x - h.x) <= 1 && Math.abs(y - h.y) <= 1;
    else if (h.type === 'storm') treff = x === 0 || y === 0 || x === N - 1 || y === N - 1;
    if (treff) ut.push([x, y]);
  }
  return ut;
}
function nyFare(seed, runde) {
  const r = rng(seed * 131 + runde * 17 + 5);
  const type = velg(r, runde === 1 ? ['flom', 'brann'] : ['flom', 'brann', 'ras', 'storm', 'take', 'take']);
  if (type === 'flom') return { type, y: Math.floor(r() * N) };
  if (type === 'brann') return { type, x: Math.floor(r() * N) };
  if (type === 'ras') return { type, x: 1 + Math.floor(r() * (N - 2)), y: 1 + Math.floor(r() * (N - 2)) };
  return { type };
}
export function fareTekst(h) {
  if (h.type === 'flom') return `Flom i rad ${h.y + 1}`;
  if (h.type === 'brann') return `Brann i kolonne ${KOL[h.x]}`;
  if (h.type === 'ras') return `Ras rundt ${KOL[h.x]}${h.y + 1}`;
  if (h.type === 'storm') return 'Storm langs kantene';
  return 'Tåke: dere ser ikke hverandre';
}
const rute = (x, y) => `${KOL[x]}${y + 1}`;

export function ny(seed, navn) {
  const r = rng(seed);
  const kasse = [];
  while (kasse.length < 6) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    if ((x === 1 && y === 1) || (x === 5 && y === 5) || kasse.some((k) => k[0] === x && k[1] === y)) continue;
    kasse.push([x, y]);
  }
  return { seed, navn, runde: 1, a: { x: 1, y: 1, hp: HP, fors: 1 }, b: { x: 5, y: 5, hp: HP, fors: 1 }, kasse, fare: nyFare(seed, 1) };
}
export const hvem = () => ['a', 'b'];
function normaliser(g, s, t) {
  if (!HANDLINGER.some((h) => h[0] === t)) return 'bli';
  if ((t === 'slag' || t === 'spis') && g[s].fors < 1) return 'bli';
  return t;
}
export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const T = {};
  ['a', 'b'].forEach((s) => {
    T[s] = normaliser(g, s, trekk[s]);
    const [dx, dy] = RETN[T[s]];
    n[s].x = klem(g[s].x + dx, 0, N - 1);
    n[s].y = klem(g[s].y + dy, 0, N - 1);
  });
  ['a', 'b'].forEach((s) => {
    if (T[s] === 'spis') { n[s].fors--; n[s].hp = Math.min(HP, n[s].hp + 2); ev.push(`${g.navn[s]} spiste og fikk 2 liv tilbake.`); }
  });
  const slag = { a: T.a === 'slag', b: T.b === 'slag' };
  const naer = manh(n.a, n.b) <= 1;
  ['a', 'b'].forEach((s) => {
    if (!slag[s]) return;
    n[s].fors--;
    if (naer) { n[annen(s)].hp -= 2; ev.push(`${g.navn[s]} traff ${g.navn[annen(s)]} (−2).`); }
    else ev.push(`${g.navn[s]} slo i luften.`);
  });
  const farlige = farceller(g.fare);
  ['a', 'b'].forEach((s) => {
    if (farlige.some(([x, y]) => x === n[s].x && y === n[s].y)) { n[s].hp -= 2; ev.push(`${g.navn[s]} ble tatt av arenaen (−2).`); }
  });
  ['a', 'b'].forEach((s) => {
    if (n[s].hp <= 0) return;
    const i = n.kasse.findIndex(([x, y]) => x === n[s].x && y === n[s].y);
    if (i >= 0) { n[s].fors = Math.min(3, n[s].fors + 1); ev.push(`${g.navn[s]} fant en forsyning.`); }
  });
  n.kasse = n.kasse.filter(([x, y]) => !(['a', 'b'].some((s) => n[s].hp > 0 && n[s].x === x && n[s].y === y)));
  n.runde = g.runde + 1;
  if (n.kasse.length < 3) {
    const r = rng(g.seed * 7 + n.runde);
    for (let k = 0; k < 40 && n.kasse.length < 4; k++) {
      const x = Math.floor(r() * N), y = Math.floor(r() * N);
      if (!n.kasse.some((q) => q[0] === x && q[1] === y)) n.kasse.push([x, y]);
    }
  }
  n.fare = nyFare(g.seed, n.runde);
  if (!ev.length) ev.push('Ingenting skjedde denne runden.');
  return { g: n, hendelser: ev };
}
export function ferdig(g) {
  const { a, b } = g;
  if (a.hp <= 0 && b.hp <= 0) return { vinner: 'uavgjort', tekst: 'Begge falt i samme runde.' };
  if (a.hp <= 0) return { vinner: 'b', tekst: `${g.navn.b} står igjen som eneste overlevende.` };
  if (b.hp <= 0) return { vinner: 'a', tekst: `${g.navn.a} står igjen som eneste overlevende.` };
  if (g.runde > MAKS) {
    if (a.hp === b.hp) return { vinner: 'uavgjort', tekst: `Begge overlevde med ${a.hp} liv.` };
    const v = a.hp > b.hp ? 'a' : 'b';
    return { vinner: v, tekst: `${g.navn[v]} overlevde med flest liv (${g[v].hp} mot ${g[annen(v)].hp}).` };
  }
  return null;
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  if (tv) sete = 'a';
  const mot = annen(sete);
  const tatt = g.fare.type === 'take';
  const farlige = new Set(farceller(g.fare).map(([x, y]) => x + ',' + y));
  let h = '<div class="rutenett arenaen" style="--n:7"><span class="hode"></span>';
  for (let x = 0; x < N; x++) h += `<span class="hode">${KOL[x]}</span>`;
  for (let y = 0; y < N; y++) {
    h += `<span class="hode">${y + 1}</span>`;
    for (let x = 0; x < N; x++) {
      const k = [];
      if (farlige.has(x + ',' + y)) k.push('fare');
      let inn = '';
      if (g.kasse.some((q) => q[0] === x && q[1] === y)) inn += '<i class="forsyn" title="Forsyning">◈</i>';
      if (g[mot].x === x && g[mot].y === y && !tatt) inn += `<b class="brikke mot">${esc(g.navn[mot][0].toUpperCase())}</b>`;
      if (g[sete].x === x && g[sete].y === y && !(tv && tatt)) inn += `<b class="brikke du">${esc(g.navn[sete][0].toUpperCase())}</b>`;
      h += `<span class="rute ${k.join(' ')}">${inn}</span>`;
    }
  }
  h += '</div>';
  const tittel = (s) => (tv ? g.navn[s] : s === sete ? 'Deg' : g.navn[s]);
  const stat = (s) => `<div class="stat"><b>${esc(tittel(s))}</b><span class="liv">${hjerter(g[s].hp, HP)}</span><span>Forsyninger: ${g[s].fors}</span></div>`;
  const posTekst = tv ? (tatt ? 'Tåken skjuler begge.' : '') : tatt ? 'Tåken skjuler motstanderen.' : `Du står på ${rute(g[sete].x, g[sete].y)}, ${esc(g.navn[mot])} på ${rute(g[mot].x, g[mot].y)}.`;
  return `<div class="varsel ${g.fare.type}">⚠ ${esc(fareTekst(g.fare))}</div>${h}<p class="liten">${posTekst} Rødt felt tar 2 liv. ◈ er en forsyning.</p><div class="stater">${stat(sete)}${stat(mot)}</div>`;
}
export function trekkUI(g, sete) {
  return `<fieldset class="valgliste"><legend>Hva gjør du?</legend>${HANDLINGER.map(([v, t], i) => {
    const av = (v === 'slag' || v === 'spis') && g[sete].fors < 1;
    return `<label class="valg${av ? ' av' : ''}"><input type="radio" name="t" value="${v}"${av ? ' disabled' : ''}${i === 4 ? ' checked' : ''}><span>${t}</span></label>`;
  }).join('')}</fieldset>`;
}
export function les(el) {
  const c = el.querySelector('input[name=t]:checked');
  return c ? c.value : null;
}
export const runder = (g) => `Runde ${Math.min(g.runde, MAKS)} av ${MAKS}`;
