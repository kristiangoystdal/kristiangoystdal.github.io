// Hvert spill har sin egen adresse, spill/<mappe>/, som åpner den felles appen rett i spillet.
// Sidene ligger ikke i git. CI lager dem fra spill/index.html: node spill/felles/sider.mjs <spill-mappen i nettstedet>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from './packs.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export function pageFor(game, html) {
  return html
    .replace('<head>', '<head>\n  <base href="../">')
    .replace('<html lang="no">', `<html lang="no" data-spill="${game.id}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(game.navn)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(game.hjelp)}`);
}
export function julPage(html) {
  return html
    .replace('<head>', '<head>\n  <base href="../">')
    .replace('<html lang="no">', '<html lang="no" data-jul class="jul">')
    .replace(/<title>[^<]*<\/title>/, '<title>Julespillkveld</title>');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) throw new Error('Bruk: node spill/felles/sider.mjs <mappe>');
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  for (const g of GAMES) {
    mkdirSync(join(out, g.mappe), { recursive: true });
    writeFileSync(join(out, g.mappe, 'index.html'), pageFor(g, html));
  }
  mkdirSync(join(out, 'jul'), { recursive: true });
  writeFileSync(join(out, 'jul', 'index.html'), julPage(html));
  console.log(`Spillsider: ${GAMES.length}`);
}
