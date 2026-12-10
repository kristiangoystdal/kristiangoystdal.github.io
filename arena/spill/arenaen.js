// Arenaen endrer seg: duell på et 7×7-brett. Faren varsles, men treffer ikke alltid der den sier. Hver fare etterlater spor
// som skjer med brettet resten av spillet: gjørme, aske og steinur. Valgene dine åpner nye valg senere.
import { rng, velg, vekta, sjanse, tall, klem, annen, manh, esc, kopi, hjerter, hash } from '../kjerne.js';

export const info = { id: 'arenaen', navn: 'Arenaen endrer seg', hjelp: 'Duell på et brett som forandrer seg. Faren varsles, men treffer ikke alltid der den sier.', lengde: '12 runder · ca. 8 min' };
const N = 7;
const MAKS = 12;
const HP = 7;
const RETN = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0] };
const KOL = 'ABCDEFG';
const rute = (x, y) => `${KOL[x]}${y + 1}`;
const nk = (x, y) => x + ',' + y;
const id = (t) => (t && typeof t === 'object' ? t.id : t);

function valg(g, s) {
  const p = g[s], v = [];
  [['opp', 'Opp'], ['ned', 'Ned'], ['venstre', 'Venstre'], ['hoyre', 'Høyre']].forEach(([k, t]) => v.push({ id: k, tekst: t }));
  v.push({ id: 'bli', tekst: 'Bli stående', hint: 'Du holder posisjonen og ser deg om.' });
  v.push({ id: 'slag', tekst: 'Slå', hint: p.fors < 1 ? 'Krever 1 forsyning' : 'Må være ved siden av motstanderen. Kan bomme.', av: p.fors < 1 });
  v.push({ id: 'spis', tekst: 'Spis', hint: p.fors < 1 ? 'Krever 1 forsyning' : 'Gir liv, men ikke alltid like mye.', av: p.fors < 1 });
  const terr = g.terr[nk(p.x, p.y)];
  if (p.blor > 0) v.push({ id: 'bind', tekst: 'Binde sårene', hint: p.fors < 1 ? 'Krever 1 forsyning' : 'Stopper blødningen. Koster 1 forsyning.', av: p.fors < 1 });
  if (p.fors >= 2) v.push({ id: 'bygg', tekst: 'Bygge en barrikade her', hint: 'Blokkerer ruten for alle når du går. Koster 2 forsyninger.' });
  if (terr === 'aske' || terr === 'stein') v.push({ id: 'gjem', tekst: 'Gjemme deg i ' + (terr === 'aske' ? 'asken' : 'steinene'), hint: 'Du blir vanskelig å treffe og ses ikke i tåke.' });
  if (p.treff >= 2 && p.fors >= 1) v.push({ id: 'raseri', tekst: 'Svare med raseri', hint: 'Du har blitt truffet nok. Et hardt slag, men det koster.' });
  return v;
}

function nyFare(g, runde) {
  const r = rng(g.seed * 131 + runde * 17 + 5);
  const type = velg(r, runde === 1 ? ['flom', 'brann'] : ['flom', 'brann', 'ras', 'storm', 'take', 'take']);
  const f = { type, avvik: sjanse(r, 0.3) ? velg(r, [-1, 1]) : 0 };
  if (type === 'flom') f.y = Math.floor(r() * N);
  else if (type === 'brann') f.x = Math.floor(r() * N);
  else if (type === 'ras') { f.x = 1 + Math.floor(r() * (N - 2)); f.y = 1 + Math.floor(r() * (N - 2)); }
  return f;
}
function farceller(h, ekte) {
  const d = ekte ? h.avvik : 0, ut = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let treff = false;
    if (h.type === 'flom') treff = y === klem(h.y + d, 0, N - 1);
    else if (h.type === 'brann') treff = x === klem(h.x + d, 0, N - 1);
    else if (h.type === 'ras') treff = Math.abs(x - klem(h.x + d, 0, N - 1)) <= 1 && Math.abs(y - h.y) <= 1;
    else if (h.type === 'storm') treff = x === 0 || y === 0 || x === N - 1 || y === N - 1;
    if (treff) ut.push([x, y]);
  }
  return ut;
}
export function fareTekst(h) {
  if (h.type === 'flom') return `Flom i rad ${h.y + 1}`;
  if (h.type === 'brann') return `Brann i kolonne ${KOL[h.x]}`;
  if (h.type === 'ras') return `Ras rundt ${KOL[h.x]}${h.y + 1}`;
  if (h.type === 'storm') return 'Storm langs kantene';
  return 'Tåke: dere ser ikke hverandre';
}

export function ny(seed, navn) {
  const r = rng(seed);
  const kasse = [];
  while (kasse.length < 6) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    if ((x === 1 && y === 1) || (x === 5 && y === 5) || kasse.some((k) => k[0] === x && k[1] === y)) continue;
    kasse.push([x, y]);
  }
  const p = (x, y) => ({ x, y, hp: HP, fors: 1, blor: 0, vapen: 0, treff: 0, sliten: 0, gjemt: false, kart: false });
  const g = { seed, navn, runde: 1, a: p(1, 1), b: p(5, 5), kasse, terr: {}, sist: '', fare: null };
  g.fare = nyFare(g, 1);
  return g;
}
export const hvem = () => ['a', 'b'];

export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const T = {};
  ['a', 'b'].forEach((s) => {
    const k = id(trekk[s]);
    const v = valg(g, s).find((o) => o.id === k && !o.av);
    T[s] = v ? k : 'bli';
  });
  const r = rng(g.seed * 7 + g.runde * 13 + hash(T.a + T.b));
  ['a', 'b'].forEach((s) => { n[s].gjemt = false; n[s].kart = false; });
  // flytting
  ['a', 'b'].forEach((s) => {
    let k = T[s];
    if (!RETN[k]) return;
    if (g.terr[nk(g[s].x, g[s].y)] === 'gjorme' && sjanse(r, 0.4)) { ev.push(`${g.navn[s]} satt fast i gjørmen.`); return; }
    let [dx, dy] = RETN[k];
    if (sjanse(r, 0.12)) { [dx, dy] = dx ? [0, velg(r, [-1, 1])] : [velg(r, [-1, 1]), 0]; ev.push(`${g.navn[s]} gled ut og havnet et annet sted.`); }
    const x = klem(g[s].x + dx, 0, N - 1), y = klem(g[s].y + dy, 0, N - 1);
    if (g.terr[nk(x, y)] === 'barr') { ev.push(`${g.navn[s]} ble stoppet av en barrikade.`); return; }
    n[s].x = x; n[s].y = y;
  });
  if (n.a.x === n.b.x && n.a.y === n.b.y) { n.b.x = g.b.x; n.b.y = g.b.y; if (n.a.x === n.b.x && n.a.y === n.b.y) { n.a.x = g.a.x; n.a.y = g.a.y; } }
  // handlinger uten kamp
  ['a', 'b'].forEach((s) => {
    const k = T[s], p = n[s];
    if (k === 'spis') { p.fors--; const h = tall(r, 1, 3); p.hp = Math.min(HP, p.hp + h); ev.push(`${g.navn[s]} spiste (+${h}).`); }
    else if (k === 'bind') { p.fors--; p.blor = 0; ev.push(`${g.navn[s]} bandt sårene.`); }
    else if (k === 'bygg') { p.fors -= 2; n.terr[nk(p.x, p.y)] = 'barr'; ev.push(`${g.navn[s]} bygde en barrikade på ${rute(p.x, p.y)}.`); }
    else if (k === 'gjem') { p.gjemt = true; ev.push(`${g.navn[s]} gjemte seg.`); }
  });
  // kamp
  const naer = manh(n.a, n.b) <= 1;
  ['a', 'b'].forEach((s) => {
    const k = T[s];
    if (k !== 'slag' && k !== 'raseri') return;
    const o = annen(s), p = n[s], m = n[o];
    p.fors--;
    if (!naer) { ev.push(`${g.navn[s]} slo i luften.`); p.sliten = 1; return; }
    let sti = 0.72 - (p.sliten ? 0.2 : 0) - (g.terr[nk(m.x, m.y)] === 'stein' ? 0.2 : 0) - (m.gjemt ? 0.3 : 0) + (k === 'raseri' ? 0.1 : 0);
    if (sjanse(r, sti)) {
      let sk = tall(r, 1, 2) + (p.vapen > 0 ? 1 : 0) + (k === 'raseri' ? 1 : 0);
      if (p.vapen > 0) p.vapen--;
      m.hp -= sk; m.treff++; p.sliten = 0;
      n.sist = `slag fra ${g.navn[s]}`;
      let tekst = `${g.navn[s]} traff ${g.navn[o]} (−${sk}).`;
      if (sjanse(r, 0.5)) { m.blor = 2; tekst += ` ${g.navn[o]} blør.`; }
      ev.push(tekst);
    } else { p.sliten = 1; ev.push(`${g.navn[s]} bommet.`); }
  });
  // fare
  const varsel = new Set(farceller(g.fare, false).map(([x, y]) => nk(x, y)));
  const faktisk = farceller(g.fare, true);
  const treff = new Set(faktisk.map(([x, y]) => nk(x, y)));
  if (g.fare.avvik && g.fare.type !== 'take' && g.fare.type !== 'storm') ev.push(`Faren traff ${g.fare.avvik > 0 ? 'ett felt lenger' : 'ett felt tidligere'} enn varslet.`);
  ['a', 'b'].forEach((s) => {
    const p = n[s];
    if (treff.has(nk(p.x, p.y)) && g.fare.type !== 'take') {
      let sk = 2;
      if (g.terr[nk(p.x, p.y)] === 'stein' || p.gjemt) sk = 1;
      if (g.terr[nk(p.x, p.y)] === 'barr') sk = 1;
      p.hp -= sk; n.sist = 'arenaen';
      ev.push(`${g.navn[s]} ble tatt av arenaen (−${sk}).`);
    }
  });
  // spor etter faren
  if (g.fare.type !== 'take' && g.fare.type !== 'storm') {
    const sp = g.fare.type === 'flom' ? 'gjorme' : g.fare.type === 'brann' ? 'aske' : 'stein';
    faktisk.forEach(([x, y]) => { if (n.terr[nk(x, y)] !== 'barr' || g.fare.type !== 'flom') n.terr[nk(x, y)] = sp; });
  }
  if (g.fare.type === 'storm') faktisk.forEach(([x, y]) => { if (n.terr[nk(x, y)] === 'barr') delete n.terr[nk(x, y)]; });
  // blødning
  ['a', 'b'].forEach((s) => {
    const p = n[s];
    if (p.blor > 0 && T[s] !== 'bind') { p.hp -= 1; p.blor--; n.sist = 'blodtap'; ev.push(`${g.navn[s]} blør (−1).`); }
  });
  // forsyninger
  ['a', 'b'].forEach((s) => {
    const p = n[s];
    if (p.hp <= 0) return;
    const i = n.kasse.findIndex(([x, y]) => x === p.x && y === p.y);
    if (i < 0) return;
    const t = vekta(r, [['mat', 5], ['vapen', 2], ['kart', 2], ['felle', 1.5]]);
    n.kasse.splice(i, 1);
    if (t === 'mat') { p.fors = Math.min(4, p.fors + 1); ev.push(`${g.navn[s]} fant en forsyning.`); }
    else if (t === 'vapen') { p.vapen = 1; ev.push(`${g.navn[s]} fant et våpen. Neste slag blir hardere.`); }
    else if (t === 'kart') { p.kart = true; ev.push(`${g.navn[s]} fant en kikkert. Neste runde ser du motstanderen, selv i tåke.`); }
    else { p.hp -= 1; p.blor = 2; n.sist = 'en felle'; ev.push(`${g.navn[s]} åpnet en kasse som var en felle (−1, blør).`); }
  });
  n.runde = g.runde + 1;
  for (let k = 0; k < 40 && n.kasse.length < 4; k++) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    if (!n.kasse.some((q) => q[0] === x && q[1] === y) && n.terr[nk(x, y)] !== 'aske' && n.terr[nk(x, y)] !== 'barr') n.kasse.push([x, y]);
  }
  n.fare = nyFare(n, n.runde);
  if (!ev.length) ev.push('Ingenting skjedde denne runden.');
  return { g: n, hendelser: ev };
}
export function ferdig(g) {
  const { a, b } = g, d = Math.min(g.runde - 1, MAKS);
  if (a.hp <= 0 && b.hp <= 0) return { vinner: 'uavgjort', tittel: 'Begge falt', tekst: `Begge falt i runde ${d}.` };
  if (a.hp <= 0) return { vinner: 'b', tittel: g.sist === 'arenaen' ? 'Arenaen tok motstanderen' : 'Eneste overlevende', tekst: `${g.navn.a} falt i runde ${d} (${g.sist || 'arenaen'}). ${g.navn.b} står igjen.` };
  if (b.hp <= 0) return { vinner: 'a', tittel: g.sist === 'arenaen' ? 'Arenaen tok motstanderen' : 'Eneste overlevende', tekst: `${g.navn.b} falt i runde ${d} (${g.sist || 'arenaen'}). ${g.navn.a} står igjen.` };
  if (g.runde > MAKS) {
    if (a.hp === b.hp) return { vinner: 'uavgjort', tittel: 'Like til slutt', tekst: `Begge overlevde med ${a.hp} liv.` };
    const v = a.hp > b.hp ? 'a' : 'b';
    return { vinner: v, tittel: g[v].fors >= 3 ? 'Best forberedt' : 'Flest liv', tekst: `${g.navn[v]} overlevde med flest liv (${g[v].hp} mot ${g[annen(v)].hp}).` };
  }
  return null;
}
const SYMB = { gjorme: ['gjorme', '≈'], aske: ['aske', '·'], stein: ['stein', '▲'], barr: ['barr', '▮'] };
export function brett(g, sete) {
  const tv = sete === 'tv';
  if (tv) sete = 'a';
  const mot = annen(sete);
  const tatt = g.fare.type === 'take';
  const skjult = (s) => (tatt && !g[sete].kart) || g[s].gjemt;
  const varsel = new Set(farceller(g.fare, false).map(([x, y]) => nk(x, y)));
  let h = '<div class="rutenett arenaen" style="--n:7"><span class="hode"></span>';
  for (let x = 0; x < N; x++) h += `<span class="hode">${KOL[x]}</span>`;
  for (let y = 0; y < N; y++) {
    h += `<span class="hode">${y + 1}</span>`;
    for (let x = 0; x < N; x++) {
      const k = [];
      if (varsel.has(nk(x, y)) && g.fare.type !== 'take') k.push('fare');
      const t = g.terr[nk(x, y)];
      if (t) k.push(SYMB[t][0]);
      let inn = t ? `<i class="spor" title="${t}">${SYMB[t][1]}</i>` : '';
      if (g.kasse.some((q) => q[0] === x && q[1] === y)) inn += '<i class="forsyn" title="Kasse">◈</i>';
      if (g[mot].x === x && g[mot].y === y && !(tv ? tatt : skjult(mot))) inn += `<b class="brikke mot">${esc(g.navn[mot][0].toUpperCase())}</b>`;
      if (g[sete].x === x && g[sete].y === y && !(tv && tatt)) inn += `<b class="brikke du">${esc(g.navn[sete][0].toUpperCase())}</b>`;
      h += `<span class="rute ${k.join(' ')}">${inn}</span>`;
    }
  }
  h += '</div>';
  const tittel = (s) => (tv ? g.navn[s] : s === sete ? 'Deg' : g.navn[s]);
  const stat = (s) => {
    const p = g[s], eier = tv || s === sete;
    const ext = [];
    if (p.blor > 0) ext.push('blør');
    if (eier && !tv && p.vapen > 0) ext.push('våpen');
    if (p.sliten) ext.push('sliten');
    return `<div class="stat"><b>${esc(tittel(s))}</b><span class="liv">${hjerter(p.hp, HP)}</span><span>Forsyninger: ${eier ? p.fors : '?'}${ext.length ? ' · ' + ext.join(', ') : ''}</span></div>`;
  };
  const posTekst = tv ? (tatt ? 'Tåken skjuler begge.' : '') : tatt && !g[sete].kart ? 'Tåken skjuler motstanderen.' : `Du står på ${rute(g[sete].x, g[sete].y)}, ${esc(g.navn[mot])} på ${rute(g[mot].x, g[mot].y)}.`;
  const av = g.fare.type !== 'take' && g.fare.type !== 'storm' ? ' Faren kan treffe ett felt ved siden av.' : '';
  return `<div class="varsel ${g.fare.type}">⚠ ${esc(fareTekst(g.fare))}</div>${h}<p class="liten">${posTekst}${av} Rødt tar 1–2 liv. ◈ kasse (innhold ukjent) · ≈ gjørme · · aske · ▲ stein · ▮ barrikade.</p><div class="stater">${stat(sete)}${stat(mot)}</div>`;
}
export function trekkUI(g, sete) {
  return `<fieldset class="valgliste"><legend>Hva gjør du?</legend>${valg(g, sete).map((o) => `<label class="valg${o.av ? ' av' : ''}"><input type="radio" name="t" value="${o.id}"${o.av ? ' disabled' : ''}${o.id === 'bli' ? ' checked' : ''}><span>${esc(o.tekst)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')}</fieldset>`;
}
export function les(el) {
  const c = el.querySelector('input[name=t]:checked');
  return c ? { id: c.value } : null;
}
export const runder = (g) => `Runde ${Math.min(g.runde, MAKS)} av ${MAKS}`;
