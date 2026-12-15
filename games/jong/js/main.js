/* Boot, frame loop, attract-mode demo behind the title, pause / restart / results flow, tile-style and music-track switching, adaptive render quality. */
(function (G) {
  'use strict';
  const S = G.settings, g = G.game, R = G.render, I = G.input;
  const M = { mode: 'title', time: 0, opts: null };
  G.main = M;
  const $ = (id) => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d'), params = new URLSearchParams(location.search);
  /* room the DOM leaves for the board: the HUD on top; the power bar, the helper buttons and a strip for the aiming prompt below */
  function insets() {
    const on = document.body.classList.contains('in-game'), hh = $('hud').offsetHeight, fh = $('foot').offsetHeight;
    document.body.style.setProperty('--foot', (on ? fh : 0) + 'px');
    if (on && !hh && !fh) return; // not laid out: keep the last values
    R.inset.t = on ? hh + 4 : 8; R.inset.b = on ? fh + 12 : 8;
  }
  function resize() { insets(); R.resize(canvas); }
  window.addEventListener('resize', resize);
  M.rebuild = resize;
  const setHud = (on) => { document.body.classList.toggle('in-game', on); insets(); if (R.layout) R.setLayout(R.layout); };
  /* "now playing" toast; retries once when the audio was not ready yet */
  function sayTrack(retry) {
    const A = G.audio, n = A && A.trackName ? A.trackName() : '';
    if (n) { if (G.ui) G.ui.toast('♪ ' + n); } else if (retry) setTimeout(() => { if (M.mode === 'play') sayTrack(false); }, 1000);
  }
  M.start = function (opts) {
    if (G.audio) G.audio.resume();
    M.opts = opts; M.mode = 'play'; if (G.ui) G.ui.hideAll(); setHud(true); I.last = G.ui && G.ui.via === 'pad' ? 'pad' : 'mouse';
    g.start(opts); if (I.last === 'pad') g.useCursor = true; // a board picked with the gamepad shows its cursor ring at once
    G.hud.setup(g);
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.innerHeight > window.innerWidth * 1.2 && window.innerWidth >= 600 && !M.hinted) {
      M.hinted = true; if (G.ui) G.ui.toast('Tiles are bigger in landscape - rotate your tablet'); setTimeout(() => { if (M.mode === 'play') sayTrack(false); }, 3400);
    } else sayTrack(true);
  };
  M.restart = function () { if (M.opts) M.start(M.opts); };
  M.startDemo = function () {
    if (M.mode !== 'title') return;
    setHud(false); const l = G.layouts[Math.floor(Math.random() * G.layouts.length)]; g.start({ layout: l.id, mode: 'zen', demo: true });
  };
  M.pause = function () { if (M.mode !== 'play' || g.state === 'won' || g.state === 'lost') return; M.mode = 'pause'; if (G.audio) G.audio.suspend(); if (G.ui) G.ui.show('pause'); };
  M.resume = function () { if (M.mode !== 'pause') return; M.mode = 'play'; if (G.audio) G.audio.resumeAll(); if (G.ui) G.ui.hideAll(); };
  M.quit = function (to) {
    if (G.audio) { G.audio.resumeAll(); G.audio.music('title'); }
    M.mode = 'title'; M.startDemo(); if (G.ui) { G.ui.stack = []; G.ui.show(to || 'title'); }
  };
  M.onResult = function (res) {
    M.mode = 'over'; if (G.audio) G.audio.music('title');
    if (res.win) { G.progress.clear(res.mode, res.layout.id, res.time); }
    if (G.ui) G.ui.showResults(res);
  };
  /* a new tile style was chosen (also mid-game, from Pause > Settings): new sprites, thumbnails and previews; the cursor stays where it was */
  M.restyle = function () {
    if (R.restyle) R.restyle(); else if (R.layout) R.setLayout(R.layout);
    if (G.ui && G.ui.restyle) G.ui.restyle();
    if (g.L && g.syncCursor) g.syncCursor();
  };
  /* pause menu: jump to the following track. Pausing suspended the audio context, so wake it or the new track would be silent in that menu. */
  M.nextTrack = function () {
    const A = G.audio; if (!A || !A.nextTrack) return;
    A.resume(); const n = A.nextTrack() || (A.trackName ? A.trackName() : '');
    if (G.ui) { G.ui.trackLabel(n); if (n) G.ui.toast('♪ ' + n); }
  };
  let last = 0, slow = 0, musicOn = false, hudT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 10.5) return;
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 1 / 60; if (dt > 0.05) dt = 0.05;
    M.time += dt;
    if (M.mode === 'play') { I.poll(dt); g.update(dt); } else if (M.mode === 'over' || M.mode === 'title') g.update(dt);
    if (G.ui) G.ui.padNav(dt);
    const t0 = performance.now(); R.draw(ctx, g, M.time, dt); const ft = performance.now() - t0;
    slow = ft > 22 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 80 && S.quality > 0.6) { S.quality = Math.max(0.6, S.quality - 0.1); slow = 0; resize(); }
    hudT -= dt; if (hudT <= 0 && document.body.classList.contains('in-game')) { hudT = 0.1; G.hud.update(g); }
  }
  /* first gesture: start the music. A game that is already running keeps the track it picked ('play' without fresh never re-picks). */
  const kick = () => { if (!G.audio) return; G.audio.resume(); if (!musicOn && G.audio.ready) { musicOn = true; G.audio.music(M.mode === 'play' || M.mode === 'pause' ? 'play' : 'title'); } };
  window.addEventListener('pointerdown', kick); window.addEventListener('keydown', kick);
  /* a hidden tab is always silent (the title screen and Pause > NEXT TRACK keep the audio awake, and a throttled timer would chop it) */
  document.addEventListener('visibilitychange', () => { if (document.hidden) { M.pause(); if (G.audio) G.audio.suspend(); } else if (G.audio && M.mode !== 'pause') G.audio.resumeAll(); });
  window.addEventListener('blur', () => M.pause());
  M.boot = function () {
    resize(); if (G.ui) G.ui.init(); G.hud.init();
    M.startDemo(); if (G.ui) G.ui.show('title');
    const p = params.get('play');
    if (p) M.start({ layout: p, mode: params.get('mode') === 'timed' ? 'timed' : 'zen' });
    requestAnimationFrame((t) => { last = t; frame(t); });
  };
})((window.SGS = window.SGS || {}));
