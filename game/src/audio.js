// Sound of the yard, generated and nothing else: no audio files, no
// network, no samples. Every sound is a few oscillators or a burst of
// filtered noise through the Web Audio API, built at the moment it is
// needed and thrown away after. Audio starts only after the player presses
// a key or clicks — browsers demand a gesture, and the game respects it.
// In a headless capture there is no gesture and no context: every call
// below is a no-op until `unlock()` has run.

let ctx = null;
let master = null;
let windNodes = null;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

/** Call from a user gesture (click / key) to start the yard's sound. */
export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') void c.resume();
  startWind();
  return !!c;
}

export function audioReady() {
  return !!ctx;
}

function noiseBuffer(seconds = 1) {
  const c = ensureContext();
  if (!c) return null;
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function burst({ type = 'sine', freq = 440, freqEnd = null, dur = 0.15, gain = 0.2, when = 0 }) {
  const c = ensureContext();
  if (!c) return;
  const t = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseHit({ dur = 0.2, gain = 0.25, filterFreq = 800, type = 'lowpass', when = 0 }) {
  const c = ensureContext();
  if (!c) return;
  const buf = noiseBuffer(1);
  if (!buf) return;
  const t = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.02);
}

/** A joint snapping: a woody crack, pitch by material. */
export function playBreak(material = 'pine') {
  const pitch = { pine: 300, oak: 220, steel: 520, rope: 160, canvas: 200 }[material] ?? 260;
  noiseHit({ dur: 0.12, gain: 0.3, filterFreq: 2400, type: 'bandpass' });
  burst({ type: 'square', freq: pitch, freqEnd: pitch * 0.4, dur: 0.1, gain: 0.12 });
}

/** A soft wooden knock when a part lands on the quay. */
export function playThud(strength = 0.5) {
  if (strength < 0.15) return;
  noiseHit({ dur: 0.08, gain: 0.12 + strength * 0.2, filterFreq: 300 });
  burst({ type: 'sine', freq: 90, freqEnd: 50, dur: 0.12, gain: 0.15 });
}

/** A splash: the tide taking something it should not have. */
export function playSplash() {
  noiseHit({ dur: 0.5, gain: 0.3, filterFreq: 900 });
  noiseHit({ dur: 0.35, gain: 0.15, filterFreq: 2400, type: 'highpass', when: 0.05 });
}

/** A piston firing: a low thunk and a rising whine. */
export function playPiston() {
  burst({ type: 'sine', freq: 70, freqEnd: 160, dur: 0.18, gain: 0.2 });
  noiseHit({ dur: 0.1, gain: 0.12, filterFreq: 500 });
}

/** The contract-complete chime: three notes, no more, the yard is paid. */
export function playWin() {
  [523, 659, 784].forEach((f, i) => burst({ type: 'triangle', freq: f, dur: 0.4, gain: 0.18, when: i * 0.12 }));
}

/** The contract-failed sigh: two notes falling. */
export function playFail() {
  [330, 247].forEach((f, i) => burst({ type: 'triangle', freq: f, dur: 0.35, gain: 0.14, when: i * 0.16 }));
}

/** A click for the toolbar: short, dry, out of the way. */
export function playClick() {
  burst({ type: 'square', freq: 1200, dur: 0.03, gain: 0.05 });
}

/** The harbour wind: looped filtered noise whose gain follows the storm. */
export function startWind() {
  const c = ensureContext();
  if (!c || windNodes) return;
  const buf = noiseBuffer(2);
  if (!buf) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const g = c.createGain();
  g.gain.value = 0.05;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start();
  windNodes = { src, filter, g };
}

/** Wind strength 0..1: breeze to typhoon. */
export function setWindLevel(level) {
  if (!windNodes || !ctx) return;
  const target = 0.03 + level * 0.25;
  windNodes.g.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  windNodes.filter.frequency.setTargetAtTime(300 + level * 1400, ctx.currentTime, 0.4);
}
