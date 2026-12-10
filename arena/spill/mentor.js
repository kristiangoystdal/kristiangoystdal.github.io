// Mentor og deltaker: samarbeid. Deltakeren går i arenaen og ser bare nærmiljøet. Mentoren ser alt, men kan bare sende gaver og én kort beskjed per dag.
import { rng, velg, klem, annen, manh, esc, kopi, hjerter } from '../kjerne.js';

export const info = { id: 'mentor', navn: 'Mentor og deltaker', hjelp: 'Samarbeid: mentoren ser alt, deltakeren ser bare det som er nær. Overlev ti dager.', lengde: '10 dager · ca. 10 min' };
const N = 9;
const MAKS = 10;
const HP = 8;
const BUDSJETT = 6;
export const GAVER = { vann: ['Vann', 1], mat: ['Mat', 1], skjold: ['Skjold', 2], kart: ['Kart', 2] };
const RETN = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0], bli: [0, 0], hvile: [0, 0] };
const DELTAKER = [['opp', 'Opp'], ['ned', 'Ned'], ['venstre', 'Venstre'], ['hoyre', 'Høyre'], ['bli', 'Bli stående'], ['hvile', 'Hvil (+1 liv)']];

export function ny(seed, navn, opt = {}) {
  const r = rng(seed);
  const mentor = opt.mentor === 'b' ? 'b' : 'a';
  const kart = Array.from({ length: N }, () => Array(N).fill('.'));
  const sett = (tegn, antall) => {
    let k = 0;
    for (let t = 0; k < antall && t < 800; t++) {
      const x = Math.floor(r() * N), y = Math.floor(r() * N);
      if ((x <= 2 && y >= 6) || kart[y][x] !== '.') continue;
      kart[y][x] = tegn;
      k++;
    }
  };
  sett('#', 12); sett('V', 3); sett('M', 4); sett('F', 5);
  const rivaler = [];
  for (let t = 0; rivaler.length < 2 && t < 800; t++) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    if (kart[y][x] === '#' || manh({ x, y }, { x: 1, y: 7 }) < 8) continue;
    rivaler.push({ x, y });
  }
  while (rivaler.length < 2) rivaler.push({ x: N - 1, y: 0 });
  return { seed, navn, mentor, delt: annen(mentor), dag: 1, fase: 'mentor', kart, d: { x: 1, y: 7, hp: HP, torst: 0, skjold: 0 }, rivaler, budsjett: BUDSJETT, melding: '', kartDag: false };
}
export const hvem = (g) => [g.fase === 'mentor' ? g.mentor : g.delt];

function flyttRival(rv, d, kart, r) {
  const forsok = [];
  if (manh(rv, d) <= 4) {
    const dx = Math.sign(d.x - rv.x), dy = Math.sign(d.y - rv.y);
    if (Math.abs(d.x - rv.x) >= Math.abs(d.y - rv.y)) forsok.push([dx, 0], [0, dy]); else forsok.push([0, dy], [dx, 0]);
  } else {
    const o = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    forsok.push(velg(r, o), velg(r, o));
  }
  for (const [dx, dy] of forsok) {
    if (!dx && !dy) continue;
    const x = rv.x + dx, y = rv.y + dy;
    if (x < 0 || y < 0 || x >= N || y >= N || kart[y][x] === '#') continue;
    rv.x = x; rv.y = y;
    return;
  }
}

export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  if (g.fase === 'mentor') {
    const m = trekk[g.mentor] || {};
    const gave = GAVER[m.gave] && GAVER[m.gave][1] <= g.budsjett ? m.gave : null;
    n.melding = String(m.melding || '').slice(0, 40);
    if (gave) {
      n.budsjett -= GAVER[gave][1];
      if (gave === 'vann') n.d.torst = 0;
      if (gave === 'mat') n.d.hp = Math.min(HP, n.d.hp + 2);
      if (gave === 'skjold') n.d.skjold = 1;
      if (gave === 'kart') n.kartDag = true;
      ev.push(`Mentoren sendte en gave: ${GAVER[gave][0].toLowerCase()}.`);
    }
    n.fase = 'deltaker';
    return { g: n, hendelser: ev };
  }
  const t = RETN[trekk[g.delt]] ? trekk[g.delt] : 'bli';
  const [dx, dy] = RETN[t];
  const x = g.d.x + dx, y = g.d.y + dy;
  if (x >= 0 && y >= 0 && x < N && y < N && g.kart[y][x] !== '#') { n.d.x = x; n.d.y = y; }
  else if (dx || dy) ev.push('Veien var stengt, så du ble stående.');
  let drakk = false;
  const felt = n.kart[n.d.y][n.d.x];
  if (felt === 'V') { n.d.torst = 0; drakk = true; ev.push('Du drakk av vannet.'); }
  if (felt === 'M') { n.d.hp = Math.min(HP, n.d.hp + 2); n.kart[n.d.y][n.d.x] = '.'; ev.push('Du fant mat (+2 liv).'); }
  if (felt === 'F') { n.d.hp -= 2; n.kart[n.d.y][n.d.x] = '.'; ev.push('Du gikk i en felle (−2).'); }
  if (t === 'hvile') { n.d.hp = Math.min(HP, n.d.hp + 1); ev.push('Du hvilte (+1 liv).'); }
  const r = rng(g.seed * 31 + g.dag);
  n.rivaler.forEach((rv) => flyttRival(rv, n.d, n.kart, r));
  n.rivaler.forEach((rv) => {
    if (manh(rv, n.d) > 1) return;
    if (n.d.skjold) { n.d.skjold = 0; ev.push('Skjoldet tok imot et angrep.'); } else { n.d.hp -= 2; ev.push('En rival traff deg (−2).'); }
  });
  if (!drakk) { n.d.torst += 1; if (n.d.torst >= 3) { n.d.hp -= 1; ev.push('Tørst tar 1 liv.'); } }
  n.dag = g.dag + 1;
  n.fase = 'mentor';
  n.melding = '';
  n.kartDag = false;
  if (!ev.length) ev.push('En rolig dag.');
  return { g: n, hendelser: ev };
}
export function ferdig(g) {
  if (g.d.hp <= 0) return { vinner: 'ingen', tekst: `${g.navn[g.delt]} falt på dag ${Math.min(g.dag - 1, MAKS)}.` };
  if (g.dag > MAKS) return { vinner: 'begge', tekst: `${g.navn[g.delt]} overlevde alle ${MAKS} dagene med ${g.d.hp} liv. Poeng: ${g.d.hp * 2 + g.budsjett}.` };
  return null;
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  const mentor = sete === g.mentor;
  const synlig = (x, y) => mentor || g.kartDag || manh({ x, y }, g.d) <= 2;
  let h = '<div class="rutenett mentor" style="--n:9">';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!synlig(x, y)) { h += '<span class="rute taake"></span>'; continue; }
    const c = g.kart[y][x];
    let inn = '';
    if (c === '#') inn = '<i class="fjell">▲</i>';
    else if (c === 'V') inn = '<i class="vann">≈</i>';
    else if (c === 'M') inn = '<i class="forsyn">◈</i>';
    else if (c === 'F' && mentor) inn = '<i class="felle">✕</i>';
    if (g.rivaler.some((rv) => rv.x === x && rv.y === y)) inn += '<b class="brikke rival">☠</b>';
    if (g.d.x === x && g.d.y === y) inn += `<b class="brikke du">${mentor || tv ? 'D' : 'Du'}</b>`;
    h += `<span class="rute">${inn}</span>`;
  }
  h += '</div>';
  const torst = g.d.torst >= 2 ? `<span class="advar">Dager uten vann: ${g.d.torst}</span>` : `<span>Dager uten vann: ${g.d.torst}</span>`;
  const stat = `<div class="stater"><div class="stat"><b>${esc(g.navn[g.delt])} (deltaker)</b><span class="liv">${hjerter(g.d.hp, HP)}</span>${torst}<span>Skjold: ${g.d.skjold ? 'ja' : 'nei'}</span></div>${mentor ? `<div class="stat"><b>Gavekassen</b><span>${g.budsjett} poeng igjen</span><span>Vann 1 · Mat 1 · Skjold 2 · Kart 2</span></div>` : ''}</div>`;
  const msg = !mentor && g.melding ? `<div class="melding">Mentoren: «${esc(g.melding)}»</div>` : (mentor && g.melding ? `<div class="melding">Du skrev: «${esc(g.melding)}»</div>` : '');
  const forklar = tv ? '▲ fjell · ≈ vann · ◈ mat · ☠ rival. Brettet viser bare det deltakeren ser.' : mentor ? '▲ fjell · ≈ vann · ◈ mat · ✕ felle · ☠ rival. Deltakeren ser bare to ruter rundt seg.' : '▲ fjell · ≈ vann · ◈ mat · ☠ rival. Du ser bare to ruter rundt deg.';
  return `${msg}${h}<p class="liten">${forklar}</p>${stat}`;
}
export function trekkUI(g, sete) {
  if (sete === g.mentor) {
    return `<fieldset class="valgliste"><legend>Send en gave</legend>${[['', 'Ingen gave', 0]].concat(Object.entries(GAVER).map(([k, [t, c]]) => [k, `${t} (${c})`, c])).map(([k, t, c], i) => {
      const av = c > g.budsjett;
      return `<label class="valg${av ? ' av' : ''}"><input type="radio" name="gave" value="${k}"${av ? ' disabled' : ''}${i === 0 ? ' checked' : ''}><span>${t}</span></label>`;
    }).join('')}</fieldset><label class="felt">Beskjed til deltakeren (maks 40 tegn)<input type="text" name="melding" maxlength="40" autocomplete="off" placeholder="F.eks. Gå mot vannet"></label>`;
  }
  return `<fieldset class="valgliste"><legend>Hva gjør du i dag?</legend>${DELTAKER.map(([v, t], i) => `<label class="valg"><input type="radio" name="t" value="${v}"${i === 4 ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
}
export function les(el, g, sete) {
  if (sete === g.mentor) {
    const c = el.querySelector('input[name=gave]:checked'), m = el.querySelector('input[name=melding]');
    return { gave: c ? c.value : '', melding: m ? m.value : '' };
  }
  const c = el.querySelector('input[name=t]:checked');
  return c ? c.value : null;
}
export const runder = (g) => `Dag ${Math.min(g.dag, MAKS)} av ${MAKS} · ${g.fase === 'mentor' ? 'mentoren' : 'deltakeren'}`;
