// Synthesised sound, no audio files: wind bed, tide bell, delivery
// chime, sail flap, footsteps, market coin. Starts on first input
// (browser autoplay rules), N mutes. Everything is oscillators and
// filtered noise so the game stays a static offline folder.

let ctx = null;
let master = null;
let windGain = null;
let windFilter = null;
let muted = false;

export function audioStarted() { return !!ctx && ctx.state === 'running'; }
export function isMuted() { return muted; }

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  // Wind bed: looped noise through a wandering bandpass.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass'; windFilter.frequency.value = 420; windFilter.Q.value = 0.7;
  windGain = ctx.createGain(); windGain.gain.value = 0.05;
  src.connect(windFilter).connect(windGain).connect(master);
  src.start();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.55;
  return muted;
}

// Called per frame: wind loudness/brightness follow strength and speed.
export function updateWind(strength, gust, speed, duck = 1) {
  if (!ctx || !windGain) return;
  const target = (0.035 + strength * 0.075 + gust * 0.12 + Math.min(0.06, speed / 6000)) * duck;
  windGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
  windFilter.frequency.setTargetAtTime(
    320 + strength * 420 + gust * 520, ctx.currentTime, 0.3);
}

function tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, freq, gain = 0.12, when = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 1.1;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// The tide bell: deep strike with inharmonic partials, rung at stages.
export function bell(big = false) {
  const base = big ? 196 : 262;
  tone(base, 2.4, 'sine', 0.30);
  tone(base * 2.76, 1.5, 'sine', 0.13);
  tone(base * 5.4, 0.7, 'sine', 0.05);
  if (big) { tone(base, 2.8, 'sine', 0.28, 0.55); tone(base * 2.76, 1.6, 'sine', 0.11, 0.55); }
}

export function chime() { // delivery: rising seal-stamp arpeggio
  [659, 880, 1175].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, i * 0.09));
  noiseBurst(0.08, 2400, 0.05);
}
export function coin() { tone(1568, 0.18, 'square', 0.05); tone(2093, 0.3, 'square', 0.045, 0.06); }
export function beaconLight() { tone(523, 0.8, 'triangle', 0.14); tone(784, 1.0, 'triangle', 0.12, 0.12); }
export function sailFlap() { noiseBurst(0.16, 700, 0.16); noiseBurst(0.12, 520, 0.10, 0.07); }
export function footstep(wet) { noiseBurst(0.07, wet ? 900 : 300, wet ? 0.07 : 0.05); }
export function splash() { noiseBurst(0.22, 1100, 0.10); }
export function thud() { tone(92, 0.22, 'sine', 0.20, 0, 55); }
export function winFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.9, 'triangle', 0.16, i * 0.14));
  bell(true);
}
export function loseDrone() { tone(147, 2.2, 'triangle', 0.18, 0, 98); bell(true); }
