// Når er to ord «samme ord» i Samme hjerne?
//   1. Like når store bokstaver og tegn er fjernet.
//   2. Bøyninger av samme ord (bil, biler): de deler en artikkel i Bokmåls- eller Nynorskordboka.
//   3. Skrivefeil (sjokolde): ett av ordene finnes ikke i ordboka, og de skiller seg med få bokstaver.
//      To ekte ord (katt, matt) slås aldri sammen av den regelen.
// Ordboka: Språkrådet og Universitetet i Bergen, ordbøkene.no, CC BY 4.0.
import { norm } from './hjerne.js';

/** Damerau-Levenshtein: innsetting, sletting, bytte av bokstav og to nabobokstaver i feil rekkefølge. */
export function avstand(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** Korte ord må være helt like. Fra fem bokstaver tåles én feil, fra ni to. Første bokstav må stemme. */
export function skrivefeil(a, b) {
  const kortest = Math.min(a.length, b.length), tillatt = kortest >= 9 ? 2 : kortest >= 5 ? 1 : 0;
  return a[0] === b[0] && avstand(a, b) <= tillatt;
}
/** oppslag: artiklene ordet hører til, [] om det ikke finnes, null om ordboka ikke svarte. */
export function samme(a, b, oppslagA, oppslagB) {
  if (a === b) return true;
  if (!oppslagA || !oppslagB) return false;
  if (oppslagA.some((x) => oppslagB.includes(x))) return true;
  return (!oppslagA.length || !oppslagB.length) && skrivefeil(a, b);
}
export async function slaOpp(ord) {
  try {
    const r = await fetch(`https://ord.uib.no/api/articles?w=${encodeURIComponent(ord)}&dict=bm,nn&scope=ei`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return null;
    const { articles } = await r.json();
    return Object.entries(articles).flatMap(([bok, ids]) => ids.map((id) => bok + id));
  } catch (e) { return null; }
}
/** Gir en funksjon fra ord til nøkkel, der ord som regnes som like, får samme nøkkel. svar: listen med ord. */
export async function nokler(svar, oppslag = slaOpp) {
  const ord = [...new Set(svar.map(norm))];
  const funnet = ord.length > 1 ? await Promise.all(ord.map((o) => oppslag(o))) : [];
  const gruppe = ord.map((_, i) => i);
  for (let i = 0; i < ord.length; i++) for (let j = i + 1; j < ord.length; j++) {
    if (!samme(ord[i], ord[j], funnet[i], funnet[j])) continue;
    const fra = gruppe[j];
    gruppe.forEach((g, k) => { if (g === fra) gruppe[k] = gruppe[i]; });
  }
  return (s) => { const i = ord.indexOf(norm(s)); return i < 0 ? norm(s) : ord[gruppe[i]]; };
}
