// Mentor og deltaker: samarbeid. Deltakeren går i arenaen og ser bare nærmiljøet. Mentoren ser alt, men kan bare sende gaver og én kort beskjed per dag.
// Været endrer hva som virker, gaver kan bli borte, og det deltakeren gjør i dag (feller, fred, utforsking) endrer hva som skjer senere.
import { rng, velg, vekta, sjanse, tall, klem, annen, manh, esc, kopi, hjerter, hash } from '../kjerne.js';

export const info = { id: 'mentor', navn: 'Mentor og deltaker', hjelp: 'Samarbeid: mentoren ser alt, deltakeren ser bare det som er nær. Været og tilfeldighetene gjør at ingen dag er lik.', lengde: '10 dager · ca. 12 min' };
const N = 9;
const MAKS = 10;
const HP = 7;
const BUDSJETT = 7;
export const GAVER = { vann: ['Vann', 1], mat: ['Mat', 1], skjold: ['Skjold', 2], kart: ['Kart', 2], medisin: ['Medisin', 3], varsel: ['Varsel', 1] };
const RETN = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0] };
const VAER = { klart: 'Klart vær', regn: 'Regn', storm: 'Storm', taake: 'Tåke' };

export function gaveliste(g) {
  const l = ['vann', 'mat', 'skjold', 'kart'];
  if (g.tillit >= 2) l.push('medisin');
  if (g.rivaler.some((rv) => rv.hp > 0 && manh(rv, g.d) <= 4)) l.push('varsel');
  return l;
}
export function deltakervalg(g) {
  const v = [['opp', 'Opp'], ['ned', 'Ned'], ['venstre', 'Venstre'], ['hoyre', 'Høyre'], ['bli', 'Bli stående'], ['hvile', 'Hvil (+1 liv)']].map(([id, tekst]) => ({ id, tekst }));
  v.push({ id: 'skjul', tekst: 'Skjule deg', hint: 'Rivaler som ikke står ved siden av ser deg kanskje ikke.' });
  v.push({ id: 'felle', tekst: 'Sette en felle her', hint: 'Skader en rival som går på den, og tar en dag.' });
  v.push({ id: 'utforsk', tekst: 'Utforske omgivelsene', hint: 'Du ser langt i dag, men kan tiltrekke deg oppmerksomhet.' });
  if (g.rivaler.some((rv) => rv.hp > 0 && !rv.alliert && manh(rv, g.d) <= 1)) v.push({ id: 'fred', tekst: 'Foreslå våpenhvile', hint: 'En rival står ved siden av deg. Det kan gå begge veier.' });
  return v;
}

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
  sett('#', 12); sett('V', 2); sett('M', 3); sett('F', 7);
  const rivaler = [];
  for (let t = 0; rivaler.length < 3 && t < 800; t++) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    if (kart[y][x] === '#' || manh({ x, y }, { x: 1, y: 7 }) < 8) continue;
    rivaler.push({ x, y, hp: 3, lamme: 0, alliert: false, brudd: 0 });
  }
  while (rivaler.length < 3) rivaler.push({ x: N - 1, y: 0, hp: 3, lamme: 0, alliert: false, brudd: 0 });
  const g = { seed, navn, mentor, delt: annen(mentor), dag: 1, fase: 'mentor', kart, d: { x: 1, y: 7, hp: HP, torst: 0, skjold: 0 }, rivaler, budsjett: BUDSJETT, melding: '', kartDag: false, tillit: 0, senere: [], vaer: 'klart', felle: [], sist: '', varselDag: false, utforsk: false, skjult: false };
  g.vaer = vekta(r, [['klart', 6], ['regn', 2], ['storm', 1], ['taake', 2]]);
  return g;
}
export const hvem = (g) => [g.fase === 'mentor' ? g.mentor : g.delt];

function flyttRival(rv, d, kart, r, g, aktiv) {
  if (rv.lamme > 0) return;
  const forsok = [];
  const nar = manh(rv, d);
  const jag = rv.alliert ? nar > 1 : (aktiv ? nar <= 5 : nar <= 3);
  if (jag) {
    const dx = Math.sign(d.x - rv.x), dy = Math.sign(d.y - rv.y);
    if (Math.abs(d.x - rv.x) >= Math.abs(d.y - rv.y)) forsok.push([dx, 0], [0, dy]); else forsok.push([0, dy], [dx, 0]);
  } else if (!rv.alliert) {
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
  const r = rng(g.seed * 31 + g.dag * 7 + (g.fase === 'mentor' ? 0 : 9) + hash(JSON.stringify(trekk)));
  if (g.fase === 'mentor') {
    const m = trekk[g.mentor] || {};
    const lov = gaveliste(g);
    const gave = lov.includes(m.gave) && GAVER[m.gave][1] <= g.budsjett ? m.gave : null;
    n.melding = String(m.melding || '').slice(0, 40);
    n.kartDag = false; n.varselDag = false; n.skjult = false; n.utforsk = false;
    const gaver = g.senere.slice();
    n.senere = [];
    if (gave) {
      n.budsjett -= GAVER[gave][1];
      const sti = g.vaer === 'storm' ? 0.55 : 0.85;
      if (sjanse(r, sti)) gaver.push(gave);
      else { n.senere.push(gave); ev.push('Gaven ble hengende i trærne. Den kommer kanskje i morgen.'); }
    }
    gaver.forEach((k) => {
      if (k === 'vann') { n.d.torst = 0; n.tillit += 1; }
      if (k === 'mat') { const h = sjanse(r, 0.15) ? -1 : 2; n.d.hp = Math.min(HP, n.d.hp + h); n.tillit += 1; if (h < 0) { n.sist = 'bedervet mat'; ev.push('Maten var bedervet (−1).'); } }
      if (k === 'skjold') { n.d.skjold = 1; n.tillit += 1; }
      if (k === 'kart') { n.kartDag = true; n.tillit += 1; }
      if (k === 'medisin') { n.d.hp = Math.min(HP, n.d.hp + 4); }
      if (k === 'varsel') n.varselDag = true;
      ev.push(`Mentoren sendte en gave: ${GAVER[k][0].toLowerCase()}.`);
    });
    n.tillit = klem(n.tillit, 0, 5);
    n.fase = 'deltaker';
    return { g: n, hendelser: ev };
  }
  const valgte = deltakervalg(g).some((o) => o.id === trekk[g.delt]) ? trekk[g.delt] : 'bli';
  const t = typeof valgte === 'string' ? valgte : 'bli';
  const slip = g.vaer === 'storm' ? 0.25 : 0.08;
  if (RETN[t]) {
    let [dx, dy] = RETN[t];
    if (sjanse(r, slip)) { [dx, dy] = dx ? [0, velg(r, [-1, 1])] : [velg(r, [-1, 1]), 0]; ev.push('Du mistet fotfestet og havnet et annet sted.'); }
    const x = g.d.x + dx, y = g.d.y + dy;
    if (x >= 0 && y >= 0 && x < N && y < N && g.kart[y][x] !== '#') { n.d.x = x; n.d.y = y; }
    else ev.push('Veien var stengt, så du ble stående.');
  }
  let drakk = false;
  const felt = n.kart[n.d.y][n.d.x];
  if (felt === 'V') {
    if (sjanse(r, 0.15)) { n.d.hp -= 1; n.sist = 'dårlig vann'; ev.push('Vannet var forurenset (−1).'); } else ev.push('Du drakk av vannet.');
    n.d.torst = 0; drakk = true;
  }
  if (felt === 'M') { n.d.hp = Math.min(HP, n.d.hp + 2); n.kart[n.d.y][n.d.x] = '.'; ev.push('Du fant mat (+2 liv).'); }
  if (felt === 'F') { n.d.hp -= 2; n.sist = 'en felle'; n.kart[n.d.y][n.d.x] = '.'; ev.push('Du gikk i en felle (−2).'); }
  if (g.vaer === 'regn' && !drakk && sjanse(r, 0.5)) { n.d.torst = 0; drakk = true; ev.push('Du fikk samlet regnvann.'); }
  if (t === 'hvile') { n.d.hp = Math.min(HP, n.d.hp + 1); ev.push('Du hvilte (+1 liv).'); }
  if (t === 'skjul') { n.skjult = true; ev.push('Du gjemte deg.'); }
  if (t === 'felle') { n.felle.push({ x: n.d.x, y: n.d.y }); ev.push('Du satte en felle.'); }
  if (t === 'utforsk') { n.utforsk = true; ev.push('Du så deg godt rundt.'); }
  if (t === 'fred') {
    const rv = n.rivaler.find((q) => q.hp > 0 && !q.alliert && manh(q, n.d) <= 1);
    if (rv) {
      if (sjanse(r, 0.45)) { rv.alliert = true; ev.push('Rivalen gikk med på våpenhvile. Den holder seg nå i nærheten.'); n.sist = ''; }
      else { n.d.hp -= 1; n.sist = 'en rival'; ev.push('Rivalen svarte med et slag (−1).'); }
    }
  }
  const aktiv = t === 'utforsk' && sjanse(r, 0.25);
  if (aktiv) ev.push('Noen har sett deg. Rivalene kommer nærmere.');
  n.rivaler.forEach((rv) => { if (rv.lamme > 0) rv.lamme--; });
  n.rivaler.forEach((rv) => { if (rv.hp > 0) flyttRival(rv, n.d, n.kart, r, g, aktiv); });
  // feller som rivaler går på
  n.felle = n.felle.filter((f) => {
    const rv = n.rivaler.find((q) => q.hp > 0 && !q.alliert && q.x === f.x && q.y === f.y);
    if (!rv) return true;
    if (sjanse(r, 0.7)) { rv.lamme = 3; rv.hp -= 1; ev.push('En rival gikk i fellen din og er satt ut av spill i noen dager.'); }
    else ev.push('En rival gikk forbi fellen din uten å utløse den.');
    return false;
  });
  // rivalenes angrep
  n.rivaler.forEach((rv) => {
    if (rv.hp <= 0 || rv.lamme > 0 || manh(rv, n.d) > 1) return;
    if (rv.alliert) {
      if (sjanse(r, 0.5)) { const h = sjanse(r, 0.4) ? 2 : 1; n.d.hp = Math.min(HP, n.d.hp + h); ev.push(`Din allierte delte mat med deg (+${h}).`); }
      if (g.dag >= 7 && sjanse(r, 0.3)) { rv.alliert = false; rv.brudd = 1; n.d.hp -= 2; n.sist = 'et svik'; ev.push('Din allierte sviktet deg og slo til (−2).'); }
      return;
    }
    if (n.skjult && manh(rv, g.d) > 1 && sjanse(r, 0.7)) { ev.push('En rival gikk forbi uten å se deg.'); return; }
    if (!sjanse(r, 0.85)) { ev.push('En rival bommet.'); return; }
    if (n.d.skjold) { n.d.skjold = 0; ev.push('Skjoldet tok imot et angrep.'); } else { n.d.hp -= 2; n.sist = 'en rival'; ev.push('En rival traff deg (−2).'); }
  });
  if (g.vaer === 'storm' && t !== 'skjul' && sjanse(r, 0.15)) { n.d.hp -= 1; n.sist = 'stormen'; ev.push('Stormen kastet en gren i deg (−1).'); }
  if (sjanse(r, 0.08) && !n.d.skjold) { n.d.hp -= 1; n.sist = 'et dyr'; ev.push('Et dyr angrep deg i skumringen (−1).'); }
  if (!drakk) { n.d.torst += 1; if (n.d.torst >= 2) { n.d.hp -= 1; n.sist = 'tørst'; ev.push('Tørst tar 1 liv.'); } }
  n.dag = g.dag + 1;
  n.fase = 'mentor';
  n.melding = '';
  n.kartDag = false; n.varselDag = false; n.utforsk = false; n.skjult = false;
  n.vaer = vekta(r, [['klart', 6], ['regn', 2], ['storm', 1.5], ['taake', 2]]);
  if (!ev.length) ev.push('En rolig dag.');
  return { g: n, hendelser: ev };
}
export function ferdig(g) {
  const d = Math.min(g.dag - 1, MAKS);
  if (g.d.hp <= 0) {
    const tt = { 'en rival': 'Falt for en rival', 'tørst': 'Tørsten tok dem', 'en felle': 'Fanget av arenaen', 'et svik': 'Forrådt av en alliert' }[g.sist] || 'Falt i arenaen';
    return { vinner: 'ingen', tittel: tt, tekst: `${g.navn[g.delt]} falt på dag ${d} (${g.sist || 'arenaen'}).` };
  }
  if (g.dag > MAKS) {
    const ally = g.rivaler.some((rv) => rv.alliert && rv.hp > 0);
    const poeng = g.d.hp * 2 + g.budsjett + g.tillit;
    const tittel = ally ? 'En uventet allianse' : g.d.hp <= 2 ? 'Så vidt overlevd' : g.tillit >= 4 && g.d.hp >= 6 ? 'Perfekt samspill' : g.budsjett >= 4 ? 'Sparte på gavene' : 'Overlevde';
    return { vinner: 'begge', tittel, tekst: `${g.navn[g.delt]} overlevde alle ${MAKS} dagene med ${g.d.hp} liv. Poeng: ${poeng}.` };
  }
  return null;
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  const mentor = sete === g.mentor;
  const radius = g.vaer === 'taake' ? 1 : 2;
  const synlig = (x, y) => mentor || g.kartDag || g.utforsk || manh({ x, y }, g.d) <= radius || (g.varselDag && g.rivaler.some((rv) => rv.hp > 0 && rv.x === x && rv.y === y));
  let h = '<div class="rutenett mentor" style="--n:9">';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!synlig(x, y)) { h += '<span class="rute taake"></span>'; continue; }
    const c = g.kart[y][x];
    let inn = '';
    if (c === '#') inn = '<i class="fjell">▲</i>';
    else if (c === 'V') inn = '<i class="vann">≈</i>';
    else if (c === 'M') inn = '<i class="forsyn">◈</i>';
    else if (c === 'F' && mentor) inn = '<i class="felle">✕</i>';
    if (g.felle.some((f) => f.x === x && f.y === y) && !tv) inn += '<i class="felle">⚑</i>';
    const rv = g.rivaler.find((q) => q.hp > 0 && q.x === x && q.y === y);
    if (rv) inn += `<b class="brikke rival${rv.alliert ? ' alliert' : ''}">${rv.alliert ? '☺' : rv.lamme ? '✕' : '☠'}</b>`;
    if (g.d.x === x && g.d.y === y) inn += `<b class="brikke du">${mentor || tv ? 'D' : 'Du'}</b>`;
    h += `<span class="rute">${inn}</span>`;
  }
  h += '</div>';
  const torst = g.d.torst >= 2 ? `<span class="advar">Dager uten vann: ${g.d.torst}</span>` : `<span>Dager uten vann: ${g.d.torst}</span>`;
  const stat = `<div class="stater"><div class="stat"><b>${esc(g.navn[g.delt])} (deltaker)</b><span class="liv">${hjerter(g.d.hp, HP)}</span>${torst}<span>Skjold: ${g.d.skjold ? 'ja' : 'nei'}</span></div>${mentor ? `<div class="stat"><b>Gavekassen</b><span>${g.budsjett} poeng igjen</span><span>Tillit: ${g.tillit}/5${g.senere.length ? ' · en gave er på vei' : ''}</span></div>` : ''}</div>`;
  const msg = !mentor && !tv && g.melding ? `<div class="melding">Mentoren: «${esc(g.melding)}»</div>` : (mentor && g.melding ? `<div class="melding">Du skrev: «${esc(g.melding)}»</div>` : '');
  const vaer = `<div class="gave"><span class="liten">Dag ${Math.min(g.dag, MAKS)} av ${MAKS}</span><strong>${VAER[g.vaer]}</strong><span>${g.vaer === 'storm' ? 'Gaver kommer ofte på avveie, og det er lett å skli.' : g.vaer === 'taake' ? 'Deltakeren ser bare ett felt rundt seg.' : g.vaer === 'regn' ? 'Regnvann kan slukke tørsten.' : 'Godt vær for en lang dag.'}</span></div>`;
  const forklar = tv ? '▲ fjell · ≈ vann · ◈ mat · ✕ felle · ☠ rival · ☺ alliert. Brettet viser alt, men deltakeren ser bare nærområdet.' : mentor ? '▲ fjell · ≈ vann · ◈ mat · ✕ felle · ☠ rival · ☺ alliert rival. Deltakeren ser bare nærmiljøet.' : '▲ fjell · ≈ vann · ◈ mat · ☠ rival · ☺ alliert · ⚑ din felle. Du ser bare nærmiljøet.';
  return `${vaer}${msg}${h}<p class="liten">${forklar}</p>${stat}`;
}
export function trekkUI(g, sete) {
  if (sete === g.mentor) {
    const lov = gaveliste(g);
    return `<fieldset class="valgliste"><legend>Send en gave</legend>${[['', 'Ingen gave', 0]].concat(lov.map((k) => [k, `${GAVER[k][0]} (${GAVER[k][1]})`, GAVER[k][1]])).map(([k, t, c], i) => {
      const av = c > g.budsjett;
      return `<label class="valg${av ? ' av' : ''}"><input type="radio" name="gave" value="${k}"${av ? ' disabled' : ''}${i === 0 ? ' checked' : ''}><span>${t}</span></label>`;
    }).join('')}</fieldset><label class="felt">Beskjed til deltakeren (maks 40 tegn)<input type="text" name="melding" maxlength="40" autocomplete="off" placeholder="F.eks. Gå mot vannet"></label>`;
  }
  return `<fieldset class="valgliste"><legend>Hva gjør du i dag?</legend>${deltakervalg(g).map((o) => `<label class="valg"><input type="radio" name="t" value="${o.id}"${o.id === 'bli' ? ' checked' : ''}><span>${esc(o.tekst)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')}</fieldset>`;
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
