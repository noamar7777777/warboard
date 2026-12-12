// WARBOARD — every sound is synthesized live with Web Audio. No files to load.

let ac = null, sfxBus, musicBus, master, verb;
export const vol = { sfx: 0.8, music: 0.35 };
const saved = JSON.parse(localStorage.getItem('wb.vol') || 'null');
if (saved) Object.assign(vol, saved);

export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  master = ac.createDynamicsCompressor();
  master.threshold.value = -14; master.ratio.value = 4;
  master.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.gain.value = vol.music; musicBus.connect(master);
  verb = makeReverb(2.6);
  verb.connect(master);
}

export function setVolume(kind, v) {
  vol[kind] = v;
  localStorage.setItem('wb.vol', JSON.stringify(vol));
  if (!ac) return;
  (kind === 'sfx' ? sfxBus : musicBus).gain.setTargetAtTime(v, ac.currentTime, 0.05);
}

function makeReverb(sec) {
  const len = ac.sampleRate * sec;
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const conv = ac.createConvolver(); conv.buffer = buf;
  const g = ac.createGain(); g.gain.value = 0.22;
  conv.connect(g);
  return Object.assign(conv, { out: g, connect: (n) => g.connect(n) });
}

let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  return s;
}

function env(g, t, a, peak, d, end = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + d);
}

function out(node, wet = 0.3) {
  node.connect(sfxBus);
  if (wet) { const w = ac.createGain(); w.gain.value = wet; node.connect(w); w.connect(verb); }
}

function tone(type, f0, f1, t, a, peak, d, wet = 0.2, bus = null) {
  const o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  const g = ac.createGain(); env(g, t, a, peak, d);
  o.connect(g);
  if (bus) g.connect(bus); else out(g, wet);
  o.start(t); o.stop(t + a + d + 0.05);
}

function hiss(t, a, peak, d, filt, fq, f1 = null, q = 1, wet = 0.2) {
  const n = noise();
  const f = ac.createBiquadFilter(); f.type = filt; f.frequency.setValueAtTime(fq, t); f.Q.value = q;
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  const g = ac.createGain(); env(g, t, a, peak, d);
  n.connect(f); f.connect(g); out(g, wet);
  n.start(t); n.stop(t + a + d + 0.05);
}

const S = {
  select() { const t = ac.currentTime; tone('sine', 880, 1320, t, 0.005, 0.12, 0.09, 0.3); },
  move() { const t = ac.currentTime; hiss(t, 0.003, 0.35, 0.07, 'lowpass', 900); tone('sine', 140, 70, t, 0.003, 0.5, 0.12, 0.05); },
  heavy() { const t = ac.currentTime; hiss(t, 0.003, 0.5, 0.14, 'lowpass', 500); tone('sine', 90, 40, t, 0.003, 0.8, 0.22, 0.1); },
  swing() { const t = ac.currentTime; hiss(t, 0.04, 0.25, 0.12, 'bandpass', 600, 3000, 2, 0.05); },
  clang() {
    const t = ac.currentTime;
    hiss(t, 0.001, 0.5, 0.08, 'highpass', 3000);
    for (const f of [1240, 1860, 2730, 3410]) tone('triangle', f, f * 0.98, t, 0.001, 0.09, 0.45, 0.4);
    tone('sine', 180, 90, t, 0.002, 0.5, 0.15, 0.1);
  },
  slash() { const t = ac.currentTime; hiss(t, 0.005, 0.45, 0.13, 'bandpass', 5000, 1500, 3, 0.2); },
  bow() { const t = ac.currentTime; tone('triangle', 220, 200, t, 0.002, 0.25, 0.25, 0.2); hiss(t, 0.01, 0.25, 0.18, 'bandpass', 1200, 4000, 4, 0.1); },
  thunk() { const t = ac.currentTime; hiss(t, 0.001, 0.6, 0.05, 'lowpass', 2500); tone('sine', 260, 90, t, 0.001, 0.5, 0.1, 0.15); },
  charge() { const t = ac.currentTime; tone('sawtooth', 120, 480, t, 0.2, 0.08, 0.15, 0.5); tone('sine', 600, 1400, t, 0.25, 0.08, 0.1, 0.5); },
  zap() {
    const t = ac.currentTime;
    const o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.35);
    m.frequency.value = 90; mg.gain.value = 400; m.connect(mg); mg.connect(o.frequency);
    env(g, t, 0.01, 0.35, 0.35); o.connect(g); out(g, 0.5);
    o.start(t); m.start(t); o.stop(t + 0.4); m.stop(t + 0.4);
  },
  boom() { const t = ac.currentTime; hiss(t, 0.002, 0.8, 0.45, 'lowpass', 1800, 120, 1, 0.5); tone('sine', 110, 35, t, 0.002, 0.9, 0.4, 0.3); },
  death() { const t = ac.currentTime; tone('sine', 160, 50, t, 0.005, 0.5, 0.35, 0.3); hiss(t + 0.05, 0.01, 0.25, 0.25, 'lowpass', 600, 150); },
  armor() { const t = ac.currentTime; for (let i = 0; i < 4; i++) { hiss(t + i * 0.06, 0.001, 0.25, 0.05, 'highpass', 2500 + i * 400); tone('triangle', 900 - i * 120, 700, t + i * 0.06, 0.001, 0.07, 0.12, 0.3); } },
  poof() { const t = ac.currentTime; hiss(t, 0.02, 0.45, 0.3, 'bandpass', 800, 200, 1, 0.4); },
  blink() { const t = ac.currentTime; hiss(t, 0.15, 0.3, 0.05, 'bandpass', 300, 4000, 3, 0.4); tone('sine', 400, 1600, t, 0.15, 0.12, 0.08, 0.6); },
  pin() { const t = ac.currentTime; tone('square', 1800, 900, t, 0.002, 0.08, 0.3, 0.6); for (const f of [660, 990]) tone('sine', f, f, t + 0.05, 0.005, 0.12, 0.6, 0.6); },
  summon() { const t = ac.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, t + i * 0.07, 0.01, 0.16, 0.6, 0.6)); hiss(t, 0.3, 0.2, 0.3, 'highpass', 2000, 6000, 1, 0.5); },
  swap() { const t = ac.currentTime; tone('sine', 300, 900, t, 0.25, 0.15, 0.2, 0.7); tone('sine', 900, 300, t + 0.1, 0.25, 0.15, 0.2, 0.7); },
  mana() { const t = ac.currentTime; tone('sine', 1568, 1568, t, 0.005, 0.07, 0.5, 0.6); tone('sine', 2093, 2093, t + 0.04, 0.005, 0.05, 0.5, 0.6); },
  promote() { const t = ac.currentTime; [392, 523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, t + i * 0.06, 0.01, 0.15, 0.9, 0.7)); },
  check() { const t = ac.currentTime; tone('sawtooth', 220, 210, t, 0.01, 0.18, 0.35, 0.4); tone('sawtooth', 277, 270, t, 0.01, 0.14, 0.35, 0.4); hiss(t, 0.001, 0.3, 0.2, 'lowpass', 900); },
  turn() { const t = ac.currentTime; tone('sine', 660, 660, t, 0.005, 0.06, 0.25, 0.5); },
  tick() { const t = ac.currentTime; tone('square', 1200, 1200, t, 0.001, 0.05, 0.03, 0); },
  victory() { const t = ac.currentTime; [262, 330, 392, 523, 659, 784].forEach((f, i) => { tone('sawtooth', f, f, t + i * 0.09, 0.02, 0.07, 1.6, 0.7); tone('triangle', f * 2, f * 2, t + i * 0.09, 0.02, 0.06, 1.2, 0.7); }); },
  defeat() { const t = ac.currentTime; [392, 349, 311, 262].forEach((f, i) => tone('sawtooth', f, f * 0.98, t + i * 0.22, 0.03, 0.08, 0.9, 0.7)); },
  click() { const t = ac.currentTime; tone('sine', 520, 380, t, 0.002, 0.1, 0.06, 0.1); },
};

export function sfx(name) {
  if (!ac || !vol.sfx || !S[name]) return;
  try { S[name](); } catch (e) { /* sound must never break the game */ }
}

// ---------------------------------------------------------------- music
// A slow, dark modal drift: soft pad chords and a sparse bell. Calm enough to think over.
let musicOn = false, musicTimer = null, step = 0;
const CHORDS = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 60]];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export function startMusic() {
  if (!ac || musicOn) return;
  musicOn = true;
  const beat = () => {
    if (!musicOn) return;
    const t = ac.currentTime + 0.05;
    const ch = CHORDS[Math.floor(step / 4) % CHORDS.length];
    if (step % 4 === 0) {
      for (const n of ch) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = (Math.random() - 0.5) * 12;
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.3;
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 2); g.gain.linearRampToValueAtTime(0.0001, t + 9);
        o.connect(f); f.connect(g); g.connect(musicBus);
        const w = ac.createGain(); w.gain.value = 0.5; g.connect(w); w.connect(verb);
        o.start(t); o.stop(t + 9.2);
      }
      const b = ac.createOscillator(); b.type = 'sine'; b.frequency.value = midi(ch[0] - 12);
      const bg = ac.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(0.07, t + 1.5); bg.gain.linearRampToValueAtTime(0.0001, t + 8.5);
      b.connect(bg); bg.connect(musicBus); b.start(t); b.stop(t + 9);
    }
    if (Math.random() < 0.55) {
      const n = ch[Math.floor(Math.random() * ch.length)] + 24;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = midi(n);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g); g.connect(musicBus);
      const w = ac.createGain(); w.gain.value = 0.8; g.connect(w); w.connect(verb);
      o.start(t); o.stop(t + 2.5);
    }
    step++;
    musicTimer = setTimeout(beat, 2000);
  };
  beat();
}
export function stopMusic() { musicOn = false; clearTimeout(musicTimer); }
