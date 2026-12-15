/* DOM menus in the glass style (title, board gallery, scores, help, settings, pause, results) plus the in-game HUD, the power bar and the helper buttons. */
(function (G) {
  'use strict';
  const S = G.settings, C = G.C, A = () => G.audio, GL = () => G.glass, U = G.U, g = G.game;
  const UI = { cur: null, stack: [], mode: 'zen', scoreIdx: 0, via: 'mouse' };
  G.ui = UI;
  const $ = (id) => document.getElementById(id);
  try { const raw = localStorage.getItem('spacejong.setup.v1'); if (raw) UI.mode = JSON.parse(raw).mode === 'timed' ? 'timed' : 'zen'; } catch (e) { /* ignore */ }
  const saveSetup = () => { try { localStorage.setItem('spacejong.setup.v1', JSON.stringify({ mode: UI.mode })); } catch (e) { /* ignore */ } };
  /* power-up names and button ids (game.js publishes the same lists as g.POWERS and g.PNAME) */
  const PK = ['bomb', 'lightning', 'magnet', 'laser', 'lens'], PN = { bomb: 'Bomb', lightning: 'Lightning', magnet: 'Magnet', laser: 'Laser', lens: 'Time Lens' };
  const PID = { bomb: 'pBomb', lightning: 'pLightning', magnet: 'pMagnet', laser: 'pLaser', lens: 'pLens' };
  const pname = (k) => (g.PNAME && g.PNAME[k]) || PN[k] || k;
  /* drawing that belongs to another file must never take a menu down with it */
  const safe = (fn) => { try { fn(); } catch (e) { if (window.console) console.error(e); } };
  function h(tag, cls, kids, attrs) {
    const e = document.createElement(tag); if (cls) e.className = cls;
    for (const k of [].concat(kids === undefined || kids === null ? [] : kids)) if (k !== null && k !== undefined) e.append(k);
    if (attrs) for (const a in attrs) e.setAttribute(a, attrs[a]);
    return e;
  }
  function btn(label, onClick, o) {
    o = o || {}; const b = h('button', (o.primary ? 'primary ' : '') + (o.cls || ''), label, { type: 'button' });
    b.addEventListener('click', () => { if (A()) { A().resume(); A().sfx.select(); } onClick(b); }); return b;
  }
  const screen = (id, kids, mid) => { const s = h('section', 'screen hidden' + (mid ? ' mid' : ''), kids, { id }); $('ui').append(s); return s; };
  const menu = (kids, attrs) => h('div', 'menu', kids, attrs);
  const heading = (t, id) => h('h2', '', t, id ? { id } : null);
  const nav = (to) => { UI.stack.push(UI.cur); UI.show(to, true); };
  const goBack = () => { const prev = UI.stack.pop(); UI.show(prev || 'title', true); if (A()) A().sfx.back(); };
  UI.toast = function (msg) { const t = $('toast'); if (!t) return; t.textContent = msg; t.classList.remove('hidden'); clearTimeout(UI._tt); UI._tt = setTimeout(() => t.classList.add('hidden'), 3200); };
  /* ---------- board gallery: cards grouped by size, thumbnails in the current tile style ---------- */
  const thumbs = [];
  const drawThumb = (cv, lay) => safe(() => { const q = GL(); if (q && q.thumb) q.thumb(cv, lay); });
  function fillGallery() {
    const box = $('cards'); box.textContent = ''; thumbs.length = 0; const zen = UI.mode === 'zen', P = G.progress[UI.mode] || {};
    $('galTitle').textContent = zen ? 'ZEN  -  CHOOSE A BOARD' : 'TIMED  -  CHOOSE A BOARD';
    $('galDesc').textContent = zen ? 'No clock, no penalties, unlimited help. Boards reshuffle themselves if you get stuck.' : 'Beat the clock: every match adds time, but hints, undo and shuffle cost seconds. Clear it for a score.';
    document.querySelectorAll('#modeChips .chip').forEach((c) => c.classList.toggle('on', c.dataset.m === UI.mode));
    const click = (b, fn) => b.addEventListener('click', () => { if (A()) { A().resume(); A().sfx.select(); } fn(); });
    const groups = (G.sizes || []).map((z) => ({ name: z.name, list: G.layouts.filter((l) => l.size === z.key) })).filter((q) => q.list.length);
    const rest = G.layouts.filter((l) => !groups.some((q) => q.list.indexOf(l) >= 0)); if (rest.length) groups.push({ name: 'Boards', list: rest });
    let grid = null;
    for (const q of groups) {
      const ns = q.list.map((l) => l.n), lo = Math.min.apply(null, ns), hi = Math.max.apply(null, ns); grid = h('div', 'cards');
      for (const lay of q.list) {
        const cv = h('canvas', '', null, { width: 200, height: 124 }), t = P[lay.id], done = t !== undefined;
        const rec = zen ? (done ? '✓ CLEARED  ' + U.time(t) : 'NOT CLEARED YET') : (done ? '✓ ' : '') + 'BEST  ' + U.fmt(G.scores.best(lay.id));
        const b = h('button', 'card' + (done ? ' done' : ''), [cv, h('b', '', lay.name), h('small', '', lay.n + ' TILES'), h('small', 'rec', rec)], { type: 'button', 'data-id': lay.id });
        click(b, () => UI.play(lay.id)); grid.append(b); thumbs.push([cv, lay]); drawThumb(cv, lay);
      }
      box.append(h('div', 'grp', [h('h3', '', q.name.toUpperCase() + '  -  ' + (lo === hi ? lo : lo + ' to ' + hi) + ' TILES'), grid]));
    }
    const rnd = h('button', 'card rand', [h('div', 'dice', '?'), h('b', '', 'RANDOM BOARD'), h('small', '', 'ANY SIZE'), h('small', 'rec', 'SURPRISE ME')], { type: 'button' });
    click(rnd, () => UI.play(U.pick(G.layouts).id)); (grid || box).append(rnd);
  }
  UI.play = function (id) { saveSetup(); UI.lastLayout = id; G.main.start({ layout: id, mode: UI.mode }); };
  UI.openGallery = function (mode) { UI.mode = mode; saveSetup(); fillGallery(); nav('layouts'); };
  function fillScores() {
    const lay = G.layouts[UI.scoreIdx] || G.layouts[0], body = $('scoreBody'), sz = (G.sizes || []).find((z) => z.key === lay.size), kn = $('keyName'); body.textContent = ''; kn.textContent = '';
    kn.append(lay.name.toUpperCase(), h('small', '', lay.n + ' TILES' + (sz ? '  ·  ' + sz.name.toUpperCase() : '')));
    const t = h('table', 'tbl'); t.append(h('tr', '', ['#', 'TIMED SCORE', ''].map((c, i) => h('th', i === 1 ? 'r' : '', c))));
    G.scores.list(lay.id).forEach((r, i) => t.append(h('tr', i === UI.lastIdx && lay.id === UI.lastKey ? 'me' : '', [h('td', '', String(i + 1)), h('td', 'r', r[0] + '   ' + U.fmt(r[1])), h('td', '', '')])));
    body.append(t); const z = G.progress.zen[lay.id];
    body.append(h('p', 'hint', 'ZEN  ' + (z !== undefined ? 'cleared in ' + U.time(z) : 'not cleared yet')));
  }
  function build() {
    const logo = h('h1', 'logo', ['SPACEJONG', h('small', '', 'GLASS · TILES · GALAXY')]);
    const keys = [['Click', 'pick'], ['Arrows / WASD', 'move'], ['H', 'hint'], ['U', 'undo'], ['X', 'shuffle'], ['1-5', 'power-ups'], ['P', 'pause']];
    screen('title', [logo, menu([btn('ZEN MODE', () => UI.openGallery('zen'), { primary: true }), btn('TIMED MODE', () => UI.openGallery('timed')), btn('HIGH SCORES', () => { fillScores(); nav('scores'); }), btn('HOW TO PLAY', () => nav('help')), btn('SETTINGS', () => nav('settings'))]),
      h('p', 'hint', keys.reduce((a, k) => a.concat(h('b', '', k[0]), ' ' + k[1] + '  '), [])),
      h('div', 'credit', ['Free to play and share · ', h('a', '', 'github.com/nbwillcox/spacejong', { href: C.REPO, target: '_blank', rel: 'noopener' }), ' · ', h('a', '', 'CC BY-NC 4.0', { href: 'https://creativecommons.org/licenses/by-nc/4.0/', target: '_blank', rel: 'noopener' })])], true);
    const chips = h('div', 'chips', [['zen', 'ZEN'], ['timed', 'TIMED']].map((m) => { const b = btn(m[1], () => { UI.mode = m[0]; saveSetup(); fillGallery(); }, { cls: 'chip small' }); b.dataset.m = m[0]; return b; }), { id: 'modeChips' });
    screen('layouts', [heading('', 'galTitle'), chips, h('p', 'hint', '', { id: 'galDesc' }), h('div', 'groups', '', { id: 'cards' }), menu([btn('BACK', goBack)])]);
    screen('scores', [heading('HIGH SCORES'), h('div', 'row', [btn('◀', () => { UI.scoreIdx = (UI.scoreIdx + G.layouts.length - 1) % G.layouts.length; fillScores(); }, { cls: 'small' }), h('p', 'boardname', '', { id: 'keyName' }), btn('▶', () => { UI.scoreIdx = (UI.scoreIdx + 1) % G.layouts.length; fillScores(); }, { cls: 'small' })]), h('div', 'panel', '', { id: 'scoreBody' }), menu([btn('BACK', goBack, { primary: true })])], true);
  }
  function buildHelp() {
    const P = C.POWER, T = C.TIMED, K = C.COST, li = (a, b) => h('p', '', [h('b', '', a + '  '), b]);
    const ico = (k) => { const b = $(PID[k]), s = b && b.querySelector('svg'); return s ? s.cloneNode(true) : null; };
    const pw = (k, t) => h('p', 'pw', [ico(k), h('span', '', [h('b', '', (PK.indexOf(k) + 1) + '  ' + PN[k].toUpperCase() + '  '), t])]);
    const first = PK.filter((k) => P.START[k] > 0).map((k) => P.START[k] + ' ' + PN[k]).join(' and ');
    screen('help', [heading('HOW TO PLAY'), h('div', 'panel help', [
      li('GOAL', 'Clear the board by matching pairs of free tiles. Two tiles match only when they show the same picture.'),
      li('FREE TILE', 'Nothing on top of it, and its left or right side is open. Blocked tiles are dimmed.'),
      li('MOUSE / TOUCH', 'Tap a free tile, then its twin. Right-click or tap empty space to drop a selection.'),
      li('KEYBOARD', 'Arrows or WASD move the ring exactly one tile, and it lands on blocked tiles too · Enter / Space pick · H hint · U undo · X shuffle · Esc cancel · P pause'),
      li('GAMEPAD', 'D-pad / stick move · A pick · B cancel · X hint · Y undo · RB shuffle · LB cycle power-up · RT arm · Start pause'),
      li('COMBOS', 'Matches within ' + C.COMBO_WIN + ' seconds chain a combo that multiplies points up to x8.'),
      li('TIMED', 'The clock starts at ' + T.BASE + ' seconds plus ' + T.PER_PAIR + ' per pair and every match adds more. Hint -' + K.hint + 's, undo -' + K.undo + 's, shuffle -' + K.shuffle + 's. Clear the board to bank leftover seconds as score.'),
      li('ZEN', 'No clock, no penalties. Every deal is solvable and stuck boards reshuffle themselves. If the last tiles cannot be shuffled into a match they are cleared for you.'),
      li('POWER-UPS', 'Press 1 to 5 or tap an icon to arm one, aim at the preview, then pick to fire. Esc, B or right-click cancels and keeps the charge.'),
      pw('bomb', 'clears a 3 by 3 block of tiles on every layer.'),
      pw('lightning', 'clears every tile that shows the picture you pick.'),
      pw('magnet', 'removes the tile you pick and its twin, even a buried one.'),
      pw('laser', 'clears one whole row.'),
      pw('lens', 'shows every available match for ' + P.LENS_SHOW + ' seconds. In Timed it also freezes the clock for ' + P.LENS_FREEZE + '.'),
      li('EARNING THEM', 'Each board starts with ' + (first || 'none') + '. A x' + P.COMBO_AT + ' combo and every ' + P.EVERY + 'th match award a random one, up to ' + P.MAX + ' of each. They cost no time, removed tiles score ' + P.SCORE + ' each, and undo gives the charge back.')]),
      menu([btn('BACK', goBack, { primary: true })])], true);
  }
  /* ---------- settings: every control is a button, so a gamepad can reach and change all of them ---------- */
  const sync = [];
  const TR = [['drift', 'Glass Drift'], ['koto', 'Koto Garden'], ['rain', 'Green Rain'], ['lantern', 'Paper Lantern'], ['cave', 'Crystal Cave'], ['tea', 'Tea House'], ['market', 'Night Market'], ['chip', 'Comet Chip'], ['orbit', 'Low Orbit'], ['focus', 'Deep Focus'], ['last', 'Last Pair']];
  const tracks = () => { const l = A() && A().trackList ? A().trackList() : null; return [{ id: 'shuffle', name: 'Shuffle' }].concat(l && l.length ? l : TR.map((t) => ({ id: t[0], name: t[1] }))); };
  const srow = (label, kids, cls) => h('div', 'srow' + (cls ? ' ' + cls : ''), [h('span', 'sl', label)].concat(kids));
  const sbtn = (label, fn, cls, attrs) => { const b = h('button', 'small ' + (cls || ''), label, Object.assign({ type: 'button' }, attrs)); b.addEventListener('click', () => { if (A()) A().resume(); fn(b); if (A()) A().sfx.blip(); }); return b; };
  function slider(id, key, label, min, max, step) {
    const inp = h('input', '', null, { id, type: 'range', min, max, step, 'aria-label': label }), val = h('b', 'sv', '');
    const paint = () => { inp.value = S[key]; val.textContent = Math.round(S[key] * 100) + '%'; };
    const set = (v) => { if (!(v === v)) return; S[key] = +U.clamp(Math.round(v / step) * step, min, max).toFixed(2); S.save(); paint(); if (A()) A().applyVolumes(); if (key === 'quality' && G.main.rebuild) G.main.rebuild(); };
    inp.addEventListener('input', () => set(parseFloat(inp.value))); sync.push(paint);
    return srow(label, [sbtn('−', () => set(S[key] - step), 'adj rep', { id: id + 'Dn', 'aria-label': label + ' down' }), inp, sbtn('+', () => set(S[key] + step), 'adj rep', { id: id + 'Up', 'aria-label': label + ' up' }), val], 'slide');
  }
  /* ON / OFF button, or a two-value button (hi / lo) such as the glass quality */
  function toggle(id, key, label, hi, lo) {
    const isOn = () => (hi ? S[key] === hi : !!S[key]);
    const paint = () => { b.textContent = hi ? String(S[key]).toUpperCase() : isOn() ? 'ON' : 'OFF'; b.classList.toggle('on', isOn()); b.setAttribute('aria-pressed', isOn() ? 'true' : 'false'); document.body.classList.toggle('reduced', !!S.reduced); };
    const b = sbtn('', () => { S[key] = hi ? (isOn() ? lo : hi) : !isOn(); S.save(); paint(); }, 'tog', { id, 'aria-label': label });
    sync.push(paint); return srow(label, b);
  }
  function paintStyle() {
    const cur = G.styles && G.styles.cur() ? G.styles.cur().id : S.style, cv = $('setStylePrev');
    document.querySelectorAll('#setStyle button').forEach((b) => { const on = b.dataset.s === cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (cv) safe(() => { const q = GL(); if (q && q.preview) q.preview(cv, cur); });
  }
  const setStyle = (id) => { if (S.style === id) return; S.style = id; S.save(); if (G.main && G.main.restyle) G.main.restyle(); else UI.restyle(); };
  /* after a tile-style change: thumbnails, the Settings preview and the marked style button */
  UI.restyle = function () { for (const t of thumbs) drawThumb(t[0], t[1]); paintStyle(); };
  const paintTrack = () => { const l = tracks(), e = $('setTrack'); if (e) e.textContent = (l.find((q) => q.id === S.track) || l[0]).name; };
  const stepTrack = (d) => { const l = tracks(), i = Math.max(0, l.findIndex((q) => q.id === S.track)); S.track = l[(i + d + l.length) % l.length].id; S.save(); if (A() && A().setTrack) A().setTrack(S.track); paintTrack(); UI.trackLabel(); };
  /* name of the track that is playing, shown on the pause menu's NEXT TRACK button */
  UI.trackLabel = function (name) { const e = $('pTrackName'); if (e) e.textContent = name || (A() && A().trackName ? A().trackName() : '') || ''; };
  function buildSettings() {
    const styles = G.styles ? G.styles.list() : [];
    const left = h('div', 'scol', [
      srow('Tile style', h('canvas', '', null, { id: 'setStylePrev', width: 360, height: 160, role: 'img', 'aria-label': 'Tile style preview' }), 'prev'),
      h('div', 'chips', styles.map((st) => sbtn(st.name, () => setStyle(st.id), 'chip', { 'data-s': st.id })), { id: 'setStyle' }),
      srow('Music', [sbtn('◀', () => stepTrack(-1), 'adj', { id: 'setTrackPrev', 'aria-label': 'Previous music choice' }), h('b', 'sv trk', '', { id: 'setTrack' }), sbtn('▶', () => stepTrack(1), 'adj', { id: 'setTrackNext', 'aria-label': 'Next music choice' })]),
      slider('setMaster', 'master', 'Master volume', 0, 1, 0.05), slider('setMusic', 'music', 'Music volume', 0, 1, 0.05), slider('setSfx', 'sfx', 'Effects volume', 0, 1, 0.05)]);
    const right = h('div', 'scol', [toggle('setTilt', 'tilt', 'Parallax tilt'), toggle('setShake', 'shake', 'Screen shake'), toggle('setDim', 'dim', 'Dim blocked tiles'), toggle('setReduced', 'reduced', 'Reduced motion'), toggle('setPad', 'gamepad', 'Use gamepad'),
      toggle('setGlass', 'glass', 'Glass refraction', 'high', 'low'), slider('setQuality', 'quality', 'Render resolution', 0.5, 1, 0.1)]);
    screen('settings', [heading('SETTINGS'), h('div', 'panel set', [left, right]), menu([btn('BACK', goBack, { primary: true })])], true);
    sync.push(paintTrack, paintStyle); sync.forEach((f) => f());
  }
  function build2() {
    screen('pause', [heading('PAUSED'), menu([btn('RESUME', () => G.main.resume(), { primary: true }), btn('NEW DEAL', () => G.main.restart()), btn(['NEXT TRACK', h('small', '', '', { id: 'pTrackName' })], () => G.main.nextTrack(), { cls: 'trk' }),
      btn('CHOOSE BOARD', () => { G.main.quit('layouts'); UI.stack = ['title']; fillGallery(); }), btn('SETTINGS', () => nav('settings')), btn('QUIT TO MENU', () => G.main.quit())])], true);
    screen('results', [heading('', 'resTitle'), h('p', 'big', '', { id: 'resBig' }), h('div', 'panel stats', '', { id: 'resStats' }), h('p', 'note hidden', '', { id: 'resNote' }),
      h('div', 'entry hidden', [h('p', 'newhs', 'NEW HIGH SCORE! Enter your initials'), h('input', '', null, { id: 'goName', type: 'text', maxlength: 3, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Your initials' }), menu([btn('SAVE', () => UI.saveScore(), { primary: true })])], { id: 'goEntry' }),
      menu([btn('PLAY AGAIN', () => G.main.restart(), { primary: true }), btn('NEXT BOARD', () => UI.next(), { cls: 'nextBtn' }), btn('CHOOSE BOARD', () => { G.main.quit('layouts'); fillGallery(); UI.stack = ['title']; }), btn('MENU', () => G.main.quit())], { id: 'goButtons' })], true);
    $('goName').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); });
    $('goName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); UI.saveScore(); } });
    $('ui').append(h('div', 'toast hidden', '', { id: 'toast', role: 'status' }));
  }
  UI.next = function () { const i = G.layouts.findIndex((l) => l.id === g.layout.id); UI.play(G.layouts[(i + 1) % G.layouts.length].id); };
  UI.showResults = function (res) {
    const timed = res.mode === 'timed'; $('resTitle').textContent = res.win ? 'BOARD CLEARED' : timed && res.left <= 0 ? 'TIME UP' : 'GAME OVER';
    $('resBig').textContent = res.win ? (timed ? U.fmt(res.score) : U.time(res.time)) : res.tilesLeft + ' TILES LEFT';
    const rows = [['Board', res.layout.name], ['Mode', timed ? 'Timed' : 'Zen'], ['Time', U.time(res.time)], ['Matches', res.matches], ['Best combo', 'x' + Math.max(1, res.maxCombo)], ['Hints', res.hints], ['Undos', res.undos], ['Shuffles', res.shuffles]];
    if (timed) { rows.splice(2, 0, ['Score', U.fmt(res.score)]); if (res.win) rows.push(['Time bonus', '+' + U.fmt(res.bonus)]); rows.push(['Penalties', res.penalty + 's']); }
    const pu = res.powers || {}, used = PK.filter((k) => pu[k] > 0), tot = res.powersUsed !== undefined ? res.powersUsed : used.reduce((a, k) => a + pu[k], 0);
    const box = $('resStats'); box.textContent = ''; for (const r of rows) box.append(h('span', '', r[0]), h('span', '', String(r[1])));
    box.append(h('span', 'wl', 'Power-ups'), h('span', 'wv', tot + (used.length ? '  (' + used.map((k) => pname(k) + ' ' + pu[k]).join(', ') + ')' : '')));
    const note = $('resNote'); note.textContent = res.auto ? 'No shuffle could pair the last tiles, so they were cleared for you.' : ''; note.classList.toggle('hidden', !res.auto);
    const q = timed && res.win && G.scores.qualifies(res.layout.id, res.score); UI.pending = q ? { id: res.layout.id, v: res.score } : null; UI.lastKey = res.layout.id; UI.lastLayout = res.layout.id;
    $('goEntry').classList.toggle('hidden', !q); $('goButtons').classList.toggle('hidden', q); $('goName').value = G.scores.lastName || '';
    document.querySelector('#results .nextBtn').classList.toggle('hidden', !res.win);
    UI.show('results');
  };
  UI.saveScore = function () {
    if (!UI.pending) return;
    const name = ($('goName').value || 'AAA').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'AAA';
    UI.lastIdx = G.scores.add(UI.pending.id, name, UI.pending.v); UI.scoreIdx = Math.max(0, G.layouts.findIndex((l) => l.id === UI.pending.id)); UI.pending = null;
    if (A()) A().sfx.select(); G.main.quit('scores'); fillScores(); UI.stack = ['title'];
  };
  let young = false; // true until the event that opened a screen has finished
  UI.show = function (name, keepStack) {
    document.querySelectorAll('#ui .screen').forEach((e) => e.classList.toggle('hidden', e.id !== name));
    UI.cur = name; young = true; document.body.classList.toggle('menu-open', !!name);
    if (!keepStack && name === 'title') { UI.stack = []; UI.lastIdx = -1; }
    if (name === 'scores') fillScores(); if (name === 'settings') sync.forEach((f) => f()); if (name === 'pause') UI.trackLabel();
    setTimeout(() => {
      young = false; const sec = $(name); if (!sec || sec.classList.contains('hidden')) return; const vis = (sel) => [...sec.querySelectorAll(sel)].filter((b) => b.offsetParent !== null);
      let el = name === 'results' && !$('goEntry').classList.contains('hidden') ? $('goName') : null;
      if (!el && name === 'layouts') { const cs = vis('button.card'); el = cs.find((b) => b.dataset.id === UI.lastLayout) || cs[0]; }
      el = el || vis('button.primary')[0] || vis('button.on')[0] || vis('button')[0];
      if (el) { el.focus({ preventScroll: true }); if (el.select) el.select(); }
    }, 0);
  };
  UI.hideAll = function () { document.querySelectorAll('#ui .screen').forEach((e) => e.classList.add('hidden')); UI.cur = null; document.body.classList.remove('menu-open'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); };
  UI.isOpen = () => UI.cur !== null;
  /* spatial focus: jump to the nearest button in the pressed direction. What counts against a button is the gap between its span and ours across
     the direction of travel (zero when the two face each other): left and right stay in their row, up and down take the next row and lean
     towards the nearest column. That walks the grouped gallery grids and the two settings columns in order. */
  function focusMove(dx, dy) {
    const sec = $(UI.cur); if (!sec) return; const els = [...sec.querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.disabled); if (!els.length) return;
    document.body.classList.add('keynav');
    const ae = document.activeElement; if (!ae || ae === document.body || !sec.contains(ae)) { els[0].focus(); return; }
    const r0 = ae.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2; let best = null, bc = 1e9;
    for (const b of els) {
      if (b === ae) continue; const r = b.getBoundingClientRect(), vx = r.left + r.width / 2 - cx, vy = r.top + r.height / 2 - cy, along = vx * dx + vy * dy; if (along <= 4) continue;
      const gap = dx ? Math.max(0, r.top - r0.top - r0.height, r0.top - r.top - r.height) : Math.max(0, r.left - r0.left - r0.width, r0.left - r.left - r.width);
      const c = along + Math.abs(dx ? vy : vx) * 0.1 + gap * (dx ? 100 : 1.5); if (c < bc) { bc = c; best = b; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (A()) A().sfx.blip(); }
  }
  /* gamepad in the menus: D-pad (or the stick's dominant axis) moves focus, A presses the focused button and repeats on the - / + buttons, B goes back */
  const prev = {}, rep = { t: 0, d: '' }, BACKABLE = ['layouts', 'scores', 'help', 'settings']; let fresh = true, holdT = 0;
  UI.padNav = function (dt) {
    if (!UI.cur) { fresh = true; return; }
    if (!S.gamepad || !navigator.getGamepads) return;
    const p = [...navigator.getGamepads()].find((x) => x && x.connected); if (!p) { fresh = false; prev.a = prev.b = prev.start = false; rep.d = ''; return; } // a pad shows up on its first press, which must count
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed), ax = p.axes[0] || 0, ay = p.axes[1] || 0, P = C.PAD, th = rep.d ? P.OFF : P.ON;
    const st = { a: b(0), b: b(1), start: b(9) }, edge = (k) => st[k] && !prev[k];
    let dir = b(14) ? 'l' : b(15) ? 'r' : b(12) ? 'u' : b(13) ? 'd' : '';
    if (!dir) { if (Math.abs(ax) >= Math.abs(ay)) dir = ax < -th ? 'l' : ax > th ? 'r' : ''; else dir = ay < -th ? 'u' : ay > th ? 'd' : ''; }
    /* a menu that has just opened ignores whatever is still held: the Start press that paused, the A press that ended a board */
    if (fresh) { fresh = false; Object.assign(prev, st); rep.d = dir; rep.t = P.DELAY; return; }
    if (dir || st.a || st.b || st.start) { UI.via = 'pad'; document.body.classList.add('keynav'); }
    const mv = () => focusMove(dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0);
    if (dir && dir !== rep.d) { rep.d = dir; rep.t = P.DELAY; mv(); } else if (dir) { rep.t -= dt; if (rep.t <= 0) { rep.t = P.REPEAT; mv(); } } else rep.d = '';
    const ae = document.activeElement, onBtn = !!ae && ae.tagName === 'BUTTON', cur = UI.cur;
    if (edge('a') && onBtn) { holdT = 0.4; ae.click(); } else if (st.a && onBtn && ae.classList.contains('rep')) { holdT -= dt; if (holdT <= 0) { holdT = 0.09; ae.click(); } }
    if (edge('b') && UI.cur === cur) { if (BACKABLE.indexOf(cur) >= 0) goBack(); else if (cur === 'pause') G.main.resume(); }
    if (edge('start') && UI.cur === cur) { if (cur === 'pause') G.main.resume(); else if (cur === 'title') { const f = document.querySelector('#title button.primary'); if (f) f.click(); } }
    Object.assign(prev, st);
  };
  UI.init = function () {
    build(); buildHelp(); buildSettings(); build2();
    window.addEventListener('keydown', (e) => {
      if (!UI.cur || young) return; // the key that opened this screen (Esc pausing the game) must not close it again
      if ((e.key === 'Escape' || e.key === 'Backspace') && BACKABLE.indexOf(UI.cur) >= 0 && !(e.target && e.target.type === 'text')) { if (!e.repeat) goBack(); e.preventDefault(); return; }
      if (e.key === 'Escape' && UI.cur === 'pause') { if (!e.repeat) G.main.resume(); return; }
      const dirs = { ArrowDown: [0, 1], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowLeft: [-1, 0] }, d = dirs[e.key];
      if (!d || (e.target && (e.target.type === 'text' || (e.target.type === 'range' && d[0] !== 0)))) return;
      UI.via = 'kbd'; focusMove(d[0], d[1]); e.preventDefault();
    });
    /* the mouse takes over from the keyboard / gamepad focus ring, but only on a real move (browsers also send moves when the page under a resting pointer changes) */
    const mouse = () => { UI.via = 'mouse'; document.body.classList.remove('keynav'); }; let mx = -1, my = -1;
    document.addEventListener('pointerdown', () => { mouse(); if (A()) A().resume(); }, { passive: true });
    document.addEventListener('pointermove', (e) => { const first = mx < 0; if (e.clientX === mx && e.clientY === my) return; mx = e.clientX; my = e.clientY; if (!first) mouse(); }, { passive: true });
    document.body.classList.toggle('reduced', !!S.reduced);
  };
  /* ---------- in-game HUD and power bar ---------- */
  const HUD = { };
  G.hud = HUD;
  const AIM = { bomb: 'a cell', lightning: 'a tile', magnet: 'a tile', laser: 'a row' };
  const HOW = { pad: ['pick ', 'A fires, B cancels'], kbd: ['pick ', 'Enter fires, Esc cancels'], touch: ['tap ', 'tap it again to fire'] };
  let sig = '';
  HUD.init = function () {
    const act = (fn) => (e) => { const b = e.currentTarget; if (A()) A().resume(); fn(b); b.blur(); };
    $('hPause').addEventListener('click', act(() => G.main.pause())); $('bHint').addEventListener('click', act(() => g.useHint())); $('bUndo').addEventListener('click', act(() => g.undo())); $('bShuf').addEventListener('click', act(() => g.shuffle(false)));
    document.querySelectorAll('#pbar button').forEach((b) => b.addEventListener('click', act((el) => { if (g.arm) g.arm(el.dataset.p); sig = ''; HUD.update(g); })));
  };
  HUD.setup = function (game) {
    const timed = game.mode === 'timed', cost = game.COST || C.COST; $('hName').textContent = game.layout.name.toUpperCase(); $('hMode').textContent = timed ? 'TIMED' : 'ZEN';
    $('hMovesBox').classList.toggle('hidden', timed); document.querySelectorAll('#bar small').forEach((s) => s.classList.toggle('hidden', !timed));
    $('bHint').querySelector('small').textContent = '-' + cost.hint + 's'; $('bUndo').querySelector('small').textContent = '-' + cost.undo + 's'; $('bShuf').querySelector('small').textContent = '-' + cost.shuffle + 's';
    sig = ''; HUD.update(game);
  };
  HUD.update = function (game) {
    if (!game.L) return; const timed = game.mode === 'timed', t = timed ? game.clock : game.time, pw = game.pw || {}, via = G.input ? G.input.last : '', frozen = timed && game.freezeT > 0, lens = game.lensT > 0;
    const moves = game.state === 'play' ? game.movesLeft() : 0, armed = game.state === 'play' && game.armed ? game.armed : '', sel = via === 'pad' ? (game.POWERS || PK)[game.pwSel | 0] : '';
    const s = [Math.floor(game.score), Math.floor(t), game.left, moves, game.combo, game.stack.length, game.state, PK.map((k) => pw[k] | 0).join(','), armed, sel, via, frozen, lens].join('|');
    $('comboFill').style.width = Math.max(0, Math.min(100, game.comboT / C.COMBO_WIN * 100)) + '%';
    if (s === sig) return; sig = s;
    $('hScore').textContent = U.fmt(game.score); $('hTime').textContent = U.time(t); $('hTime').classList.toggle('low', timed && game.clock < 15 && !frozen); $('hTime').classList.toggle('frozen', frozen); $('hTiles').textContent = game.left; $('hMoves').textContent = moves;
    $('hCombo').textContent = game.combo > 1 ? 'x' + Math.min(8, game.combo) : ''; $('bUndo').disabled = !game.stack.length;
    for (const k of PK) { const b = $(PID[k]), n = pw[k] | 0; if (!b) continue; b.disabled = n <= 0 && armed !== k; b.classList.toggle('armed', armed === k); b.classList.toggle('sel', sel === k); b.classList.toggle('live', k === 'lens' && lens); b.querySelector('.n').textContent = n; }
    const ph = $('pHint'); ph.classList.toggle('hidden', !armed);
    if (armed) { const w = HOW[via] || ['pick ', 'Esc / B / right-click cancels']; ph.textContent = pname(armed).toUpperCase() + ': ' + w[0] + (AIM[armed] || 'a target') + '  -  ' + w[1]; }
  };
})((window.SGS = window.SGS || {}));
