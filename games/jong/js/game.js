/* Game state and rules glue: deal, grid cursor, pick / match, combo and score, power-ups, hint / undo / shuffle (with Timed penalties), dead-end detection, the automatic clear, win / lose, effects. */
(function (G) {
  'use strict';
  const K = G.core, R = G.render, GL = G.glass, S = G.settings, U = G.U, C = G.C;
  const COST = C.COST, TM = C.TIMED, PW = C.POWER;
  const POWERS = ['bomb', 'lightning', 'magnet', 'laser', 'lens'], PNAME = { bomb: 'Bomb', lightning: 'Lightning', magnet: 'Magnet', laser: 'Laser', lens: 'Time Lens' };
  const ZCOL = { bomb: '255,170,70', lightning: '170,215,255', magnet: '255,120,210', laser: '255,70,95', lens: '120,235,255', extra: '255,226,122' };
  const zero = () => ({ bomb: 0, lightning: 0, magnet: 0, laser: 0, lens: 0 });
  const g = { L: null, layout: null, mode: 'zen', state: 'none', demo: false, cx: 0, cy: 0, cur: -1, sel: -1, hover: -1, lastHover: -1, active: -1, useCursor: false,
    cursorPref: false, pw: zero(), pwUsed: zero(), armed: null, pwSel: 0, aim: { x: 0, y: 0 }, preview: null, lensT: 0, lensSet: [], freezeT: 0, zaps: [], auto: false, stack: [] };
  G.game = g;
  g.COST = COST; g.POWERS = POWERS; g.PNAME = PNAME;
  let aimOn = false;
  const snd = (name, a) => { const A = G.audio; if (!g.demo && A && A.sfx && A.sfx[name]) A.sfx[name](a); };
  const rgbs = (c) => c[0] + ',' + c[1] + ',' + c[2];
  const tint = (f) => { const st = G.styles && G.styles.cur && G.styles.cur(); return (st && st.tint && st.tint(f)) || [160, 230, 255]; };
  const resetFx = () => { g.shards = []; g.sparks = []; g.rings = []; g.beams = []; g.pops = []; g.banners = []; g.zaps = []; g.shakeA = 0; g.flashA = 0; g.pulse = 0; };
  g.start = function (o) {
    let lay = G.layoutById(o.layout);
    /* tall screens (phones held upright) get the board turned on its side so the tiles come out bigger */
    if (!o.demo && window.innerHeight > window.innerWidth * 1.15 && lay.w > lay.h * 1.12) lay = Object.assign({}, lay, { tiles: lay.tiles.map((t) => [t[1], t[0], t[2]]), w: lay.h, h: lay.w });
    const L = K.build(lay.tiles), d = K.deal(L, undefined, lay.nfaces) || K.deal(L);
    g.layout = lay; g.L = L; g.mode = o.mode || 'zen'; g.demo = !!o.demo; g.faces = d.faces.slice(); g.alive = new Array(L.n).fill(true);
    g.n = L.n; g.left = L.n; g.sel = -1; g.hover = -1; g.lastHover = -1; g.active = -1; g.hint = null; g.stack = []; g.shuf = null; g.useCursor = !g.demo && !!g.cursorPref; g.showMatches = false;
    g.time = 0; g.score = 0; g.combo = 0; g.comboT = 0; g.maxCombo = 0; g.matches = 0; g.hints = 0; g.undos = 0; g.shuffles = 0; g.penalty = 0;
    g.clock = g.mode === 'timed' ? Math.round(TM.BASE + (L.n / 2) * TM.PER_PAIR) : 0; g.clock0 = g.clock; g.reported = false; g.demoDone = false; g.bonus = 0; g.state = 'intro'; g.introT = 0; g.endT = 0; g.stuckT = 0; g.stuckR = null; g.winT = 0; g.fwT = 0; g.demoT = 1.2;
    /* power-ups (none in the title demo), Time Lens timers, the automatic clear */
    g.pw = g.demo ? zero() : Object.assign(zero(), PW.START); g.pwUsed = zero(); g.armed = null; g.pwSel = 0; g.preview = null; g.lensT = 0; g.lensSet = []; g.freezeT = 0; g.markC = 0; g.markE = 0; g.auto = false; g.autoQ = []; g.autoT = 0; aimOn = false;
    /* only a new deal puts the cursor in the middle (its ring shows at once when the last game was played with keys or a pad: g.cursorPref) */
    const hm = K.home(L, g.alive) || { x: 0, y: 0, i: -1 }; g.cx = hm.x; g.cy = hm.y; g.cur = hm.i; g.aim = { x: hm.x, y: hm.y };
    g.delay = []; g.lift = []; g.shk = []; g.flash = []; g.appear = [];
    let mxd = 0; for (let i = 0; i < L.n; i++) { g.delay.push(L.z[i] * 0.2 + Math.random() * 0.5 + (L.x[i] / lay.w) * 0.25); g.lift.push(0); g.shk.push(0); g.flash.push(0); g.appear.push(0); mxd = Math.max(mxd, g.delay[i]); }
    g.introEnd = mxd + 0.7; resetFx(); R.setLayout(lay); g.refresh();
    if (!g.demo) { snd('intro'); if (G.audio && G.audio.music) G.audio.music('play', { fresh: true }); }
  };
  function lensScan() { const s = new Array(g.n).fill(false); for (const m of K.moves(g.L, g.alive, g.faces)) s[m[0]] = s[m[1]] = true; g.lensSet = s; }
  g.syncCursor = function () { g.cur = g.L ? K.cellTop(g.L, g.alive, g.cx, g.cy) : -1; return g.cur; };
  g.refresh = function () {
    if (!g.L) return;
    g.freeSet = new Array(g.n); for (let i = 0; i < g.n; i++) g.freeSet[i] = K.free(g.L, g.alive, i);
    g.syncCursor(); if (g.lensT > 0) lensScan();
  };
  g.movesLeft = () => K.moves(g.L, g.alive, g.faces).length;
  g.canAct = () => g.state === 'play' && !g.shuf;
  /* ---------- effects ---------- */
  function burst(x, y, col, n, speed) { const d = R.dpr; for (let i = 0; i < n && g.sparks.length < 700; i++) { const a = Math.random() * U.TAU, v = (60 + Math.random() * 260) * speed * d; g.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * d, r: (1 + Math.random() * 2.2) * d, life: 0.5 + Math.random() * 0.7, age: 0, col }); } }
  function ringAt(x, y, col, big) { g.rings.push({ x, y, r0: R.tw * 0.2, r1: R.tw * (big ? 2.2 : 1.3), life: big ? 0.8 : 0.5, age: 0, col }); }
  function beam(ax, ay, bx, by, col) {
    const pts = [[ax, ay]], n = 7, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (let i = 1; i < n; i++) { const t = i / n, j = (Math.random() - 0.5) * R.tw * 0.7 * Math.sin(t * Math.PI); pts.push([ax + dx * t + nx * j, ay + dy * t + ny * j]); }
    pts.push([bx, by]); g.beams.push({ pts, life: 0.45, age: 0, col });
  }
  function pop(x, y, text, col, size) { if (g.demo) return; g.pops.push({ x, y, text, col, size: size || 22, life: 1.0, age: 0 }); }
  /* big centre text; the size shrinks so long lines still fit a narrow phone */
  function banner(text, col, glow, size, life, y) { if (g.demo) return; size = Math.min(size || 54, 0.92 * (R.W / R.dpr) / (0.7 * Math.max(4, String(text).length))); g.banners.push({ text, col, glow, size, life: life || 1.3, age: 0, y }); }
  g.banner = banner;
  /* small line under the combo banner; a new one replaces the old one */
  function note(text, col, glow, life) { if (g.demo) return; g.banners = g.banners.filter((b) => !b.note); banner(text, col || '#fff', glow || 'rgb(80,180,255)', 28, life || 1.2, R.H * 0.14 + 54 * R.dpr); g.banners[g.banners.length - 1].note = true; }
  g.note = note;
  /* ---------- picking and matching ---------- */
  g.pick = function (i) {
    if (!g.canAct() || i < 0 || !g.alive[i]) return;
    if (g.armed) { g.aimTile(i); fire(); return; }
    if (!g.freeSet[i]) {
      g.shk[i] = 0.35; for (const j of K.blockers(g.L, g.alive, i)) g.flash[j] = 0.7; snd('blocked'); return;
    }
    g.hint = null;
    if (g.sel === i) { g.sel = -1; snd('drop'); return; }
    if (g.sel < 0) { g.sel = i; snd('pick'); return; }
    if (K.match(g.faces[g.sel], g.faces[i])) g.doMatch(g.sel, i); else { g.sel = i; snd('nomatch'); }
  };
  /* pointer click on a cell that may be empty */
  g.pickCell = function (x, y) {
    if (!g.L || !g.canAct()) return;
    if (g.armed) { g.setAim(x, y); fire(); return; }
    const i = K.cellTop(g.L, g.alive, x, y);
    if (i >= 0) g.pick(i); else if (g.sel >= 0) { g.sel = -1; snd('drop'); }
  };
  /* a power-up earned by play: a random kind that is not full yet */
  function earn() {
    const open = POWERS.filter((k) => g.pw[k] < PW.MAX); if (!open.length) return;
    const k = open[Math.floor(Math.random() * open.length)]; g.pw[k]++; snd('power'); note('+1 ' + PNAME[k].toUpperCase(), '#fff', 'rgb(110,255,190)', 1.5);
  }
  g.doMatch = function (a, b) {
    const L = g.L, fa = g.faces[a], fb = g.faces[b];
    g.stack.push({ tiles: [a, b], power: null, score: g.score, combo: g.combo, comboT: g.comboT, clock: g.clock, matches: g.matches });
    g.combo = g.comboT > 0 ? g.combo + 1 : 1; g.comboT = C.COMBO_WIN; g.maxCombo = Math.max(g.maxCombo, g.combo);
    const mult = Math.min(8, g.combo), pts = 100 * mult + 10 * (L.z[a] + L.z[b]);
    g.score += pts; g.matches++; g.alive[a] = g.alive[b] = false; g.left -= 2; g.sel = -1; g.hint = null;
    /* the cursor stays on the cell of the second tile */
    g.cx = L.x[b]; g.cy = L.y[b];
    if (g.mode === 'timed') g.clock += TM.MATCH + Math.min(TM.COMBO_MAX, (g.combo - 1) * TM.COMBO_STEP);
    g.refresh();
    const A = R.center(g, a, {}), B = R.center(g, b, {}), ca = tint(fa), cb = tint(fb), n = Math.min(g.combo, 8), mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    GL.shards(g.shards, A.x, A.y, R.tw, R.th, ca, mx, my, 0.8 + n * 0.08); GL.shards(g.shards, B.x, B.y, R.tw, R.th, cb, mx, my, 0.8 + n * 0.08);
    beam(A.x, A.y, B.x, B.y, rgbs(ca)); ringAt(A.x, A.y, rgbs(ca), n > 3); ringAt(B.x, B.y, rgbs(cb), n > 3);
    burst(A.x, A.y, rgbs(ca), 10 + n * 5, 0.8 + n * 0.1); burst(B.x, B.y, rgbs(cb), 10 + n * 5, 0.8 + n * 0.1);
    pop(mx, my - R.th * 0.4, '+' + pts, rgbs(ca), 18 + n * 2); g.pulse = Math.min(1, g.pulse + 0.25 + n * 0.05);
    g.shakeA = Math.max(g.shakeA, 2 + n * 1.4); if (g.combo >= 5) g.flashA = Math.min(0.28, 0.06 * (g.combo - 3));
    snd('match', g.combo);
    if (g.combo >= 3) { banner('COMBO x' + mult, '#fff', 'rgb(' + rgbs(ca) + ')', 38 + n * 3, 0.9, R.H * 0.14); if (g.combo % 3 === 0) snd('combo', g.combo); }
    /* earn power-ups: combo reaching COMBO_AT and every EVERY-th match (the marks stop undo and redo from earning twice) */
    if (!g.demo) {
      if (g.combo === PW.COMBO_AT && g.matches > g.markC) { g.markC = g.matches; earn(); }
      if (g.matches % PW.EVERY === 0 && g.matches > g.markE) { g.markE = g.matches; earn(); }
    }
    g.afterChange();
  };
  g.afterChange = function () {
    if (g.left <= 0) { g.win(); return; }
    if (g.demo || g.movesLeft() > 0) return;
    /* dead end: reshuffle, or clear the board when what is left cannot be dealt (two tiles stacked on each other) */
    const r = K.reshuffle(g.L, g.alive, g.faces); if (!r) { g.autoClear(); return; }
    g.state = 'stuck'; g.stuckT = 1.4; g.stuckR = r; banner('NO MOVES  -  SHUFFLING', '#ffe27a', 'rgb(255,150,40)', 40, 1.4); snd('stuck');
  };
  g.win = function (auto) {
    g.state = 'won'; g.winT = 0; g.fwT = 0; g.endT = 0; g.armed = null; g.preview = null; g.sel = -1; g.hint = null; snd('win');
    banner(auto ? 'NO MOVES LEFT  -  BOARD CLEARED' : 'BOARD CLEARED', '#fff', 'rgb(255,214,90)', auto ? 40 : 62, 2.6); g.flashA = S.reduced ? 0 : 0.3; g.shakeA = 10;
    g.bonus = g.mode === 'timed' ? Math.floor(g.clock) * 10 : 0; g.score += g.bonus;
  };
  g.lose = function () { g.state = 'lost'; g.endT = 0; g.armed = null; g.preview = null; snd('over'); banner('TIME UP', '#ffb0b8', 'rgb(255,50,70)', 64, 2.0); };
  /* the tiles left cannot be dealt into a solvable board: pop them one after another and count the board as won */
  function popTile(i) {
    if (!g.alive[i]) return; g.alive[i] = false;
    const c = R.center(g, i, {}), tc = tint(g.faces[i]);
    if (!S.reduced) GL.shards(g.shards, c.x, c.y, R.tw, R.th, tc, c.x, c.y + R.th, 1); burst(c.x, c.y, rgbs(tc), S.reduced ? 3 : 14, 1); ringAt(c.x, c.y, rgbs(tc), false);
  }
  g.autoClear = function () {
    if (g.state !== 'play' && g.state !== 'stuck') return;
    const L = g.L, rest = []; for (let i = 0; i < g.n; i++) if (g.alive[i]) rest.push(i);
    rest.sort((a, b) => L.z[b] - L.z[a] || L.x[a] - L.x[b] || L.y[a] - L.y[b]);
    const gap = Math.min(0.14, 1 / Math.max(1, rest.length));
    g.autoQ = rest.map((i, k) => ({ i, t: 0.4 + k * gap })); g.autoT = 0;
    g.score += rest.length * PW.SCORE; g.left = 0; g.auto = true; g.stack = []; g.shuf = null; g.stuckR = null; snd('autoclear'); g.win(true);
  };
  /* ---------- helpers: hint / undo / shuffle ---------- */
  g.afford = (c) => g.mode !== 'timed' || g.clock > c + 1;
  const poor = () => { note('NOT ENOUGH TIME', '#ffb0b8', 'rgb(255,50,70)', 1.0); };
  const charge = (c) => { if (g.mode === 'timed') { g.clock -= c; g.penalty += c; pop(R.W / 2, R.H * 0.1, '-' + c + 's', '255,120,120', 26); } };
  g.useHint = function () {
    if (!g.canAct()) return;
    if (!g.afford(COST.hint)) return poor();
    const m = K.moves(g.L, g.alive, g.faces); if (!m.length) return;
    const pick = m[Math.floor(Math.random() * m.length)]; g.hint = { a: pick[0], b: pick[1], t: 3.2 }; g.sel = -1; g.hints++; charge(COST.hint); g.combo = 0; g.comboT = 0; snd('hint');
  };
  /* one step back: a matched pair, or everything one power-up removed (its charge comes back) */
  g.undo = function () {
    if (!g.canAct() || !g.stack.length) return;
    if (!g.afford(COST.undo)) return poor();
    const u = g.stack.pop(); for (const i of u.tiles) { g.alive[i] = true; g.appear[i] = 0.5; }
    g.left += u.tiles.length; g.score = u.score; g.combo = u.combo; g.comboT = u.comboT; g.matches = u.matches;
    if (u.power) { g.pw[u.power]++; g.pwUsed[u.power] = Math.max(0, g.pwUsed[u.power] - 1); }
    /* takes back the time the match added, never hands back time that has run off since */
    if (g.mode === 'timed') g.clock = Math.min(g.clock, u.clock);
    g.undos++; charge(COST.undo); g.sel = -1; g.hint = null; g.refresh(); snd('undo');
  };
  g.shuffle = function (forced) {
    if (g.state !== 'play' && g.state !== 'stuck') return;
    if (!forced && g.shuf) return;
    if (!forced && !g.afford(COST.shuffle)) return poor();
    const r = (forced && g.stuckR) || K.reshuffle(g.L, g.alive, g.faces); g.stuckR = null;
    if (!r) { g.autoClear(); return; }
    g.shuf = { t: 0, faces: r.faces, applied: false }; g.shuffles++; g.stack = []; g.sel = -1; g.hint = null; g.combo = 0; g.comboT = 0;
    if (g.state === 'stuck') g.state = 'play'; charge(forced ? COST.stuck : COST.shuffle); snd('shuffle');
  };
  /* ---------- keyboard / pad cursor: one board cell per press (K.step), layers and screen pixels play no part ---------- */
  /* switching from the mouse: the cursor jumps to the last tile the pointer was over */
  function adopt(was) { const h = g.lastHover; if (was || h < 0 || !g.alive[h]) return false; g.cx = g.L.x[h]; g.cy = g.L.y[h]; g.syncCursor(); return true; }
  g.moveCursor = function (dx, dy) {
    const was = g.useCursor; g.useCursor = g.cursorPref = true; if (!g.L || !g.canAct()) return;
    if (adopt(was)) { snd('blip'); if (g.armed) look(); return; }
    if (!dx && !dy) return;
    const s = K.step(g.L, g.alive, g.cx, g.cy, dx, dy); if (!s || (s.x === g.cx && s.y === g.cy)) return;
    g.cx = s.x; g.cy = s.y; g.syncCursor(); snd('blip'); if (g.armed) look();
  };
  g.pickCursor = function () {
    const was = g.useCursor; g.useCursor = g.cursorPref = true; if (!g.L || !g.canAct()) return;
    adopt(was); g.syncCursor();
    if (g.armed) { g.setAim(g.cx, g.cy); fire(); return; }
    if (g.cur >= 0) g.pick(g.cur);
  };
  /* ---------- power-ups: arm, aim (cursor cell or pointer cell), preview, fire ---------- */
  /* refresh g.preview; in cursor mode the aim follows the cursor unless a cell was just named (fixed) */
  function look(fixed) {
    if (!g.armed || !g.L) { g.preview = null; return; }
    if (g.useCursor && !fixed) { g.aim.x = g.cx; g.aim.y = g.cy; aimOn = true; }
    if (!aimOn) { g.preview = null; return; }
    const p = K.power(g.L, g.alive, g.faces, g.armed, g.aim.x, g.aim.y) || {};
    g.preview = { kind: g.armed, ok: !!p.ok, main: p.main || [], extra: p.extra || [], tile: p.tile >= 0 ? p.tile : -1, x: g.aim.x, y: g.aim.y };
  }
  /* setAim() with no cell: the pointer left the board, so there is nothing to preview in mouse mode */
  g.setAim = function (x, y) {
    if (x === null || x === undefined || y === null || y === undefined) aimOn = false; else { g.aim.x = x; g.aim.y = y; aimOn = true; }
    if (g.armed) look(true);
  };
  /* aim at one tile under the pointer; Lightning and Magnet want the cell that shows exactly that tile */
  g.aimTile = function (i) {
    const L = g.L; if (!L || i < 0 || i >= g.n) return; let x = L.x[i], y = L.y[i];
    if ((g.armed === 'lightning' || g.armed === 'magnet') && K.cellTop(L, g.alive, x, y) !== i) {
      let hit = false; for (let dy = -1; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1 && !hit; dx++) if (K.cellTop(L, g.alive, L.x[i] + dx, L.y[i] + dy) === i) { x = L.x[i] + dx; y = L.y[i] + dy; hit = true; }
    }
    g.setAim(x, y);
  };
  function lens() {
    g.pw.lens--; g.pwUsed.lens++; g.lensT = PW.LENS_SHOW; g.hint = null; lensScan();
    const timed = g.mode === 'timed'; if (timed) g.freezeT = PW.LENS_FREEZE;
    const x = R.bx + R.bw / 2, y = R.oy - g.layout.zmax * R.t * 1.5 + R.bh / 2;
    g.zaps.push({ kind: 'lens', x, y, x2: x, y2: y, r: Math.max(R.bw, R.bh) * 0.7, col: ZCOL.lens, age: 0, life: 0.9 });
    if (!S.reduced) g.flashA = Math.max(g.flashA, 0.1); g.pulse = Math.min(1, g.pulse + 0.4);
    snd('lens'); note(timed ? 'TIME LENS: CLOCK FROZEN' : 'TIME LENS', '#fff', 'rgb(' + ZCOL.lens + ')', 1.6);
  }
  g.arm = function (kind) {
    if (g.demo || !g.L || POWERS.indexOf(kind) < 0 || !g.canAct()) return false;
    if (g.armed === kind) { g.disarm(); return false; }
    g.pwSel = POWERS.indexOf(kind);
    if (!(g.pw[kind] > 0)) { snd('denied'); note('NO ' + PNAME[kind].toUpperCase() + ' LEFT', '#ffb0b8', 'rgb(255,50,70)', 1.0); return false; }
    if (kind === 'lens') { if (g.lensT > 0) { snd('denied'); return false; } lens(); return true; }
    g.armed = kind; g.armN = (g.armN || 0) + 1; g.sel = -1; g.hint = null; snd('arm');
    if (!g.useCursor && g.hover >= 0 && g.alive[g.hover]) g.aimTile(g.hover); else look();
    return true;
  };
  g.disarm = function (quiet) { if (!g.armed) return false; g.armed = null; g.preview = null; if (!quiet) snd('disarm'); return true; };
  /* LB: step to the next power-up that still has a charge */
  g.cyclePower = function (dir) {
    if (g.demo || !g.L) return; dir = dir < 0 ? -1 : 1; let k = g.pwSel;
    for (let n = 0; n < 5; n++) { k = (k + dir + 5) % 5; if (g.pw[POWERS[k]] > 0) break; }
    if (!(g.pw[POWERS[k]] > 0)) k = (g.pwSel + dir + 5) % 5;
    g.pwSel = k; if (g.armed && g.armed !== POWERS[k]) g.disarm(true); snd('blip');
  };
  g.armSelected = function () { return g.arm(POWERS[g.pwSel]); };
  /* B / Esc / right-click: put an armed power-up away (nothing spent), else drop the selection */
  g.cancel = function () {
    if (g.armed) { g.disarm(); return true; }
    if (g.sel >= 0) { g.sel = -1; snd('drop'); return true; }
    return false;
  };
  function powerFx(kind, p, all) {
    const calm = !!S.reduced, o = R.cellCenter(p.x, p.y, 0), col = ZCOL[kind], T = p.tile >= 0 ? R.center(g, p.tile, {}) : o, hard = Math.min(1.6, 0.9 + all.length * 0.05);
    const zap = (k, x, y, x2, y2, r, life) => g.zaps.push({ kind: k, x, y, x2, y2, r, col, age: 0, life });
    const jolt = (sh, fl) => { if (calm) return; if (S.shake) g.shakeA = Math.max(g.shakeA, sh); g.flashA = Math.max(g.flashA, fl); };
    /* shatter one tile; shards fly away from (ox, oy), or pop upward when no origin is given */
    const smash = (i, ox, oy) => {
      const c = R.center(g, i, {}), tc = tint(g.faces[i]);
      if (!calm && g.shards.length < 320) GL.shards(g.shards, c.x, c.y, R.tw, R.th, tc, ox === undefined ? c.x : ox, oy === undefined ? c.y + R.th : oy, hard);
      burst(c.x, c.y, rgbs(tc), calm ? 2 : 9, 1); return c;
    };
    let px = o.x, py = o.y;
    if (kind === 'bomb') {
      zap('blast', o.x, o.y, o.x, o.y, R.tw * 2.4, 0.6); for (const i of p.main) smash(i, o.x, o.y);
      ringAt(o.x, o.y, col, true); burst(o.x, o.y, col, calm ? 6 : 40, 1.6); jolt(16, 0.24);
    } else if (kind === 'laser') {
      const x0 = R.bx - R.tw * 0.5, x1 = R.bx + R.bw + R.tw * 0.5; zap('band', x0, o.y, x1, o.y, R.th * 0.5, 0.55);
      for (const i of p.main) smash(i, x0, o.y); jolt(9, 0.14);
    } else if (kind === 'lightning') {
      /* the bolt chains from the target to the nearest twin, then on to the next */
      const rest = p.main.filter((i) => i !== p.tile); let from = p.main.indexOf(p.tile) >= 0 ? smash(p.tile) : T; px = T.x; py = T.y;
      while (rest.length) {
        let bi = 0, bd = 1e18; rest.forEach((i, k) => { const c = R.center(g, i, {}), dd = (c.x - from.x) * (c.x - from.x) + (c.y - from.y) * (c.y - from.y); if (dd < bd) { bd = dd; bi = k; } });
        const c = smash(rest.splice(bi, 1)[0]); zap('bolt', from.x, from.y, c.x, c.y, R.tw * 0.35, 0.5); ringAt(c.x, c.y, col, false); from = c;
      }
      ringAt(T.x, T.y, col, true); jolt(7, 0.2);
    } else if (kind === 'magnet') {
      /* the twin is dragged over to the target */
      px = T.x; py = T.y;
      for (const i of p.main) { if (i === p.tile) { smash(i); continue; } const B = R.center(g, i, {}); zap('pull', B.x, B.y, T.x, T.y, R.tw * 0.3, 0.55); smash(i, 2 * B.x - T.x, 2 * B.y - T.y); ringAt(B.x, B.y, col, false); }
      ringAt(T.x, T.y, col, false); burst(T.x, T.y, col, calm ? 4 : 18, 1); jolt(3, 0);
    }
    /* the odd tiles taken to keep every face even: a beam from the target to each */
    for (const i of p.extra) { const c = smash(i), sx = kind === 'laser' ? U.clamp(c.x, R.bx, R.bx + R.bw) : o.x; beam(sx, o.y, c.x, c.y, ZCOL.extra); ringAt(c.x, c.y, ZCOL.extra, false); }
    pop(px, py - R.th * 0.5, '+' + all.length * PW.SCORE, col, 24); g.pulse = Math.min(1, g.pulse + 0.5);
  }
  /* spend the armed power-up on the aimed cell: everything it removes is one undo step, 50 points a tile, the combo is left alone */
  function fire() {
    const kind = g.armed; if (!kind || !g.canAct()) return false;
    look(true); const p = g.preview;
    if (!p || !p.ok || !p.main.length) { snd('denied'); note('NOTHING TO HIT THERE', '#ffb0b8', 'rgb(255,50,70)', 0.9); return false; }
    const all = p.main.concat(p.extra).filter((i, k, a) => g.alive[i] && a.indexOf(i) === k);
    g.stack.push({ tiles: all, power: kind, score: g.score, combo: g.combo, comboT: g.comboT, clock: g.clock, matches: g.matches });
    for (const i of all) g.alive[i] = false;
    g.left -= all.length; g.score += all.length * PW.SCORE; g.pw[kind]--; g.pwUsed[kind]++;
    g.armed = null; g.preview = null; g.sel = -1; g.hint = null;
    /* the cursor rests where the power-up was used (a pointer aim is brought onto the target tile, or back inside the board) */
    if (!g.useCursor) { const L = g.L, onTile = p.tile >= 0 && (kind === 'lightning' || kind === 'magnet'); g.cx = onTile ? L.x[p.tile] : U.clamp(p.x, 0, L.w - 2); g.cy = onTile ? L.y[p.tile] : U.clamp(p.y, 0, L.h - 2); }
    g.refresh(); snd(kind); powerFx(kind, p, all); g.afterChange(); return true;
  }
  g.fire = fire;
  /* ---------- per-frame ---------- */
  g.update = function (dt) {
    if (!g.L) return;
    const d = R.dpr;
    g.introT += dt; if (g.state === 'intro' && g.introT > g.introEnd) g.state = 'play';
    if (g.state === 'play' || g.state === 'stuck') {
      g.time += dt;
      if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; }
      if (g.lensT > 0) { g.lensT -= dt; if (g.lensT <= 0) { g.lensT = 0; g.lensSet = []; } }
      if (g.mode === 'timed') {
        /* Time Lens: the clock (and its low-time tick) stands still while frozen */
        if (g.freezeT > 0) g.freezeT = Math.max(0, g.freezeT - dt);
        else { g.clock -= dt; if (g.clock < 12 && g.clock > 0 && Math.floor(g.clock) !== Math.floor(g.clock + dt)) snd('tick'); if (g.clock <= 0) { g.clock = 0; g.lose(); } }
      }
    }
    if (g.state === 'stuck') { g.stuckT -= dt; if (g.stuckT <= 0) { g.shuffle(true); if (g.state === 'stuck') g.autoClear(); } }
    if (g.shuf) {
      g.shuf.t += dt / 1.1; if (!g.shuf.applied && g.shuf.t >= 0.5) { g.faces = g.shuf.faces; g.shuf.applied = true; g.refresh(); }
      if (g.shuf.t >= 1) { g.shuf = null; g.refresh(); if (g.state === 'play' && g.left > 0 && g.movesLeft() === 0) g.shuffle(true); }
    }
    if (g.hint) { g.hint.t -= dt; if (g.hint.t <= 0 || !g.alive[g.hint.a] || !g.alive[g.hint.b]) g.hint = null; }
    if (g.autoQ.length) { g.autoT += dt; let any = false; while (g.autoQ.length && g.autoQ[0].t <= g.autoT) { popTile(g.autoQ.shift().i); any = true; } if (any) g.refresh(); }
    if (g.state === 'won') {
      g.winT += dt; g.fwT -= dt;
      if (g.fwT <= 0 && g.winT < 2.7) { g.fwT = 0.22; const x = R.bx + Math.random() * R.bw, y = R.oy + Math.random() * R.bh * 0.8, c = GL.hsl(Math.random() * 360, 90, 62).map(Math.round); burst(x, y, c.join(','), 46, 1.5); ringAt(x, y, c.join(','), true); snd('firework'); }
      if (g.winT > 3.0 && !g.reported) { g.reported = true; G.main.onResult(g.result(true)); }
    }
    if (g.state === 'lost') { g.endT += dt; if (g.endT > 1.6 && !g.reported) { g.reported = true; G.main.onResult(g.result(false)); } }
    // demo: the title screen plays itself
    if (g.demo && g.state === 'play') {
      g.demoT -= dt;
      if (g.demoT <= 0) {
        const m = K.moves(g.L, g.alive, g.faces);
        if (!m.length) g.demoDone = true; else { const p = m[Math.floor(Math.random() * m.length)]; g.doMatch(p[0], p[1]); g.demoT = 0.55 + Math.random() * 0.5; }
        if (g.demoDone || g.left <= 0) { g.demoT = 99; setTimeout(() => G.main.startDemo(), 1800); }
      }
    }
    const k = Math.min(1, dt * 14);
    g.active = g.demo ? -1 : g.useCursor ? g.cur : g.hover;
    /* the preview follows the aim, the board and the armed kind */
    if (g.armed) look(); else g.preview = null;
    for (let i = 0; i < g.n; i++) {
      g.lift[i] += ((i === g.sel ? 1 : 0) - g.lift[i]) * k; if (g.lift[i] < 0.003) g.lift[i] = 0;
      if (g.shk[i] > 0) g.shk[i] -= dt; if (g.flash[i] > 0) g.flash[i] -= dt; if (g.appear[i] > 0) g.appear[i] -= dt;
    }
    for (const s of g.shards) { s.age += dt; s.vy += 1500 * d * dt; s.x += s.vx * d * dt; s.y += s.vy * d * dt; s.rot += s.vr * dt; }
    for (const s of g.sparks) { s.age += dt; s.vy += 500 * d * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - dt * 1.4; }
    g.shards = g.shards.filter((s) => s.age < s.life); g.sparks = g.sparks.filter((s) => s.age < s.life);
    for (const a of [g.rings, g.beams, g.pops, g.banners, g.zaps]) for (const e of a) e.age += dt;
    g.rings = g.rings.filter((e) => e.age < e.life); g.beams = g.beams.filter((e) => e.age < e.life); g.pops = g.pops.filter((e) => e.age < e.life); g.banners = g.banners.filter((e) => e.age < e.life); g.zaps = g.zaps.filter((e) => e.age < e.life);
    g.shakeA = Math.max(0, g.shakeA - dt * 30); g.flashA = Math.max(0, g.flashA - dt * 1.1); g.pulse = Math.max(0, g.pulse - dt * 1.2);
  };
  g.result = function (win) {
    const used = Object.assign(zero(), g.pwUsed);
    return { mode: g.mode, layout: g.layout, win, score: g.score, bonus: g.bonus || 0, time: g.time, left: g.clock, matches: g.matches, maxCombo: g.maxCombo, hints: g.hints, undos: g.undos, shuffles: g.shuffles, penalty: g.penalty, tilesLeft: g.left,
      powers: used, powersUsed: POWERS.reduce((n, k) => n + used[k], 0), auto: !!g.auto };
  };
})((window.SGS = window.SGS || {}));
