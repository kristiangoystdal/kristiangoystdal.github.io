// Arena på forsiden. Én enhet (TV eller PC) lager rommet og viser det felles brettet. Mobilene kobler til med koden,
// styrer og ser sine egne ting. Hovedmenyen er spillkortene i Hunger Games-blokken på forsiden, så det finnes ingen egen side.
import { LISTE, SPILL, SETER } from './spill/index.js?v=20';
import { GAMES } from '../spill/felles/packs.js';
import { esc } from './kjerne.js';
import { askOvertake } from '../spill/felles/overta.js';

const params = new URLSearchParams(location.search);
let sync = null;
try { sync = await import(params.has('mem') ? './sync-mem.js?v=20' : './sync.js?v=20'); } catch (e) { sync = null; }

const vert = document.getElementById('arenaApp');
const strip = document.getElementById('arenaStrip');
const R = vert.attachShadow({ mode: 'open' });
R.innerHTML = `<link rel="stylesheet" href="${new URL('style.css?v=6', import.meta.url).href}"><div class="rot" hidden></div>`;
const rot = R.querySelector('.rot');

let S = null;          // rommet: { fase: 'hub' | 'spill' | 'slutt', sete: {a, b}, tick, spill, g, logg, klar, slutt }
let rolle = null;      // 'tv' (lager rommet og viser brettet) eller 'spiller' (mobil)
let kode = null;
let uid = null;
let stopp = null;
let sendt = -1;
let feil = '';
let opptatt = '';
let vis = false;
let valgPar = false;
let mottatt = { tick: -1, alle: {} }; // trekkene verten har fått denne runden
let sistAvgjort = 0;
let sistOverlay = '';
let sistStrip = '';
let panel = false;
const knapp = document.getElementById('romKnapp');
let navn = localStorage.getItem('arena-navn') || '';

const lagreNavn = (n) => { navn = (n || '').trim().slice(0, 20); try { localStorage.setItem('arena-navn', navn); } catch (e) {} };
const MAL = ['spill/', 'spill/rangeringshatten/', 'spill/hollow-bell/'];
const nyttRom = () => ({ apne: null, fase: 'hub', sete: {}, tick: 0, spill: null, g: null, logg: [], klar: [], slutt: null });
const navnPå = (s) => (S && S.sete[s] ? S.sete[s].navn : 'Spiller');
const minSete = () => (!S || rolle === 'tv' ? 'tv' : SETER.find((s) => S.sete[s] && S.sete[s].uid === uid) || null);
/** Setene som er tatt. To mobiler trengs for å starte, åtte er maks. */
const tatte = () => SETER.filter((s) => S && S.sete[s]);
const kanStarte = () => tatte().length >= 2;
const sendKmd = (k) => sync.writeMove(kode, S.tick, k).catch((e) => { feil = e.message; tegn(); });

async function kjør(tekst, fn) {
  feil = ''; opptatt = tekst; tegn();
  try { await fn(); } catch (e) { feil = (e && e.message) || 'Noe gikk galt.'; }
  opptatt = ''; tegn();
}
async function kobl() {
  if (!sync) throw new Error('Nettspill virker ikke akkurat nå.');
  uid = await sync.connect();
}
const husk = () => { try { localStorage.setItem('arena-rom', JSON.stringify({ kode })); } catch (e) {} };
const glem = () => { try { localStorage.removeItem('arena-rom'); } catch (e) {} };

function nullstill(melding) {
  if (stopp) { try { stopp(); } catch (e) {} }
  if (poengStopp) { try { poengStopp(); } catch (e) {} poengStopp = null; }
  poeng = {};
  stopp = null; S = null; kode = null; rolle = null; sendt = -1; vis = false;
  glem();
  feil = melding || '';
  tegn();
}

// ---------- rom og spillere ----------
async function lagRom(onsket) {
  await kjør('Lager rom …', async () => {
    await kobl();
    const ny = nyttRom();
    S = ny;
    try { kode = await sync.createRoom(S, onsket); } catch (e) { S = null; kode = null; throw e; }
    if (onsket && sync.roomState) { try { const gammel = JSON.parse(await sync.roomState(kode)); if (gammel && gammel.sete) { S = gammel; S.apne = null; } } catch (e) { /* nytt rom */ } }
    if (kode === '1210' && sync.migrate1210) { try { await sync.migrate1210(); } catch (e) { /* ingen gammel data, eller ikke tilgang */ } }
    rolle = 'tv'; vis = false; panel = true; sisteFase = null;
    stopp = sync.watch(kode, påRom);
    fulgNett(); fulgPoeng();
    husk();
  });
}
async function bliMed(c, n) {
  lagreNavn(n);
  await kjør('Kobler til …', async () => {
    c = sync ? sync.cleanCode(c) : c;
    if (!sync || !sync.validCode(c)) throw new Error('Koden er fire tegn (bokstaver eller tall).');
    await kobl();
    const h = await sync.roomHost(c);
    if (!h) throw new Error(`Fant ikke rommet ${c}.`);
    kode = c; rolle = h === uid ? 'tv' : 'spiller'; vis = false; panel = true; sisteFase = null;
    if (rolle === 'spiller') {
      // Låst rom: heter noen allerede det samme, spør før plassen overtas.
      if (sync.isLocked && sync.isLocked(c) && sync.roomState) {
        try {
          const rs = JSON.parse(await sync.roomState(c));
          const nn = (navn || 'Spiller').trim().toLowerCase();
          const sam = rs && rs.sete && SETER.map((k) => rs.sete[k]).find((x) => x && x.uid !== uid && String(x.navn).trim().toLowerCase() === nn);
          if (sam && !(await askOvertake(sam.navn, sam.at))) throw new Error('Avbrutt. Bruk et annet navn hvis du er en annen enn ' + sam.navn + '.');
        } catch (e) { if (/Avbrutt/.test(e.message)) throw e; }
      }
      await sync.writePlayer(c, { navn: navn || 'Spiller', at: Date.now() });
    }
    stopp = sync.watch(c, påRom);
    fulgNett(); fulgPoeng();
    husk();
  });
}
function gaTil(href, t) {
  // Alle i rommet åpner spillet med samme kode. TV-en er vert, mobilene blir med med navnet sitt.
  const sist = (() => { try { return Number(sessionStorage.getItem('arena-apnet')) || 0; } catch (e) { return 0; } })();
  if (!kode || !t || t <= sist) return;
  try { sessionStorage.setItem('arena-apnet', String(t)); } catch (e) {}
  const q = rolle === 'tv' ? `?rom=${kode}&vert=1` : `?rom=${kode}&navn=${encodeURIComponent(navn || 'Spiller')}${minSete() ? '&plass=' + minSete() : ''}`;
  // The Hollow Bell har egen mobilside; mobilene går dit, TV-en til selve spillet.
  location.href = (href === 'spill/hollow-bell/' && rolle !== 'tv' ? href + 'remote.html' : href) + q;
}
function apneAlle(href) {
  if (!MAL.includes(href)) return;
  if (rolle === 'tv') {
    S.apne = { href, t: Date.now() }; const t = S.apne.t; tegn();
    Promise.race([sync.writeState(kode, S), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}).then(() => gaTil(href, t));
  }
  else sendKmd({ kmd: 'apne', href });
}
let sisteFase = null;
let hattSete = false;
let frakoblet = false;
function fulgNett() {
  if (!sync || !sync.watchConnection || nettStopp) return;
  nettStopp = sync.watchConnection((ok) => { if (frakoblet === !ok) return; frakoblet = !ok; tegn(); });
}
let nettStopp = null;
let qrSvg = '', qrFor = '';
async function lagQr() {
  if (!kode || rolle !== 'tv' || qrFor === kode) return;
  qrFor = kode;
  try {
    const m = await import('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm');
    const q = (m.default || m)(0, 'M');
    q.addData(`${location.origin}${location.pathname}?rom=${kode}`);
    q.make();
    qrSvg = q.createSvgTag({ cellSize: 3, margin: 2, scalable: true });
    sistStrip = ''; tegn();
  } catch (e) { qrSvg = ''; }
}
function påRom(val) {
  if (!val) { if (kode) nullstill('Rommet ble lukket.'); return; }
  try { S = JSON.parse(val.state); } catch (e) { return; }
  // Starter noen et Hunger Games-spill, åpnes det på alle enheter i rommet.
  if (sisteFase === 'hub' && S.fase && S.fase !== 'hub') vis = true;
  // Lastet du siden på nytt midt i et spill, åpnes det igjen.
  if (sisteFase === null && S.fase === 'spill') { vis = true; panel = false; }
  sisteFase = S.fase;
  if (S.apne && Date.now() - S.apne.t < 20000 && MAL.includes(S.apne.href)) gaTil(S.apne.href, S.apne.t);
  if (rolle === 'tv') { behandleSpillere(val.players || {}); behandleTrekk(val.moves || {}); }
  else if (minSete()) hattSete = true;
  else if (hattSete) { nullstill('Plassen din ble overtatt av en annen enhet med samme navn.'); return; }
  tegn();
}
function behandleSpillere(players) {
  let endret = false;
  Object.entries(players).forEach(([u, raw]) => {
    if (u === uid) return;
    let p; try { p = JSON.parse(raw); } catch (e) { return; }
    const n = String((p && p.navn) || 'Spiller').slice(0, 20);
    const s = SETER.find((k) => S.sete[k] && S.sete[k].uid === u);
    if (s) { if (S.sete[s].navn !== n) { S.sete[s].navn = n; endret = true; } return; }
    // En mobil som er overtatt av en annen med samme navn, får ikke plassen tilbake av seg selv.
    S.ute = S.ute || {};
    if (S.ute[u] && ((p && p.at) || 0) <= S.ute[u]) return;
    let ledig;
    // Låst rom: en ny mobil (tom cache) overtar plassen til den gamle med samme navn. Mobilen har spurt først.
    if (sync.isLocked && sync.isLocked(kode)) {
      ledig = SETER.find((k) => S.sete[k] && String(S.sete[k].navn).trim().toLowerCase() === n.trim().toLowerCase());
      if (ledig) S.ute[S.sete[ledig].uid] = Date.now();
    }
    if (!ledig) ledig = SETER.find((k) => !S.sete[k]);
    if (ledig) { S.sete[ledig] = { uid: u, navn: n, at: (p && p.at) || Date.now() }; endret = true; }
  });
  // Alle i rommet, også de uten plass i Hunger Games (de blir med når et annet spill åpnes).
  const folk = Object.values(players).map((raw) => { try { return String(JSON.parse(raw).navn || 'Spiller').slice(0, 20); } catch (e) { return null; } }).filter(Boolean);
  if (JSON.stringify(folk) !== JSON.stringify(S.folk || [])) { S.folk = folk; endret = true; }
  if (endret) publiser();
}
function behandleTrekk(m) {
  const alle = {};
  SETER.forEach((s) => {
    const u = S.sete[s] && S.sete[s].uid;
    if (!u || !m[u]) return;
    try { const p = JSON.parse(m[u]); if (p && p.r === S.tick) alle[s] = p.m; } catch (e) {}
  });
  for (const s of SETER) {
    const v = alle[s];
    if (v && typeof v === 'object' && v.kmd) return kommando(v);
  }
  if (S.fase !== 'spill') return;
  mottatt = { tick: S.tick, alle };
  const forv = SPILL[S.spill].hvem(S.g);
  const klar = forv.filter((s) => s in alle);
  if (klar.length === forv.length) return avgjør(Object.fromEntries(klar.map((s) => [s, alle[s]])));
  if (klar.join() !== (S.klar || []).join()) { S.klar = klar; publiser(); }
}
function kommando(k) {
  if (k.kmd === 'apne' && typeof k.href === 'string' && MAL.includes(k.href)) { apneAlle(k.href); return; }
  if (k.kmd === 'start' && SPILL[k.id] && kanStarte() && S.fase !== 'spill') { valgPar = !!k.par; startSpill(k.id); }
  else if (k.kmd === 'igjen' && S.fase === 'slutt') startSpill(S.spill);
  else if (k.kmd === 'meny' && S.fase !== 'hub') tilMeny();
}
function publiser() {
  if (rolle === 'tv') sync.writeState(kode, S).catch((e) => { feil = e.message; tegn(); });
  tegn();
}
function avgjør(got) {
  sistAvgjort = Date.now();
  const sp = SPILL[S.spill];
  const r = sp.avgjor(S.g, got);
  S.g = r.g;
  S.logg = [{ t: S.tick, l: r.hendelser }].concat(S.logg || []).filter((x) => x.l.length).slice(0, 2);
  S.tick++; S.klar = [];
  const slutt = sp.ferdig(S.g);
  if (slutt) { S.fase = 'slutt'; S.slutt = slutt; giPoeng(slutt); }
  publiser();
  sync.clearMoves(kode).catch(() => {});
}
/** Har noen gått, kan verten kjøre runden uten dem. De som ikke har valgt, blir stående og hvile. */
function hoppOver() {
  // et dobbeltklikk skal ikke hoppe over to runder
  if (rolle !== 'tv' || S.fase !== 'spill' || Date.now() - sistAvgjort < 1500) return;
  avgjør(mottatt.tick === S.tick ? { ...mottatt.alle } : {});
}
/** Poeng når et spill er over: seier alene 3, felles seier 2 hver. */
function giPoeng(r) {
  const p = {};
  const v = r.vinnere || [];
  v.forEach((s) => { p[s] = v.length > 1 ? 2 : 3; });
  // Poengene ligger per spill: S.poeng[spill][navn]
  S.poeng = S.poeng && !Object.values(S.poeng).some((v) => typeof v === 'number') ? S.poeng : {};
  const tab = S.poeng[S.spill] = S.poeng[S.spill] || {};
  const fikk = v.filter((k) => S.sete[k]);
  fikk.forEach((k) => { tab[S.sete[k].navn] = (tab[S.sete[k].navn] || 0) + p[k]; });
  r.poeng = fikk.length ? fikk.map((k) => `${S.sete[k].navn} +${p[k]}`).join(', ') : 'Ingen poeng denne gangen.';
  if (sync.writePoints) sync.writePoints(kode, S.spill, S.poeng[S.spill]).catch(() => {});
}
// Poengtavlen for hele rommet. Hvert spill har sin egen oversikt, og øverst står summen.
let poeng = {}, poengStopp = null;
const SPILLNAVN = Object.assign(Object.fromEntries(GAMES.map((g) => [g.id, g.navn])), Object.fromEntries(Object.entries(SPILL).map(([id, sp]) => [id, sp.info.navn])), { rangeringshatten: 'Rangeringshatten', sponsor: 'Sponsorpoeng', mentor: 'Mentor og deltaker', overlevelsen: 'Overlevelsen', forsyning: 'Forsyningsdrop', alliansen: 'Alliansen' });
function poengHtml() {
  const sum = {};
  Object.values(poeng).forEach((tab) => Object.entries(tab || {}).forEach(([n, p]) => { sum[n] = (sum[n] || 0) + p; }));
  const rader = Object.entries(sum).sort((x, y) => y[1] - x[1]);
  if (!rader.length) return '';
  const spill = Object.entries(poeng).filter(([, tab]) => tab && Object.keys(tab).length);
  return `<h3>Poengtavle</h3><ol>${rader.map(([n, p]) => `<li><b>${p}</b> <span>${esc(n)}</span></li>`).join('')}</ol>
    <div class="pt-spill">${spill.map(([sp, tab]) => `<section><h4>${esc(SPILLNAVN[sp] || sp)}</h4><ul>${Object.entries(tab).sort((x, y) => y[1] - x[1]).map(([n, p]) => `<li><b>${p}</b> ${esc(n)}</li>`).join('')}</ul></section>`).join('')}</div>`;
}
function fulgPoeng() {
  if (poengStopp) { poengStopp(); poengStopp = null; }
  poeng = {};
  if (kode && sync && sync.watchPoints) poengStopp = sync.watchPoints(kode, (p) => { poeng = p; sistStrip = ''; tegn(); });
}
function startSpill(id) {
  if (!kanStarte()) return;
  const sp = SPILL[id];
  S.fase = 'spill'; S.spill = id; S.slutt = null; S.logg = []; S.klar = [];
  S.g = sp.ny(1 + Math.floor(Math.random() * 1e9), Object.fromEntries(tatte().map((s) => [s, S.sete[s].navn])), { par: valgPar });
  S.tick++;
  publiser();
  sync.clearMoves(kode).catch(() => {});
}
function tilMeny() {
  S.fase = 'hub'; S.spill = null; S.g = null; S.slutt = null; S.logg = []; S.klar = []; S.tick++;
  publiser();
  sync.clearMoves(kode).catch(() => {});
}
async function sendTrekk(m) {
  sendt = S.tick;
  tegn();
  try { await sync.writeMove(kode, S.tick, m); } catch (e) { sendt = -1; feil = e.message; tegn(); }
}
async function koble() {
  const c = kode, tv = rolle === 'tv';
  nullstill('');
  try { if (tv && sync) await sync.deleteRoom(c); } catch (e) {}
}

// ---------- felles deler ----------
const logoSvg = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle cx="32" cy="32" r="18"/><path d="M32 12c5 9 12 11 12 22a12 12 0 01-24 0c0-7 4-9 6-14 1-4 3-5 5-6-1 5-1 9 1 14z" class="flamme"/></svg>';
const topp = (tittel, ekstra = '') => `<header class="topp"><button class="lukk" data-h="skjul">← Forsiden</button><span class="tittel">${esc(tittel)}</span>${ekstra || '<span></span>'}</header>`;
function loggHtml() {
  const l = (S.logg || [])[0];
  return l ? `<section class="logg"><h3>Siste hendelser</h3><ul>${l.l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : '';
}
function seter() {
  const rader = tatte().map((s) => `<li class="inne${s === minSete() ? ' meg' : ''}"><span class="prikk"></span>${esc(S.sete[s].navn)}${s === minSete() ? ' (deg)' : ''}${rolle === 'tv' ? `<button type="button" class="chip fjern" data-h="fjern" data-s="${s}">Fjern</button>` : ''}</li>`);
  while (rader.length < 2) rader.push('<li class="ledig"><span class="prikk"></span>Venter på mobil …</li>');
  return `<ul class="seter">${rader.join('')}</ul>`;
}
function menyKort(sp) {
  const valgene = [[false, 'Hvert sitt distrikt'], [true, 'To og to sammen']];
  return `<article class="spillkort"><div><h3>${esc(sp.info.navn)}</h3><p>${esc(sp.info.hjelp)}</p><span class="liten">${esc(sp.info.lengde)}</span>
  <div class="mentorvalg" role="group" aria-label="Distrikter">${valgene.map(([v, t]) => `<button type="button" class="chip${valgPar === v ? ' på' : ''}" data-h="par" data-v="${v ? 1 : 0}">${t}</button>`).join('')}</div></div>
  <button class="knapp" data-h="start" data-id="${sp.info.id}"${kanStarte() ? '' : ' disabled'}>Start</button></article>`;
}

// ---------- TV / PC ----------
function tvVisning() {
  const adresse = location.host + location.pathname.replace(/index\.html$/, '');
  if (S.fase === 'hub') {
    return `<div class="inn tv">${topp('Hunger Games')}<main class="tvrom"><div><p>Gå til <span class="url">${esc(adresse)}</span> på mobilen og skriv koden</p><b class="kode" aria-label="Romkode ${kode.split('').join(' ')}">${esc(kode)}</b></div>
      ${seter()}<p>${kanStarte() ? 'Start fra en mobil, eller her.' : 'Spillet kan starte når to mobiler er med. Plass til åtte.'}</p>
      <section class="spill" style="width:100%;max-width:560px;text-align:left">${LISTE.map(menyKort).join('')}</section>
      ${feil ? `<p class="feil" role="alert">${esc(feil)}</p>` : ''}
      <button class="knapp lys" data-h="koble">Avslutt rommet</button></main></div>`;
  }
  const sp = SPILL[S.spill];
  if (S.fase === 'slutt') {
    const r = S.slutt;
    const tittel = r.vinner === 'uavgjort' ? 'Uavgjort' : r.vinner === 'begge' ? 'Dere overlevde sammen' : r.vinner === 'ingen' ? 'Dere tapte' : `${navnPå(r.vinner)} vant`;
    return `<div class="inn tv">${topp(sp.info.navn)}<main class="spillside"><section class="panel midt resultat"><h2>${esc(r.tittel || tittel)}</h2>${r.tittel ? `<p class="liten">${esc(tittel)}</p>` : ''}<p>${esc(r.tekst)}</p>${r.poeng ? `<p class="liten">Poeng: ${esc(r.poeng)}</p>` : ''}</section>
      <div class="tvspill"><section class="brettboks">${sp.brett(S.g, 'tv')}</section><aside class="tvside">${loggHtml()}</aside></div>
      <footer class="bunn"><button class="knapp stor" data-h="igjen">Spill igjen</button><button class="knapp lys" data-h="meny">Hovedmeny</button><p class="tvbunn">Det går også an å velge på mobilen.</p></footer></main></div>`;
  }
  const forv = sp.hvem(S.g);
  const klar = S.klar || [];
  return `<div class="inn tv">${topp(sp.info.navn, `<span class="runde">${esc(sp.runder(S.g))}</span>`)}<main class="spillside">
    <div class="tvspill"><section class="brettboks">${sp.brett(S.g, 'tv')}</section>
    <aside class="tvside"><div class="klarliste">${forv.map((s) => `<span class="${klar.includes(s) ? 'ok' : ''}">${esc(navnPå(s))} ${klar.includes(s) ? '✓' : '…'}</span>`).join('')}</div>${loggHtml()}
    ${klar.length < forv.length ? `<button class="knapp lys" data-h="hopp">Hopp over ${esc(forv.filter((s) => !klar.includes(s)).map(navnPå).join(', '))}</button>` : ''}
    <button class="knapp lys" data-h="meny">Avbryt spillet</button></aside></div></main></div>`;
}

// ---------- mobil ----------
function mobilVisning() {
  const me = minSete();
  const rom = `<span class="runde">${esc(kode)}</span>`;
  if (!me) return `<div class="inn">${topp('Hunger Games', rom)}<main class="midtskjerm"><div class="snurr" aria-hidden="true"></div><p>${tatte().length >= SETER.length ? 'Hunger Games har åtte plasser, og de er tatt.' : 'Venter på plass i rommet …'}</p></main></div>`;
  if (S.fase === 'hub') {
    return `<div class="inn">${topp('Fjernkontroll', rom)}<main class="hjem"><section class="panel">${seter()}<p class="liten">Kartet vises på TV-en eller PC-en. Start spillet her.</p></section>
      <section class="spill">${LISTE.map(menyKort).join('')}</section>${feil ? `<p class="feil" role="alert">${esc(feil)}</p>` : ''}
      <footer class="bunn"><button class="knapp lys" data-h="koble">Koble fra</button></footer></main></div>`;
  }
  const sp = SPILL[S.spill];
  if (S.fase === 'slutt') {
    const r = S.slutt;
    const tittel = r.vinner === 'uavgjort' ? 'Uavgjort' : r.vinner === 'begge' ? 'Dere overlevde sammen' : r.vinner === 'ingen' ? 'Dere tapte' : (r.vinnere || []).includes(me) ? 'Du vant' : 'Du tapte';
    return `<div class="inn">${topp(sp.info.navn, rom)}<main class="spillside"><section class="panel midt resultat"><h2>${esc(r.tittel || tittel)}</h2>${r.tittel ? `<p class="liten">${esc(tittel)}</p>` : ''}<p>${esc(r.tekst)}</p>${r.poeng ? `<p class="liten">Poeng: ${esc(r.poeng)}</p>` : ''}</section>${loggHtml()}
      <footer class="bunn"><button class="knapp stor" data-h="igjen">Spill igjen</button><button class="knapp lys" data-h="meny">Hovedmeny</button></footer></main></div>`;
  }
  const forv = sp.hvem(S.g);
  const mitt = forv.includes(me) && sendt !== S.tick && !(S.klar || []).includes(me);
  const venter = forv.includes(me)
    ? `<p class="venter">Trekket er sendt. Venter på ${esc(forv.filter((s) => s !== me).map(navnPå).join(', ') || 'brettet')} …</p>`
    : `<p class="venter">Venter på ${esc(forv.map(navnPå).join(' og '))} …</p>`;
  return `<div class="inn">${topp(sp.info.navn, `<span class="runde">${esc(sp.runder(S.g))}</span>`)}<main class="spillside">${loggHtml()}<section class="brettboks">${sp.brett(S.g, me)}</section>
    ${mitt ? `<form id="trekk" class="trekk">${sp.trekkUI(S.g, me)}<button class="knapp stor" type="submit">Lås inn</button></form>` : venter}
    ${feil ? `<p class="feil" role="alert">${esc(feil)}</p>` : ''}<footer class="bunn"><button class="knapp lys" data-h="meny">Avbryt spillet</button></footer></main></div>`;
}

// ---------- forsiden: romlinjen og spillkortene ----------
function stripHtml() {
  const rom = (params.get('rom') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  if (opptatt) return `<p class="rs-info">${esc(opptatt)}</p>`;
  if (!S) {
    return `<form class="rs-rad" data-a="bli"><input id="arenaNavn" maxlength="20" autocomplete="nickname" placeholder="Navnet ditt (mobil)" value="${esc(navn)}" aria-label="Navn"><input id="arenaKode" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="KODE" value="${esc(rom)}" aria-label="Romkode"><button type="submit"${sync ? '' : ' disabled'}>Koble til</button></form>
      <p class="rs-info">Eller <button type="button" class="rs-lenke" data-a="lag"${sync ? '' : ' disabled'}>lag rom på denne skjermen</button> (TV eller PC). Skriv en fast kode i feltet først hvis du vil bruke den, eller <button type="button" class="rs-lenke" data-a="las"${sync ? '' : ' disabled'}>lag et låst rom med passord</button>.</p>${feil ? `<p class="rs-feil" role="alert">${esc(feil)}</p>` : ''}`;
  }
  const folk = (tatte().length ? tatte().map((s) => `<span class="rs-p inne">${esc(S.sete[s].navn)}</span>`).join('') : '<span class="rs-p">venter …</span>');
  const ekstra = (S.folk || []).length > tatte().length ? `<span class="rs-p">+ ${S.folk.length - tatte().length} til</span>` : '';
  if (rolle === 'tv') lagQr();
  const qr = rolle === 'tv' && qrSvg ? `<div class="rs-qr" title="Skann med mobilen for å bli med">${qrSvg}</div>` : '';
  const brudd = frakoblet ? `<p class="rs-feil" role="alert">Mistet kontakten med rommet. Kobler til igjen automatisk. <button type="button" class="rs-lenke" data-a="igjen">Prøv nå</button></p>` : '';
  return `${brudd}<div class="rs-tilkoblet">${qr}<span class="rs-kode">${esc(kode)}</span><span class="rs-folk">${rolle === 'tv' ? 'Brett' : 'Fjernkontroll'}: ${folk}${ekstra}</span><span class="rs-knapper"><button type="button" data-a="apne">Åpne</button><button type="button" class="rs-lenke" data-a="koble">Koble fra</button></span></div>${feil ? `<p class="rs-feil" role="alert">${esc(feil)}</p>` : ''}`;
}
function kortKlikk(id) {
  if (!S) { feil = 'Koble til et rom først.'; panel = true; tegn(); const k = document.getElementById('arenaKode'); if (k) k.focus(); return; }
  if (!kanStarte()) { feil = 'Venter på to mobiler i rommet før et Hunger Games-spill kan starte.'; panel = true; tegn(); return; }
  if (rolle === 'tv') startSpill(id); else sendKmd({ kmd: 'start', id, par: valgPar });
  vis = true; tegn();
}

function tegn() {
  const sh = strip ? stripHtml() : '';
  if (strip && sh !== sistStrip) { sistStrip = sh; strip.innerHTML = sh; }
  const tavle = document.getElementById('poengtavle');
  if (tavle) { const ph = S ? poengHtml() : ''; tavle.hidden = !ph; if (tavle.dataset.h !== ph) { tavle.dataset.h = ph; tavle.innerHTML = ph; } }
  document.querySelectorAll('.arena .cards').forEach((c) => c.classList.toggle('arena-av', !S));
  if (strip) strip.hidden = !panel;
  if (knapp) { knapp.classList.toggle('tilkoblet', !!S); knapp.setAttribute('aria-expanded', String(panel)); document.getElementById('romTekst').textContent = S ? (frakoblet ? `Rom ${kode} · frakoblet` : `Rom ${kode}`) : 'Koble til'; knapp.classList.toggle('frakoblet', !!S && frakoblet); }
  const aktiv = !!S && vis;
  rot.hidden = !aktiv;
  document.documentElement.style.overflow = aktiv ? 'hidden' : '';
  if (!aktiv) { sistOverlay = ''; return; }
  const html = (rolle === 'tv' ? tvVisning() : mobilVisning());
  const sig = html + '|' + S.tick + sendt;
  if (sig === sistOverlay) return;
  sistOverlay = sig;
  rot.innerHTML = html;
  const f = R.getElementById('trekk');
  if (f && S.spill && SPILL[S.spill].etterVisning) SPILL[S.spill].etterVisning(f);
}

// ---------- hendelser ----------
R.addEventListener('click', (e) => {
  const k = e.target.closest('[data-h]');
  if (!k || k.disabled) return;
  const h = k.dataset.h;
  if (h === 'skjul') { vis = false; tegn(); }
  else if (h === 'koble') koble();
  else if (h === 'hopp') hoppOver();
  else if (h === 'par') { valgPar = k.dataset.v === '1'; sistOverlay = ''; tegn(); }
  else if (h === 'fjern' && rolle === 'tv') { const x = S.sete[k.dataset.s]; if (x) { S.ute = S.ute || {}; S.ute[x.uid] = Date.now(); delete S.sete[k.dataset.s]; publiser(); } }
  else if (h === 'start') { if (rolle === 'tv') startSpill(k.dataset.id); else sendKmd({ kmd: 'start', id: k.dataset.id, par: valgPar }); }
  else if (h === 'igjen') { if (rolle === 'tv') startSpill(S.spill); else sendKmd({ kmd: 'igjen' }); }
  else if (h === 'meny') { if (rolle === 'tv') tilMeny(); else sendKmd({ kmd: 'meny' }); }
});
R.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id !== 'trekk') return;
  const sp = SPILL[S.spill];
  const m = sp.les(e.target, S.g, minSete());
  if (m !== null && m !== undefined) sendTrekk(m);
});
if (knapp) knapp.addEventListener('click', () => { panel = !panel; tegn(); });
if (strip) {
  strip.addEventListener('click', (e) => {
    const k = e.target.closest('[data-a]');
    if (!k || k.tagName === 'FORM' || k.disabled) return;
    if (k.dataset.a === 'las') {
      const kk = sync && sync.cleanCode(document.getElementById('arenaKode').value);
      if (!kk || !sync.validCode(kk)) { feil = 'Skriv en kode på fire tegn først.'; tegn(); return; }
      const pw = prompt(`Velg passord for det låste rommet ${kk} (minst 4 tegn). Rommet og alt i det blir bevart.`) || '';
      if (pw.length < 4) return;
      kjør('Låser rommet …', async () => { await kobl(); await sync.lockCode(kk, pw); }).then(() => { if (!feil) lagRom(kk); });
    } else if (k.dataset.a === 'lag') { const kk = document.getElementById('arenaKode'); lagRom(kk && sync && sync.validCode(sync.cleanCode(kk.value)) ? sync.cleanCode(kk.value) : undefined); }
    else if (k.dataset.a === 'apne') { vis = true; panel = false; tegn(); }
    else if (k.dataset.a === 'koble') koble();
    else if (k.dataset.a === 'igjen') { if (kode) { const c = kode; stopp && stopp(); stopp = sync.watch(c, påRom); } }
  });
  strip.addEventListener('submit', (e) => {
    e.preventDefault();
    bliMed(document.getElementById('arenaKode').value, document.getElementById('arenaNavn').value);
  });
  strip.addEventListener('input', (e) => {
    if (e.target.id === 'arenaKode') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || !S || !sync || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  const h = a.getAttribute('href');
  if (!MAL.includes(h)) return;
  e.preventDefault();
  if (h === 'spill/hollow-bell/' && kode !== '1210') { feil = 'The Hollow Bell kan bare spilles i det låste rommet 1210.'; panel = true; tegn(); return; }
  apneAlle(h);
});
document.querySelectorAll('[data-spill]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); kortKlikk(a.dataset.spill); }));

// Tilbake i et rom etter at siden er lastet på nytt.
(async function gjenoppta() {
  let lagret = null;
  try { lagret = JSON.parse(localStorage.getItem('arena-rom')); } catch (e) {}
  if (lagret && lagret.kode && sync && !params.has('rom')) {
    await kjør('Kobler til igjen …', async () => {
      await kobl();
      const h = await sync.roomHost(lagret.kode);
      if (!h) { glem(); return; }
      kode = lagret.kode; rolle = h === uid ? 'tv' : 'spiller'; vis = false; sisteFase = null;
      if (rolle === 'spiller') await sync.writePlayer(kode, { navn: navn || 'Spiller', at: Date.now() });
      stopp = sync.watch(kode, påRom);
      fulgNett(); fulgPoeng();
    });
    if (!kode) feil = '';
  }
  tegn();
})();
