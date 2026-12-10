// Forsyningsdrop: to rivaler og tre andre deltakere. Ingen terninger: alt avgjøres av hva dere to velger samtidig.
// Overfall slår drop og handel, vakt slår overfall, drop slår vakt (som bare hviler). Allierte hjelper, men må mates, og stormen tar de svakeste.
import { velg, tall, klem, esc, hjerter, annen } from '../kjerne.js';
import { lag, stat, nivaa } from '../dagmotor.js';

const HP = 8;
const DAGER = 10;
const NPCNAVN = ['Mira', 'Jens', 'Sol', 'Brage', 'Ilse', 'Tore'];
const VARER = { mat: 'mat', vann: 'vann', vaapen: 'våpen', medisin: 'medisin' };
const FALL = [4, 7, 9];

const lev = (g) => g.npc.filter((x) => x.lever);
const alliert = (g, s) => g.npc.filter((x) => x.lever && x.alliert === s);
const makt = (g, s) => g.p[s].vaapen * 2 + alliert(g, s).reduce((t, x) => t + x.styrke, 0) + Math.max(0, g.p[s].rykte);
const total = (p, k) => (k === 'mat' ? p.mat : p.vann);

function valg(g, s) {
  const v = [];
  const p = g.p[s], o = annen(s), d = Math.min(g.dag, DAGER) - 1;
  const gi = g.pris[d];
  v.push({ id: 'drop', tekst: `Gå etter dagens drop (${VARER[g.dropp[d]]})`, hint: 'Kommer begge dit, vinner den med mest makt (våpen ×2, allierte, rykte). Taperen mister 2 liv.' });
  v.push({ id: 'vakt', tekst: 'Holde vakt og hvile', hint: '+1 liv. Stopper et overfall.' });
  v.push({ id: 'kjopv', tekst: `Kjøpe våpen (${gi.vaapen} forsyninger)`, hint: 'Betales med mat eller vann, det du har mest av.', av: p.mat + p.vann < gi.vaapen + 2 });
  v.push({ id: 'kjopm', tekst: `Kjøpe medisin (${gi.medisin} forsyninger)`, hint: 'Gir +3 liv med en gang.', av: p.mat + p.vann < gi.medisin + 2 });
  v.push({ id: 'bytte', tekst: `Foreslå bytte med ${g.navn[o]}`, hint: 'Skjer bare hvis begge foreslår det: 1 mat mot 1 vann, +1 rykte til begge.', av: p.mat < 1 && p.vann < 1 });
  lev(g).filter((x) => !x.alliert).forEach((x) => v.push({ id: 'gave:' + x.id, tekst: `Gi ${x.navn} en gave (styrke ${x.styrke})`, hint: `Koster 1 mat. Din tillit: ${x.tillit[s]}/4.`, av: p.mat < 1 || x.tillit[s] >= 4 }));
  lev(g).filter((x) => !x.alliert && x.tillit[s] >= 3).forEach((x) => v.push({ id: 'verv:' + x.id, tekst: `Be ${x.navn} bli med deg`, hint: 'Hvis motstanderen spør den samme i dag, sier den nei til begge.' }));
  lev(g).filter((x) => x.alliert === o && x.tillit[s] >= 2).forEach((x) => v.push({ id: 'lokk:' + x.id, tekst: `Lokke ${x.navn} bort fra ${g.navn[o]}`, hint: 'Virker bare hvis din tillit er høyere enn motstanderens.' }));
  if (alliert(g, s).length) v.push({ id: 'spion', tekst: 'Sende allierte for å speide', hint: 'Du ser motstanderens nøyaktige forråd i dag.' });
  if (p.vaapen > 0) v.push({ id: 'angrip', tekst: `Overfalle ${g.navn[o]}`, hint: 'Bruker 1 våpen. Slår alt unntatt vakt. Du mister rykte, og alle misliker det.' });
  return v;
}
const poeng = (g, s) => { const p = g.p[s]; return p.hp * 2 + p.mat + p.vann + p.vaapen * 2 + p.medisin * 2 + p.rykte + alliert(g, s).length * 3; };

export default lag({
  info: { id: 'forsyning', navn: 'Forsyningsdrop', hjelp: 'To rivaler og tre andre deltakere. Les motstanderen: overfall, vakt, drop eller handel. Allianser må mates.', lengde: '10 dager · ca. 12 min' },
  dager: DAGER,
  start(r) {
    const ids = [];
    while (ids.length < 3) { const n = velg(r, NPCNAVN); if (!ids.includes(n)) ids.push(n); }
    const stat0 = () => ({ hp: HP, mat: 4, vann: 4, vaapen: 1, medisin: 1, rykte: 0 });
    const n = { p: { a: stat0(), b: stat0() }, npc: ids.map((navn, i) => ({ id: 'n' + i, navn, lever: true, styrke: 2 + i + (r() < 0.5 ? 1 : 0), tillit: { a: 0, b: 0 }, alliert: null })), flagg: {}, sist: '', spion: { a: false, b: false } };
    n.npc.sort(() => r() - 0.5);
    n.dropp = Array.from({ length: DAGER }, (_, i) => velg(r, i % 3 === 0 ? ['mat', 'vann'] : ['mat', 'vann', 'vaapen', 'medisin']));
    n.pris = Array.from({ length: DAGER }, () => ({ vaapen: tall(r, 2, 4), medisin: tall(r, 2, 4) }));
    return n;
  },
  sporsmal: () => 'Hva gjør du i dag?',
  valg,
  los(n, T, r, ev, g) {
    const S = ['a', 'b'], d = g.dag - 1;
    S.forEach((s) => { n.spion[s] = false; });
    const betal = (p, sum) => { while (sum > 0) { if (p.mat >= p.vann && p.mat > 0) p.mat--; else if (p.vann > 0) p.vann--; else break; sum--; } };
    // handel, gaver, vervinger
    S.forEach((s) => {
      const [k, id] = T[s].split(':');
      const p = n.p[s];
      const x = id && n.npc.find((q) => q.id === id);
      if (T[s] === 'kjopv') { betal(p, g.pris[d].vaapen); p.vaapen += 1; ev.push(`${g.navn[s]} kjøpte et våpen.`); }
      else if (T[s] === 'kjopm') { betal(p, g.pris[d].medisin); p.hp = Math.min(HP, p.hp + 3); ev.push(`${g.navn[s]} kjøpte medisin og brukte den (+3).`); }
      else if (k === 'gave' && x && x.lever) { p.mat -= 1; x.tillit[s] = Math.min(4, x.tillit[s] + 1); ev.push(`${g.navn[s]} ga ${x.navn} en gave. Tilliten vokser.`); }
      else if (k === 'verv' && x && x.lever && !x.alliert) {
        if (S.some((q) => q !== s && T[q] === T[s])) ev.push(`Både ${g.navn.a} og ${g.navn.b} spurte ${x.navn}, som ikke ville velge.`);
        else { x.alliert = s; p.rykte += 1; ev.push(`${x.navn} sluttet seg til ${g.navn[s]}.`); }
      } else if (k === 'lokk' && x && x.lever && x.alliert === annen(s)) {
        if (x.tillit[s] > x.tillit[annen(s)]) { x.alliert = s; ev.push(`${x.navn} forlot ${g.navn[annen(s)]} og gikk til ${g.navn[s]}.`); }
        else { p.rykte -= 1; ev.push(`${g.navn[s]} prøvde å lokke ${x.navn}, men ble avvist (−1 rykte).`); }
      }
    });
    // bytte
    if (T.a === 'bytte' && T.b === 'bytte') {
      const A = n.p.a, B = n.p.b;
      if (A.mat > 0 && B.vann > 0) { A.mat--; B.vann--; A.vann++; B.mat++; }
      else if (A.vann > 0 && B.mat > 0) { A.vann--; B.mat--; A.mat++; B.vann++; }
      A.rykte += 1; B.rykte += 1; ev.push('Rivalene byttet og skiltes uten krangel (+1 rykte hver).');
    } else S.forEach((s) => { if (T[s] === 'bytte') ev.push(`${g.navn[s]} ventet på et bytte som aldri kom.`); });
    // drop
    const dtype = g.dropp[d], mengde = dtype === 'mat' || dtype === 'vann' ? 2 : 1;
    const jager = S.filter((s) => T[s] === 'drop');
    if (jager.length === 1) { n.p[jager[0]][dtype] += mengde; ev.push(`${g.navn[jager[0]]} tok dagens drop (${VARER[dtype]}).`); }
    else if (jager.length === 2) {
      const ma = makt(g, 'a'), mb = makt(g, 'b');
      if (ma === mb) { S.forEach((s) => { n.p[s].hp -= 1; }); n.sist = 'kampen om dropet'; ev.push('Likt i kampen om dropet: begge ble skadet (−1) og droppet gikk tapt.'); }
      else { const v = ma > mb ? 'a' : 'b', t = annen(v); n.p[v][dtype] += mengde; n.p[t].hp -= 2; n.sist = 'kampen om dropet'; ev.push(`${g.navn[v]} vant kampen om dropet (${VARER[dtype]}). ${g.navn[t]} mistet 2 liv.`); }
    } else ev.push('Ingen gikk etter dagens drop. Noen andre tok det.');
    // vakt og overfall
    S.forEach((s) => { if (T[s] === 'vakt') { n.p[s].hp = Math.min(HP, n.p[s].hp + 1); } });
    const angriper = S.filter((s) => T[s] === 'angrip');
    angriper.forEach((s) => { n.p[s].vaapen = Math.max(0, n.p[s].vaapen - 1); n.p[s].rykte -= 1; n.npc.forEach((x) => { if (x.lever) x.tillit[s] = Math.max(0, x.tillit[s] - 1); }); });
    if (angriper.length === 2) { S.forEach((s) => { n.p[s].hp -= 1; }); n.sist = 'et dobbelt overfall'; ev.push('Begge overfalt hverandre og mistet 1 liv.'); }
    else if (angriper.length === 1) {
      const s = angriper[0], o = annen(s);
      if (T[o] === 'vakt') ev.push(`${g.navn[s]} overfalt ${g.navn[o]}, men vakten stoppet det.`);
      else {
        const stj = n.p[o].mat >= n.p[o].vann ? 'mat' : 'vann';
        const t = Math.min(2, n.p[o][stj]);
        n.p[o][stj] -= t; n.p[s][stj] += t; n.p[o].hp -= 1; n.sist = `overfall fra ${g.navn[s]}`;
        ev.push(`${g.navn[s]} overfalt ${g.navn[o]} og tok ${t} ${VARER[stj]} (−1 liv).`);
      }
    }
    S.forEach((s) => { if (T[s] === 'spion' && alliert(n, s).length) { n.spion[s] = true; ev.push(`${g.navn[s]}s allierte speidet og kom tilbake med nyheter.`); } });
  },
  morgen(n, r, ev, g) {
    const d = g.dag;
    ['a', 'b'].forEach((s) => {
      const p = n.p[s];
      if (d % 2 === 1) p.mat -= 1; else p.vann -= 1;
      if (p.mat < 0) { p.hp -= 1; p.mat = 0; n.sist = 'sult'; ev.push(`${g.navn[s]} sultet (−1).`); }
      if (p.vann < 0) { p.hp -= 1; p.vann = 0; n.sist = 'tørst'; ev.push(`${g.navn[s]} tørstet (−1).`); }
      alliert(n, s).forEach((x) => {
        if (p.mat >= 1) { p.mat -= 1; if (d % 2 === 0) { p.vann += 1; ev.push(`${x.navn} fikk mat av ${g.navn[s]} og kom med vann.`); } else ev.push(`${x.navn} fikk mat av ${g.navn[s]}.`); }
        else { x.alliert = null; x.tillit[s] = 0; p.rykte -= 1; p.vann = Math.max(0, p.vann - 1); ev.push(`${x.navn} gikk sin vei: ${g.navn[s]} hadde ikke mat å gi. Den tok med seg 1 vann.`); }
      });
    });
    if (FALL.includes(d)) {
      const sv = lev(n).sort((p, q) => p.styrke - q.styrke || (p.id < q.id ? -1 : 1))[0];
      if (sv) { sv.lever = false; if (sv.alliert) { n.p[sv.alliert].rykte -= 1; ev.push(`Stormen tok ${sv.navn}, alliert med ${g.navn[sv.alliert]}.`); } else ev.push(`Stormen tok ${sv.navn}, den svakeste.`); sv.alliert = null; }
    }
    ['a', 'b'].forEach((s) => { n.p[s].rykte = klem(n.p[s].rykte, -3, 6); });
  },
  slutt(g, ute) {
    const a = g.p.a, b = g.p.b, d = Math.min(g.dag - 1, DAGER);
    if (a.hp <= 0 && b.hp <= 0) return { vinner: 'uavgjort', tittel: 'Ingen igjen', tekst: `Begge falt på dag ${d}.` };
    if (a.hp <= 0) return { vinner: 'b', tittel: 'Rivalen falt', tekst: `${g.navn.a} falt på dag ${d} (${g.sist || 'arenaen'}). ${g.navn.b} står igjen.` };
    if (b.hp <= 0) return { vinner: 'a', tittel: 'Rivalen falt', tekst: `${g.navn.b} falt på dag ${d} (${g.sist || 'arenaen'}). ${g.navn.a} står igjen.` };
    if (!ute) return null;
    const pa = poeng(g, 'a'), pb = poeng(g, 'b');
    if (pa === pb) return { vinner: 'uavgjort', tittel: 'Like sterke', tekst: `Begge endte på ${pa} poeng.` };
    const v = pa > pb ? 'a' : 'b', t = annen(v), p = g.p[v];
    const al = alliert(g, v).length;
    const tittel = al >= 2 ? 'Alliansebygger' : p.rykte >= 3 ? 'Folkets favoritt' : p.vaapen >= 3 ? 'Våpenmester' : p.mat + p.vann >= 10 ? 'Forrådsherre' : 'Siste mann står';
    return { vinner: v, tittel, tekst: `${g.navn[v]} vant med ${pa > pb ? pa : pb} poeng mot ${pa > pb ? pb : pa}. Liv, forsyninger, rykte og allierte teller.` };
  },
  visning(g, s) {
    const tv = s === 'tv', a = tv ? 'a' : s, o = annen(a);
    const d = Math.min(g.dag, DAGER) - 1;
    const p = g.p[a], q = g.p[o];
    const eier = (s2) => { const l = alliert(g, s2); return l.length ? l.map((x) => x.navn).join(', ') : 'ingen'; };
    const egen = (pp, nm, s2) => stat(nm, `<span class="liv">${hjerter(pp.hp, HP)}</span>`, `Mat ${pp.mat} · Vann ${pp.vann} · Våpen ${pp.vaapen} · Medisin ${pp.medisin}`, `Rykte ${pp.rykte} · Makt ${makt(g, s2)} · Allierte: ${esc(eier(s2))}`);
    const offentlig = (s2) => { const pp = g.p[s2]; return stat(g.navn[s2], `<span class="liv">${hjerter(pp.hp, HP)}</span>`, `Forsyninger: ${nivaa(pp.mat + pp.vann + pp.vaapen + pp.medisin)}`, `Rykte ${pp.rykte} · Allierte: ${esc(eier(s2))}`); };
    const andre = g.spion[a] && !tv ? egen(q, g.navn[o] + ' (speidet)', o) : stat(g.navn[o], `<span class="liv">${hjerter(q.hp, HP)}</span>`, `Forsyninger: ${nivaa(q.mat + q.vann + q.vaapen + q.medisin)}`, `Allierte: ${esc(eier(o))}`);
    const i2 = d + 1 < DAGER ? ` · i morgen: ${VARER[g.dropp[d + 1]]}` : '';
    const drop = `<div class="gave"><span class="liten">Dag ${Math.min(g.dag, DAGER)} av ${DAGER}</span><strong>Dagens drop: ${VARER[g.dropp[d]]}</strong><span>Våpen koster ${g.pris[d].vaapen}, medisin ${g.pris[d].medisin}${i2}. Stormen tar den svakeste deltakeren dag ${FALL.join(', ')}.</span></div>`;
    const npcs = g.npc.map((x) => `<li class="${x.lever ? '' : 'ledig'}">${esc(x.navn)} (styrke ${x.styrke}): ${!x.lever ? 'falt' : x.alliert ? 'alliert med ' + esc(g.navn[x.alliert]) : 'fri'}${!tv && x.lever && !x.alliert ? ` · din tillit ${x.tillit[a]}/4` : ''}</li>`).join('');
    return `${drop}<div class="stater">${tv ? offentlig('a') + offentlig('b') : egen(p, 'Deg', a) + andre}</div><ul class="seter">${npcs}</ul>`;
  },
});
