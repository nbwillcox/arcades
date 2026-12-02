// Fully procedural cyberpunk audio engine — synthesized with WebAudio, no external assets.
let ctx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let musicTimer = null;
let running = false;
let tempo = 128; // bpm, ramps up with game speed
let step = 0;
let musicVol = 0.7;
let sfxVol = 0.8;
let intensity = 0;

const BASS_PATTERN = [0, 0, 3, 0, 5, 3, 0, 7]; // semitone offsets, minor-ish riff
const ROOT_FREQ = 55; // A1

function ensureCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.45 * musicVol;
    musicGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.8 * sfxVol;
    sfxGain.connect(master);
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensureCtx();
  if (c.state === 'suspended') c.resume();
}

function noiseBuffer(c, duration) {
  const n = Math.floor(c.sampleRate * duration);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function kick(c, t) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  gain.gain.setValueAtTime(0.9, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  osc.connect(gain).connect(musicGain);
  osc.start(t);
  osc.stop(t + 0.2);
}

function hat(c, t, open) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.06);
  const filt = c.createBiquadFilter();
  filt.type = 'highpass';
  filt.frequency.value = 7000;
  const gain = c.createGain();
  gain.gain.setValueAtTime(open ? 0.25 : 0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.1 : 0.04));
  src.connect(filt).connect(gain).connect(musicGain);
  src.start(t);
}

function bassNote(c, t, semitone, dur) {
  const freq = ROOT_FREQ * Math.pow(2, semitone / 12);
  const osc = c.createOscillator();
  const filt = c.createBiquadFilter();
  const gain = c.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = freq;
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(1800, t);
  filt.frequency.exponentialRampToValueAtTime(220, t + dur);
  filt.Q.value = 6;
  gain.gain.setValueAtTime(0.55, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.95);
  osc.connect(filt).connect(gain).connect(musicGain);
  osc.start(t);
  osc.stop(t + dur);
}

function arpBlip(c, t, semitone) {
  const freq = ROOT_FREQ * 4 * Math.pow(2, semitone / 12);
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  osc.connect(gain).connect(musicGain);
  osc.start(t);
  osc.stop(t + 0.1);
}

function scheduleStep() {
  const c = ensureCtx();
  const stepDur = 60 / tempo / 2; // 8th notes
  const t = c.currentTime + 0.03;
  const beat = step % 8;

  if (beat === 0 || beat === 4) kick(c, t);
  if (beat % 2 === 1) hat(c, t, beat === 7);
  if (beat === 0) bassNote(c, t, BASS_PATTERN[(step / 8) % BASS_PATTERN.length | 0], stepDur * 3.8);
  if (beat === 2 || beat === 6) arpBlip(c, t, BASS_PATTERN[beat] + 12);

  step++;
  musicTimer = setTimeout(scheduleStep, stepDur * 1000);
}

export function startMusic() {
  if (running) return;
  unlockAudio();
  running = true;
  step = 0;
  scheduleStep();
}

export function stopMusic() {
  running = false;
  if (musicTimer) clearTimeout(musicTimer);
  musicTimer = null;
}

export function setMusicIntensity(speedRatio) {
  tempo = 124 + speedRatio * 46; // speeds up as the game speeds up
  intensity = Math.min(speedRatio, 1);
  if (musicGain) musicGain.gain.value = (0.4 + intensity * 0.15) * musicVol;
}

export function playJump() {
  const c = ensureCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(260, t);
  osc.frequency.exponentialRampToValueAtTime(760, t + 0.14);
  gain.gain.setValueAtTime(0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  osc.connect(gain).connect(sfxGain);
  osc.start(t);
  osc.stop(t + 0.2);
}

export function playSwitch() {
  const c = ensureCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(500, t);
  osc.frequency.exponentialRampToValueAtTime(300, t + 0.08);
  gain.gain.setValueAtTime(0.15, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  osc.connect(gain).connect(sfxGain);
  osc.start(t);
  osc.stop(t + 0.1);
}

export function playPickup() {
  const c = ensureCtx();
  const t = c.currentTime;
  [0, 4, 7].forEach((semi, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'square';
    osc.frequency.value = 660 * Math.pow(2, semi / 12);
    gain.gain.setValueAtTime(0.0, t + i * 0.03);
    gain.gain.linearRampToValueAtTime(0.18, t + i * 0.03 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.03 + 0.12);
    osc.connect(gain).connect(sfxGain);
    osc.start(t + i * 0.03);
    osc.stop(t + i * 0.03 + 0.14);
  });
}

export function playCrash() {
  const c = ensureCtx();
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.6);
  const filt = c.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(4000, t);
  filt.frequency.exponentialRampToValueAtTime(80, t + 0.6);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.5, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  src.connect(filt).connect(gain).connect(sfxGain);
  src.start(t);

  const osc = c.createOscillator();
  const oGain = c.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(30, t + 0.5);
  oGain.gain.setValueAtTime(0.4, t);
  oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  osc.connect(oGain).connect(sfxGain);
  osc.start(t);
  osc.stop(t + 0.5);
}

let rainGain = null;

// looping filtered-noise rain bed; level 0..1
export function setRain(level) {
  if (!ctx) return;
  if (!rainGain) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 2);
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    src.connect(hp).connect(lp).connect(rainGain).connect(master);
    src.start();
  }
  rainGain.gain.setTargetAtTime(level * 0.22, ctx.currentTime, 0.4);
}

export function playThunder() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 3);
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(260, t);
  filt.frequency.exponentialRampToValueAtTime(50, t + 3);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.9, t + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.7);
  gain.gain.exponentialRampToValueAtTime(0.4, t + 1.1);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 3);
  src.connect(filt).connect(gain).connect(sfxGain);
  src.start(t);
}

export function playStep(wetness) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.08);
  const filt = ctx.createBiquadFilter();
  filt.type = 'bandpass';
  filt.frequency.value = 420 + wetness * 1500;
  filt.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.1 + wetness * 0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  src.connect(filt).connect(gain).connect(sfxGain);
  src.start(t);
}


export function setVolumes(music, sfx) {
  musicVol = music;
  sfxVol = sfx;
  if (!ctx) return;
  musicGain.gain.value = (0.4 + intensity * 0.15) * musicVol;
  sfxGain.gain.value = 0.8 * sfxVol;
}

export function playPower() {
  if (!ctx) return;
  const t = ctx.currentTime;
  [0, 5, 9, 12].forEach((semi, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 440 * Math.pow(2, semi / 12);
    gain.gain.setValueAtTime(0.0001, t + i * 0.05);
    gain.gain.exponentialRampToValueAtTime(0.22, t + i * 0.05 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.25);
    osc.connect(gain).connect(sfxGain);
    osc.start(t + i * 0.05);
    osc.stop(t + i * 0.05 + 0.3);
  });
}

export function playSlide() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.5);
  const filt = ctx.createBiquadFilter();
  filt.type = 'bandpass';
  filt.frequency.setValueAtTime(2400, t);
  filt.frequency.exponentialRampToValueAtTime(600, t + 0.45);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  src.connect(filt).connect(gain).connect(sfxGain);
  src.start(t);
}
