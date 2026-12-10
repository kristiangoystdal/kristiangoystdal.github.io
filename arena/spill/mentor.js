// Mentor og deltaker: samarbeid uten terninger i kampen. Mentoren ser hele kartet og kjenner farene, men kan bare sende noen få gaver og én kort beskjed.
// Deltakeren ser bare nærområdet. Målet er å nå redningsstasjonen, eller i det minste overleve ti dager. Rivalene oppfører seg ulikt, og det må dere finne ut.
import { rng, velg, annen, manh, esc, kopi, hjerter } from '../kjerne.js';

export const info = { id: 'mentor', navn: 'Mentor og deltaker', hjelp: 'Samarbeid: mentoren ser alt, deltakeren ser bare det som er nær. Rivalene har ulik atferd, og én innsjø er forgiftet.', lengde: '10 dager · ca. 12 min' };
const N = 9;
const MAKS = 10;
const HP = 8;
const BUDSJETT = 7;
export const GAVER = { vann: ['Vann', 1], mat: ['Mat', 1], skjold: ['Skjold', 2], kart: ['Kart', 2], medisin: ['Medisin', 3] };
const RETN = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0] };
const VAER = { klart: 'Klart vær', regn: 'Regn', storm: 'Storm', taake: 'Tåke' };
const VAERTEKST = { klart: 'Godt sikt og vanlige regler.', regn: 'Står du stille eller hviler, fyller du flasken. Alle gaver kommer fram.', storm: 'Gaver kommer først i morgen. Deltakeren ser bare ett felt.', taake: 'Deltakeren ser bare ett felt, og rivalene jager bare på kort avstand.' };

export function gaveliste() { return Object.keys(GAVER); }
export function deltakervalg(g) {
  const v = [['opp', 'Opp'], ['ned', 'Ned'], ['venstre', 'Venstre'], ['hoyre', 'Høyre'], ['bli', 'Bli stående'], ['hvile', 'Hvil (+1 liv)']].map(([id, tekst]) => ({ id, tekst }));
  v.push({ id: 'skjul', tekst: 'Skjule deg', hint: 'Rivaler som ikke står ved siden av deg mister sporet i dag.' });
  v.push({ id: 'felle', tekst: 'Sette en felle her', hint: 'En rival som går på den er ute av spill i tre dager. Du blir stående i dag.' });
  v.push({ id: 'utforsk', tekst: 'Utforske omgivelsene', hint: 'Du ser fire felt rundt deg i dag, men jegerne vet hvor du er.' });
  if (g.rivaler.some((rv) => rv.hp > 0 && !rv.alliert && manh(rv, g.d) <= 1)) v.push({ id: 'fred', tekst: 'Foreslå våpenhvile', hint: 'En rival står ved siden av deg. Ikke alle vil snakke.' });
  return v;
}
const naboer = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N);
function naa(kart, fra, mal) {
  const seen = new Set([fra.x + ',' + fra.y]); const q = [fra];
  while (q.length) {
    const c = q.shift();
    if (mal(c.x, c.y)) return true;
    naboer(c.x, c.y).forEach(([x, y]) => { if (kart[y][x] !== '#' && !seen.has(x + ',' + y)) { seen.add(x + ',' + y); q.push({ x, y }); } });
  }
  return false;
}
function lagKart(seed) {
  for (let forsok = 0; forsok < 60; forsok++) {
    const r = rng(seed + forsok * 7919);
    const kart = Array.from({ length: N }, () => Array(N).fill('.'));
    const sett = (tegn, antall, ok = () => true) => {
      let k = 0;
      for (let t = 0; k < antall && t < 800; t++) {
        const x = Math.floor(r() * N), y = Math.floor(r() * N);
        if ((x <= 2 && y >= 6) || kart[y][x] !== '.' || !ok(x, y)) continue;
        kart[y][x] = tegn; k++;
      }
      return k;
    };
    sett('#', 14);
    if (sett('S', 1, (x, y) => manh({ x, y }, { x: 1, y: 7 }) >= 10) < 1) continue;
    sett('V', 2); sett('G', 1); sett('M', 3); sett('F', 7);
    const start = { x: 1, y: 7 };
    if (!naa(kart, start, (x, y) => kart[y][x] === 'S')) continue;
    if (!naa(kart, start, (x, y) => kart[y][x] === 'V')) continue;
    let sx = 0, sy = 0; kart.forEach((rad, y) => rad.forEach((c, x) => { if (c === 'S') { sx = x; sy = y; } }));
    return { kart, r, S: { x: sx, y: sy } };
  }
  return null;
}
export function ny(seed, navn, opt = {}) {
  const mentor = opt.mentor === 'b' ? 'b' : 'a';
  const m = lagKart(seed) || lagKart(seed + 1);
  const { kart, r, S } = m;
  const typer = ['jager', 'vandrer', 'vokter'].sort(() => r() - 0.5);
  const fri = (ok) => { for (let t = 0; t < 800; t++) { const x = Math.floor(r() * N), y = Math.floor(r() * N); if (kart[y][x] !== '#' && kart[y][x] !== 'S' && ok(x, y)) return { x, y }; } return { x: N - 1, y: 0 }; };
  const rivaler = typer.map((t) => {
    const p = t === 'jager' ? fri((x, y) => manh({ x, y }, { x: 1, y: 7 }) >= 8) : t === 'vokter' ? fri((x, y) => manh({ x, y }, S) <= 2) : fri((x, y) => manh({ x, y }, { x: 1, y: 7 }) >= 6);
    return { ...p, hjem: { ...p }, t, hp: 3, lamme: 0, alliert: false };
  });
  const vaerplan = Array.from({ length: MAKS }, (_, i) => (i === 0 ? 'klart' : velg(r, ['klart', 'klart', 'regn', 'storm', 'taake'])));
  return { seed, navn, mentor, delt: annen(mentor), dag: 1, fase: 'mentor', kart, S, d: { x: 1, y: 7, hp: HP, torst: 0, skjold: 0 }, rivaler, budsjett: BUDSJETT, melding: '', kartDag: false, senere: [], vaerplan, felle: [], sist: '', skjult: false, utforsk: false, reddet: false };
}
export const hvem = (g) => [g.fase === 'mentor' ? g.mentor : g.delt];
export const vaerNa = (g) => g.vaerplan[Math.min(g.dag, MAKS) - 1];

function flyttRival(rv, g, n, r, jag) {
  if (rv.lamme > 0 || rv.alliert) return;
  const d = n.d;
  const mot = (x, y) => {
    const dx = Math.sign(x - rv.x), dy = Math.sign(y - rv.y), v = [];
    if (Math.abs(x - rv.x) >= Math.abs(y - rv.y)) v.push([dx, 0], [0, dy]); else v.push([0, dy], [dx, 0]);
    for (const [a, b] of v) { if (!a && !b) continue; const nx = rv.x + a, ny = rv.y + b; if (nx >= 0 && ny >= 0 && nx < N && ny < N && n.kart[ny][nx] !== '#') { rv.x = nx; rv.y = ny; return; } }
  };
  const tåke = vaerNa(g) === 'taake';
  const rekk = tåke ? 3 : 5;
  if (rv.t === 'jager') { if (jag || manh(rv, d) <= rekk) mot(d.x, d.y); }
  else if (rv.t === 'vandrer') {
    const o = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let k = 0; k < 4; k++) { const [a, b] = velg(r, o); const nx = rv.x + a, ny = rv.y + b; if (nx >= 0 && ny >= 0 && nx < N && ny < N && n.kart[ny][nx] !== '#') { rv.x = nx; rv.y = ny; break; } }
  } else if (rv.t === 'vokter') {
    if (manh(rv, d) <= 2 && manh(d, rv.hjem) <= 3) mot(d.x, d.y); else if (manh(rv, rv.hjem) > 0) mot(rv.hjem.x, rv.hjem.y);
  }
}

export function avgjor(g, trekk) {
  const n = kopi(g);
  const ev = [];
  const r = rng(g.seed * 31 + g.dag * 7 + (g.fase === 'mentor' ? 0 : 9));
  if (g.fase === 'mentor') {
    const m = trekk[g.mentor] || {};
    const gave = GAVER[m.gave] && GAVER[m.gave][1] <= g.budsjett ? m.gave : null;
    n.melding = String(m.melding || '').slice(0, 40);
    n.kartDag = false; n.skjult = false; n.utforsk = false;
    const levere = g.senere.slice();
    n.senere = [];
    if (gave) {
      n.budsjett -= GAVER[gave][1];
      if (vaerNa(g) === 'storm') { n.senere.push(gave); ev.push('Stormen stoppet gaven. Den kommer i morgen.'); } else levere.push(gave);
    }
    levere.forEach((k) => {
      if (k === 'vann') n.d.torst = 0;
      if (k === 'mat') n.d.hp = Math.min(HP, n.d.hp + 2);
      if (k === 'skjold') n.d.skjold = 1;
      if (k === 'kart') n.kartDag = true;
      if (k === 'medisin') n.d.hp = Math.min(HP, n.d.hp + 4);
      ev.push(`Mentoren sendte en gave: ${GAVER[k][0].toLowerCase()}.`);
    });
    n.fase = 'deltaker';
    return { g: n, hendelser: ev };
  }
  const valgte = deltakervalg(g).some((o) => o.id === trekk[g.delt]) ? trekk[g.delt] : 'bli';
  const t = typeof valgte === 'string' ? valgte : 'bli';
  if (RETN[t]) {
    const [dx, dy] = RETN[t];
    const x = g.d.x + dx, y = g.d.y + dy;
    if (x >= 0 && y >= 0 && x < N && y < N && g.kart[y][x] !== '#') { n.d.x = x; n.d.y = y; } else ev.push('Veien var stengt, så du ble stående.');
  }
  let drakk = false;
  const felt = n.kart[n.d.y][n.d.x];
  if (felt === 'V') { n.d.torst = 0; drakk = true; ev.push('Du drakk av innsjøen.'); }
  if (felt === 'G') { n.d.torst = 0; drakk = true; n.d.hp -= 2; n.sist = 'forgiftet vann'; ev.push('Vannet var forgiftet (−2).'); }
  if (felt === 'M') { n.d.hp = Math.min(HP, n.d.hp + 2); n.kart[n.d.y][n.d.x] = '.'; ev.push('Du fant mat (+2 liv).'); }
  if (felt === 'F') { n.d.hp -= 2; n.sist = 'en felle'; n.kart[n.d.y][n.d.x] = '.'; ev.push('Du gikk i en felle (−2).'); }
  if (felt === 'S') { n.reddet = true; ev.push('Du nådde redningsstasjonen.'); }
  if (vaerNa(g) === 'regn' && !drakk && (t === 'bli' || t === 'hvile')) { n.d.torst = 0; drakk = true; ev.push('Du fylte flasken med regnvann.'); }
  if (t === 'hvile') { n.d.hp = Math.min(HP, n.d.hp + 1); ev.push('Du hvilte (+1 liv).'); }
  if (t === 'skjul') { n.skjult = true; ev.push('Du gjemte deg.'); }
  if (t === 'felle') { n.felle.push({ x: n.d.x, y: n.d.y }); ev.push('Du satte en felle.'); }
  if (t === 'utforsk') { n.utforsk = true; ev.push('Du så deg godt rundt. Jegerne vet nå hvor du er.'); }
  if (t === 'fred') {
    const rv = n.rivaler.find((q) => q.hp > 0 && !q.alliert && manh(q, n.d) <= 1);
    if (rv) {
      if (rv.t === 'jager') { n.d.hp -= 1; n.sist = 'en rival'; ev.push('Rivalen svarte med et slag (−1).'); }
      else { rv.alliert = true; ev.push('Rivalen gikk med på våpenhvile og vil ikke angripe deg.'); }
    }
  }
  n.rivaler.forEach((rv) => { if (rv.lamme > 0) rv.lamme--; });
  const sport = n.rivaler.map((rv) => rv.hp > 0 && !(t === 'skjul' && manh(rv, g.d) > 1));
  n.rivaler.forEach((rv, i) => { if (rv.hp > 0 && sport[i]) flyttRival(rv, g, n, r, t === 'utforsk'); });
  n.felle = n.felle.filter((f) => {
    const rv = n.rivaler.find((q) => q.hp > 0 && !q.alliert && q.x === f.x && q.y === f.y);
    if (!rv) return true;
    rv.lamme = 3; ev.push('En rival gikk i fellen din og er ute av spill i tre dager.');
    return false;
  });
  n.rivaler.forEach((rv) => {
    if (rv.hp <= 0 || rv.lamme > 0 || rv.alliert || manh(rv, n.d) > 1) return;
    if (n.d.skjold) { n.d.skjold = 0; ev.push('Skjoldet tok imot et angrep.'); } else { n.d.hp -= 2; n.sist = 'en rival'; ev.push('En rival traff deg (−2).'); }
  });
  if (!drakk) { n.d.torst += 1; if (n.d.torst >= 3) { n.d.hp -= 1; n.sist = 'tørst'; ev.push('Tørst tar 1 liv.'); } }
  n.dag = g.dag + 1;
  n.fase = 'mentor';
  n.melding = '';
  n.kartDag = false; n.utforsk = false; n.skjult = false;
  if (!ev.length) ev.push('En rolig dag.');
  return { g: n, hendelser: ev };
}
export function ferdig(g) {
  const d = Math.min(g.dag - 1, MAKS);
  if (g.d.hp <= 0) {
    const tt = { 'en rival': 'Falt for en rival', 'tørst': 'Tørsten tok dem', 'en felle': 'Fanget av arenaen', 'forgiftet vann': 'Forgiftet' }[g.sist] || 'Falt i arenaen';
    return { vinner: 'ingen', tittel: tt, tekst: `${g.navn[g.delt]} falt på dag ${d} (${g.sist || 'arenaen'}).` };
  }
  if (g.reddet) {
    const poeng = g.d.hp * 2 + g.budsjett + (MAKS - d) * 2;
    return { vinner: 'begge', tittel: g.budsjett >= 4 ? 'Reddet med gaver til overs' : g.d.hp <= 2 ? 'Reddet på målstreken' : 'Reddet', tekst: `${g.navn[g.delt]} nådde redningsstasjonen på dag ${d} med ${g.d.hp} liv. Poeng: ${poeng}.` };
  }
  if (g.dag > MAKS) {
    const ally = g.rivaler.some((rv) => rv.alliert);
    return { vinner: 'begge', tittel: ally ? 'Overlevde med en uventet alliert' : g.d.hp <= 2 ? 'Så vidt overlevd' : 'Overlevde, men uten redning', tekst: `${g.navn[g.delt]} overlevde alle ${MAKS} dagene med ${g.d.hp} liv, men nådde aldri stasjonen.` };
  }
  return null;
}
export function brett(g, sete) {
  const tv = sete === 'tv';
  const mentor = sete === g.mentor;
  const vaer = vaerNa(g);
  const radius = g.utforsk ? 4 : vaer === 'taake' || vaer === 'storm' ? 1 : 2;
  const synlig = (x, y) => mentor || g.kartDag || manh({ x, y }, g.d) <= radius;
  let h = '<div class="rutenett mentor" style="--n:9">';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!synlig(x, y)) { h += '<span class="rute taake"></span>'; continue; }
    const c = g.kart[y][x];
    let inn = '';
    if (c === '#') inn = '<i class="fjell">▲</i>';
    else if (c === 'V') inn = '<i class="vann">≈</i>';
    else if (c === 'G') inn = mentor ? '<i class="felle">☠≈</i>' : '<i class="vann">≈</i>';
    else if (c === 'M') inn = '<i class="forsyn">◈</i>';
    else if (c === 'S') inn = '<i class="stasjon">★</i>';
    else if (c === 'F' && mentor) inn = '<i class="felle">✕</i>';
    if (g.felle.some((f) => f.x === x && f.y === y) && !tv) inn += '<i class="felle">⚑</i>';
    const rv = g.rivaler.find((q) => q.hp > 0 && q.x === x && q.y === y);
    if (rv) inn += `<b class="brikke rival${rv.alliert ? ' alliert' : ''}">${rv.alliert ? '☺' : rv.lamme ? '✕' : '☠'}</b>`;
    if (g.d.x === x && g.d.y === y) inn += `<b class="brikke du">${mentor || tv ? 'D' : 'Du'}</b>`;
    h += `<span class="rute">${inn}</span>`;
  }
  h += '</div>';
  const torst = g.d.torst >= 2 ? `<span class="advar">Dager uten vann: ${g.d.torst}</span>` : `<span>Dager uten vann: ${g.d.torst}</span>`;
  const stat = `<div class="stater"><div class="stat"><b>${esc(g.navn[g.delt])} (deltaker)</b><span class="liv">${hjerter(g.d.hp, HP)}</span>${torst}<span>Skjold: ${g.d.skjold ? 'ja' : 'nei'}</span></div>${mentor ? `<div class="stat"><b>Gavekassen</b><span>${g.budsjett} poeng igjen${g.senere.length ? ' · en gave er forsinket' : ''}</span><span>I morgen: ${g.dag < MAKS ? VAER[g.vaerplan[g.dag]].toLowerCase() : '–'}</span></div>` : ''}</div>`;
  const msg = !mentor && !tv && g.melding ? `<div class="melding">Mentoren: «${esc(g.melding)}»</div>` : (mentor && g.melding ? `<div class="melding">Du skrev: «${esc(g.melding)}»</div>` : '');
  const vtxt = `<div class="gave"><span class="liten">Dag ${Math.min(g.dag, MAKS)} av ${MAKS}</span><strong>${VAER[vaer]}</strong><span>${VAERTEKST[vaer]}</span></div>`;
  const forklar = tv ? '▲ fjell · ≈ vann · ◈ mat · ★ stasjon · ☠ rival · ☺ alliert. Brettet viser bare det deltakeren ser.' : mentor ? '▲ fjell · ≈ vann (☠≈ forgiftet) · ◈ mat · ✕ felle · ★ redningsstasjon · ☠ rival · ☺ alliert. Rivalene oppfører seg ulikt.' : '▲ fjell · ≈ vann · ◈ mat · ★ redningsstasjon · ☠ rival · ☺ alliert · ⚑ din felle. Du ser bare nærmiljøet.';
  return `${vtxt}${msg}${h}<p class="liten">${forklar}</p>${stat}`;
}
export function trekkUI(g, sete) {
  if (sete === g.mentor) {
    return `<fieldset class="valgliste"><legend>Send en gave</legend>${[['', 'Ingen gave', 0]].concat(gaveliste().map((k) => [k, `${GAVER[k][0]} (${GAVER[k][1]})`, GAVER[k][1]])).map(([k, t, c], i) => {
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
