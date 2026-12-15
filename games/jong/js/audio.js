/* All sound is synthesized live with the Web Audio API (sine / pulse / triangle / drawn waves / noise) - no audio files.
   Chain: voice -> sfxBus or track bus -> musicBus -> master -> compressor -> analyser (A.probe) -> mute gain -> speakers. */
(function (G) {
  'use strict';
  const S = G.settings;
  const A = { ctx: null, ready: false, sfx: {} };
  let master, sfxBus, musicBus, noiseBuf, ana, pbuf, voices = 0, mvoices = 0;
  const last = {}, waves = {};
  const gate = (name, ms) => { const now = performance.now(); if (now - (last[name] || 0) < ms) return false; last[name] = now; return true; };
  /* silent test runs: ?mute=1 or window.SGS_MUTE = true keeps everything running behind a closed output gain */
  const muted = () => window.SGS_MUTE === true || String((window.location || {}).search || '').indexOf('mute=1') >= 0;
  A.muted = muted();
  /* drawn waves: harmonic levels 1, 2, 3 ... (plucked strings, soft flute, hollow reed, kalimba, bright brass, music box) */
  const WAVES = {
    koto: [1, 0.48, 0.29, 0.19, 0.13, 0.085, 0.053, 0.03, 0.012], pluck: [1, 0.4, 0.18, 0.06, 0, -0.03, -0.03, -0.025, -0.012], flute: [1, 0.32, 0.12, 0.05, 0.02],
    reed: [1, 0.04, 0.4, 0.03, 0.18, 0.02, 0.08], kalim: [1, 0.1, 0, 0.3, 0, 0.06], brass: [1, 0.75, 0.55, 0.4, 0.28, 0.18, 0.1, 0.06, 0.03], box: [1, 0.4, 0.05, 0.18, 0, 0.05],
  };

  A.init = function () {
    if (A.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { A.ctx = new AC(); } catch (e) { return; }
    const ctx = A.ctx, comp = ctx.createDynamicsCompressor(), out = ctx.createGain();
    comp.threshold.value = -16; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18;
    master = ctx.createGain(); sfxBus = ctx.createGain(); musicBus = ctx.createGain();
    ana = ctx.createAnalyser(); ana.fftSize = 2048; pbuf = new Float32Array(2048);
    A.muted = muted(); out.gain.value = A.muted ? 0 : 1;
    sfxBus.connect(master); musicBus.connect(master); master.connect(comp); comp.connect(ana); ana.connect(out); out.connect(ctx.destination);
    const len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    for (const [name, duty] of [['p25', 0.25], ['p125', 0.125], ['p50', 0.5]]) {
      const n = 32, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      waves[name] = ctx.createPeriodicWave(re, im);
    }
    for (const name in WAVES) {
      const h = WAVES[name], re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1);
      h.forEach((a, k) => { im[k + 1] = a; }); waves[name] = ctx.createPeriodicWave(re, im);
    }
    A.applyVolumes(); A.ready = true;
  };
  A.resume = function () { A.init(); if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume(); };
  A.suspend = function () { if (A.ctx) A.ctx.suspend(); };
  A.resumeAll = function () { if (A.ctx) A.ctx.resume(); };
  A.applyVolumes = function () { if (!A.ctx) return; master.gain.value = S.master; sfxBus.gain.value = S.sfx; musicBus.gain.value = S.music * 0.5; };
  /** peak level 0..1 of the mix, measured before the mute gain */
  A.probe = function () {
    if (!ana) return 0;
    let p = 0;
    if (ana.getFloatTimeDomainData) { ana.getFloatTimeDomainData(pbuf); for (let i = 0; i < pbuf.length; i++) p = Math.max(p, Math.abs(pbuf[i])); }
    else { const b = new Uint8Array(ana.fftSize); ana.getByteTimeDomainData(b); for (let i = 0; i < b.length; i++) p = Math.max(p, Math.abs(b[i] - 128) / 128); }
    return Math.min(1, p);
  };

  /* vibrato as a detune curve (cents), fading in over the first third of the note: costs no extra oscillator */
  const wobble = (dur, hz, cents) => { const n = Math.ceil(dur * hz * 8) + 2, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1); c[i] = Math.sin(x * dur * hz * 6.2832) * cents * Math.min(1, x * 3); } return c; };
  /* Effects may use 56 voices. Music (o.mus) stops adding notes at 22 of its own, or when 36 are live in total, so effects are never dropped.
     Extras, all optional: bend [start ratio, s] pitch settling onto f0, vib [Hz, cents], sus + rel for a held note (level kept, then release),
     roll [Hz, f, f, ...] one voice stepping through those pitches (chip arpeggio). */
  function tone(o) {
    if (!A.ready || voices > (o.mus ? 36 : 56) || (o.mus && mvoices > 21)) return;
    const ctx = A.ctx, t = o.at !== undefined ? o.at : ctx.currentTime + (o.delay || 0), osc = ctx.createOscillator(), g = ctx.createGain(), v = o.vol === undefined ? 0.2 : o.vol, mus = !!o.mus;
    if (waves[o.type]) osc.setPeriodicWave(waves[o.type]); else osc.type = o.type || 'square';
    if (o.bend) { osc.frequency.setValueAtTime(o.f0 * o.bend[0], t); osc.frequency.exponentialRampToValueAtTime(o.f0, t + o.bend[1]); } else osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    if (o.roll) for (let k = 1; k / o.roll[0] < o.dur; k++) osc.frequency.setValueAtTime(o.roll[1 + k % (o.roll.length - 1)], t + k / o.roll[0]);
    if (o.vib) { try { osc.detune.setValueCurveAtTime(wobble(o.dur, o.vib[0], o.vib[1]), t, o.dur); } catch (e) { /* no vibrato on this browser */ } }
    g.gain.setValueAtTime(0.0001, t);
    if (o.sus) { g.gain.linearRampToValueAtTime(v, t + Math.min(o.attack || 0.003, o.dur * 0.4)); g.gain.linearRampToValueAtTime(v * o.sus, t + o.dur - Math.min(o.rel || 0.1, o.dur * 0.4)); }
    else g.gain.linearRampToValueAtTime(v, t + (o.attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g); g.connect(o.bus || sfxBus); osc.start(t); osc.stop(t + o.dur + 0.03);
    voices++; if (mus) mvoices++; osc.onended = () => { voices--; if (mus) mvoices--; g.disconnect(); };
  }
  function noise(o) {
    if (!A.ready || voices > (o.mus ? 36 : 56) || (o.mus && mvoices > 21)) return;
    const ctx = A.ctx, t = o.at !== undefined ? o.at : ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), mus = !!o.mus;
    src.buffer = noiseBuf; f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    if (o.q) f.Q.value = o.q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol === undefined ? 0.3 : o.vol, t + (o.attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus); src.start(t, Math.random() * 1.5, o.dur + 0.05);
    voices++; if (mus) mvoices++; src.onended = () => { voices--; if (mus) mvoices--; g.disconnect(); };
  }
  A.tone = tone; A.noise = noise;

  /* ---------- effects: glass chimes, shimmer and soft UI blips ---------- */
  const X = A.sfx, arp = (notes, step, o) => notes.forEach((f, i) => tone(Object.assign({ f0: f, delay: i * step }, o)));
  const ping = (f, d, v, dl, ty) => tone({ type: ty || 'sine', f0: f, dur: d, vol: v, delay: dl || 0 });
  const PENT = [0, 2, 4, 7, 9];
  const note = (n) => 523.25 * Math.pow(2, (PENT[n % 5] + 12 * Math.floor(n / 5)) / 12);
  X.pick = () => { ping(880, 0.16, 0.14); ping(1319, 0.22, 0.08, 0.02); };
  X.drop = () => { ping(660, 0.1, 0.1); };
  X.blocked = () => { if (!gate('blk', 90)) return; tone({ type: 'triangle', f0: 150, f1: 95, dur: 0.16, vol: 0.2 }); noise({ type: 'lowpass', f0: 700, f1: 200, dur: 0.1, vol: 0.1 }); };
  X.nomatch = () => { tone({ type: 'sine', f0: 330, f1: 260, dur: 0.18, vol: 0.14 }); };
  X.shatter = (n) => { noise({ type: 'highpass', f0: 2600, f1: 8000, dur: 0.4, vol: 0.18 + n * 0.02, q: 0.8 }); for (let i = 0; i < 5 + n; i++) ping(1800 + Math.random() * 3600, 0.12 + Math.random() * 0.14, 0.04, i * 0.018); };
  X.match = (combo) => {
    const n = Math.min(14, combo * 2); X.shatter(Math.min(4, combo));
    arp([note(n), note(n + 2), note(n + 4)], 0.055, { type: 'sine', dur: 0.4, vol: 0.16 });
    ping(note(n) / 2, 0.5, 0.1, 0, 'triangle');
    if (combo > 2) { noise({ type: 'bandpass', f0: 1500, f1: 6000, dur: 0.3, vol: 0.08 * Math.min(4, combo), q: 1.2 }); }
  };
  X.combo = (n) => arp([note(n), note(n + 2), note(n + 4), note(n + 7)], 0.05, { type: 'p25', dur: 0.16, vol: 0.1 });
  X.hint = () => { ping(1568, 0.3, 0.09); ping(2093, 0.4, 0.07, 0.09); };
  X.undo = () => { tone({ type: 'sine', f0: 1500, f1: 400, dur: 0.22, vol: 0.14 }); ping(600, 0.18, 0.08, 0.1); };
  X.shuffle = () => { noise({ type: 'bandpass', f0: 400, f1: 4500, dur: 0.7, vol: 0.2, q: 1.5 }); tone({ type: 'sawtooth', f0: 120, f1: 900, dur: 0.6, vol: 0.06 }); arp([880, 1109, 1319, 1760], 0.07, { type: 'sine', dur: 0.3, vol: 0.1, delay: 0.5 }); };
  X.intro = () => { noise({ type: 'bandpass', f0: 300, f1: 3500, dur: 1.3, vol: 0.12, q: 0.9 }); arp([392, 523, 659, 784, 1047], 0.14, { type: 'sine', dur: 0.6, vol: 0.09 }); };
  X.tick = () => { if (gate('tick', 600)) tone({ type: 'square', f0: 880, dur: 0.05, vol: 0.1 }); };
  X.stuck = () => { arp([392, 349, 330], 0.12, { type: 'triangle', dur: 0.3, vol: 0.14 }); };
  X.win = () => { arp([523, 659, 784, 1047, 1319, 1568, 2093], 0.09, { type: 'sine', dur: 0.7, vol: 0.18 }); arp([262, 392, 523, 784], 0.2, { type: 'triangle', dur: 0.8, vol: 0.2 }); noise({ type: 'highpass', f0: 4000, dur: 1.4, vol: 0.06 }); };
  X.firework = () => { noise({ type: 'highpass', f0: 3000, f1: 9000, dur: 0.3, vol: 0.1 }); ping(1500 + Math.random() * 2000, 0.2, 0.06); };
  X.over = () => arp([392, 349, 330, 294, 262, 196], 0.17, { type: 'triangle', dur: 0.45, vol: 0.2 });
  X.select = () => { ping(660, 0.12, 0.12); ping(990, 0.2, 0.1, 0.06); };
  X.blip = () => ping(520, 0.06, 0.08, 0, 'triangle');
  X.back = () => { ping(520, 0.08, 0.1); ping(330, 0.14, 0.1, 0.05); };
  /* power-ups: earned, armed, cancelled, refused, then one sound per kind and the automatic clear */
  X.power = () => { [784, 1047, 1319, 1568, 2093].forEach((f, i) => ping(f, 0.34, 0.11, i * 0.06)); ping(2093, 0.45, 0.07, 0.3, 'triangle'); ping(3136, 0.4, 0.05, 0.3); };
  X.arm = () => { tone({ type: 'p25', f0: 330, f1: 1320, dur: 0.11, vol: 0.09 }); ping(1760, 0.14, 0.09, 0.09); };
  X.disarm = () => { tone({ type: 'p25', f0: 990, f1: 247, dur: 0.12, vol: 0.09 }); ping(294, 0.1, 0.07, 0.1, 'triangle'); };
  X.denied = () => { if (!gate('den', 140)) return; for (const d of [0, 0.13]) { tone({ type: 'sawtooth', f0: 123, f1: 108, dur: 0.1, vol: 0.14, delay: d }); tone({ type: 'square', f0: 82, dur: 0.1, vol: 0.07, delay: d }); } };
  X.bomb = () => { tone({ type: 'sine', f0: 190, f1: 34, dur: 0.55, vol: 0.24 }); tone({ type: 'triangle', f0: 95, f1: 30, dur: 0.7, vol: 0.15 }); noise({ type: 'lowpass', f0: 2600, f1: 140, dur: 0.6, vol: 0.24 }); noise({ type: 'highpass', f0: 3000, dur: 0.07, vol: 0.1 }); };
  X.lightning = () => {
    tone({ type: 'sawtooth', f0: 3400, f1: 170, dur: 0.2, vol: 0.12 }); tone({ type: 'p125', f0: 2300, f1: 120, dur: 0.26, vol: 0.07, delay: 0.03 });
    for (const d of [0, 0.045, 0.1, 0.17, 0.26, 0.33]) noise({ type: 'highpass', f0: 4200 + Math.random() * 3000, dur: 0.03 + Math.random() * 0.05, vol: 0.2, delay: d });
    noise({ type: 'bandpass', f0: 5200, f1: 1400, dur: 0.45, vol: 0.07, q: 0.7 });
  };
  X.magnet = () => { tone({ type: 'sine', f0: 150, f1: 660, dur: 0.34, vol: 0.15, attack: 0.08 }); tone({ type: 'triangle', f0: 75, f1: 330, dur: 0.34, vol: 0.12, attack: 0.08 }); ping(1319, 0.09, 0.15, 0.33); ping(1976, 0.14, 0.08, 0.34); noise({ type: 'highpass', f0: 5000, dur: 0.04, vol: 0.14, delay: 0.33 }); };
  X.laser = () => { tone({ type: 'p25', f0: 2600, f1: 150, dur: 0.72, vol: 0.1 }); tone({ type: 'sawtooth', f0: 2640, f1: 158, dur: 0.72, vol: 0.05 }); noise({ type: 'bandpass', f0: 7000, f1: 700, dur: 0.6, vol: 0.07, q: 1.4 }); };
  X.lens = () => { [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => { ping(f, 0.5, 0.075, i * 0.07); ping(f * 1.007, 0.5, 0.04, i * 0.07 + 0.02); }); };
  X.autoclear = () => { for (let i = 0; i < 11; i++) ping(note(5 + i), 0.2, 0.08, i * 0.035); noise({ type: 'highpass', f0: 5000, f1: 9000, dur: 0.5, vol: 0.05 }); };

  /* ---------- music: every track is data, played by one lookahead scheduler ----------
     Track: id, name, bpm, beats (per bar), div (steps per beat), swing (how late the off steps fall, in steps), bars, key, level,
       lift (tempo x while a board is in play), chords (one per bar, loops), parts (pitched lines), perc (drum lines).
     A bar is a string of tokens. C4 Eb5 F#3 = a note, 0 to 9 = a chord tone (past the top it wraps an octave up), * = the chord (the part's tones), - = a rest.
       After it: ^ or v = an octave up or down, ! = accent, ? = soft, % = fill (half the time, in play only), :n = length in units.
       '=3', '=1-4' and '=1x7' repeat bars already written (bar 3, bars 1 to 4, bar 1 seven times).
     Part: role, wave (oscillator type or a named wave), vol, a (attack, s), dur (ring time in s: plucked and struck sounds) or
       gate (share of the note length), sus + rel (held level and release in s: blown sounds), vib [Hz, cents], bend [start ratio, s],
       oct, u (steps per length unit), tones, strum (s between chord tones), roll (Hz: the chord on one voice, stepping through its tones),
       par [ratio, level, length] (upper partial), echo [beats, level, count], on (one char per 4 bars, '.' = silent, loops), seq (the bars, loops).
     Perc: nz (noise, else a tone), type, f0, f1, q, dur, vol, a, on, pat (one char per step: x hit, X accent, o ghost). */
  A.tracks = [
    { id: 'drift', name: 'Glass Drift', bpm: 76, beats: 8, div: 2, bars: 4, lift: 1.12, level: 1, key: 'A minor ninths',
      chords: ['A3 C4 E4 G4 B4', 'F3 A3 C4 E4 G4', 'C3 E3 G3 B3 E4', 'G3 B3 D4 E4 A4'],
      parts: [
        { role: 'lead', wave: 'sine', vol: 0.05, a: 0.008, dur: 1.97, oct: 1, seq: ['0 2% 4 3% 1^ 4^% 2^ 3^% 0 3% 4 2% 1^ 3^% 2^ 4^%'] },
        { role: 'pad', wave: 'sine', vol: 0.05, a: 1.4, gate: 0.9375, oct: -1, tones: [0, 1, 2, 3], strum: 0.03, seq: ['*:16'] },
        { role: 'bass', wave: 'triangle', vol: 0.26, a: 0.05, gate: 0.875, oct: -2, seq: ['0:8 2?:7 -:1'] }],
      perc: [{ nz: 1, type: 'highpass', f0: 6000, dur: 0.5, vol: 0.018, pat: ['................', '....x...........'] }] },

    { id: 'koto', name: 'Koto Garden', bpm: 70, beats: 4, div: 4, bars: 16, level: 0.9, key: 'D in scale (D Eb G A Bb)',
      chords: ['D3 A3 D4 G4', 'G3 D4 G4 Bb4', '=1', '=1', '=1', '=2', 'Eb3 Bb3 Eb4 G4', 'A3 D4 G4 A4', '=2', '=1', '=2', '=8', '=1', '=2', '=7', '=1'],
      parts: [
        { role: 'lead', wave: 'koto', vol: 0.12, a: 0.002, dur: 1.6, bend: [1.03, 0.04], seq: [
          'D5:4 Eb5:2 D5:2 A4:8', 'G4:4 A4:2 Bb4:2 A4:8', 'D5:4 Eb5:2 D5:2 Bb4:4 A4:4', 'G4:4 Eb4:4 D4:8',
          '=1', 'G4:4 A4:2 Bb4:2 D5:8', 'Eb5:4 D5:2 Bb4:2 G4:8', 'A4:2 Bb4:2 A4:12',
          'G5:4 A5:2 G5:2 Eb5:4 D5:4', 'Bb4:2 D5:2 Eb5:4 D5:8', 'G5:4 A5:2 Bb5:2 A5:4 G5:4', 'Eb5:1 D5:1 Eb5:2 D5:4 A4:8',
          '=1', '=2', 'D5:2 Eb5:2 G5:4 Eb5:4 D5:4', 'Bb4:2 A4:2 G4:2 Eb4:2 D4:8'] },
        { role: 'comp', wave: 'pluck', vol: 0.075, a: 0.002, dur: 1.3, bend: [1.02, 0.03], tones: [1, 2], strum: 0.07, seq: ['-:8 *:8', '=1x7', '0:4 1:4 2:4 1:4', '=9x3', '-:4 *:4 -:4 *:4', '=13x3'] },
        { role: 'bass', wave: 'pluck', vol: 0.2, a: 0.004, dur: 2.6, seq: ['D2:16', 'G2:16', 'D2:16', 'Eb2:8 D2:8', 'D2:16', 'G2:16', 'Eb2:16', 'A2:16', 'G2:16', 'D2:16', 'G2:16', 'A2:16', 'D2:16', 'G2:16', 'Eb2:16', 'A2:8 D2:8'] }],
      perc: [
        { type: 'sine', f0: 1180, f1: 1050, dur: 0.06, vol: 0.06, pat: ['....x.......x...', '....x.......x.x.'] },
        { type: 'sine', f0: 790, f1: 700, dur: 0.07, vol: 0.06, pat: ['..........x.....', '................'] }] },

    { id: 'rain', name: 'Green Rain', bpm: 100, beats: 4, div: 4, bars: 32, level: 1.25, key: 'C natural minor',
      chords: ['C4 Eb4 G4 C5', 'C4 Eb4 Ab4 C5', 'Bb3 Eb4 G4 Bb4', 'Bb3 D4 F4 Bb4', '=1-4', 'C4 F4 Ab4 C5', 'Bb3 D4 G4 Bb4', '=2', '=4', '=1', '=2', '=9', '=10'],
      parts: [
        { role: 'lead', wave: 'p25', vol: 0.045, a: 0.012, sus: 0.7, rel: 0.09, gate: 0.95, vib: [5.5, 8], on: '.xxxxxxx', seq: [
          '-:4 G4:2 C5:2 Eb5:4 D5:2 C5:2', 'Eb5:6 C5:2 Ab4:8', '-:4 G4:2 Bb4:2 Eb5:4 F5:2 G5:2', 'F5:6 D5:2 Bb4:4 -:4',
          '=1', 'Eb5:6 F5:2 G5:8', 'G5:4 F5:2 Eb5:2 Bb4:4 Eb5:4', 'D5:6 C5:2 D5:8',
          'C5:2 C5:2 Ab4:2 C5:2 F5:4 Eb5:4', 'D5:2 D5:2 Bb4:2 D5:2 G5:4 F5:4', 'Eb5:2 Eb5:2 C5:2 Eb5:2 Ab5:4 G5:4', 'Bb5:6 Ab5:2 G5:2 F5:2 D5:4',
          'Eb5:4 D5:2 C5:2 G4:4 C5:4', '=2', '-:4 F4:2 Ab4:2 C5:4 Bb4:2 Ab4:2', 'Bb4:4 G4:8 -:4'] },
        { role: 'arp', wave: 'p125', vol: 0.05, a: 0.002, dur: 0.1, seq: ['0! 2 1 2 3 2 1 2 0! 2 1 2 3 2 1 2', '=1x7', '3! 2 1 0 3 2 1 0 3! 2 1 2 3 2 1 2', '=9x3', '=1x4'] },
        { role: 'arp', wave: 'p125', vol: 0.028, a: 0.002, dur: 0.08, oct: 1, on: '.....xxx', seq: ['- 2 - 1 - 2 - 3 - 2 - 1 - 2 - 3'] },
        { role: 'bass', wave: 'triangle', vol: 0.26, a: 0.004, dur: 0.32, on: 'xxxx.xxx', seq: [
          'C2:6 C2:6 G2:4', 'Ab2:6 Ab2:6 Eb2:4', 'Eb2:6 Eb2:6 Bb2:4', 'Bb2:6 Bb2:6 Bb2:2 D3:2', '=1-4',
          'F2:6 F2:6 C3:4', 'G2:6 G2:6 D3:4', '=2', '=4', '=1', '=2', '=9', 'G2:6 G2:6 G2:2 Bb2:2'] }],
      perc: [
        { nz: 1, type: 'highpass', f0: 9000, dur: 0.03, vol: 0.045, pat: ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.oo'] },
        { type: 'sine', f0: 115, f1: 44, dur: 0.17, vol: 0.2, on: 'xxxx.xxx', pat: ['x.....x.....x...'] }] },

    { id: 'lantern', name: 'Paper Lantern', bpm: 76, beats: 4, div: 4, bars: 16, level: 0.68, key: 'E yo scale (E F# A B C#)',
      chords: ['E3 B3 E4 F#4', 'A3 C#4 E4 A4', '=1', 'B3 E4 F#4 B4', '=1', '=2', 'F#3 C#4 F#4 A4', '=4', '=2', '=7', '=2', '=4', '=1', '=2', '=7', '=1'],
      parts: [
        { role: 'lead', wave: 'flute', vol: 0.075, a: 0.09, sus: 0.85, rel: 0.22, gate: 1, vib: [4.8, 12], seq: [
          'E5:6 F#5:2 A5:8', 'B5:4 A5:4 F#5:8', 'E5:6 F#5:2 A5:4 F#5:4', 'E5:4 C#5:4 B4:8',
          '=1', 'B5:4 C#6:4 B5:8', 'A5:4 F#5:4 A5:4 B5:4', 'F#5:4 E5:12',
          'C#5:2 E5:2 A5:4 F#5:2 E5:2 C#5:4', 'B4:2 C#5:2 F#5:4 E5:2 C#5:2 B4:4', 'C#5:2 E5:2 A5:4 B5:2 A5:2 F#5:4', 'E5:4 F#5:4 B5:8',
          '=1', 'B5:4 A5:4 F#5:4 E5:4', 'C#5:4 E5:4 F#5:6 E5:2', 'E5:12 -:4'] },
        { role: 'arp', wave: 'pluck', vol: 0.085, a: 0.003, dur: 1.3, u: 2, seq: ['0 1 2 3 2 1 2 1'] },
        { role: 'bass', wave: 'triangle', vol: 0.2, a: 0.02, dur: 2.6, seq: ['E2:16', 'A2:16', 'E2:16', 'B2:16', '=1', '=2', 'F#2:16', '=4', '=2', '=7', '=2', '=4', '=1', '=2', 'F#2:8 B2:8', 'E2:16'] }],
      perc: [{ type: 'sine', f0: 2637, dur: 0.9, vol: 0.022, pat: ['x...............', '................', '........x.......', '................'] }] },

    { id: 'cave', name: 'Crystal Cave', bpm: 60, beats: 4, div: 2, bars: 16, level: 0.72, key: 'Eb Lydian',
      chords: ['Eb3 Bb3 D4 G4', 'Eb3 A3 C4 F4', '=1', '=2', '=1', '=2', 'G3 Bb3 D4 F4', 'F3 A3 C4 F4', 'C3 G3 Bb3 Eb4', 'D3 A3 C4 F4', '=1', '=8', '=1', '=2', '=7', '=1'],
      parts: [
        { role: 'lead', wave: 'sine', vol: 0.1, a: 0.004, dur: 2.4, par: [4, 0.12, 0.3], echo: [1, 0.45, 2], seq: [
          'Bb4:2 G5:2 A5:4', 'F5:2 C5:2 A4:4', 'Bb4:2 G5:2 D6:4', 'C6:2 A5:2 F5:4',
          '=1', 'C6:4 A5:2 F5:2', 'G5:2 Bb5:2 D6:2 Bb5:2', 'C6:2 A5:6',
          'Eb5:2 G5:2 Bb5:4', 'F5:2 A5:2 C6:4', 'G5:2 Bb5:2 D6:4', 'C6:2 A5:2 F5:2 C5:2',
          '=1', '=2', 'Bb4:2 D5:2 G5:2 F5:2', 'A5:2 G5:6'] },
        { role: 'pad', wave: 'sine', vol: 0.035, a: 1.3, sus: 0.85, rel: 1.2, gate: 1.12, tones: [1, 2, 3], seq: ['*:8'] },
        { role: 'bass', wave: 'triangle', vol: 0.12, a: 0.6, sus: 0.8, rel: 1, gate: 1.05, oct: -1, seq: ['0:8'] }],
      perc: [{ type: 'sine', f0: 1900, f1: 1150, dur: 0.09, vol: 0.025, pat: ['........', '.....x..', '........', '..x.....'] }] },

    { id: 'tea', name: 'Tea House', bpm: 84, beats: 3, div: 2, bars: 32, level: 1.2, key: 'F major',
      chords: ['F2 A3 C4 F4', '=1', 'G2 Bb3 D4 G4', 'C3 G3 Bb3 E4', '=1', 'D3 A3 D4 F4', '=4', '=1', '=1-4', '=1', '=3', '=4', '=1',
        'Bb2 Bb3 D4 F4', '=17', '=1', '=1', '=6', '=3', '=4', '=4', '=1-8'],
      parts: [
        { role: 'lead', wave: 'box', vol: 0.075, a: 0.003, dur: 1.2, seq: [
          'C5:2 F5:2 A5:2', 'C6:4 A5:2', 'Bb5:2 A5:2 G5:2', 'G5:4 E5:2', '=1', 'D6:4 C6:2', 'Bb5:2 G5:2 E5:2', 'F5:6',
          '=1-3', 'G5:2 A5:2 Bb5:2', 'C6:4 A5:2', 'D6:2 Bb5:2 G5:2', 'A5:2 G5:2 E5:2', 'F5:4 -:2',
          'D5:2 F5:2 Bb5:2', 'D6:4 Bb5:2', 'C6:2 A5:2 F5:2', 'A5:6', 'F5:2 A5:2 D6:2', 'D6:2 Bb5:2 G5:2', 'E5:2 G5:2 Bb5:2', 'C6:4 -:2',
          '=1-4', 'A5:2 C6:2 F6:2', '=6', '=7', '=8'] },
        { role: 'comp', wave: 'triangle', vol: 0.08, a: 0.006, dur: 0.4, tones: [1, 2, 3], seq: ['-:2 *:2 *?:2'] },
        { role: 'bass', wave: 'triangle', vol: 0.24, a: 0.006, dur: 0.9, seq: [
          'F2:6', 'C3:6', 'G2:6', 'C3:6', 'F2:6', 'D3:6', 'C3:6', 'F2:6', '=1-4', 'F2:6', 'G2:6', 'C3:6', 'F2:2 G2:2 A2:2',
          'Bb2:6', 'F3:6', 'F2:6', 'C3:6', 'D3:6', 'G2:6', 'C3:6', 'C3:2 D3:2 E3:2', '=1-8'] }],
      perc: [{ nz: 1, type: 'highpass', f0: 5200, dur: 0.07, vol: 0.03, a: 0.012, pat: ['..x.x.'] }] },

    { id: 'market', name: 'Night Market', bpm: 108, beats: 4, div: 4, bars: 32, level: 1.15, key: 'Bb major pentatonic',
      chords: ['Bb3 D4 F4', 'Bb3 D4 G4', 'Bb3 Eb4 G4', 'A3 C4 F4', '=1', '=2', '=4', '=1', '=3', '=1', '=3', '=4', '=1-4'],
      parts: [
        { role: 'lead', wave: 'kalim', vol: 0.1, a: 0.002, dur: 0.42, seq: [
          'D5:2 F5:2 G5:3 F5:3 D5:2 F5:4', 'G5:3 Bb5:3 G5:2 F5:2 D5:2 -:4', 'C5:2 D5:2 F5:3 G5:3 F5:2 D5:4', 'C5:3 D5:3 C5:2 -:2 F5:2 G5:2 Bb5:2',
          'D6:2 C6:2 Bb5:3 G5:3 F5:2 G5:4', 'Bb5:3 G5:3 F5:2 D5:2 F5:2 -:4', 'C5:2 F5:2 G5:3 F5:3 C5:2 D5:4', 'Bb4:6 -:2 F5:2 D5:2 Bb4:4',
          'G5:2 G5:1 G5:1 Bb5:2 G5:2 F5:4 -:4', 'F5:2 F5:1 F5:1 G5:2 F5:2 D5:4 -:4', 'G5:2 G5:1 G5:1 Bb5:2 C6:2 D6:4 C6:2 Bb5:2', 'C6:6 -:2 F5:2 G5:2 Bb5:2 C6:2',
          'D6:2 Bb5:2 G5:3 F5:3 D5:2 F5:4', '=2', 'C5:2 D5:2 F5:3 G5:3 Bb5:2 C6:4', 'D6:3 C6:3 Bb5:2 G5:2 F5:2 C5:4'] },
        { role: 'comp', wave: 'pluck', vol: 0.055, a: 0.003, dur: 0.13, on: '.xxxxxxx', seq: ['-:2 *:2 -:2 *:2 -:2 *:2 -:2 *:2'] },
        { role: 'arp', wave: 'kalim', vol: 0.05, a: 0.002, dur: 0.3, on: '.....xxx', seq: ['0:3 1:3 2:2 1:3 2:3 1:2'] },
        { role: 'bass', wave: 'triangle', vol: 0.24, a: 0.004, dur: 0.3, on: 'xxxx.xxx', seq: [
          'Bb2:4 -:2 Bb3:2 F3:4 Bb3:2 F3:2', 'G2:4 -:2 G3:2 D3:4 G3:2 D3:2', 'Eb2:4 -:2 Eb3:2 Bb2:4 Eb3:2 Bb2:2', 'F2:4 -:2 F3:2 C3:4 F3:2 C3:2',
          '=1', '=2', '=4', '=1', '=3', '=1', '=3', '=4', '=1-4'] }],
      perc: [
        { nz: 1, type: 'highpass', f0: 6500, dur: 0.05, vol: 0.04, a: 0.012, pat: ['x.x.X.xox.x.X.xo'] },
        { type: 'triangle', f0: 900, f1: 820, dur: 0.06, vol: 0.07, on: '.xxxxxxx', pat: ['x..x..x...x.x...'] },
        { type: 'sine', f0: 120, f1: 46, dur: 0.15, vol: 0.22, on: 'xxxx.xxx', pat: ['x.......x.......'] }] },

    { id: 'chip', name: 'Comet Chip', bpm: 118, beats: 4, div: 4, bars: 32, level: 1.35, key: 'G major',
      chords: ['G3 B3 D4', 'F#3 A3 D4', 'G3 B3 E4', 'G3 C4 E4', '=1', '=2', '=4', '=2', '=3', '=4', '=1', '=2', '=3', '=4', '=2', '=2'],
      parts: [
        { role: 'lead', wave: 'p25', vol: 0.04, a: 0.004, sus: 0.7, rel: 0.05, gate: 0.85, vib: [6.5, 7], seq: [
          'D5:2 G5:2 B5:2 G5:2 A5:3 B5:3 D6:2', 'A5:4 F#5:2 D5:2 F#5:3 A5:3 F#5:2', 'G5:2 E5:2 G5:2 B5:2 A5:3 G5:3 E5:2', 'G5:4 E5:2 C5:2 E5:2 G5:2 A5:2 B5:2',
          'D6:3 B5:3 G5:2 B5:2 D6:2 B5:2 G5:2', 'A5:3 F#5:3 D5:2 A5:4 -:2 A5:2', 'G5:2 G5:2 E5:2 G5:2 C6:4 B5:2 A5:2', 'A5:6 F#5:2 A5:2 D6:4 -:2',
          'E5:2 -:2 E5:2 G5:2 B5:4 A5:2 G5:2', 'E5:2 -:2 E5:2 G5:2 C6:4 B5:2 G5:2', 'D5:2 -:2 D5:2 G5:2 B5:4 D6:2 B5:2', 'A5:4 F#5:4 D5:4 F#5:2 A5:2',
          '=9', 'E5:2 -:2 E5:2 G5:2 C6:4 D6:2 E6:2', 'F#6:3 E6:3 D6:2 A5:2 D6:2 F#6:4', 'E6:2 D6:2 B5:2 A5:2 F#5:2 A5:2 D5:4'] },
        { role: 'arp', wave: 'p125', vol: 0.03, a: 0.003, sus: 0.75, rel: 0.04, gate: 0.86, oct: 1, tones: [0, 1, 2, 3], roll: 26, on: '.xxxxxxx', seq: ['*:6 *:6 *:4', '*:6 *:6 *:2 *:2'] },
        { role: 'bass', wave: 'p50', vol: 0.07, a: 0.003, dur: 0.17, u: 2, seq: [
          'G2 G3 G2 G3 G2 G3 G2 G3', 'D2 D3 D2 D3 D2 D3 D2 D3', 'E2 E3 E2 E3 E2 E3 E2 E3', 'C2 C3 C2 C3 C2 C3 C2 C3',
          '=1', '=2', '=4', '=2', '=3', '=4', '=1', '=2', '=3', '=4', '=2', 'D2 D3 D2 D3 D2 D2 E2 F#2'] }],
      perc: [
        { type: 'triangle', f0: 160, f1: 45, dur: 0.11, vol: 0.24, on: 'xxxx.xxx', pat: ['x.......x.x.....'] },
        { nz: 1, type: 'bandpass', f0: 1900, q: 0.6, dur: 0.12, vol: 0.15, on: 'xxxx.xxx', pat: ['....x.......x...', '=1x6', '....x.......xxxx', '=1x7', '....x...x.x.xxxx'] },
        { nz: 1, type: 'highpass', f0: 9500, dur: 0.03, vol: 0.045, pat: ['..x...x...x...x.'] }] },

    { id: 'orbit', name: 'Low Orbit', bpm: 90, beats: 4, div: 2, swing: 0.33, bars: 32, level: 0.8, key: 'B Dorian',
      chords: ['A3 D4 F#4', 'G#3 D4 F#4', '=1', '=2', '=1', '=2', 'A3 C#4 F#4', 'G#3 B3 E4', '=7', '=2', 'A3 C#4 E4', '=2', '=1', '=2', '=8', '=11'],
      parts: [
        { role: 'lead', wave: 'triangle', vol: 0.075, a: 0.03, sus: 0.8, rel: 0.12, gate: 0.92, vib: [5, 9], seq: [
          '-:1 F#5:1 A5:2 B5:1 A5:1 F#5:2', 'G#5:3 F#5:1 E5:4', '-:1 D5:1 F#5:2 A5:1 F#5:1 D5:2', 'E5:3 D5:1 B4:2 -:2',
          '-:1 F#5:1 A5:2 B5:1 C#6:1 D6:2', 'B5:3 G#5:1 E5:2 -:2', 'F#5:2 A5:1 F#5:1 C#6:3 A5:1', 'G#5:3 E5:1 C#5:4',
          'A5:2 F#5:1 D5:1 -:1 F#5:1 A5:2', 'G#5:2 E5:1 B4:1 -:1 E5:1 G#5:2', 'A5:2 C#6:1 A5:1 -:1 F#5:1 E5:2', 'D5:1 E5:1 G#5:2 B5:4',
          '=1', 'G#5:3 F#5:1 E5:2 D5:2', 'E5:1 G#5:1 B5:2 G#5:1 E5:1 C#5:2', 'C#5:3 E5:1 F#5:4',
          'B4:1 D5:1 F#5:1 A5:1 G#5:2 F#5:2', 'E5:2 -:1 G#5:1 B5:2 D6:2', 'C#6:1 B5:1 A5:1 F#5:1 D5:2 -:2', '-:1 E5:1 G#5:1 B5:1 A5:1 G#5:1 E5:2',
          'F#5:3 D5:1 B4:2 D5:2', 'E5:1 F#5:1 G#5:1 B5:1 D6:3 B5:1', 'A5:2 F#5:2 D5:1 E5:1 F#5:2', 'E5:3 C#5:1 B4:2 -:2',
          '-:1 A5:1 C#6:2 A5:1 F#5:1 A5:2', '-:1 G#5:1 B5:2 G#5:1 E5:1 G#5:2', 'A5:1 C#6:1 E6:2 C#6:1 A5:1 F#5:2', 'G#5:2 B5:1 G#5:1 E5:2 D5:2',
          '=1', '=14', '=15', 'C#5:3 E5:1 F#5:2 -:2'] },
        { role: 'comp', wave: 'flute', vol: 0.08, a: 0.005, dur: 0.9, seq: ['*:3 *:2 -:3', '-:2 *:3 -:3'] },
        { role: 'bass', wave: 'pluck', vol: 0.2, a: 0.008, dur: 0.62, seq: [
          'B2:2 D3:2 E3:2 F#3:2', 'E3:2 D3:2 C#3:2 A2:2', 'B2:2 A2:2 F#2:2 A2:2', 'E2:2 G#2:2 B2:2 C#3:2',
          'B2:2 D3:2 F#3:2 D3:2', 'E3:2 D3:2 B2:2 C#3:2', 'D3:2 F#3:2 E3:2 D3:2', 'C#3:2 E3:2 G#2:2 C#3:2',
          'D3:2 E3:2 F#3:2 D3:2', 'E3:2 B2:2 E3:2 G#3:2', 'F#3:2 C#3:2 A2:2 F#2:2', 'E2:2 G#2:2 B2:2 A2:2',
          '=1', 'E3:2 D3:2 C#3:2 B2:2', 'C#3:2 B2:2 G#2:2 E2:2', 'F#2:2 A2:2 C#3:2 A2:2'] }],
      perc: [{ nz: 1, type: 'highpass', f0: 6800, dur: 0.15, vol: 0.035, a: 0.008, pat: ['x.Xox.Xo'] }] },

    { id: 'focus', name: 'Deep Focus', bpm: 54, beats: 4, div: 2, bars: 16, level: 0.72, key: 'Ab major over drones',
      chords: ['Ab2 Eb3 C4', '=1x3', 'F2 C3 Ab3', '=5x3', 'Db3 Ab3 F4', '=9', 'Eb3 Bb3 Db4', '=11', '=1x4'],
      parts: [
        { role: 'lead', wave: 'sine', vol: 0.075, a: 0.4, sus: 0.6, rel: 2, gate: 1.25, vib: [4, 5], par: [2, 0.1, 0.5], seq: [
          'Eb5:8', '-:4 C5:4', 'Bb4:8', '-:8', 'Eb5:8', '-:4 F5:4', 'C5:8', '-:6 Bb4:2',
          'Ab5:8', '-:2 F5:6', 'Eb5:4 Db5:4', 'Bb4:8', '=1', '=2', 'Bb4:8', 'Ab4:6 -:2'] },
        { role: 'pad', wave: 'sine', vol: 0.06, a: 1.6, sus: 0.9, rel: 1.5, gate: 1.12, tones: [1, 2], seq: ['*:8'] },
        { role: 'bass', wave: 'triangle', vol: 0.13, a: 1.2, sus: 0.9, rel: 1.3, gate: 1.1, seq: ['0:8'] }],
      perc: [] },

    { id: 'last', name: 'Last Pair', bpm: 112, beats: 4, div: 4, bars: 32, level: 1, key: 'E major',
      chords: ['G#3 B3 E4', 'A3 C#4 E4', 'G#3 C#4 E4', 'F#3 B3 D#4', '=1-4', '=2', '=4', 'G#3 B3 D#4', '=3', '=2', '=4', '=1', '=4'],
      parts: [
        { role: 'lead', wave: 'brass', vol: 0.06, a: 0.015, sus: 0.8, rel: 0.08, gate: 0.92, vib: [5.5, 7], seq: [
          'B4:4 G#4:2 B4:2 E5:6 D#5:2', 'C#5:6 B4:2 A4:4 C#5:4', '=1', 'D#5:6 C#5:2 B4:4 F#4:4',
          '=1', 'C#5:6 E5:2 F#5:4 E5:4', 'E5:4 C#5:2 E5:2 G#4:4 C#5:4', 'B4:8 -:2 B4:2 C#5:2 D#5:2',
          'E5:3 E5:3 C#5:2 A4:4 C#5:4', 'D#5:3 D#5:3 B4:2 F#4:4 B4:4', 'B4:3 B4:3 G#4:2 D#4:4 G#4:4', 'E4:2 G#4:2 C#5:4 B4:4 G#4:4',
          '=9', 'D#5:3 D#5:3 F#5:2 D#5:4 B4:4', 'E5:8 B4:4 G#4:4', 'F#4:4 B4:4 D#5:4 F#5:4'] },
        { role: 'comp', wave: 'koto', vol: 0.045, a: 0.002, dur: 0.2, on: '.xxxxxxx', seq: ['*:3 *:3 *:2 *:3 *:3 *:2'] },
        { role: 'arp', wave: 'box', vol: 0.03, a: 0.002, dur: 0.25, oct: 1, u: 2, on: '.....xxx', seq: ['0 2 1 2 0^ 2 1 2'] },
        { role: 'bass', wave: 'reed', vol: 0.15, a: 0.004, dur: 0.22, u: 2, on: 'xxxx.xxx', seq: [
          'E2 E2 E2 E2 E2 E2 E2 E3', 'A2 A2 A2 A2 A2 A2 A2 A3', 'C#3 C#3 C#3 C#3 C#3 C#3 C#3 G#2', 'B2 B2 B2 B2 B2 B2 B2 F#2',
          '=1-4', '=2', '=4', 'G#2 G#2 G#2 G#2 G#2 G#2 G#2 D#3', '=3', '=2', '=4', '=1', '=4'] }],
      perc: [
        { type: 'sine', f0: 125, f1: 45, dur: 0.16, vol: 0.24, on: 'xxxx.xxx', pat: ['x...x...x...x...'] },
        { nz: 1, type: 'highpass', f0: 8500, dur: 0.05, vol: 0.045, on: '.xxxxxxx', pat: ['..x...x...x...x.'] },
        { nz: 1, type: 'bandpass', f0: 1400, q: 0.9, dur: 0.11, vol: 0.11, on: '.xxx.xxx', pat: ['....x.......x...'] }] },
  ];
  A.trackList = () => A.tracks.map((t) => ({ id: t.id, name: t.name }));

  /* compile the bar strings once per track into per-step events */
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, TOK = /^(-|\*|[A-G][#b]?\d|\d)([\^v]*)([!?%]*)(?::(\d+))?$/, REP = /^=(\d+)(?:-(\d+))?(?:x(\d+))?$/;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12), midi = (s) => SEMI[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12 * (+s[s.length - 1] + 1);
  const unroll = (seq) => { const out = []; for (const b of seq) { const r = REP.exec(b); if (!r) out.push(b); else for (let k = +(r[3] || 1); k--;) for (let i = +r[1]; i <= +(r[2] || r[1]); i++) out.push(out[i - 1] || ''); } return out; };
  function barEvents(str, spb, u) {
    const ev = new Array(spb); let s = 0;
    for (const w of str.split(' ')) {
      const r = TOK.exec(w); if (!r) continue;
      const k = r[1], len = +(r[4] || 1) * u;
      if (k !== '-' && s < spb) ev[s] = { all: k === '*', m: k.length > 1 ? midi(k) : undefined, d: +k, up: 12 * (r[2].split('^').length - r[2].split('v').length), len, v: r[3].indexOf('!') >= 0 ? 1.3 : r[3].indexOf('?') >= 0 ? 0.7 : 1, fill: r[3].indexOf('%') >= 0 };
      s += len;
    }
    return ev;
  }
  const book = {};
  const compile = (tr) => book[tr.id] || (book[tr.id] = { spb: tr.beats * tr.div, ch: unroll(tr.chords).map((c) => c.split(' ').map(midi)),
    parts: tr.parts.map((p) => ({ p, ev: unroll(p.seq).map((b) => barEvents(b, tr.beats * tr.div, p.u || 1)) })), perc: (tr.perc || []).map((p) => ({ p, ev: unroll(p.pat) })) });

  const M = { on: false, mode: 'off', tr: null, c: null, bus: null, step: 0, next: 0, q: [], last: '', timer: 0 };
  function schedStep(t, s) {
    const tr = M.tr, c = M.c, bar = (s / c.spb) | 0, st = s % c.spb, sd = 60 / tr.bpm / tr.div, play = M.mode === 'play', ch = c.ch[bar % c.ch.length];
    const live = (p) => !p.on || p.on[(bar >> 2) % p.on.length] !== '.', deg = (i) => ch[i % ch.length] + 12 * ((i / ch.length) | 0);
    if (tr.swing && (st & 1)) t += tr.swing * sd;
    for (const { p, ev } of c.parts) {
      const e = ev[bar % ev.length][st];
      if (!e || !live(p) || (e.fill && !(play && Math.random() < 0.5))) continue;
      const dur = p.dur || e.len * sd * (p.gate || 0.9), vol = p.vol * e.v;
      const fq = (e.all ? (p.tones || [0, 1, 2]).map(deg) : [e.m !== undefined ? e.m : deg(e.d)]).map((m) => mtof(m + e.up + 12 * (p.oct || 0))), roll = p.roll && e.all ? [p.roll].concat(fq) : undefined;
      (roll ? fq.slice(0, 1) : fq).forEach((f, i) => {
        const o = { type: p.wave, f0: f, roll, dur, vol, attack: p.a, sus: p.sus, rel: p.rel, vib: p.vib, bend: p.bend, bus: M.bus, at: t + i * (p.strum || 0), mus: 1 };
        tone(o);
        if (p.par) tone({ type: 'sine', f0: o.f0 * p.par[0], dur: dur * p.par[2], vol: vol * p.par[1], attack: p.a, bus: M.bus, at: o.at, mus: 1 });
        if (p.echo) for (let k = 1; k <= p.echo[2]; k++) M.q.push(Object.assign({}, o, { at: o.at + k * p.echo[0] * sd * tr.div, vol: vol * Math.pow(p.echo[1], k), dur: dur * 0.7 }));
      });
    }
    for (const { p, ev } of c.perc) {
      const x = ev[bar % ev.length][st], k = x === 'X' ? 1.5 : x === 'x' ? 1 : x === 'o' ? 0.5 : 0;
      if (k && live(p)) (p.nz ? noise : tone)({ type: p.type, f0: p.f0, f1: p.f1, q: p.q, dur: p.dur, vol: p.vol * k, attack: p.a, bus: M.bus, at: t, mus: 1 });
    }
  }
  function scheduler() {
    if (!M.on || !A.ready || A.ctx.state !== 'running') return;
    const tr = M.tr, now = A.ctx.currentTime, sd = 60 / tr.bpm / tr.div / (M.mode === 'play' && tr.lift || 1);
    if (M.next < now - 0.25) M.next = now + 0.05;
    while (M.next < now + 0.14) { schedStep(M.next, M.step); M.next += sd; M.step = (M.step + 1) % (M.c.spb * tr.bars); }
    /* echoes wait here until they are due, so they only count as voices while they sound */
    if (M.q.length) M.q = M.q.filter((o) => { if (o.at > now + 0.14) return true; if (o.at > now - 0.05) tone(o); return false; });
  }
  const level = () => (M.tr.level || 1) * (M.mode === 'title' ? 0.8 : 1);
  function fade(tc) { const b = M.bus; if (!b) return; M.bus = null; M.q.length = 0; b.gain.setTargetAtTime(0, A.ctx.currentTime, tc); setTimeout(() => b.disconnect(), tc * 8000 + 200); }
  /* the old track fades out fast on its own bus, the new one starts from bar 1 on a fresh bus */
  function begin(tr, mode) {
    const ctx = A.ctx, now = ctx.currentTime;
    fade(0.06);
    M.tr = tr; M.c = compile(tr); M.mode = mode; M.step = 0; M.next = now + 0.1; M.on = true;
    M.bus = ctx.createGain(); M.bus.gain.setValueAtTime(0, now); M.bus.gain.setTargetAtTime(level(), now, 0.04); M.bus.connect(musicBus);
    if (mode === 'play') M.last = tr.id;
    if (!M.timer) M.timer = setInterval(scheduler, 30);
  }
  const byId = (id) => A.tracks.find((t) => t.id === id);
  /* the saved choice, or a random track that is not the one the last board had (the title loop in between does not count) */
  function choose() { const T = A.tracks, f = byId(S.track); if (f) return f; let tr; do { tr = T[(Math.random() * T.length) | 0]; } while (T.length > 1 && tr.id === M.last); return tr; }
  /** mode: 'off' | 'title' | 'play'. opts.fresh = a new board: pick a track (S.track) and start it from bar 1 */
  A.music = function (mode, opts) {
    if (!A.ready) return;
    if (mode === 'off') { M.on = false; M.mode = 'off'; fade(0.3); return; }
    if (mode === 'title') { if (M.on && M.tr === A.tracks[0]) { M.mode = mode; M.bus.gain.setTargetAtTime(level(), A.ctx.currentTime, 0.3); } else begin(A.tracks[0], mode); return; }
    if (M.on && M.mode === 'play' && !(opts && opts.fresh)) return;
    begin(choose(), 'play');
  };
  A.trackName = () => (M.on && M.tr ? M.tr.name : '');
  /** skip to the following track now (also wakes a suspended context, as in the pause menu); returns its name */
  A.nextTrack = function () {
    A.resume(); if (!A.ready) return '';
    const tr = A.tracks[(A.tracks.indexOf(M.tr) + 1) % A.tracks.length];
    begin(tr, M.mode === 'off' ? 'play' : M.mode); return tr.name;
  };
  /** apply the Music setting now: a track id switches to it during a board, 'shuffle' lets the current track finish the board */
  A.setTrack = function (id) {
    if (id !== undefined) S.track = byId(id) ? id : 'shuffle';
    const tr = byId(S.track);
    if (!A.ready || M.mode !== 'play' || !tr || tr === M.tr) return;
    A.resume(); begin(tr, 'play');
  };
  G.audio = A;
})((window.SGS = window.SGS || {}));
