// Forsyningsdrop: to rivaler, tre uavhengige deltakere i arenaen, ti dager. Ressurser, allianser og svik avgjør hvem som står sterkest.
import { velg, vekta, sjanse, tall, klem, esc, hjerter, annen } from '../kjerne.js';
import { lag, stat, nivaa } from '../dagmotor.js';

const HP = 8;
const NPCNAVN = ['Mira', 'Jens', 'Sol', 'Brage', 'Ilse', 'Tore'];
const VARER = { mat: 'mat', vann: 'vann', vaapen: 'våpen', medisin: 'medisin' };
const DROPP = ['mat', 'vann', 'vaapen', 'medisin'];

const lev = (g) => g.npc.filter((x) => x.lever);
const alliert = (g, s) => g.npc.filter((x) => x.lever && x.alliert === s);

function valg(g, s) {
  const v = [];
  const p = g.p[s], o = annen(s);
  v.push({ id: 'drop', tekst: 'Gå etter dagens forsyningsdrop', hint: 'Kommer begge dit, blir det kamp.' });
  v.push({ id: 'marked', tekst: 'Handle med de andre deltakerne', hint: 'Prisene svinger fra dag til dag.' });
  v.push({ id: 'bytte', tekst: `Foreslå bytte med ${g.navn[o]}`, hint: 'Skjer bare hvis begge foreslår det samme.' });
  lev(g).filter((x) => !x.alliert).forEach((x) => v.push({ id: 'gave:' + x.id, tekst: `Gi ${x.navn} en gave`, hint: 'Koster 1 mat. Tillit tar tid.' }));
  lev(g).filter((x) => !x.alliert && x.tillit[s] >= 3).forEach((x) => v.push({ id: 'verv:' + x.id, tekst: `Be ${x.navn} bli med deg`, hint: 'Du har bygget nok tillit til å spørre.' }));
  lev(g).filter((x) => x.alliert === o && x.tillit[s] >= 2).forEach((x) => v.push({ id: 'lokk:' + x.id, tekst: `Lokke ${x.navn} bort fra ${g.navn[o]}`, hint: 'Risikabelt. Kan svi tilbake.' }));
  if (alliert(g, s).length) v.push({ id: 'spion', tekst: 'Sende allierte for å speide', hint: 'Du får se hva motstanderen har.' });
  if (p.vaapen > 0) v.push({ id: 'angrip', tekst: `Overfalle ${g.navn[o]}`, hint: 'Bruker våpen. Rykte og tillit lider.' });
  v.push({ id: 'vakt', tekst: 'Holde vakt over forrådet', hint: 'Beskytter mot overfall. Du får hvilt litt.' });
  return v;
}
const poeng = (g, s) => { const p = g.p[s]; return p.hp * 2 + p.mat + p.vann + p.vaapen * 2 + p.medisin * 2 + p.rykte + alliert(g, s).length * 3; };

export default lag({
  info: { id: 'forsyning', navn: 'Forsyningsdrop', hjelp: 'To rivaler og tre andre deltakere. Handle, bygg allianser, svik. Mest sterk etter ti dager vinner.', lengde: '10 dager · ca. 10 min' },
  dager: 10,
  start(r) {
    const ids = [];
    while (ids.length < 3) { const n = velg(r, NPCNAVN); if (!ids.includes(n)) ids.push(n); }
    const stat0 = () => ({ hp: HP, mat: 4, vann: 4, vaapen: 1, medisin: 1, rykte: 0 });
    const n = { p: { a: stat0(), b: stat0() }, npc: ids.map((navn, i) => ({ id: 'n' + i, navn, lever: true, styrke: tall(r, 2, 5), tillit: { a: 0, b: 0 }, alliert: null, sulten: 0 })), flagg: {}, sist: '', spion: { a: false, b: false } };
    n.dropp = velg(r, DROPP);
    n.pris = { mat: 1, vann: 1, vaapen: 3, medisin: 3 };
    return n;
  },
  sporsmal: () => 'Hva gjør du i dag?',
  valg,
  los(n, T, r, ev, g) {
    ['a', 'b'].forEach((s) => { n.spion[s] = false; });
    const S = ['a', 'b'];
    const vakt = {}, utenDrop = {};
    S.forEach((s) => { vakt[s] = T[s] === 'vakt'; });
    // gaver, vervinger, lokking
    S.forEach((s) => {
      const [k, id] = T[s].split(':');
      const x = id && n.npc.find((q) => q.id === id);
      if (k === 'gave' && x && x.lever) {
        if (n.p[s].mat > 0) {
          n.p[s].mat -= 1;
          const d = sjanse(r, 0.2) ? 0 : tall(r, 1, 2);
          x.tillit[s] = klem(x.tillit[s] + d, 0, 6);
          x.sulten = 0;
          ev.push(d ? `${g.navn[s]} ga ${x.navn} en gave. Tilliten vokser.` : `${x.navn} tok imot gaven uten et ord.`);
        } else ev.push(`${g.navn[s]} hadde ingen mat å gi.`);
      } else if (k === 'verv' && x && x.lever && !x.alliert) {
        const og = S.some((q) => q !== s && T[q] === 'verv:' + id);
        if (og) ev.push(`Både ${g.navn.a} og ${g.navn.b} spurte ${x.navn}, som ikke ville velge.`);
        else if (sjanse(r, 0.45 + x.tillit[s] * 0.08)) { x.alliert = s; n.p[s].rykte += 1; ev.push(`${x.navn} sluttet seg til ${g.navn[s]}.`); }
        else { x.tillit[s] = Math.max(0, x.tillit[s] - 1); ev.push(`${x.navn} takket nei til ${g.navn[s]}.`); }
      } else if (k === 'lokk' && x && x.lever && x.alliert === annen(s)) {
        if (sjanse(r, 0.35 + (x.tillit[s] - x.tillit[annen(s)]) * 0.1)) { x.alliert = s; ev.push(`${x.navn} forlot ${g.navn[annen(s)]} og gikk til ${g.navn[s]}.`); }
        else { n.p[s].rykte -= 1; x.tillit[s] = Math.max(0, x.tillit[s] - 2); ev.push(`${g.navn[s]} prøvde å lokke ${x.navn}, men ble avvist (−1 rykte).`); }
      }
    });
    // marked
    S.forEach((s) => {
      if (T[s] !== 'marked') return;
      const p = n.p[s];
      const gi = ['mat', 'vann'].filter((k) => p[k] >= 2);
      const ut = vekta(r, [['vaapen', 2], ['medisin', 2], ['mat', 1], ['vann', 1]]);
      if (!gi.length) { ev.push(`${g.navn[s]} hadde ingenting å handle med.`); return; }
      const hva = gi.includes('mat') && (p.mat >= p.vann || !gi.includes('vann')) ? 'mat' : 'vann';
      const pris = n.pris[ut] <= 1 ? 1 : 2;
      if (ut === hva) { ev.push(`${g.navn[s]} fant ingen å handle med i dag.`); return; }
      if (p[hva] >= pris + 0) {
        const verd = sjanse(r, 0.2) ? 0 : 1;
        p[hva] -= pris; p[ut] += verd;
        ev.push(verd ? `${g.navn[s]} byttet ${pris} ${VARER[hva]} mot 1 ${VARER[ut]}.` : `${g.navn[s]} ble lurt og kom hjem uten noe.`);
      }
    });
    // bytte mellom rivalene
    if (T.a === 'bytte' && T.b === 'bytte') {
      const A = n.p.a, B = n.p.b;
      if (A.mat > 0 && B.vann > 0) { A.mat--; B.vann--; A.vann++; B.mat++; ev.push('Rivalene byttet mat mot vann og skiltes uten krangel.'); n.p.a.rykte += 1; n.p.b.rykte += 1; }
      else ev.push('De møttes for å bytte, men en av dem hadde ikke noe å gi.');
    } else {
      S.forEach((s) => { if (T[s] === 'bytte') ev.push(`${g.navn[s]} ventet på et bytte som aldri kom.`); });
    }
    // forsyningsdrop
    const dropp = n.dropp;
    const jager = S.filter((s) => T[s] === 'drop');
    const ekstra = (s) => alliert(n, s).reduce((t, x) => t + (x.styrke >= 3 ? 1 : 0), 0);
    if (jager.length === 1) {
      const v = jager[0];
      n.p[v][dropp] += dropp === 'mat' || dropp === 'vann' ? 2 : 1;
      ev.push(`${g.navn[v]} nådde dagens drop alene og tok ${VARER[dropp]}.`);
      if (sjanse(r, 0.2)) { n.p[v].hp -= 1; n.sist = 'et bakholdsangrep'; ev.push('Et bakholdsangrep fra en annen deltaker kostet 1 liv.'); }
    } else if (jager.length === 2) {
      const sa = n.p.a.vaapen + ekstra('a') + n.p.a.rykte * 0.1 + r() * 3;
      const sb = n.p.b.vaapen + ekstra('b') + n.p.b.rykte * 0.1 + r() * 3;
      const v = sa >= sb ? 'a' : 'b', t = annen(v);
      n.p[v][dropp] += dropp === 'mat' || dropp === 'vann' ? 2 : 1;
      const sk = sjanse(r, 0.5) ? 2 : 1;
      n.p[t].hp -= sk; n.p[v].hp -= sjanse(r, 0.4) ? 1 : 0;
      n.sist = `kampen om dagens drop`;
      ev.push(`Begge gikk etter droppet. ${g.navn[v]} vant kampen og tok ${VARER[dropp]}. ${g.navn[t]} tapte ${sk} liv.`);
    } else ev.push('Ingen gikk etter dagens drop. Noen andre tok det.');
    // overfall og vakt
    S.forEach((s) => {
      if (T[s] !== 'angrip') return;
      const o = annen(s), p = n.p[s];
      if (p.vaapen <= 0) return;
      const sti = 0.55 - (vakt[o] ? 0.35 : 0) + (alliert(n, s).length - alliert(n, o).length) * 0.08;
      p.rykte -= 1;
      n.npc.forEach((x) => { if (x.lever) x.tillit[s] = Math.max(0, x.tillit[s] - 1); });
      if (sjanse(r, sti)) {
        const hva = ['mat', 'vann', 'vaapen', 'medisin'].filter((k) => n.p[o][k] > 0);
        const tatt = hva.length ? velg(r, hva) : null;
        if (tatt) { n.p[o][tatt]--; p[tatt]++; }
        n.p[o].hp -= 1;
        n.sist = `overfall fra ${g.navn[s]}`;
        ev.push(`${g.navn[s]} overfalt ${g.navn[o]} og tok ${tatt ? VARER[tatt] : 'ingenting'}. (−1 liv, −1 rykte for angriperen)`);
      } else ev.push(`${g.navn[s]} forsøkte å overfalle ${g.navn[o]}, men ble slått tilbake${vakt[o] ? ' av en våken vakt' : ''}.`);
    });
    S.forEach((s) => { if (vakt[s]) { n.p[s].hp = Math.min(HP, n.p[s].hp + 1); ev.push(`${g.navn[s]} holdt vakt og fikk hvilt (+1).`); } });
    // spion
    S.forEach((s) => { if (T[s] === 'spion' && alliert(n, s).length) { n.spion[s] = true; ev.push(`${g.navn[s]}s allierte speidet og kom tilbake med nyheter.`); } });
  },
  morgen(n, r, ev, g) {
    ['a', 'b'].forEach((s) => {
      const p = n.p[s];
      // daglig forbruk
      if (n.dag % 2 === 1) p.mat -= 1; else p.vann -= 1;
      if (p.mat < 0) { p.hp -= 1; p.mat = 0; n.sist = 'sult'; ev.push(`${g.navn[s]} sultet (−1).`); }
      if (p.vann < 0) { p.hp -= 1; p.vann = 0; n.sist = 'tørst'; ev.push(`${g.navn[s]} tørstet (−1).`); }
      if (p.hp <= 3 && p.medisin > 0) { p.medisin--; p.hp = Math.min(HP, p.hp + 3); ev.push(`${g.navn[s]} brukte medisin (+3).`); }
      alliert(n, s).forEach((x) => {
        if (sjanse(r, 0.5)) { const k = velg(r, ['mat', 'vann']); p[k] += 1; ev.push(`${x.navn} kom med ${VARER[k]} til ${g.navn[s]}.`); }
      });
    });
    n.npc.forEach((x) => {
      if (!x.lever) return;
      x.sulten += 1;
      if (x.alliert) {
        const s = x.alliert;
        x.tillit[s] = x.tillit[s] + (n.p[s].mat >= 2 ? 0 : -1);
        if (x.sulten >= 4 || x.tillit[s] <= 0) {
          const o = x.alliert;
          x.alliert = null; x.tillit[o] = 0; x.sulten = 0;
          const tatt = ['mat', 'vann'].filter((k) => n.p[o][k] > 0);
          if (tatt.length) { const k = velg(r, tatt); n.p[o][k] = Math.max(0, n.p[o][k] - 2); }
          n.p[o].rykte -= 1;
          ev.push(`${x.navn} sviktet ${g.navn[o]} og forsvant med forsyninger.`);
        } else x.sulten = Math.max(0, x.sulten - 1);
      }
      if (sjanse(r, 0.07 + (x.styrke <= 2 ? 0.08 : 0))) {
        x.lever = false;
        if (x.alliert) { n.p[x.alliert].rykte -= 1; ev.push(`${x.navn}, alliert med ${g.navn[x.alliert]}, ble slått ned.`); }
        else ev.push(`${x.navn} falt i en kamp i det fjerne.`);
        x.alliert = null;
      }
    });
    // nytt drop og nye priser
    n.dropp = velg(r, DROPP);
    n.pris = { mat: 1, vann: 1, vaapen: tall(r, 2, 3), medisin: tall(r, 2, 3) };
    ['a', 'b'].forEach((s) => { n.p[s].rykte = klem(n.p[s].rykte, -3, 6); });
  },
  slutt(g, ute) {
    const a = g.p.a, b = g.p.b, d = Math.min(g.dag - 1, 10);
    if (a.hp <= 0 && b.hp <= 0) return { vinner: 'uavgjort', tittel: 'Ingen igjen', tekst: `Begge falt på dag ${d}.` };
    if (a.hp <= 0) return { vinner: 'b', tittel: 'Rivalen falt', tekst: `${g.navn.a} falt på dag ${d} (${g.sist || 'arenaen'}). ${g.navn.b} står igjen.` };
    if (b.hp <= 0) return { vinner: 'a', tittel: 'Rivalen falt', tekst: `${g.navn.b} falt på dag ${d} (${g.sist || 'arenaen'}). ${g.navn.a} står igjen.` };
    if (!ute) return null;
    const pa = poeng(g, 'a'), pb = poeng(g, 'b');
    if (pa === pb) return { vinner: 'uavgjort', tittel: 'Like sterke', tekst: `Begge endte på ${pa} poeng.` };
    const v = pa > pb ? 'a' : 'b', t = annen(v), p = g.p[v];
    const al = alliert(g, v).length;
    const tittel = al >= 2 ? 'Alliansebygger' : p.rykte >= 3 ? 'Folkets favoritt' : p.vaapen >= 3 ? 'Våpenmester' : p.mat + p.vann >= 10 ? 'Forrådsherre' : 'Siste mann står';
    return { vinner: v, tittel, tekst: `${g.navn[v]} vant med ${poeng(g, v)} poeng mot ${poeng(g, t)}. Liv, forsyninger, rykte og allierte teller.` };
  },
  visning(g, s) {
    const tv = s === 'tv', a = tv ? 'a' : s, o = annen(a);
    const p = g.p[a], q = g.p[o];
    const navnA = tv ? g.navn.a : 'Deg', navnO = g.navn[o];
    const eier = (s2) => { const l = alliert(g, s2); return l.length ? l.map((x) => x.navn).join(', ') : 'ingen'; };
    const egen = (pp, nm, s2) => stat(nm, `<span class="liv">${hjerter(pp.hp, HP)}</span>`, `Mat ${pp.mat} · Vann ${pp.vann} · Våpen ${pp.vaapen} · Medisin ${pp.medisin}`, `Rykte ${pp.rykte} · Allierte: ${esc(eier(s2))}`);
    const andre = g.spion[a] && !tv ? egen(q, navnO + ' (speidet)', o) : stat(navnO, `<span class="liv">${hjerter(q.hp, HP)}</span>`, `Forsyninger: ${nivaa(q.mat + q.vann + q.vaapen + q.medisin)}`, `Allierte: ${esc(eier(o))}`);
    const drop = `<div class="gave"><span class="liten">Dag ${Math.min(g.dag, 10)} av 10</span><strong>Dagens drop: ${VARER[g.dropp]}</strong><span>Priser: våpen ${g.pris.vaapen}, medisin ${g.pris.medisin}.</span></div>`;
    const npcs = g.npc.map((x) => `<li class="${x.lever ? '' : 'ledig'}">${esc(x.navn)}: ${!x.lever ? 'falt' : x.alliert ? 'alliert med ' + esc(g.navn[x.alliert]) : 'fri'}${!tv && x.lever && !x.alliert ? ` (tillit ${x.tillit[a]}/6)` : ''}</li>`).join('');
    const offentlig = (s2) => { const pp = g.p[s2]; return stat(g.navn[s2], `<span class="liv">${hjerter(pp.hp, HP)}</span>`, `Forsyninger: ${nivaa(pp.mat + pp.vann + pp.vaapen + pp.medisin)}`, `Rykte ${pp.rykte} · Allierte: ${esc(eier(s2))}`); };
    return `${drop}<div class="stater">${tv ? offentlig('a') + offentlig('b') : egen(p, navnA, a) + andre}</div><ul class="seter">${npcs}</ul>`;
  },
});
