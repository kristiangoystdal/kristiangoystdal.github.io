// Midt imellom: én spiller ser et hemmelig punkt mellom to ytterpunkter og skriver et hint. De andre gjetter punktet.
// Ren logikk, uten Vue og Firebase.
export const LENGDE = 30;
export const rens = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
/** En ny runde: giver skriver hintet. Punktet er fra 5 til 95. */
export const ny = (giver, rand = Math.random) => ({ steg: 'hint', giver, mal: { [giver]: 5 + Math.floor(rand() * 91) }, hint: {}, gjett: {} });
/** Rollen går på omgang. */
export const nesteGiver = (plasser, sist) => plasser.find((p) => p > (sist || '')) || plasser[0];
/** De som skal svare på steget vi er på. */
export const svarer = (m, plasser) => plasser.filter((p) => (m.steg === 'hint' ? p === m.giver : p !== m.giver));
/** Tall er ikke lov, ellers kunne man skrevet punktet rett ut. */
export function feil(tekst) {
  const t = rens(tekst);
  return !/\p{L}/u.test(t) ? 'tom' : t.length > LENGDE ? 'lang' : /\d/.test(t) ? 'tall' : null;
}
/** Plassene en spiller skal gjette på. */
export const andre = (m, plass) => Object.keys(m.hint).filter((p) => p !== plass);
/** Svaret fra en mobil på steget vi er på: et hint, eller { plass: 0–100 }. */
export function les(raw, m, plass) {
  try {
    const v = JSON.parse(raw);
    if (!v || v.s !== m.steg) return null;
    if (m.steg === 'hint') return plass === m.giver && typeof v.t === 'string' && !feil(v.t) ? rens(v.t) : null;
    if (plass === m.giver) return null;
    const ok = andre(m, plass).every((p) => Number.isInteger(v.v[p]) && v.v[p] >= 0 && v.v[p] <= 100);
    return ok ? Object.fromEntries(andre(m, plass).map((p) => [p, v.v[p]])) : null;
  } catch (e) { return null; }
}
export const treff = (mal, gjett) => Math.max(0, 100 - 2 * Math.abs(mal - gjett));
/** Alle har svart. svar: { plass: svar } */
export function neste(m, svar) {
  if (m.steg === 'hint') return { ...m, steg: 'gjett', hint: svar };
  return { ...m, steg: 'ferdig', gjett: svar };
}
/** Hvert hint med punktet og gjettingene, og treff i prosent. */
export function fasit(m) {
  const rader = Object.keys(m.hint).map((p) => {
    const g = Object.entries(m.gjett).filter(([s, v]) => s !== p && v[p] !== undefined).map(([s, v]) => ({ seat: s, v: v[p] })).sort((x, y) => x.v - y.v);
    // Gjetninger nær hverandre legges under hverandre på TV-en.
    g.forEach((x, i) => { const opptatt = g.slice(0, i).filter((y) => x.v - y.v < 8).map((y) => y.k); x.k = 0; while (opptatt.includes(x.k)) x.k++; });
    return { seat: p, hint: m.hint[p], mal: m.mal[p], gjett: g, pct: g.length ? Math.round(g.reduce((t, x) => t + treff(m.mal[p], x.v), 0) / g.length) : null };
  });
  const talt = rader.filter((r) => r.pct !== null);
  return { rader, pct: talt.length ? Math.round(talt.reduce((t, r) => t + r.pct, 0) / talt.length) : 0 };
}
