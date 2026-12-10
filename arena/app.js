// Arena: ett rom for alle spillene. Hovedmenyen kobler til mobiler (eller samme mobil), og spillene bruker rommet.
import { LISTE, SPILL } from './spill/index.js';
import { esc, annen } from './kjerne.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
let sync = null;
try { sync = await import(params.has('mem') ? './sync-mem.js' : './sync.js'); } catch (e) { sync = null; }

let S = null;          // rommet: { fase: 'hub' | 'spill' | 'slutt', sete: {a, b}, tick, spill, g, logg, slutt }
let me = 'a';
let vert = false;
let lokal = false;
let kode = null;
let uid = null;
let stopp = null;
let moves = {};        // bare for samme-mobil-modus
let sendt = -1;        // runden denne mobilen har sendt trekk for
let lokalKlar = null;
let feil = '';
let opptatt = '';
let valgMentor = 'a';
let sist = '';
let navn = localStorage.getItem('arena-navn') || '';

const lagreNavn = (n) => { navn = (n || '').trim().slice(0, 20); try { localStorage.setItem('arena-navn', navn); } catch (e) {} };
const nyttRom = () => ({ fase: 'hub', sete: { a: null, b: null }, tick: 0, spill: null, g: null, logg: [], slutt: null });
const navnPå = (s) => (S && S.sete[s] ? S.sete[s].navn : 'Spiller');

async function kjør(tekst, fn) {
  feil = '';
  opptatt = tekst;
  tegn();
  try { await fn(); } catch (e) { feil = (e && e.message) || 'Noe gikk galt.'; }
  opptatt = '';
  tegn();
}
async function kobl() {
  if (!sync) throw new Error('Nettspill virker ikke akkurat nå. Spill på samme mobil i stedet.');
  uid = await sync.connect();
}
const husk = () => { try { localStorage.setItem('arena-rom', JSON.stringify({ kode })); } catch (e) {} };
const glem = () => { try { localStorage.removeItem('arena-rom'); } catch (e) {} };

function nullstill(melding) {
  if (stopp) { try { stopp(); } catch (e) {} }
  stopp = null; S = null; kode = null; vert = false; lokal = false; moves = {}; sendt = -1; lokalKlar = null; sist = '';
  glem();
  feil = melding || '';
  tegn();
}

// ---------- rom og spillere ----------
async function lagRom() {
  await kjør('Lager rom …', async () => {
    await kobl();
    S = nyttRom();
    S.sete.a = { navn: navn || 'Spiller 1', uid };
    kode = await sync.createRoom(S);
    vert = true; me = 'a'; lokal = false;
    stopp = sync.watch(kode, påRom);
    husk();
  });
}
async function bliMed(c) {
  await kjør('Kobler til …', async () => {
    c = sync ? sync.cleanCode(c) : c;
    if (!sync || !sync.validCode(c)) throw new Error('Koden er fire bokstaver.');
    await kobl();
    const h = await sync.roomHost(c);
    if (!h) throw new Error(`Fant ikke rommet ${c}.`);
    kode = c; vert = h === uid; me = vert ? 'a' : 'b'; lokal = false;
    if (!vert) await sync.writePlayer(c, { navn: navn || 'Spiller 2' });
    stopp = sync.watch(c, påRom);
    husk();
  });
}
function startLokal(n1, n2) {
  lagreNavn(n1);
  S = nyttRom();
  S.sete.a = { navn: (n1 || '').trim().slice(0, 20) || 'Spiller 1' };
  S.sete.b = { navn: (n2 || '').trim().slice(0, 20) || 'Spiller 2' };
  lokal = true; vert = true; me = 'a'; moves = {}; lokalKlar = null; feil = '';
  tegn();
}
function påRom(val) {
  if (!val) { if (kode) nullstill('Rommet ble lukket.'); return; }
  try { S = JSON.parse(val.state); } catch (e) { return; }
  if (vert) { behandleSpillere(val.players || {}); behandleTrekk(val.moves || {}); }
  else if (S.sete.b && S.sete.b.uid !== uid) { nullstill('Rommet er fullt.'); return; }
  tegn();
}
function behandleSpillere(players) {
  let endret = false;
  Object.entries(players).forEach(([u, raw]) => {
    if (u === uid) return;
    let p; try { p = JSON.parse(raw); } catch (e) { return; }
    const n = String((p && p.navn) || 'Spiller 2').slice(0, 20);
    if (!S.sete.b) { S.sete.b = { uid: u, navn: n }; endret = true; }
    else if (S.sete.b.uid === u && S.sete.b.navn !== n) { S.sete.b.navn = n; endret = true; }
  });
  if (endret) publiser();
}
function behandleTrekk(m) {
  if (S.fase !== 'spill') return;
  const sp = SPILL[S.spill];
  const got = {};
  for (const s of sp.hvem(S.g)) {
    const u = S.sete[s] && S.sete[s].uid;
    if (!u || !m[u]) return;
    let p; try { p = JSON.parse(m[u]); } catch (e) { return; }
    if (!p || p.r !== S.tick) return;
    got[s] = p.m;
  }
  avgjør(got);
}
function publiser() {
  if (!lokal && kode) sync.writeState(kode, S).catch((e) => { feil = e.message; tegn(); });
  tegn();
}
function avgjør(got) {
  const sp = SPILL[S.spill];
  const r = sp.avgjor(S.g, got);
  S.g = r.g;
  S.logg = [{ t: S.tick, l: r.hendelser }].concat(S.logg || []).filter((x) => x.l.length).slice(0, 2);
  S.tick++;
  const slutt = sp.ferdig(S.g);
  if (slutt) { S.fase = 'slutt'; S.slutt = slutt; }
  moves = {}; lokalKlar = null;
  publiser();
  if (!lokal && kode) sync.clearMoves(kode).catch(() => {});
}
function startSpill(id) {
  if (!S.sete.b) return;
  const sp = SPILL[id];
  S.fase = 'spill'; S.spill = id; S.slutt = null; S.logg = [];
  S.g = sp.ny(1 + Math.floor(Math.random() * 1e9), { a: S.sete.a.navn, b: S.sete.b.navn }, { mentor: valgMentor });
  S.tick++;
  moves = {}; lokalKlar = null; sendt = -1;
  publiser();
  if (!lokal && kode) sync.clearMoves(kode).catch(() => {});
}
function tilMeny() {
  S.fase = 'hub'; S.spill = null; S.g = null; S.slutt = null; S.logg = []; S.tick++;
  moves = {}; lokalKlar = null;
  publiser();
  if (!lokal && kode) sync.clearMoves(kode).catch(() => {});
}
async function sendTrekk(m) {
  if (lokal) {
    const sp = SPILL[S.spill];
    const neste = sp.hvem(S.g).find((s) => !(s in moves));
    moves[neste] = m; lokalKlar = null;
    if (sp.hvem(S.g).every((s) => s in moves)) avgjør(moves); else tegn();
    return;
  }
  sendt = S.tick;
  tegn();
  try { await sync.writeMove(kode, S.tick, m); } catch (e) { sendt = -1; feil = e.message; tegn(); }
}
async function avslutt() {
  if (lokal) return nullstill('');
  const c = kode;
  const erVert = vert;
  nullstill('');
  try { if (erVert && sync) await sync.deleteRoom(c); } catch (e) {}
}

// ---------- visning ----------
const topp = (tittel, ekstra = '') => `<header class="topp"><a class="tilbake" href="../" aria-label="Til forsiden">← Forsiden</a>${tittel ? `<span class="tittel">${esc(tittel)}</span>` : '<span></span>'}${ekstra}</header>`;
const logoSvg = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle cx="32" cy="32" r="18"/><path d="M32 12c5 9 12 11 12 22a12 12 0 01-24 0c0-7 4-9 6-14 1 4 3 5 5 6-1-5-1-9 1-14z" class="flamme"/></svg>';

function tilkobling() {
  const rom = (params.get('rom') || '').toUpperCase();
  return `${topp('')}
<main class="hjem">
  <section class="hero">${logoSvg}<h1>Arena</h1><p>Tre spill for to. Kun én kan vinne, eller dere overlever sammen.</p></section>
  <section class="panel">
    <h2>Hvem er du?</h2>
    <label class="felt">Navn<input id="navn" maxlength="20" autocomplete="nickname" value="${esc(navn)}" placeholder="Navnet ditt"></label>
  </section>
  <section class="panel">
    <h2>Hver sin mobil</h2>
    <p class="liten">Ett rom gjelder for alle spillene. Én lager rommet, den andre skriver koden.</p>
    <button class="knapp stor" data-h="lag"${sync ? '' : ' disabled'}>Lag rom</button>
    <form id="bliMed" class="rad">
      <input id="kode" class="kodefelt" maxlength="4" autocomplete="off" autocapitalize="characters" inputmode="text" placeholder="KODE" value="${esc(rom.slice(0, 4))}" aria-label="Romkode">
      <button class="knapp" type="submit"${sync ? '' : ' disabled'}>Bli med</button>
    </form>
  </section>
  <section class="panel">
    <h2>Samme mobil</h2>
    <p class="liten">Dere sender mobilen frem og tilbake. Ingen nett nødvendig.</p>
    <form id="lokal" class="rad kol">
      <input id="n1" maxlength="20" placeholder="Spiller 1" value="${esc(navn)}" aria-label="Navn spiller 1">
      <input id="n2" maxlength="20" placeholder="Spiller 2" aria-label="Navn spiller 2">
      <button class="knapp" type="submit">Start</button>
    </form>
  </section>
  ${feil ? `<p class="feil" role="alert">${esc(feil)}</p>` : ''}
</main>`;
}

function menyKort(sp) {
  const klar = !!S.sete.b;
  const kanVelge = vert && klar;
  let ekstra = '';
  if (sp.info.id === 'mentor' && kanVelge) {
    ekstra = `<div class="mentorvalg" role="group" aria-label="Hvem er mentor"><span class="liten">Mentor:</span>${['a', 'b'].map((s) => `<button type="button" class="chip${valgMentor === s ? ' på' : ''}" data-h="mentor" data-s="${s}">${esc(navnPå(s))}</button>`).join('')}</div>`;
  }
  return `<article class="spillkort"><div><h3>${esc(sp.info.navn)}</h3><p>${esc(sp.info.hjelp)}</p><span class="liten">${esc(sp.info.lengde)}</span>${ekstra}</div>
  ${vert ? `<button class="knapp" data-h="start" data-id="${sp.info.id}"${klar ? '' : ' disabled'}>Spill</button>` : ''}</article>`;
}
function meny() {
  const rom = lokal ? '' : `<div class="rom"><span class="liten">Rommet</span><b class="kode" aria-label="Romkode ${kode.split('').join(' ')}">${esc(kode)}</b>
    <span class="liten">${vert ? 'Andre kan skrive koden på denne siden.' : 'Du er med i rommet.'}</span></div>`;
  const seter = `<ul class="seter">${['a', 'b'].map((s) => `<li class="${S.sete[s] ? 'inne' : 'ledig'}${s === me && !lokal ? ' meg' : ''}"><span class="prikk"></span>${S.sete[s] ? esc(S.sete[s].navn) : 'Venter på spiller …'}${s === me && !lokal ? ' (deg)' : ''}</li>`).join('')}</ul>`;
  return `${topp('Arena')}
<main class="hjem">
  <section class="hero liten-hero">${logoSvg}<h1>Arena</h1></section>
  <section class="panel">${rom}${seter}
    ${!vert ? '<p class="liten">Verten velger spill. Du får se det så snart det starter.</p>' : (S.sete.b ? '' : '<p class="liten">Spillene åpnes når spiller to er med.</p>')}
  </section>
  <section class="spill">${LISTE.map(menyKort).join('')}</section>
  ${feil ? `<p class="feil" role="alert">${esc(feil)}</p>` : ''}
  <footer class="bunn"><button class="knapp lys" data-h="avslutt">${lokal ? 'Tilbake' : vert ? 'Avslutt rommet' : 'Forlat rommet'}</button></footer>
</main>`;
}

function loggHtml() {
  const l = (S.logg || [])[0];
  if (!l) return '';
  return `<section class="logg"><h3>Siste hendelser</h3><ul>${l.l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>`;
}
function spillVisning() {
  const sp = SPILL[S.spill];
  const forv = sp.hvem(S.g);
  let sete = me;
  let innhold = '';
  if (lokal) {
    const neste = forv.find((s) => !(s in moves));
    if (neste && lokalKlar !== neste) {
      return `${topp(sp.info.navn)}<main class="spillside"><section class="panel midt"><h2>Gi mobilen til ${esc(navnPå(neste))}</h2><p>Ikke kikk på skjermen når den andre spiller.</p><button class="knapp stor" data-h="klar" data-s="${neste}">Jeg er ${esc(navnPå(neste))}</button></section></main>`;
    }
    sete = neste;
  }
  const mitt = forv.includes(sete) && (lokal || sendt !== S.tick);
  const status = mitt ? '' : (forv.includes(sete) ? `<p class="venter">Trekket er sendt. Venter på ${esc(forv.filter((s) => s !== sete).map(navnPå).join(', ') || 'motspilleren')} …</p>` : `<p class="venter">Venter på ${esc(forv.map(navnPå).join(' og '))} …</p>`);
  innhold = `${loggHtml()}<section class="brettboks">${sp.brett(S.g, sete)}</section>`;
  const skjema = mitt ? `<form id="trekk" class="trekk">${sp.trekkUI(S.g, sete)}<button class="knapp stor" type="submit">Lås inn</button></form>` : status;
  return `${topp(sp.info.navn, `<span class="runde">${esc(sp.runder(S.g))}</span>`)}<main class="spillside">${innhold}${skjema}${feil ? `<p class="feil" role="alert">${esc(feil)}</p>` : ''}<footer class="bunn">${vert ? '<button class="knapp lys" data-h="meny">Avbryt spillet</button>' : ''}</footer></main>`;
}
function slutt() {
  const sp = SPILL[S.spill];
  const r = S.slutt;
  const tittel = r.vinner === 'uavgjort' ? 'Uavgjort' : r.vinner === 'begge' ? 'Dere overlevde sammen' : r.vinner === 'ingen' ? 'Dere tapte' : `${navnPå(r.vinner)} vant`;
  return `${topp(sp.info.navn)}<main class="spillside"><section class="panel midt resultat"><h2>${esc(tittel)}</h2><p>${esc(r.tekst)}</p></section>
  ${loggHtml()}<section class="brettboks">${sp.brett(S.g, lokal ? 'a' : me)}</section>
  <footer class="bunn">${vert ? `<button class="knapp stor" data-h="start" data-id="${S.spill}">Spill igjen</button><button class="knapp lys" data-h="meny">Hovedmeny</button>` : '<p class="venter">Venter på at verten velger neste.</p>'}</footer></main>`;
}

function tegn() {
  let html;
  if (opptatt) html = `<main class="midtskjerm"><div class="snurr" aria-hidden="true"></div><p>${esc(opptatt)}</p></main>`;
  else if (!S) html = tilkobling();
  else if (S.fase === 'spill') html = spillVisning();
  else if (S.fase === 'slutt') html = slutt();
  else html = meny();
  const sig = html + '|' + (S ? S.tick : '') + sendt;
  if (sig === sist) return;
  sist = sig;
  app.innerHTML = html;
  const f = document.getElementById('trekk');
  if (f && S && S.spill && SPILL[S.spill].etterVisning) SPILL[S.spill].etterVisning(f);
}

// ---------- hendelser ----------
app.addEventListener('click', (e) => {
  const k = e.target.closest('[data-h]');
  if (!k || k.disabled) return;
  const h = k.dataset.h;
  if (h === 'lag') { const n = document.getElementById('navn'); lagreNavn(n && n.value); lagRom(); }
  else if (h === 'start') startSpill(k.dataset.id);
  else if (h === 'mentor') { valgMentor = k.dataset.s; sist = ''; tegn(); }
  else if (h === 'klar') { lokalKlar = k.dataset.s; tegn(); }
  else if (h === 'meny') tilMeny();
  else if (h === 'avslutt') avslutt();
});
app.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'bliMed') { const n = document.getElementById('navn'); lagreNavn(n && n.value); bliMed(document.getElementById('kode').value); }
  else if (f.id === 'lokal') startLokal(document.getElementById('n1').value, document.getElementById('n2').value);
  else if (f.id === 'trekk') {
    const sp = SPILL[S.spill];
    const sete = lokal ? sp.hvem(S.g).find((s) => !(s in moves)) : me;
    const m = sp.les(f, S.g, sete);
    if (m !== null && m !== undefined) sendTrekk(m);
  }
});
app.addEventListener('input', (e) => {
  if (e.target.id === 'kode') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
});

// Tilbake i et rom etter at siden er lastet på nytt.
(async function gjenoppta() {
  let lagret = null;
  try { lagret = JSON.parse(localStorage.getItem('arena-rom')); } catch (e) {}
  if (lagret && lagret.kode && sync && !params.has('rom')) {
    await kjør('Kobler til igjen …', async () => {
      await kobl();
      const h = await sync.roomHost(lagret.kode);
      if (!h) { glem(); return; }
      kode = lagret.kode; vert = h === uid; me = vert ? 'a' : 'b'; lokal = false;
      if (!vert) await sync.writePlayer(kode, { navn: navn || 'Spiller 2' });
      stopp = sync.watch(kode, påRom);
    });
    if (!kode) feil = '';
  }
  tegn();
})();
