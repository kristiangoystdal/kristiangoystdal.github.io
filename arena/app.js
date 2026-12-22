// Arena på forsiden. Én enhet (TV eller PC) lager rommet og viser det felles brettet. Mobilene kobler til med koden,
// styrer og ser sine egne ting. Hovedmenyen er spillkortene i Hunger Games-blokken på forsiden, så det finnes ingen egen side.
import { SPILL, SETER } from './spill/index.js?v=33';
import { GAMES } from '../spill/felles/packs.js';
import { esc } from './kjerne.js';
import { askOvertake } from '../spill/felles/overta.js';

const params = new URLSearchParams(location.search);
let sync = null;
try { sync = await import(params.has('mem') ? './sync-mem.js?v=33' : './sync.js?v=33'); } catch (e) { sync = null; }

const vert = document.getElementById('arenaApp');
const strip = document.getElementById('arenaStrip');
const R = vert.attachShadow({ mode: 'open' });
R.innerHTML = `<link rel="stylesheet" href="${new URL('style.css?v=14', import.meta.url).href}"><div class="rot" hidden></div>`;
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
let mottatt = { tick: -1, alle: {} }; // trekkene verten har fått denne runden
let sistAvgjort = 0;
let sistOverlay = '';
let sistStrip = '';
let panel = false;
const knapp = document.getElementById('romKnapp');
const pKnapp = document.getElementById('poengKnapp');
const pVindu = document.getElementById('poengVindu');
let navn = localStorage.getItem('arena-navn') || '';

const lagreNavn = (n) => { navn = (n || '').trim().slice(0, 20); try { localStorage.setItem('arena-navn', navn); } catch (e) {} };
const MAL = ['spill/', 'spill/jul/', 'spill/rangeringshatten/', 'spill/hollow-bell/'];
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
let omlast = false; // bare etter en omlasting åpnes et spill som går, ikke når rommet lages eller man blir med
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
  if (sisteFase === null && S.fase === 'spill' && omlast) { vis = true; panel = false; }
  omlast = false;
  // Tilbake fra et spill: alle ender på forsiden, med rommet åpent.
  if (S.fase === 'hub' && sisteFase && sisteFase !== 'hub') { vis = false; panel = true; }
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
  // Samme navn fra en ny enhet (ny uid etter omlasting) telles bare én gang.
  const folk = Object.values(players).map((raw) => { try { return String(JSON.parse(raw).navn || 'Spiller').slice(0, 20); } catch (e) { return null; } }).filter(Boolean).filter((n, i, a) => a.findIndex((m) => m.trim().toLowerCase() === n.trim().toLowerCase()) === i);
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
  if (k.kmd === 'start' && SPILL[k.id] && kanStarte() && S.fase !== 'spill') startSpill(k.id);
  else if (k.kmd === 'par' && S.fase === 'hub') velgPar(!!k.v);
  else if (k.kmd === 'par') return;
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
  if (r.hendelser.length) spillLogg.push({ t: S.tick, l: r.hendelser });
  S.tick++; S.klar = [];
  const slutt = sp.ferdig(S.g);
  if (slutt) { S.fase = 'slutt'; S.slutt = slutt; giPoeng(slutt, lagreReplay(slutt)); }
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
/** Hele spillet som tekst, lagret i rommet så det kan sees igjen etterpå. Returnerer id-en. */
function lagreReplay(slutt) {
  const id = 'r' + Date.now().toString(36);
  const data = { spill: S.spill, navn: Object.values(S.sete).filter(Boolean).map((x) => x.navn), t: Date.now(), tittel: slutt.tittel || '', tekst: slutt.tekst || '', logg: spillLogg.slice() };
  while (JSON.stringify(data).length > 45000 && data.logg.length > 1) data.logg.shift();
  if (sync.writeReplay) sync.writeReplay(kode, id, data).catch(() => {});
  return id;
}
function giPoeng(r, replayId) {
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
  // Logg over ferdige runder (de siste 10), til «Siste runder» i poengvinduet.
  const hist = Array.isArray(poeng.historikk) ? poeng.historikk.slice(-9) : [];
  const alle = Object.values(S.sete).filter(Boolean).map((x) => x.navn);
  hist.push([S.spill, String(r.tittel || '').slice(0, 40), (r.vinnere || []).filter((k) => S.sete[k]).map((k) => S.sete[k].navn).join(', ').slice(0, 30), alle.join(', ').slice(0, 30), Date.now(), replayId || '']);
  poeng.historikk = hist;
  if (sync.writePoints) sync.writePoints(kode, 'historikk', hist).catch(() => {});
}
// Poengtavlen for hele rommet. Hvert spill har sin egen oversikt, og øverst står summen.
let poeng = {}, poengStopp = null;
const SPILLNAVN = Object.assign(Object.fromEntries(GAMES.map((g) => [g.id, g.navn])), Object.fromEntries(Object.entries(SPILL).map(([id, sp]) => [id, sp.info.navn])), { rangeringshatten: 'Rangeringshatten', sponsor: 'Sponsorpoeng', mentor: 'Mentor og deltaker', overlevelsen: 'Overlevelsen', forsyning: 'Forsyningsdrop', alliansen: 'Alliansen' });
let poengApen = false;
let replayVis = null; // { id } eller et lastet replay-objekt i poengvinduet
let spillLogg = [];   // alle hendelser i spillet som pågår (hos TV-en), skrives som replay når det er slutt
function replayHtml() {
  const d = replayVis;
  const topp = (t) => `<div class="poeng-boks rep"><div class="poeng-topp"><h3 id="poengTittel">${t}</h3><button type="button" data-p="lukk" aria-label="Lukk">×</button></div>`;
  if (!d || d.laster) return `${topp('Replay')}<p class="pt-tom">Henter spillet …</p></div>`;
  if (d.feil) return `${topp('Replay')}<p class="pt-tom">Fant ikke dette spillet.</p><button type="button" class="chip" data-p="tilbake">← Tilbake</button></div>`;
  const navnPa = Object.fromEntries(GAMES.map((g) => [g.id, g.navn]));
  const rader = (d.logg || []).map((x) => `<li><b>Runde ${x.t}</b><ul>${x.l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></li>`).join('');
  return `${topp(esc(SPILLNAVN[d.spill] || navnPa[d.spill] || 'Replay'))}<p class="pt-rom">${esc(d.tittel)}. ${esc(d.tekst)}</p><ol class="rep-logg">${rader}</ol><button type="button" class="chip" data-p="tilbake">← Tilbake til poeng</button></div>`;
}
function poengHtml() {
  if (replayVis) return replayHtml();
  const stat = Array.isArray(poeng.stat) ? poeng.stat : [];
  const spill = Object.entries(poeng).filter(([k, tab]) => k !== 'stat' && k !== 'historikk' && tab && !Array.isArray(tab) && Object.keys(tab).length);
  const sum = {}, seiere = {};
  const vinnere = spill.map(([id, tab]) => {
    const best = Math.max(...Object.values(tab));
    const navn = Object.entries(tab).filter(([, p]) => p === best && best > 0).map(([n]) => n);
    navn.forEach((n) => { seiere[n] = (seiere[n] || 0) + 1; });
    Object.entries(tab).forEach(([n, p]) => { sum[n] = (sum[n] || 0) + p; });
    return { id, navn, poeng: best, alle: tab };
  });
  // Spillere i rommet som ikke har fått poeng ennå, står med 0.
  tatte().forEach((x) => { const n = S.sete[x].navn; if (!(n in sum)) sum[n] = 0; });
  const rader = Object.entries(sum).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'nb'));
  const topp = rader.length ? rader[0][1] : 0;
  const maks = Math.max(topp, 1);
  const medalje = ['🥇', '🥈', '🥉'];
  // Delt plassering gir samme plass: 1, 1, 3 …
  const plass = rader.map(([, p]) => (rader.findIndex(([, q]) => q === p) + 1));
  const rang = rader.map(([n, p], i) => `<li class="${topp > 0 && p === topp ? 'forst' : ''}"><span class="pl">${topp > 0 && plass[i] <= 3 ? medalje[plass[i] - 1] : plass[i]}</span><span class="nv">${esc(n)}<small>${seiere[n] ? `${seiere[n]} ${seiere[n] === 1 ? 'seier' : 'seiere'}` : 'ingen seiere ennå'}</small><i style="--w:${Math.round(100 * p / maks)}%"></i></span><span class="sm">${p}</span></li>`).join('');
  // Spillkveld-spill uten poeng (enighet, likhet) har ingen vinner, de vises med prosent.
  const navnPa = Object.fromEntries(GAMES.map((g) => [g.id, g.navn]));
  const samarbeid = stat.filter((x) => Array.isArray(x) && navnPa[x[0]] && !poeng[x[0]]).map(([id, pct, n]) => ({ id, pct, n }));
  const kort = vinnere.map((v) => {
    const rest = Object.entries(v.alle).filter(([n]) => !v.navn.includes(n)).sort((x, y) => y[1] - x[1]).map(([n, p]) => `${esc(n)} ${p}`).join(' · ');
    return `<li class="pk-v"><b>${esc(SPILLNAVN[v.id] || v.id)}</b><span class="pk-vinner">🏆 ${v.navn.length ? v.navn.map(esc).join(' og ') : 'ingen vinner'}<em>${v.poeng}</em></span>${rest ? `<small>${rest}</small>` : ''}</li>`;
  }).concat(samarbeid.map((g) => `<li class="pk-v pk-s"><b>${esc(navnPa[g.id])}</b><span class="pk-vinner">🤝 ${g.pct} % enige<em>${g.n} ${g.n === 1 ? 'runde' : 'runder'}</em></span><small>Spilles sammen, ingen vinner</small></li>`));
  const tett = kort.length > 12 ? 'tett' : kort.length > 6 ? 'middels' : 'rom';
  const hist = (Array.isArray(poeng.historikk) ? poeng.historikk : []).slice(-6).reverse().map((h) => {
    const d = new Date(h[4]); const nar = `${d.getDate()}.${d.getMonth() + 1}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const tekst = `<span>${esc(nar)}</span><b>${esc(SPILLNAVN[h[0]] || navnPa[h[0]] || h[0])}</b><span>${esc(h[1])}${h[2] ? ` · 🏆 ${esc(h[2])}` : ' · ingen vinner'}</span>`;
    return h[5] ? `<li><button type="button" class="pk-rep" data-p="replay" data-id="${esc(h[5])}">${tekst}<em>▶ Se</em></button></li>` : `<li>${tekst}</li>`;
  }).join('');
  const hoyre = kort.length ? `<ul class="pk-kort ${tett}">${kort.join('')}</ul>` : '<p class="pt-tom">Ingen spill er ferdige ennå. Vinnerne dukker opp her etter hvert spill.</p>';
  return `<div class="poeng-boks"><div class="poeng-topp"><h3 id="poengTittel">Poeng i rom ${esc(kode)}</h3><button type="button" data-p="lukk" aria-label="Lukk">×</button></div>
    <div class="pt-rutenett"><section><h4>Stilling</h4><ol class="pt-rang">${rang}</ol></section><section><h4>Vinner per spill</h4>${hoyre}</section></div>${hist ? `<div class="pk-hist"><h4>Siste runder</h4><ul>${hist}</ul></div>` : ''}</div>`;
}
function fulgPoeng() {
  if (poengStopp) { poengStopp(); poengStopp = null; }
  poeng = {};
  if (kode && sync && sync.watchPoints) poengStopp = sync.watchPoints(kode, (p) => { poeng = p; tegn(); });
}
function startSpill(id) {
  if (!kanStarte()) return;
  const sp = SPILL[id];
  S.fase = 'spill'; S.spill = id; S.slutt = null; S.logg = []; S.klar = []; spillLogg = [];
  S.g = sp.ny(1 + Math.floor(Math.random() * 1e9), Object.fromEntries(tatte().map((s) => [s, S.sete[s].navn])), { par: !!S.par });
  S.tick++;
  publiser();
  sync.clearMoves(kode).catch(() => {});
}
// Valget ligger i rommet, så det gjelder samme hvor spillet startes fra. Ny tick, så et gammelt valg ikke gjentas.
function velgPar(v) {
  if (!!S.par === v) return;
  S.par = v; S.tick++;
  publiser();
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
// ---------- TV / PC ----------
function tvVisning() {
  const sp = SPILL[S.spill];
  if (S.fase === 'slutt') {
    const r = S.slutt;
    const tittel = r.vinner === 'uavgjort' ? 'Uavgjort' : r.vinner === 'begge' ? 'Dere overlevde sammen' : r.vinner === 'ingen' ? 'Dere tapte' : `${navnPå(r.vinner)} vant`;
    return `<div class="inn tv">${topp(sp.info.navn)}<main class="spillside"><section class="panel midt resultat"><h2>${esc(r.tittel || tittel)}</h2>${r.tittel ? `<p class="liten">${esc(tittel)}</p>` : ''}<p>${esc(r.tekst)}</p>${r.poeng ? `<p class="liten">Poeng: ${esc(r.poeng)}</p>` : ''}</section>
      <div class="tvspill"><section class="brettboks">${sp.brett(S.g, 'tv')}</section><aside class="tvside">${loggHtml()}</aside></div>
      <footer class="bunn"><button class="knapp stor" data-h="igjen">Spill igjen</button><button class="knapp lys" data-h="meny">Til forsiden</button><p class="tvbunn">Det går også an å velge på mobilen.</p></footer></main></div>`;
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
  const sp = SPILL[S.spill];
  if (S.fase === 'slutt') {
    const r = S.slutt;
    const tittel = r.vinner === 'uavgjort' ? 'Uavgjort' : r.vinner === 'begge' ? 'Dere overlevde sammen' : r.vinner === 'ingen' ? 'Dere tapte' : (r.vinnere || []).includes(me) ? 'Du vant' : 'Du tapte';
    return `<div class="inn">${topp(sp.info.navn, rom)}<main class="spillside"><section class="panel midt resultat"><h2>${esc(r.tittel || tittel)}</h2>${r.tittel ? `<p class="liten">${esc(tittel)}</p>` : ''}<p>${esc(r.tekst)}</p>${r.poeng ? `<p class="liten">Poeng: ${esc(r.poeng)}</p>` : ''}</section>${loggHtml()}
      <footer class="bunn"><button class="knapp stor" data-h="igjen">Spill igjen</button><button class="knapp lys" data-h="meny">Til forsiden</button></footer></main></div>`;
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
  const me = minSete();
  const folk = tatte().length ? tatte().map((x) => `<span class="rs-p inne">${esc(S.sete[x].navn)}${rolle === 'tv' ? `<button type="button" class="rs-fjern" data-a="fjern" data-s="${x}" aria-label="Fjern ${esc(S.sete[x].navn)}">×</button>` : ''}</span>`).join('') : '<span class="rs-p">venter …</span>';
  const ekstra = (S.folk || []).length > tatte().length ? `<span class="rs-p">+ ${S.folk.length - tatte().length} til</span>` : '';
  const igang = S.fase !== 'hub' && !!me;
  const oppsett = S.fase === 'hub'
    ? `<p class="rs-info">${kanStarte() ? 'Trykk på Hunger Games-kortet for å sette opp og starte.' : 'Hunger Games trenger minst to mobiler (plass til åtte).'}</p>`
    : !me ? '<p class="rs-info">Hunger Games er i gang, og plassene er tatt.</p>' : '';
  if (rolle === 'tv') lagQr();
  const qr = rolle === 'tv' && qrSvg ? `<div class="rs-qr" title="Skann med mobilen for å bli med">${qrSvg}</div>` : '';
  const brudd = frakoblet ? `<p class="rs-feil" role="alert">Mistet kontakten med rommet. Kobler til igjen automatisk. <button type="button" class="rs-lenke" data-a="igjen">Prøv nå</button></p>` : '';
  return `${brudd}<div class="rs-tilkoblet">${qr}<span class="rs-kode">${esc(kode)}</span><span class="rs-folk">${rolle === 'tv' ? 'Brett' : 'Fjernkontroll'}: ${folk}${ekstra}</span><span class="rs-knapper">${igang ? '<button type="button" data-a="apne">Til spillet</button>' : ''}<button type="button" class="rs-lenke" data-a="koble">Koble fra</button></span></div>${oppsett}${feil ? `<p class="rs-feil" role="alert">${esc(feil)}</p>` : ''}`;
}
let intro = null; // spillet introsiden gjelder på denne enheten: en arena-id, eller en adresse (spill/ …)
const INTRO = {
  'spill/': { tema: 'spill', ikon: '🎲', undertittel: 'Svar i hemmelighet, diskuter høyt', navn: 'Spillkveld', tekst: '23 spill og egen modus. Alle svarer i hemmelighet på sin egen mobil, svarene vises på TV-en, og dere diskuterer. Poengene og enigheten dere får, samles i poengoversikten.', knapp: 'Åpne Spillkveld', min: 1 },
  'spill/jul/': { tema: 'spill', ikon: '🎄', undertittel: 'Ribbe, gaver og uenighet', navn: 'Julespillkveld', tekst: 'Alle 23 spillene med juleoppgaver. Alle svarer i hemmelighet på sin egen mobil, svarene vises på TV-en, og dere diskuterer.', knapp: 'Åpne Julespillkveld', min: 1 },
  'spill/rangeringshatten/': { tema: 'hatt', ikon: '🎩', undertittel: 'Hatten hører alles lister', navn: 'Rangeringshatten', tekst: 'Alle rangerer i hemmelighet på mobilen, og listene sammenlignes på TV-en. Poeng for å være enige.', knapp: 'Åpne Rangeringshatten', min: 1 },
  'spill/hollow-bell/': { tema: 'bjelle', ikon: '🔔', undertittel: 'An interactive tale in watercolour', navn: 'The Hollow Bell', tekst: 'Et interaktivt eventyr i akvarell, på engelsk, med valg, terninger og mange slutter. Mobilen kan være fjernkontroll. Kan bare spilles i det låste rommet 1210.', knapp: 'Åpne The Hollow Bell', min: 0 },
};
function introHtml() {
  const arena = !!SPILL[intro];
  const info = arena ? { ikon: '🔥', undertittel: 'Én står igjen',  navn: SPILL[intro].info.navn, tekst: '24 deltakere i arenaen, og bare én kan vinne. Hver runde velger alle hva de gjør, på mobilen. Du ser bare det som er nær deg, og arenaen krymper helt til én står igjen.', knapp: 'Start spillet', min: 2 } : INTRO[intro];
  const klar = tatte().length >= info.min;
  const folk = tatte().map((x) => `<li>${esc(S.sete[x].navn)}</li>`).join('');
  const valg = [[false, 'Hvert sitt distrikt', 'Alle starter alliert med en datter eller sønn fra sitt eget distrikt.'], [true, 'To og to sammen', 'Spillerne parres, og hvert par deler distrikt og allianse.']];
  const oppsett = arena ? `<section class="panel midt"><h2>Oppsett</h2><div class="introvalg" role="group" aria-label="Distrikter">${valg.map(([v, t, h]) => `<button type="button" class="introknapp${!!S.par === v ? ' på' : ''}" aria-pressed="${!!S.par === v}" data-h="par" data-v="${v ? 1 : 0}"><b>${t}</b><span>${h}</span></button>`).join('')}</div><p class="liten">Distriktene trekkes tilfeldig.</p></section>` : '';
  return `<div class="inn intro${rolle === 'tv' ? ' tv' : ''}"><header class="topp"><button class="chip" data-h="introtilbake">← Forsiden</button><h1>${esc(info.navn)}</h1><span class="runde">${esc(kode)}</span></header><main class="spillside"><div class="introhode"><span class="introikon" aria-hidden="true">${info.ikon}</span><p>${esc(info.undertittel)}</p></div>
    <section class="panel midt"><h2>Slik spilles det</h2><p>${esc(info.tekst)}</p></section>
    <section class="panel midt"><h2>Spillerne (${tatte().length})</h2><ul class="introfolk">${folk || '<li>Ingen mobiler er med ennå</li>'}</ul>${klar ? '' : `<p class="liten">Minst ${info.min} ${info.min === 1 ? 'mobil' : 'mobiler'} må være med.</p>`}</section>
    ${oppsett}
    <footer class="bunn"><button class="knapp stor" data-h="introstart"${klar ? '' : ' disabled'}>${esc(info.knapp)}</button></footer></main></div>`;
}
function kortKlikk(id) {
  if (!S) { feil = 'Koble til et rom først.'; panel = true; tegn(); const k = document.getElementById('arenaKode'); if (k) k.focus(); return; }
  feil = ''; panel = false;
  // Et spill som er i gang, åpnes. Ellers kommer introsiden med oppsettet.
  if (S.fase === 'spill') vis = true; else intro = id;
  tegn();
}

function tegn() {
  const sh = strip ? stripHtml() : '';
  if (strip && sh !== sistStrip) { sistStrip = sh; strip.innerHTML = sh; }
  if (!S) poengApen = false;
  if (pKnapp) pKnapp.hidden = !S;
  if (pVindu) {
    pVindu.hidden = !(S && poengApen);
    const ph = S && poengApen ? poengHtml() : '';
    if (!poengApen) replayVis = null;
    if (pVindu.dataset.h !== ph) { pVindu.dataset.h = ph; pVindu.innerHTML = ph; }
  }
  document.querySelectorAll('.arena .cards').forEach((c) => c.classList.toggle('arena-av', !S));
  if (strip) strip.hidden = !panel;
  if (knapp) { knapp.classList.toggle('tilkoblet', !!S); knapp.setAttribute('aria-expanded', String(panel)); document.getElementById('romTekst').textContent = S ? (frakoblet ? `Rom ${kode} · frakoblet` : `Rom ${kode}`) : 'Koble til'; knapp.classList.toggle('frakoblet', !!S && frakoblet); }
  if (!S || (S.fase !== 'hub' && SPILL[intro])) intro = null;
  const aktiv = !!S && ((vis && S.fase !== 'hub' && !!minSete()) || (!!intro && (!!minSete() || rolle === 'tv')));
  rot.hidden = !aktiv;
  rot.dataset.tema = intro && aktiv ? (INTRO[intro] ? INTRO[intro].tema : 'arena') : '';
  document.documentElement.style.overflow = aktiv ? 'hidden' : '';
  if (!aktiv) { sistOverlay = ''; return; }
  const html = intro ? introHtml() : (rolle === 'tv' ? tvVisning() : mobilVisning());
  const sig = html + '|' + S.tick + sendt + (intro || '');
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
  else if (h === 'hopp') hoppOver();
  else if (h === 'introtilbake') { intro = null; panel = true; tegn(); }
  else if (h === 'par') { const v = k.dataset.v === '1'; if (rolle === 'tv') velgPar(v); else sendKmd({ kmd: 'par', v }); }
  else if (h === 'introstart') {
    const id = intro; intro = null;
    if (!SPILL[id]) { tegn(); apneAlle(id); return; }
    vis = true; if (rolle === 'tv') startSpill(id); else sendKmd({ kmd: 'start', id }); tegn();
  }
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
if (pKnapp) pKnapp.addEventListener('click', () => { poengApen = true; tegn(); const x = pVindu && pVindu.querySelector('[data-p=lukk]'); if (x) x.focus(); });
if (pVindu) pVindu.addEventListener('click', async (e) => {
  const rep = e.target.closest('[data-p=replay]');
  if (rep) { const id = rep.dataset.id; replayVis = { laster: true }; tegn(); try { replayVis = (await sync.readReplay(kode, id)) || { feil: true }; } catch (er) { replayVis = { feil: true }; } tegn(); return; }
  if (e.target.closest('[data-p=tilbake]')) { replayVis = null; tegn(); return; }
  if (e.target === pVindu || e.target.closest('[data-p=lukk]')) { poengApen = false; tegn(); if (pKnapp) pKnapp.focus(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && poengApen) { poengApen = false; tegn(); if (pKnapp) pKnapp.focus(); } });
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
    else if (k.dataset.a === 'fjern' && rolle === 'tv') { const x = S.sete[k.dataset.s]; if (x) { S.ute = S.ute || {}; S.ute[x.uid] = Date.now(); delete S.sete[k.dataset.s]; publiser(); } }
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
  feil = ''; panel = false; intro = h; tegn();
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
      kode = lagret.kode; rolle = h === uid ? 'tv' : 'spiller'; vis = false; sisteFase = null; omlast = true;
      if (rolle === 'spiller') await sync.writePlayer(kode, { navn: navn || 'Spiller', at: Date.now() });
      stopp = sync.watch(kode, påRom);
      fulgNett(); fulgPoeng();
    });
    if (!kode) feil = '';
  }
  tegn();
})();
