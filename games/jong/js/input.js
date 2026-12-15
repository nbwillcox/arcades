/* Mouse and touch pick tiles and aim power-ups; the keyboard and a gamepad move a grid cursor one tile per press. */
(function (G) {
  'use strict';
  const g = G.game, R = G.render, S = G.settings, P = G.C.PAD;
  const I = { last: 'mouse', prev: {}, rep: { t: 0, d: '' }, stick: '', tap: '', mx: -1, my: -1, rc: 0, tPoll: 0 };
  G.input = I;
  const canvas = document.getElementById('game');
  const dev = (e) => [e.clientX * R.W / window.innerWidth, e.clientY * R.H / window.innerHeight];
  const playing = () => G.main.mode === 'play' && !(G.ui && G.ui.isOpen());
  const sfx = (n) => { const A = G.audio; if (A && A.sfx && A.sfx[n]) A.sfx[n](); };
  /* point the power-up aim at the tile under the pointer, or at the empty cell there */
  const aimAt = (i, x, y) => { if (i >= 0) g.aimTile(i); else if (R.cellAt) { const c = R.cellAt(x, y); g.setAim(c.x, c.y); } };
  /* I.last also follows presses on the HUD and the power bar, so their hints suit the device in use */
  window.addEventListener('pointerdown', (e) => { g.cursorPref = false; if (playing()) I.last = e.pointerType || 'mouse'; }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !playing()) return;
    /* only a real move hands control back to the mouse (browsers also send moves after a layout change) */
    if (e.clientX === I.mx && e.clientY === I.my) return; I.mx = e.clientX; I.my = e.clientY;
    const [x, y] = dev(e), i = R.hit(g, x, y); g.useCursor = g.cursorPref = false; I.last = e.pointerType === 'pen' ? 'pen' : 'mouse'; g.hover = i; if (i >= 0) g.lastHover = i;
    aimAt(i, x, y);
    R.setPointer((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
    canvas.style.cursor = g.armed ? 'crosshair' : i >= 0 && g.freeSet[i] ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch') return; g.hover = -1; g.setAim(null); I.mx = I.my = -1; });
  canvas.addEventListener('pointerdown', (e) => {
    if (!playing()) return;
    if (e.button === 2) { I.rc = performance.now(); g.cancel(); return; }
    if (e.button > 0) return;
    if (G.audio) G.audio.resume();
    const [x, y] = dev(e), i = R.hit(g, x, y), touch = e.pointerType === 'touch'; g.useCursor = false; I.last = e.pointerType || 'mouse'; I.mx = e.clientX; I.my = e.clientY;
    if (!touch) g.hover = i; if (i >= 0) g.lastHover = i;
    if (g.armed) {
      /* armed: the click fires at the aimed cell. A finger cannot hover, so the first tap shows the preview and a second tap on it fires */
      aimAt(i, x, y); const p = g.preview, sig = p && p.ok ? g.armN + '|' + p.main.join(',') + '|' + p.extra.join(',') : '';
      if (touch && sig && sig !== I.tap) { I.tap = sig; sfx('blip'); g.note('TAP AGAIN TO FIRE'); }
      else { I.tap = ''; g.pickCell(g.aim.x, g.aim.y); }
    } else {
      I.tap = ''; if (touch) g.setAim(null);
      if (i >= 0) g.pick(i); else if (g.sel >= 0 && g.canAct()) { g.sel = -1; sfx('drop'); }
    }
    e.preventDefault();
  });
  /* right-click: put the armed power-up away, else drop the selection (a long press with a finger must not undo the tap it started with) */
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); if (playing() && I.last !== 'touch' && performance.now() - I.rc > 400) g.cancel(); });
  const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
  const NUM = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 };
  window.addEventListener('keydown', (e) => {
    const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (!playing()) { if (G.main.mode === 'pause' && (e.code === 'KeyP' || e.code === 'Escape') && !G.ui.isOpen()) G.main.resume(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code, d = DIR[c], once = !e.repeat; let used = true;
    if (d) { I.last = 'kbd'; g.moveCursor(d[0], d[1]); }
    else if (c === 'Enter' || c === 'Space') { if (once) { I.last = 'kbd'; g.pickCursor(); } }
    else if (c in NUM) { if (once) g.arm(g.POWERS[NUM[c]]); }
    else if (c === 'KeyH') { if (once) g.useHint(); }
    else if (c === 'KeyU' || c === 'KeyZ' || c === 'Backspace') { if (once) g.undo(); }
    else if (c === 'KeyX') { if (once) g.shuffle(false); }
    /* Esc cancels first; with nothing to cancel it pauses (and the pause menu must not see the same key press and resume) */
    else if (c === 'Escape') { if (once && !g.cancel()) { G.main.pause(); e.stopImmediatePropagation(); } }
    else if (c === 'KeyP') G.main.pause();
    else if (c === 'KeyR') { if (once) G.main.restart(); }
    else if (c === 'KeyQ') g.cancel();
    else used = false;
    if (!used) return;
    /* a focused HUD button must not also fire on Enter / Space */
    if (t === 'BUTTON' && (c === 'Enter' || c === 'Space')) e.target.blur();
    if (t !== 'BUTTON' || c.indexOf('Arrow') === 0 || c === 'Enter' || c === 'Space') e.preventDefault();
  });
  /* gamepad: D-pad or left stick moves the cursor (the D-pad wins), A pick / confirm, B cancel, X hint, Y undo, LB next power-up, RT arm it, RB shuffle, Start pause */
  const VEC = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
  I.poll = function (dt) {
    if (!S.gamepad || !navigator.getGamepads || !playing()) return;
    /* first poll after a menu or a pause: whatever is still held does not count as a new press */
    const t = performance.now(), gap = t - I.tPoll > 250; I.tPoll = t;
    /* no pad yet: browsers only reveal one on its first press, and that press must count */
    const pad = [...navigator.getGamepads()].find((p) => p && p.connected); if (!pad) { I.prev = {}; I.rep.d = ''; I.stick = ''; return; }
    const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed), ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, rt = pad.buttons[7];
    const now = { a: b(0), b: b(1), x: b(2), y: b(3), lb: b(4), rb: b(5), rt: !!rt && (rt.pressed || rt.value > 0.5), st: b(9) };
    /* stick: dominant axis (the held axis wins near the diagonal), engage above ON, let go below OFF */
    let hx = Math.abs(ax), hy = Math.abs(ay); if (I.stick === 'l' || I.stick === 'r') hx *= 1.3; else if (I.stick) hy *= 1.3;
    const horiz = hx >= hy, mag = horiz ? Math.abs(ax) : Math.abs(ay), cand = horiz ? (ax < 0 ? 'l' : 'r') : (ay < 0 ? 'u' : 'd');
    if (mag > P.ON) I.stick = cand; else if (mag < P.OFF || cand !== I.stick) I.stick = '';
    const dir = b(14) ? 'l' : b(15) ? 'r' : b(12) ? 'u' : b(13) ? 'd' : I.stick;
    if (gap) { I.prev = now; I.rep.d = dir; I.rep.t = P.DELAY; return; }
    const edge = (k) => now[k] && !I.prev[k], go = () => { const v = VEC[dir]; I.last = 'pad'; g.moveCursor(v[0], v[1]); };
    if (dir && dir !== I.rep.d) { I.rep.d = dir; I.rep.t = P.DELAY; go(); }
    else if (dir) { I.rep.t -= dt; if (I.rep.t <= 0) { I.rep.t = Math.max(0, I.rep.t + P.REPEAT); go(); } }
    else I.rep.d = '';
    for (const k in now) if (edge(k)) I.last = 'pad';
    if (edge('a')) g.pickCursor();
    if (edge('b')) g.cancel();
    if (edge('x')) g.useHint(); if (edge('y')) g.undo();
    if (edge('lb')) g.cyclePower(1); if (edge('rt')) g.armSelected(); if (edge('rb')) g.shuffle(false);
    const start = edge('st'); I.prev = now; if (start) G.main.pause();
  };
})((window.SGS = window.SGS || {}));
