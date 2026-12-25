// Felles byggeklosser for alle spillene. Endres én av dem, endres alle spillene.
// Komponentene henter rommet fra app.js (provide 'spill'), så de trenger nesten ingen props.
//
// Slik lages et nytt spill:
//   1. Legg spillet til i GAMES i packs.js, og innholdet i pakker/<spill>.json (se trekk.js og valider.mjs).
//   2. Logikken i en egen fil uten Vue, med tester i firebase/e2e/logikk.mjs.
//   3. TV: <tv-runde> med <spiller-sider> inni. Overskrift, dom og «klar» kommer av seg selv.
//   4. Mobil: <mobil-runde> mens man svarer, og <mobil-dom> etterpå.
//   5. Resultatet: legg det i dommen (app.js) som { title, text, agree, apart }.
// Maler i index.html leses av nettleseren, så komponentene må lukkes (<klar-fot></klar-fot>), og props skrives med bindestrek.
import { GAMES, REGLER } from './packs.js';
const { inject } = Vue;
const del = (o) => ({ setup: () => inject('spill'), ...o });

const komponenter = {
  /** TV: rammen rundt en runde. naar: nøkkel som gjør at overskriften animeres på nytt. Spor: tittel, linje og resten. */
  TvRunde: del({
    props: { naar: {}, rot: { default: 'round' } },
    template: `<section :class="rot">
      <div class="question" :key="naar">
        <p class="game-name"><spill-navn></spill-navn></p>
        <p class="forklaring">{{ game.hjelp }}</p>
        <slot name="tittel"><h1>{{ task.tekst }}</h1></slot>
        <slot name="linje"></slot>
      </div>
      <slot></slot>
      <div v-if="dommen" class="verdict" aria-live="polite"><b>{{ dommen.title }}</b><span>{{ dommen.text }}</span><span v-if="avTekst" class="by">{{ avTekst }}</span></div>
      <klar-fot></klar-fot>
    </section>`
  }),
  /** Mobil: reglene for alle spillene, foldet sammen til man vil lese dem. */
  RegelListe: { setup: () => ({ GAMES, REGLER }), template: `<details class="regler"><summary>Les reglene for spillene</summary><details v-for="g in GAMES" :key="g.id"><summary>{{ g.navn }}</summary><p v-for="t in REGLER[g.id]" :key="t">{{ t }}</p></details></details>` },
  /** Navnet på spillet, med rundenummer i egen modus. */
  SpillNavn: del({ template: `{{ game.navn }}<template v-if="st.mode === 'egen' && egen">, runde {{ egen.pos }} av {{ egen.rekke.length }}</template>` }),
  /** TV: hvem som er klare for neste. */
  KlarFot: del({ template: `<footer v-if="canReady" class="foot"><span class="pips"><em v-for="p in players" :key="p.seat" :class="['c-' + p.seat, { wait: !isReady(p.seat) }]">{{ p.name }}{{ isReady(p.seat) ? ' er klar' : '' }}</em></span></footer>` }),
  /** TV: en flate per spiller. klasse(s) gir ekstra klasser. Sporene får { s }. */
  SpillerSider: del({
    props: { klasse: {} },
    template: `<div class="sides"><div v-for="s in active" :key="s.seat" class="side" :class="['c-' + s.seat, 't-' + s.seat, 'side-' + s.seat, klasse ? klasse(s) : '']"><p class="who"><slot name="navn" :s="s">{{ nameOf(s.seat) }}</slot></p><slot :s="s"></slot></div></div>`
  }),
  /** TV: svaret til en spiller. venter: grå tekst mens spilleren tenker. */
  SvarTekst: { props: { tekst: {}, venter: Boolean }, template: `<p class="says" :class="{ muted: venter, long: !venter && String(tekst).length > 11 }">{{ tekst }}</p>` },
  /** Merker med spillernavn. */
  SpillerMerker: del({ props: { spillere: {} }, template: `<em v-for="p in spillere" :key="p.seat" :class="'c-' + p.seat">{{ nameOf(p.seat) }}</em>` }),
  /** Et navn i spillerens farge, inni en setning. */
  NavnFarge: del({ props: { plass: {} }, template: `<b class="ink" :class="'c-' + plass">{{ nameOf(plass) }}</b>` }),
  /** Ytterpunktene under en linje. */
  LinjeEnder: { props: { ender: {} }, template: `<p class="line-ends"><span>{{ ender[0] }}</span><span>{{ ender[1] }}</span></p>` },

  /** Mobil: rammen mens man svarer. tittel er oppgaven om ikke noe annet er sagt. hoy: innholdet starter øverst. */
  MobilRunde: del({
    props: { tittel: {}, navn: {}, hoy: Boolean },
    template: `<section class="ask" :class="{ tall: hoy }"><p class="game-name"><slot name="navn"><template v-if="navn">{{ navn }}</template><spill-navn v-else></spill-navn></slot></p><h1>{{ tittel || task.tekst }}</h1><slot></slot></section>`
  }),
  /** Mobil: svaret er sendt, venter på de andre. */
  MobilVent: del({ props: { paa: {} }, template: `<section class="ask"><h1>Sendt</h1><p class="lede">Venter på {{ paa || othersName(mySeat) }}.</p><slot></slot></section>` }),
  /** Mobil: resultatet, tommelen og «Klar for neste». */
  MobilDom: del({
    props: { tittel: {}, tekst: {} },
    template: `<section class="ask"><h1>{{ tittel || dommen.title }}</h1><p class="lede">{{ tekst || dommen.text }}</p><p v-if="avTekst" class="lede">{{ avTekst }}</p><slot></slot><etter-runden></etter-runden></section>`
  }),
  /** Mobil: 👍 og 👎, og knappen som melder en klar. */
  EtterRunden: del({
    template: `<div v-if="kanVurdere && inRound" class="thumbs"><button v-for="[v, navn, tegn] in [['1', 'Bra oppgave', '👍'], ['-1', 'Dårlig oppgave', '👎']]" :key="v" type="button" :aria-label="navn" :class="{ on: minVurdering === v }" :aria-pressed="minVurdering === v" @click="vurder(v)">{{ tegn }}</button></div>
      <klar-knapp v-if="canReady"></klar-knapp>
      <button v-if="canReady && st.mode !== 'egen'" class="link bytt-spill" type="button" :disabled="sending" @click="command('velg')">Bytt spill</button>`
  }),
  KlarKnapp: del({ props: { tekst: { default: 'Klar for neste' } }, template: `<button class="choice ready" type="button" :class="{ on: isReady(mySeat) }" :aria-pressed="isReady(mySeat)" :disabled="sending" @click="toggleReady">{{ isReady(mySeat) ? 'Du er klar' : tekst }}</button>` }),
  /** Mobil: velg ett av flere. v-model er plassen i listen. */
  ValgKnapper: {
    props: { valg: {}, modelValue: {} }, emits: ['update:modelValue'],
    template: `<div><button v-for="(x, i) in valg" :key="i" type="button" :class="{ on: modelValue === i }" :aria-pressed="modelValue === i" @click="$emit('update:modelValue', i)">{{ x }}</button></div>`
  }
};
export const registrer = (app) => { for (const [navn, k] of Object.entries(komponenter)) app.component(navn, k); return app; };
