// audio.js — synthesized sound effects for Marrow Isle (WebAudio, no assets).
// Every sound is built from oscillators and filtered noise at call time.

let audioCtx = null;
let masterGain = null;
let fireNoise = null;

export function initAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.5;
  masterGain.connect(audioCtx.destination);
}

function tone(freq, dur, type, vol, slideTo, delay = 0) {
  if (!audioCtx || !masterGain) return;
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq, type = 'bandpass', delay = 0) {
  if (!audioCtx || !masterGain) return;
  const t0 = audioCtx.currentTime + delay;
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  src.start(t0);
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.3, 70); },
  pickup() { tone(660, 0.09, 'sine', 0.35); tone(990, 0.12, 'sine', 0.3, null, 0.07); },
  craft() { tone(523, 0.12, 'triangle', 0.3); tone(659, 0.12, 'triangle', 0.3, null, 0.09); tone(784, 0.2, 'triangle', 0.3, null, 0.18); },
  build() { noiseBurst(0.15, 0.4, 500, 'lowpass'); tone(220, 0.15, 'square', 0.15, 180); },
  growl() {
    if (!audioCtx || !masterGain) return;
    const t0 = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, t0);
    osc.frequency.linearRampToValueAtTime(55, t0 + 0.7);
    lfo.type = 'square';
    lfo.frequency.value = 9;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.32, t0 + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.75);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.8);
    lfo.start(t0);
    lfo.stop(t0 + 0.8);
  },
  hurt() { tone(320, 0.25, 'sawtooth', 0.3, 110); noiseBurst(0.12, 0.25, 400, 'lowpass'); },
  kill() { tone(180, 0.3, 'square', 0.25, 60); noiseBurst(0.2, 0.3, 300, 'lowpass'); },
  eat() { tone(440, 0.08, 'sine', 0.3); tone(520, 0.08, 'sine', 0.3, null, 0.08); tone(610, 0.1, 'sine', 0.3, null, 0.16); },
  splash() { noiseBurst(0.3, 0.35, 1200, 'highpass'); tone(300, 0.2, 'sine', 0.2, 90); },
  fire() { noiseBurst(0.12, 0.28, 1800, 'highpass'); tone(90, 0.2, 'triangle', 0.2, 60); },
  sleep() { tone(392, 0.4, 'sine', 0.22); tone(330, 0.5, 'sine', 0.22, null, 0.3); tone(262, 0.7, 'sine', 0.22, null, 0.6); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.3, null, i * 0.16));
  },
  lose() { tone(392, 0.5, 'triangle', 0.28, 370); tone(311, 0.6, 'triangle', 0.28, 290, 0.4); tone(233, 1.0, 'triangle', 0.28, 200, 0.9); },
  click() { tone(800, 0.05, 'square', 0.15); },
  rainTick() { noiseBurst(0.05, 0.06, 3000, 'highpass'); },
};

// A soft looping crackle while a campfire burns nearby; driven by updateFire.
export function updateFireSound(nearFire, raining) {
  if (!audioCtx || !masterGain) return;
  if (nearFire && !fireNoise) {
    const len = audioCtx.sampleRate * 1;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start();
    fireNoise = { src, gain };
  }
  if (fireNoise) {
    const target = nearFire ? (raining ? 0.03 : 0.06) : 0;
    fireNoise.gain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.4);
    if (!nearFire && target === 0) {
      try { fireNoise.src.stop(); } catch (e) { /* already stopped */ }
      fireNoise = null;
    }
  }
}
