// node homepage/redirects.mjs <mappe>   skriver videresendinger fra de gamle adressene inn i det ferdige nettstedet.
// Brukes av .github/workflows/pages.yml, så gamle lenker, bokmerker og QR-koder virker fortsatt.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const site = process.argv[2];
if (!site) throw new Error('Bruk: node homepage/redirects.mjs <mappe>');

const MOVED = {
  'hide-and-seek': 'jetlag/hide-and-seek',
  'hollow-bell': 'spill/hollow-bell',
  rangeringshatten: 'spill/rangeringshatten',
  'pokemon-tracker': 'pokemon/pokeregnskap',
  'pokemon/pokemon-tracker': 'pokemon/pokeregnskap',
  pokedex: 'pokemon/pokedex',
  pokemon_sales: 'pokemon/pokemon_sales',
  'spill/uenig': 'spill',
  'spill/draftduellen': 'spill',
};
const EXTRA = { 'hollow-bell': ['remote.html'] };

// Behold ?spørring og #fragment (romkoder og delte oppsett).
const page = (to) => `<!doctype html>
<meta charset="utf-8">
<title>Siden er flyttet</title>
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>
<a href="${to}">Siden er flyttet hit</a>
`;

for (const [from, to] of Object.entries(MOVED)) {
  mkdirSync(join(site, from), { recursive: true });
  for (const file of ['index.html', ...(EXTRA[from] ?? [])]) {
    const target = `/${to}/${file === 'index.html' ? '' : file}`;
    writeFileSync(join(site, from, file), page(target));
  }
}

// Hide and Seek var en installerbar app med service worker. Den gamle må fjerne seg selv,
// ellers viser telefonen den gamle utgaven fra mellomlageret.
writeFileSync(join(site, 'hide-and-seek', 'sw.js'), `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter((k) => k.includes(self.registration.scope)).map((k) => caches.delete(k)))
  await self.registration.unregister()
  const windows = await self.clients.matchAll({ type: 'window' })
  await Promise.all(windows.map((w) => w.navigate(w.url)))
})()))
`);
console.log(`Videresendinger: ${Object.keys(MOVED).length} gamle adresser`);
