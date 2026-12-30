// node homepage/build.mjs          writes the cards for the pages with show: true into ../index.html
// node homepage/build.mjs --check  fails if index.html does not match pages.json (used in CI)
// Hidden pages are left out entirely, so the published site never names them.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const { pages } = JSON.parse(readFileSync(new URL('homepage/pages.json', root), 'utf8'));
const indexUrl = new URL('index.html', root);
const html = readFileSync(indexUrl, 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const shown = pages.filter((p) => p.show);

// Icons share one hand: 64x64, round 3px lines in the tile's ink, one filled highlight in the tile's light tone.
const ICONS = {
  binder: `<rect x="10" y="8" width="44" height="50" rx="5"/><path d="M18 8v50"/><circle cx="14" cy="18" r="1.6" class="dot"/><circle cx="14" cy="33" r="1.6" class="dot"/><circle cx="14" cy="48" r="1.6" class="dot"/><rect x="24" y="15" width="11" height="15" rx="2"/><rect x="39" y="15" width="11" height="15" rx="2" class="hi"/><rect x="24" y="35" width="11" height="15" rx="2"/><rect x="39" y="35" width="11" height="15" rx="2"/><path d="M44.5 19.5l1.3 2.7 3 .4-2.2 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.2-2 3-.4z" class="spark"/>`,
  route: `<path d="M8 50c8 0 10-12 18-12s9 10 17 10 8-22 13-30" class="dash"/><circle cx="8" cy="50" r="4"/><circle cx="26" cy="38" r="4"/><circle cx="43" cy="48" r="4"/><path d="M38 15c3-5 8-7 12-7s9 2 12 7c-3 5-8 7-12 7s-9-2-12-7z" class="hi"/><circle cx="50" cy="15" r="3" class="dot"/>`,
  bell: `<path d="M32 8v5"/><path d="M20 40V28a12 12 0 0124 0v12l5 7H15z" class="hi"/><path d="M27 52a5 5 0 0010 0"/><path d="M8 24c-2 5-2 11 0 16M56 24c2 5 2 11 0 16M3 20c-4 8-4 16 0 24M61 20c4 8 4 16 0 24"/>`,
  hat: `<path d="M14 36c5-1 9-12 13-20s9-10 12-9c-2 4-1 9 1 14s5 11 10 15z" class="hi"/><path d="M8 38c8 3 40 3 48 0"/><rect x="25" y="44" width="14" height="14" rx="1"/><rect x="11" y="49" width="14" height="9" rx="1"/><rect x="39" y="52" width="14" height="6" rx="1"/><path d="M32 48v5"/>`,
  book: `<path d="M32 14c-6-4-14-5-22-4v40c8-1 16 0 22 4 6-4 14-5 22-4V10c-8-1-16 0-22 4z"/><path d="M32 14v40"/><circle cx="44" cy="30" r="7" class="hi"/><path d="M37 30h14"/><circle cx="44" cy="30" r="2" class="dot"/>`,
  train: `<rect x="14" y="8" width="36" height="40" rx="8" class="hi"/><rect x="19" y="14" width="26" height="12" rx="2"/><circle cx="23" cy="37" r="2.5" class="dot"/><circle cx="41" cy="37" r="2.5" class="dot"/><path d="M20 48l-6 10M44 48l6 10M17 54h30"/>`,
  split: `<path d="M8 12h20l-3 34H15l-7 8z"/><path d="M36 12h20v42l-7-8H33z" class="hi"/><path d="M14 22h8M14 30h7M42 22h8M41 30h9"/>`,
  tree: `<path d="M32 12L20 28h6L15 42h8L11 54h42L41 42h8L38 28h6z"/><path d="M32 3l2.2 4.5 5 .7-3.6 3.5.9 4.9-4.5-2.3-4.5 2.3.9-4.9-3.6-3.5 5-.7z" class="hi"/><circle cx="28" cy="36" r="2.4" class="dot"/><circle cx="37" cy="46" r="2.4" class="dot"/><path d="M29 54v7h6v-7"/>`,
  rocket: `<path d="M32 8c10 8 12 22 8 34H24c-4-12-2-26 8-34z"/><circle cx="32" cy="24" r="5" class="hi"/><path d="M24 34l-9 12 10-2M40 34l9 12-10-2M28 48l-2 9M36 48l2 9M32 48v11"/>`,
  arena: `<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="16"/><path d="M32 14c5 9 12 11 12 22a12 12 0 01-24 0c0-7 4-9 6-14 1 4 3 5 5 6-1-5-1-9 1-14z" class="hi"/><path d="M32 52v6M32 6v6M6 32h6M52 32h6"/>`,
  coins: `<ellipse cx="24" cy="46" rx="14" ry="5"/><path d="M10 46v-8c0 3 6 5 14 5s14-2 14-5v8"/><ellipse cx="24" cy="38" rx="14" ry="5" class="hi"/><ellipse cx="42" cy="26" rx="13" ry="5"/><path d="M29 26v8M55 26v10c0 3-6 5-13 5"/><path d="M42 12v6M38 15h8" class="spark"/>`,
};
const icon = (name) => `<svg class="icon" viewBox="0 0 64 64" aria-hidden="true">${ICONS[name] ?? ICONS.book}</svg>`;

// The sections, in order. A section without visible pages is left out.
const THEMES = [
  ['spill', 'Spillkveld', 'For TV-en og mobilene.'],
  ['potter', 'Harry Potter', 'Når det er mørkt ute.'],
  ['jetlag', 'Jetlag', 'Ute i byen.'],
  ['pokemon', 'Pokémon', 'Permen og tallene.'],
  ['arena', 'Hunger Games', 'Kun én kan vinne.'],
];
const unknown = shown.find((p) => !THEMES.some(([id]) => id === p.theme));
if (unknown) throw new Error(`${unknown.href} has an unknown theme: ${unknown.theme}`);

const card = (p) =>
  [
    `\t\t\t\t\t<a class="card" href="${esc(p.href)}"${p.game ? ` data-spill="${esc(p.game)}"` : ''}>`,
    `\t\t\t\t\t\t${icon(p.icon)}`,
    `\t\t\t\t\t\t<span class="card-title"${p.countdown ? ' id="countdownTitle"' : ''}>${esc(p.title)}</span>`,
    `\t\t\t\t\t\t<span class="card-desc"${p.countdown ? ' id="countdownDesc"' : ''}>${esc(p.desc)}</span>`,
    `\t\t\t\t\t</a>`,
  ].join('\n');

const CHIP = { spill: '#1f8a8f', potter: '#d9a45a', jetlag: '#d9530b', pokemon: '#ffcb3d', arena: '#ff7a1a' };
const visible = THEMES.filter(([id]) => shown.some((p) => p.theme === id));
const chips = [
  `\t\t\t<nav class="chips" aria-label="Hopp til">`,
  ...visible.map(([id, name]) => `\t\t\t\t<a href="#${id}" style="--c: ${CHIP[id]}">${esc(name)}</a>`),
  `\t\t\t</nav>`,
].join('\n');

const section = ([id, name, line, list]) =>
  [
    `\t\t\t<section class="world ${id}" id="${id}" aria-labelledby="w-${id}">`,
    `\t\t\t\t<div class="head"><h2 id="w-${id}">${esc(name)}</h2><p>${esc(line)}</p></div>`,
    `\t\t\t\t<div class="cards">`,
    list.map(card).join('\n'),
    `\t\t\t\t</div>`,
    `\t\t\t</section>`,
  ].join('\n');

// The sections are grouped: games that use a room (TV + phones), and the rest.
const GROUPS = [
  ['tv', 'Spill med TV og mobil', 'Én romkode gjelder alle spillene her. Poengene teller sammen.', ['spill', 'potter', 'arena']],
  ['annet', 'Andre', 'Ute i byen og på kortene.', ['jetlag', 'pokemon'], ''],
];
const cards = GROUPS.map(([gid, gname, gline, themes, extra]) => {
  const secs = THEMES.filter(([id]) => themes.includes(id)).map(([id, name, line]) => [id, name, line, shown.filter((p) => p.theme === id)]).filter(([, , , list]) => list.length);
  if (!secs.length) return '';
  return [`\t\t\t<header class="gruppe" id="g-${gid}"><h2>${esc(gname)}</h2><p>${esc(gline)}</p></header>`, (extra || "") + secs.map(section).join('\n\n')].join('\n');
})
  .filter(Boolean)
  .join('\n\n');
const allCards = chips + '\n\n' + cards;

// The countdown card fills in its title and date from countdown/config.json.
const countdownScript = shown.some((p) => p.countdown)
  ? `
\t\t<script>
\t\t\tfetch("countdown/config.json")
\t\t\t\t.then((res) => (res.ok ? res.json() : null))
\t\t\t\t.then((config) => {
\t\t\t\t\tif (!config) return;
\t\t\t\t\tdocument.getElementById("countdownTitle").textContent = config.headline.replace(/<[^>]+>/g, "");
\t\t\t\t\tconst target = new Date(config.target);
\t\t\t\t\tconst dateLabel = isNaN(target) ? config.footerLabel : target.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
\t\t\t\t\tdocument.getElementById("countdownDesc").textContent = \`Counting down to \${dateLabel}.\`;
\t\t\t\t})
\t\t\t\t.catch(() => {});
\t\t</script>`
  : '';

const block = (name, body) => `<!-- ${name}:start (generated by homepage/build.mjs from homepage/pages.json) -->${body}<!-- ${name}:end -->`;
const replace = (text, name, body) => {
  const re = new RegExp(`<!-- ${name}:start[^]*?<!-- ${name}:end -->`);
  if (!re.test(text)) throw new Error(`index.html is missing the ${name} markers`);
  return text.replace(re, block(name, body));
};
let next = replace(html, 'pages', `\n${allCards}\n\t\t\t`);
next = replace(next, 'scripts', `${countdownScript}\n\t\t`);

if (process.argv.includes('--check')) {
  if (next !== html) {
    console.error('index.html does not match homepage/pages.json. Run: node homepage/build.mjs');
    process.exit(1);
  }
  console.log(`index.html matches: ${shown.length} shown, ${pages.length - shown.length} hidden`);
} else {
  writeFileSync(indexUrl, next);
  console.log(`index.html: ${shown.length} shown, ${pages.length - shown.length} hidden`);
}
