// Synthesized torch-and-stone audio: no files, everything from oscillators.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo, delay) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain || 0.08, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain, filterFreq) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq || 900;
  const amp = ac.createGain(); amp.gain.value = gain || 0.16;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

export const sfx = {
  step(chartedNew) { tone(chartedNew ? 520 + Math.random() * 160 : 300, 0.07, 'triangle', 0.035); },
  bump() { tone(120, 0.09, 'square', 0.04, 80); },
  gem() { tone(988, 0.12, 'sine', 0.09); tone(1319, 0.18, 'sine', 0.08, null, 0.07); },
  key() { tone(659, 0.12, 'triangle', 0.1); tone(880, 0.14, 'triangle', 0.1, null, 0.09); tone(1175, 0.22, 'triangle', 0.1, null, 0.18); },
  gate() { noiseBurst(0.35, 0.12, 500); tone(196, 0.4, 'sawtooth', 0.05, 98); },
  breach() { noiseBurst(0.45, 0.28, 700); tone(90, 0.4, 'sine', 0.22, 45); },
  flare() { tone(440, 0.35, 'sine', 0.09, 1568); noiseBurst(0.25, 0.06, 3200); },
  caught() { tone(392, 0.16, 'sawtooth', 0.1, 311); tone(311, 0.3, 'sawtooth', 0.1, 155, 0.14); },
  crumble() { noiseBurst(0.22, 0.1, 600); },
  clear() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, 'triangle', 0.11, null, i * 0.11)); },
  star() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.3, 'sine', 0.1, null, i * 0.1)); },
};
