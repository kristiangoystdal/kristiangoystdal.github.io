// Bakgrunnsmusikken i juleutgaven: en egen, sprettende julelåt i G-dur, laget med Web Audio (ingen lydfiler).
const SLAG = 60 / 138, TAKT = 4 * SLAG;
// Melodien: [MIDI-tone eller 0 for pause, slag], fire slag per takt.
const A = [
  [74, .5], [79, .5], [83, .5], [79, .5], [86, 1], [83, 1],
  [84, .5], [84, .5], [83, .5], [81, .5], [83, 1], [79, 1],
  [81, .5], [81, .5], [84, .5], [81, .5], [78, .5], [81, .5], [86, 1]
];
const MELODI = [
  ...A, [83, .5], [83, .5], [83, 1], [0, .5], [79, .5], [81, .5], [83, .5],
  ...A, [83, .5], [81, .5], [79, 1], [79, 1], [0, 1],
  [88, 1], [88, .5], [86, .5], [84, 1], [88, 1],
  [86, 1], [86, .5], [83, .5], [79, 1], [86, 1],
  [84, .5], [84, .5], [84, .5], [81, .5], [83, .5], [83, .5], [83, .5], [79, .5],
  [81, 1], [81, .5], [83, .5], [81, 1], [86, 1],
  [88, 1], [88, .5], [86, .5], [84, 1], [88, 1],
  [86, 1], [86, .5], [83, .5], [79, 1], [83, 1],
  [81, .5], [84, .5], [83, .5], [81, .5], [78, .5], [81, .5], [74, .5], [78, .5],
  [79, 1], [86, .5], [86, .5], [91, 1], [0, 1]
];
// Grunntone og to akkordtoner per takt.
const G = [43, 59, 62], C = [48, 60, 64], D = [50, 57, 60];
const AKKORDER = [G, C, D, G, G, C, D, G, C, G, D, D, C, G, D, G];
export const LENGDE = AKKORDER.length * TAKT;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function tone(c, out, at, f, d, v, type = 'sine') {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(g).connect(out); o.start(at); o.stop(at + d + 0.05);
}
let stoy = null;
/** Et klapp eller et rist med dombjellene: kort, lys støy. */
function bjelle(c, out, at, v, hzs = 7600) {
  if (!stoy || stoy.sampleRate !== c.sampleRate) {
    stoy = c.createBuffer(1, Math.floor(c.sampleRate * 0.12), c.sampleRate);
    const x = stoy.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3;
  }
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
  s.buffer = stoy; b.type = 'bandpass'; b.frequency.value = hzs; b.Q.value = hzs > 4000 ? 2.5 : 1; g.gain.value = v;
  s.connect(b).connect(g).connect(out); s.start(at);
}
/** Basstrommen: en rask glidende tone. */
function tromme(c, out, at) {
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.14);
  g.gain.setValueAtTime(0.35, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
  o.connect(g).connect(out); o.start(at); o.stop(at + 0.2);
}
/** Én runde av låten fra tidspunktet t0. */
export function runde(c, out, t0) {
  let slag = 0;
  for (const [m, n] of MELODI) {
    const at = t0 + slag * SLAG, d = n * SLAG + 0.18;
    if (m) { tone(c, out, at, hz(m), d, 0.15, 'triangle'); tone(c, out, at, hz(m + 12), d * 0.7, 0.05); tone(c, out, at, hz(m), d * 0.5, 0.025, 'square'); }
    slag += n;
  }
  AKKORDER.forEach(([bass, x, y], i) => {
    const t = t0 + i * TAKT;
    for (let k = 0; k < 4; k++) {
      const s = t + k * SLAG;
      // Vekselbass på slagene, akkorder og bjeller i mellom.
      tone(c, out, s, hz(k % 2 ? bass + 7 : bass), SLAG * 0.6, 0.2, 'triangle');
      for (const f of [x, y]) tone(c, out, s + SLAG / 2, hz(f), SLAG * 0.35, 0.055, 'triangle');
      bjelle(c, out, s, 0.09); bjelle(c, out, s + SLAG / 2, 0.16);
      if (k % 2) bjelle(c, out, s, 0.3, 1500); else tromme(c, out, s);
    }
  });
}
let ut = null, klokke = null;
/** Starter eller stopper låten. Kan kalles flere ganger. ctx er lydkonteksten fra sound.js. */
export function spill(ctx, pa) {
  if (pa && ctx && ctx.state === 'running') {
    if (klokke) return;
    ut = ctx.createGain(); ut.gain.value = 0.35; ut.connect(ctx.destination);
    let neste = ctx.currentTime + 0.1;
    const fyll = () => { if (ctx.currentTime > neste - 1.5) { neste = Math.max(neste, ctx.currentTime + 0.1); runde(ctx, ut, neste); neste += LENGDE; } };
    fyll(); klokke = setInterval(fyll, 500);
  } else if (!pa && klokke) {
    clearInterval(klokke); klokke = null;
    ut.gain.setTargetAtTime(0, ut.context.currentTime, 0.15);
    const gammel = ut; setTimeout(() => gammel.disconnect(), 1000); ut = null;
  }
}
