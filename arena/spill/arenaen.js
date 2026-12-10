// Arenaen endrer seg: duell på et 7×7-brett uten terninger. Begge velger samtidig, og alt avgjøres av hvor motstanderen ender.
// Faren varsles to runder frem, kassene er synlige, og hver fare setter varige spor på brettet. Fra runde 7 stenger arenaen inn fra kantene.
import { rng, velg, klem, annen, manh, esc, kopi, hjerter } from '../kjerne.js';

export const info = { id: 'arenaen', navn: 'Arenaen endrer seg', hjelp: 'Duell uten terninger: gjett hvor motstanderen ender og slå dit. Faren varsles frem i tid.', lengde: '12 runder · ca. 10 min' };
const N = 7;
const MAKS = 12;
const HP = 6;
const KOL = 'ABCDEFG';
const RETN = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0] };
const NAVN4 = { opp: 'opp', ned: 'ned', venstre: 'venstre', hoyre: 'høyre' };
const rute = (x, y) => `${KOL[x]}${y + 1}`;
const nk = (x, y) => x + ',' + y;
const id = (t) => (t && typeof t === 'object' ? t.id : t);
const inn = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

export function valg(g, s) {
  const p = g[s], v = [];
  const terr = g.terr[nk(p.x, p.y)];
  Object.keys(RETN).forEach((k) => {
    const x = p.x + RETN[k][0], y = p.y + RETN[k][1];
    v.push({ id: k, grp: 'Flytt', tekst: k === 'hoyre' ? 'Høyre' : k[0].toUpperCase() + k.slice(1), av: !inn(x, y) });
  });
  Object.keys(RETN).forEach((k) => {
    const x = p.x + RETN[k][0], y = p.y + RETN[k][1];
    v.push({ id: 'sl_' + k, grp: 'Slå', tekst: `Slå mot ${inn(x, y) ? rute(x, y) : '–'} (${NAVN4[k]})`, hint: k === 'opp' ? 'Koster 1 forsyning. Du står stille og treffer bare hvis motstanderen ender der.' : '', av: p.fors < 1 || !inn(x, y) });
  });
  v.push({ id: 'bli', grp: 'Annet', tekst: 'Forsvar (stå stille)', hint: 'Tar 1 mindre skade fra slag. Du ser motstanderen selv i tåke.' });
  v.push({ id: 'spis', grp: 'Annet', tekst: 'Spis', hint: p.fors < 1 ? 'Krever 1 forsyning' : '+2 liv for 1 forsyning.', av: p.fors < 1 });
  v.push({ id: 'bygg', grp: 'Annet', tekst: 'Bygge barrikade her', hint: p.fors < 2 ? 'Krever 2 forsyninger' : 'Blokkerer ruten for begge resten av spillet.', av: p.fors < 2 });
  if (terr === 'aske' || terr === 'stein') v.push({ id: 'gjem', grp: 'Annet', tekst: 'Gjemme deg her', hint: 'Motstanderen ser ikke hvor du er neste runde.' });
  return v;
}
function nyFare(seed, runde) {
  const r = rng(seed * 131 + runde * 17 + 5);
  const type = velg(r, runde <= 2 ? ['flom', 'brann', 'ras'] : ['flom', 'brann', 'ras', 'storm', 'take', 'take']);
  const f = { type };
  if (type === 'flom') f.y = 1 + Math.floor(r() * (N - 2));
  else if (type === 'brann') f.x = 1 + Math.floor(r() * (N - 2));
  else if (type === 'ras') { f.x = 1 + Math.floor(r() * (N - 2)); f.y = 1 + Math.floor(r() * (N - 2)); }
  return f;
}
function celler(h) {
  const ut = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let t = false;
    if (h.type === 'flom') t = y === h.y;
    else if (h.type === 'brann') t = x === h.x;
    else if (h.type === 'ras') t = Math.abs(x - h.x) <= 1 && Math.abs(y - h.y) <= 1;
    else if (h.type === 'storm') t = x === 0 || y === 0 || x === N - 1 || y === N - 1;
    if (t) ut.push([x, y]);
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
const ring = (runde) => (runde >= 11 ? 3 : runde >= 9 ? 2 : runde >= 7 ? 1 : 0);
const iRing = (x, y, nivaa) => nivaa >= 1 && (Math.min(x, y, N - 1 - x, N - 1 - y) < nivaa);

function kasser(seed, runde, behold, bruktte) {
  const r = rng(seed * 977 + runde * 31);
  const ut = behold.slice();
  const typer = ['mat', 'mat', 'vapen', 'kikkert', 'mat'];
  for (let k = 0, f = 0; f < 3 && k < 200; k++) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    if (bruktte.has(nk(x, y)) || ut.some((q) => q.x === x && q.y === y) || iRing(x, y, ring(runde + 1))) continue;
    ut.push({ x, y, t: typer[Math.floor(r() * typer.length)] });
    f++;
  }
  return ut;
}
export function ny(seed, navn) {
  const p = (x, y) => ({ x, y, hp: HP, fors: 1, vapen: 0, kikk: 0, gjemt: false, fast: false });
  const g = { seed, navn, runde: 1, a: p(1, 1), b: p(5, 5), terr: {}, sist: '' };
  g.kasse = kasser(seed, 1, [], new Set([nk(1, 1), nk(5, 5)]));
  g.fare = nyFare(seed, 1); g.neste = nyFare(seed, 2);
  g.sett = { a: { x: 5, y: 5 }, b: { x: 1, y: 1 } };
  return g;
}
export const hvem = () => ['a', 'b'];
function synlig(g, s) {
  const o = annen(s);
  if (g[s].kikk > 0) return true;
  return g.fare.type !== 'take' && !g[o].gjemt;
}
export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const T = {};
  ['a', 'b'].forEach((s) => {
    const k = id(trekk[s]);
    const v = valg(g, s).find((o) => o.id === k && !o.av);
    T[s] = v ? k : 'bli';
  });
  const S = ['a', 'b'];
  const start = { a: { x: g.a.x, y: g.a.y }, b: { x: g.b.x, y: g.b.y } };
  const slut = { a: { ...start.a }, b: { ...start.b } };
  // flytting
  S.forEach((s) => {
    if (!RETN[T[s]]) return;
    if (g.terr[nk(start[s].x, start[s].y)] === 'gjorme' && g[s].fast) { n[s].fast = false; ev.push(`${g.navn[s]} satt fast i gjørmen.`); return; }
    const x = start[s].x + RETN[T[s]][0], y = start[s].y + RETN[T[s]][1];
    if (!inn(x, y)) return;
    if (g.terr[nk(x, y)] === 'barr') { ev.push(`${g.navn[s]} ble stoppet av en barrikade.`); return; }
    slut[s] = { x, y };
  });
  for (let it = 0; it < 3; it++) {
    const A = slut.a, B = slut.b;
    const sammen = A.x === B.x && A.y === B.y;
    const bytte = A.x === start.b.x && A.y === start.b.y && B.x === start.a.x && B.y === start.a.y && (A.x !== start.a.x || A.y !== start.a.y);
    if (sammen || bytte) {
      const flyttet = S.filter((s) => slut[s].x !== start[s].x || slut[s].y !== start[s].y);
      flyttet.forEach((s) => { slut[s] = { ...start[s] }; });
      ev.push('De støtte sammen og ble stående.');
    }
  }
  S.forEach((s) => {
    n[s].x = slut[s].x; n[s].y = slut[s].y;
    if (RETN[T[s]] && (slut[s].x !== start[s].x || slut[s].y !== start[s].y)) n[s].fast = g.terr[nk(slut[s].x, slut[s].y)] === 'gjorme';
  });
  // andre handlinger
  S.forEach((s) => {
    const p = n[s];
    if (T[s] === 'spis') { p.fors--; p.hp = Math.min(HP, p.hp + 2); ev.push(`${g.navn[s]} spiste (+2).`); }
    else if (T[s] === 'bygg') { p.fors -= 2; n.terr[nk(p.x, p.y)] = 'barr'; ev.push(`${g.navn[s]} bygde en barrikade på ${rute(p.x, p.y)}.`); }
  });
  // slag
  const dekning = (s) => (['stein', 'barr'].includes(g.terr[nk(n[s].x, n[s].y)]) ? 1 : 0);
  const slag = {};
  S.forEach((s) => { if (T[s].startsWith('sl_')) slag[s] = T[s].slice(3); });
  S.forEach((s) => {
    if (!slag[s]) return;
    const o = annen(s), p = n[s];
    p.fors--;
    const tx = start[s].x + RETN[slag[s]][0], ty = start[s].y + RETN[slag[s]][1];
    const sk0 = 2 + (g[s].vapen > 0 ? 1 : 0);
    if (g[s].vapen > 0) p.vapen--;
    if (slut[o].x === tx && slut[o].y === ty) {
      const sk = Math.max(1, sk0 - (T[o] === 'bli' ? 1 : 0) - dekning(o));
      n[o].hp -= sk; n.sist = `slag fra ${g.navn[s]}`;
      ev.push(`${g.navn[s]} slo mot ${rute(tx, ty)} og traff ${g.navn[o]} (−${sk}).`);
    } else ev.push(`${g.navn[s]} slo mot ${rute(tx, ty)} og traff ingenting.`);
  });
  // faren og ringen
  const treff = new Set(celler(g.fare).map(([x, y]) => nk(x, y)));
  const rn = ring(g.runde);
  S.forEach((s) => {
    const p = n[s];
    const iFare = treff.has(nk(p.x, p.y)) && g.fare.type !== 'take';
    const iR = iRing(p.x, p.y, rn);
    if (!iFare && !iR) return;
    let sk = 2;
    sk = Math.max(0, sk - dekning(s));
    if (sk > 0) { p.hp -= sk; n.sist = 'arenaen'; ev.push(`${g.navn[s]} ble tatt av ${iFare ? 'arenaen' : 'den lukkende ringen'} (−${sk}).`); }
    else ev.push(`${g.navn[s]} unngikk skaden bak dekning.`);
  });
  if (g.fare.type !== 'take' && g.fare.type !== 'storm') {
    const sp = g.fare.type === 'flom' ? 'gjorme' : g.fare.type === 'brann' ? 'aske' : 'stein';
    celler(g.fare).forEach(([x, y]) => { if (n.terr[nk(x, y)] !== 'stein' || sp === 'stein') n.terr[nk(x, y)] = sp; });
    n.kasse = n.kasse.filter((k) => !(g.fare.type === 'brann' && treff.has(nk(k.x, k.y))));
  }
  if (g.fare.type === 'storm') celler(g.fare).forEach(([x, y]) => { if (n.terr[nk(x, y)] === 'barr') delete n.terr[nk(x, y)]; });
  // kasser
  S.forEach((s) => {
    const p = n[s];
    if (p.hp <= 0) return;
    const i = n.kasse.findIndex((q) => q.x === p.x && q.y === p.y);
    if (i < 0) return;
    const t = n.kasse[i].t;
    n.kasse.splice(i, 1);
    if (t === 'mat') { p.fors = Math.min(4, p.fors + 1); ev.push(`${g.navn[s]} tok en forsyning.`); }
    else if (t === 'vapen') { p.vapen = 2; ev.push(`${g.navn[s]} tok et våpen. De neste to slagene gjør +1.`); }
    else { p.kikk = 3; ev.push(`${g.navn[s]} tok en kikkert og ser motstanderen i tre runder, også i tåke.`); }
  });
  S.forEach((s) => { n[s].gjemt = T[s] === 'gjem'; if (g[s].kikk > 0 && n[s].kikk === g[s].kikk) n[s].kikk = g[s].kikk - 1; });
  n.runde = g.runde + 1;
  if ([4, 7, 10].includes(n.runde)) n.kasse = kasser(g.seed, n.runde, n.kasse, new Set([nk(n.a.x, n.a.y), nk(n.b.x, n.b.y)]));
  n.fare = g.neste; n.neste = nyFare(g.seed, n.runde + 1);
  S.forEach((s) => { if (synlig(n, s)) n.sett[s] = { x: n[annen(s)].x, y: n[annen(s)].y }; });
  if (!ev.length) ev.push('Ingenting skjedde denne runden.');
  return { g: n, hendelser: ev };
}
export function ferdig(g) {
  const { a, b } = g, d = Math.min(g.runde - 1, MAKS);
  if (a.hp <= 0 && b.hp <= 0) return { vinner: 'uavgjort', tittel: 'Begge falt', tekst: `Begge falt i runde ${d}.` };
  if (a.hp <= 0 || b.hp <= 0) {
    const v = a.hp <= 0 ? 'b' : 'a', t = annen(v);
    const tittel = g.sist === 'arenaen' ? 'Arenaen tok motstanderen' : 'Eneste overlevende';
    return { vinner: v, tittel, tekst: `${g.navn[t]} falt i runde ${d} (${g.sist || 'arenaen'}). ${g.navn[v]} står igjen.` };
  }
  if (g.runde > MAKS) {
    if (a.hp === b.hp && a.fors === b.fors) return { vinner: 'uavgjort', tittel: 'Like til slutt', tekst: `Begge overlevde med ${a.hp} liv og ${a.fors} forsyninger.` };
    const v = a.hp !== b.hp ? (a.hp > b.hp ? 'a' : 'b') : (a.fors > b.fors ? 'a' : 'b');
    return { vinner: v, tittel: a.hp !== b.hp ? 'Flest liv' : 'Best forberedt', tekst: `${g.navn[v]} overlevde (${g[v].hp} mot ${g[annen(v)].hp} liv${a.hp === b.hp ? `, ${g[v].fors} mot ${g[annen(v)].fors} forsyninger` : ''}).` };
  }
  return null;
}
const SYMB = { gjorme: ['gjorme', '≈'], aske: ['aske', '·'], stein: ['stein', '▲'], barr: ['barr', '▮'] };
const KS = { mat: '◈', vapen: '⚔', kikkert: '◉' };
export function brett(g, sete) {
  const tv = sete === 'tv';
  if (tv) sete = 'a';
  const mot = annen(sete);
  const fog = g.fare.type === 'take';
  const ser = tv ? !fog : synlig(g, sete);
  const treff = new Set(celler(g.fare).map(([x, y]) => nk(x, y)));
  const rn = ring(g.runde);
  let h = '<div class="rutenett arenaen" style="--n:7"><span class="hode"></span>';
  for (let x = 0; x < N; x++) h += `<span class="hode">${KOL[x]}</span>`;
  for (let y = 0; y < N; y++) {
    h += `<span class="hode">${y + 1}</span>`;
    for (let x = 0; x < N; x++) {
      const k = [];
      if (treff.has(nk(x, y)) && g.fare.type !== 'take') k.push('fare');
      if (iRing(x, y, rn)) k.push('ring');
      const t = g.terr[nk(x, y)];
      if (t) k.push(SYMB[t][0]);
      let c = t ? `<i class="spor" title="${t}">${SYMB[t][1]}</i>` : '';
      const kx = g.kasse.find((q) => q.x === x && q.y === y);
      if (kx) c += `<i class="forsyn" title="${kx.t}">${KS[kx.t]}</i>`;
      if (g[mot].x === x && g[mot].y === y && ser) c += `<b class="brikke mot">${esc(g.navn[mot][0].toUpperCase())}</b>`;
      else if (!ser && !tv && g.sett[sete].x === x && g.sett[sete].y === y) c += `<b class="brikke mot spokelse" title="Sist sett her">?</b>`;
      if (g[sete].x === x && g[sete].y === y && !(tv && fog)) c += `<b class="brikke du">${esc(g.navn[sete][0].toUpperCase())}</b>`;
      h += `<span class="rute ${k.join(' ')}">${c}</span>`;
    }
  }
  h += '</div>';
  const tittel = (s) => (tv ? g.navn[s] : s === sete ? 'Deg' : g.navn[s]);
  const stat = (s) => {
    const p = g[s], eier = tv || s === sete;
    const ext = [];
    if (p.vapen > 0) ext.push(`våpen (${p.vapen})`);
    if (p.kikk > 0) ext.push(`kikkert (${p.kikk})`);
    if (p.gjemt) ext.push('gjemt');
    return `<div class="stat"><b>${esc(tittel(s))}</b><span class="liv">${hjerter(p.hp, HP)}</span><span>Forsyninger: ${p.fors}${ext.length ? ' · ' + ext.join(', ') : ''}</span></div>`;
  };
  const posTekst = tv ? (fog ? 'Tåken skjuler begge.' : '') : ser ? `Du står på ${rute(g[sete].x, g[sete].y)}, ${esc(g.navn[mot])} på ${rute(g[mot].x, g[mot].y)}.` : `Du står på ${rute(g[sete].x, g[sete].y)}. Du ser ikke ${esc(g.navn[mot])}; ? viser hvor ${esc(g.navn[mot])} sist ble sett.`;
  const neste = `Neste runde: ${fareTekst(g.neste)}.`;
  const ringTekst = rn >= 3 ? 'Bare midtruten er trygg nå.' : rn === 2 ? 'To ytre ringer er lukket. Neste lukkes i runde 11.' : rn === 1 ? 'Ytterste ring er lukket (2 liv). Neste lukkes i runde 9, så runde 11.' : 'Ringene lukkes innenfra og ut: ytterste i runde 7, neste i 9, så 11. Lukket rute tar 2 liv.';
  return `<div class="varsel ${g.fare.type}">⚠ ${esc(fareTekst(g.fare))}</div><p class="liten neste">${neste}</p>${h}<p class="liten">${posTekst} Faren tar 2 liv, dekning (▲ ▮) tar 1. ${ringTekst} ◈ forsyning · ⚔ våpen · ◉ kikkert · ≈ gjørme · · aske · ▲ stein · ▮ barrikade.</p><div class="stater">${stat(sete)}${stat(mot)}</div>`;
}
export function trekkUI(g, sete) {
  const gr = {};
  valg(g, sete).forEach((o) => { (gr[o.grp] = gr[o.grp] || []).push(o); });
  return Object.entries(gr).map(([t, l]) => `<fieldset class="valgliste"><legend>${esc(t)}</legend>${l.map((o) => `<label class="valg${o.av ? ' av' : ''}"><input type="radio" name="t" value="${o.id}"${o.av ? ' disabled' : ''}${o.id === 'bli' ? ' checked' : ''}><span>${esc(o.tekst)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')}</fieldset>`).join('');
}
export function les(el) {
  const c = el.querySelector('input[name=t]:checked');
  return c ? { id: c.value } : null;
}
export const runder = (g) => `Runde ${Math.min(g.runde, MAKS)} av ${MAKS}`;
