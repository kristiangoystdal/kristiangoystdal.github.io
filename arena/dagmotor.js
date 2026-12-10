// Felles motor for dagsbaserte spill: hver dag velger begge hemmelig fra en liste som endrer seg med det som har skjedd.
// Et spill beskrives med start, valg (listen per spiller), los (utfallet), morgen (tilfeldige hendelser) og slutt.
import { rng, kopi, esc, hash } from './kjerne.js';

export function lag(cfg) {
  const m = { info: cfg.info };
  m.ny = (seed, navn, opt = {}) => {
    const r = rng(seed);
    return { seed, navn, dag: 1, flagg: {}, ...cfg.start(r, navn, opt) };
  };
  m.hvem = () => ['a', 'b'];
  m.avgjor = (g, trekk) => {
    const n = kopi(g);
    const ev = [];
    const T = {};
    ['a', 'b'].forEach((s) => {
      const v = cfg.valg(g, s);
      T[s] = v.some((o) => o.id === (trekk[s] || {}).id) ? trekk[s].id : v[0].id;
    });
    const r = rng(g.seed * 131 + g.dag * 17 + hash(T.a + '|' + T.b));
    cfg.los(n, T, r, ev, g);
    cfg.morgen(n, r, ev, g, T);
    n.dag = g.dag + 1;
    if (!ev.length) ev.push('En stille dag.');
    return { g: n, hendelser: ev };
  };
  m.ferdig = (g) => cfg.slutt(g, g.dag > cfg.dager);
  m.brett = (g, sete) => cfg.visning(g, sete);
  m.trekkUI = (g, sete) => `<fieldset class="valgliste"><legend>${esc(cfg.sporsmal(g, sete))}</legend>${cfg.valg(g, sete).map((o, i) => `<label class="valg"><input type="radio" name="t" value="${esc(o.id)}"${i === 0 ? ' checked' : ''}><span>${esc(o.tekst)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')}</fieldset>`;
  m.les = (el) => { const c = el.querySelector('input[name=t]:checked'); return c ? { id: c.value } : null; };
  m.runder = (g) => `Dag ${Math.min(g.dag, cfg.dager)} av ${cfg.dager}`;
  return m;
}
export const stat = (t, ...linjer) => `<div class="stat"><b>${esc(t)}</b>${linjer.map((l) => `<span>${l}</span>`).join('')}</div>`;
export const nivaa = (n) => (n <= 0 ? 'tomt' : n <= 2 ? 'lite' : n <= 5 ? 'middels' : 'mye');
