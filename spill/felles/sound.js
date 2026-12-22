// Lydeffektene på TV-en, laget med Web Audio (ingen lydfiler). Nettleseren slipper dem ut etter det første klikket («Lag rom»).
let ctx = null, muted = false;
export const setMuted = (v) => { muted = v; };
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!ctx && AC) ctx = new AC();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}
/** Én tone: frekvens (eventuelt glidende til `to`), start og lengde i sekunder. */
function tone(c, out, at, { f, to, d = 0.15, v = 0.2, type = 'triangle' }) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + d);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + d + 0.02);
}
/** Et kort slag: filtrert støy. */
function thump(c, out, at, { f = 900, d = 0.12, v = 0.25 }) {
  const n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate), x = buf.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = (((i * 16807 + 11) * 48271 % 2147483647) / 1073741823.5 - 1) * (1 - i / n) ** 2;
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; b.type = 'lowpass'; b.frequency.value = f; g.gain.value = v;
  s.connect(b).connect(g).connect(out);
  s.start(at);
}
const run = (notes, gap, opt = {}) => (c, out, t) => notes.forEach((f, i) => tone(c, out, t + i * gap, { f, ...opt }));
const SOUNDS = {
  join: run([523, 784], 0.09),
  ready: run([659], 0, { d: 0.12 }),
  vote: run([587, 740], 0.06, { d: 0.1, v: 0.15 }),
  lock: (c, out, t) => { thump(c, out, t, { f: 1400, d: 0.08 }); tone(c, out, t, { f: 330, d: 0.09, v: 0.15 }); },
  start: run([392, 523, 659, 784], 0.08, { d: 0.18 }),
  reveal: (c, out, t) => { tone(c, out, t, { f: 220, to: 880, d: 0.32, v: 0.16, type: 'sawtooth' }); thump(c, out, t + 0.32, { f: 2400, d: 0.2 }); },
  agree: (c, out, t) => { run([523, 659, 784, 1047], 0.09, { d: 0.28 })(c, out, t); },
  apart: (c, out, t) => { tone(c, out, t, { f: 330, to: 294, d: 0.22, type: 'square', v: 0.1 }); tone(c, out, t + 0.2, { f: 247, to: 196, d: 0.42, type: 'square', v: 0.1 }); },
  tick: (c, out, t) => tone(c, out, t, { f: 1000, d: 0.05, v: 0.16, type: 'square' }),
  end: run([880, 880, 659], 0.14, { d: 0.13, type: 'square', v: 0.12 }),
  bid: run([698], 0, { d: 0.1, type: 'square', v: 0.1 }),
  sold: (c, out, t) => { thump(c, out, t, { f: 700, v: 0.6 }); thump(c, out, t + 0.16, { f: 700, v: 0.6 }); run([659, 988], 0.1)(c, out, t + 0.3); },
  done: run([523, 523, 523, 698, 880, 1047], 0.11, { d: 0.24 })
};
export const lydkontekst = () => ctx;
export const NAMES = Object.keys(SOUNDS);
/** Legger lyden inn i en lydkontekst på et gitt tidspunkt (også for opptak). */
export const schedule = (c, out, name, at) => SOUNDS[name](c, out, at);
export function sfx(name) {
  if (window.__sfx) window.__sfx.push({ name, at: performance.now() });
  if (muted || !ctx || ctx.state !== 'running') return;
  schedule(ctx, ctx.destination, name, ctx.currentTime + 0.01);
}
