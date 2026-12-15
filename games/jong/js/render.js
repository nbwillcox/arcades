/* Layout and drawing: nebula backdrop, tiles in the current tile style (side walls, optional live refraction and sheen), parallax tilt, then an overlay pass
   drawn after every tile (selection, hint, blocker, Time Lens and cursor rings, the power-up preview) and all the effects. Everything is in device pixels. */
(function (G) {
  'use strict';
  const GL = G.glass, S = G.settings, U = G.U, C = G.C || {}, K = G.core || {};
  const R = { dpr: 1, W: 1, H: 1, tw: 0, th: 0, ux: 0, uy: 0, t: 0, ox: 0, oy: 0, bx: 0, bw: 0, bh: 0, tilt: { x: 0, y: 0, tx: 0, ty: 0 }, inset: { t: 8, b: 8 }, layout: null, order: [], ex: 0, ey: 0 };
  G.render = R;
  const FONT = '"Segoe UI", "Helvetica Neue", Arial, system-ui, sans-serif', E = [], NODASH = [], TAU = Math.PI * 2, tmp = {};
  let PX = new Float32Array(0), PY = PX, PA = PX; // where each tile was drawn this frame and its alpha (0 = not drawn), for the overlay pass
  let solid = false, RG = null;                    // ring mode and ring colours of the style being drawn
  const rgba = (c, a) => 'rgba(' + c + ',' + (a > 0 ? (a < 1 ? Math.round(a * 1000) / 1000 : 1) : 0) + ')';
  const num = (v) => typeof v === 'number' && v === v;
  const rc = (k) => (RG && RG[k]) || GL.plain.rings[k];
  R.text = function (ctx, s, x, y, size, col, align, weight, glow) {
    ctx.font = (weight || 700) + ' ' + Math.round(size) + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = Math.round(size * 0.08) + 'px';
    if (glow) { ctx.strokeStyle = glow; ctx.lineWidth = size * 0.16; ctx.lineJoin = 'round'; ctx.globalAlpha *= 0.5; ctx.strokeText(s, x, y); ctx.globalAlpha /= 0.5; }
    ctx.fillStyle = col || '#fff'; ctx.fillText(s, x, y);
  };
  /* centred text for pops and banners; light (solid) styles get a dark outline first so white text reads on ivory */
  function label(ctx, s, x, y, size, col, weight, glow) {
    if (solid) {
      ctx.font = weight + ' ' + Math.round(size) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if ('letterSpacing' in ctx) ctx.letterSpacing = Math.round(size * 0.08) + 'px';
      ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,10,24,0.82)'; ctx.lineWidth = size * 0.26; ctx.strokeText(s, x, y);
    }
    R.text(ctx, s, x, y, size, col, 'center', weight, glow);
  }
  R.resize = function (canvas) {
    const raw = window.devicePixelRatio || 1, touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    R.dpr = Math.max(0.6, Math.min(touch ? 1.25 : 1.5, raw) * S.quality);
    R.W = canvas.width = Math.max(2, Math.round(window.innerWidth * R.dpr)); R.H = canvas.height = Math.max(2, Math.round(window.innerHeight * R.dpr));
    R.bgc = GL.cv(R.W >> 1, R.H >> 1); R.bgx = R.bgc.getContext('2d'); R.bgFrame = 0; R.bgReady = false;
    if (R.layout) R.setLayout(R.layout);
  };
  R.setInsets = function (t, b) { R.inset.t = t; R.inset.b = b; if (R.layout) R.setLayout(R.layout); };
  /* fit a layout into the free area; builds the tile sprites for that tile size. Tile width and height are even, so layer 0 lands on whole pixels */
  R.setLayout = function (lay) {
    R.layout = lay; const d = R.dpr, W = R.W, H = R.H, pad = 10 * d, aw = W - pad * 2, ah = H - (R.inset.t + R.inset.b) * d - pad * 2, zk = (lay.zmax + 1) * 0.15 * 1.5, asp = 1.3;
    let tw = Math.min(aw / (lay.w / 2 + zk), ah / (asp * lay.h / 2 + zk), (C.MAX_TILE || 118) * d);
    tw = Math.max(14, Math.floor(tw / 2) * 2); R.tw = tw; R.th = Math.floor(tw * asp / 2) * 2; R.ux = tw / 2; R.uy = R.th / 2; R.t = tw * 0.15;
    const totW = lay.w * R.ux + (lay.zmax + 1) * R.t * 1.5, totH = lay.h * R.uy + (lay.zmax + 1) * R.t * 1.5;
    R.ox = Math.round((W - totW) / 2 + lay.zmax * R.t * 1.5); R.oy = Math.round(R.inset.t * d + pad + (ah - totH) / 2 + lay.zmax * R.t * 1.5);
    R.bw = totW; R.bh = totH; R.bx = R.ox - lay.zmax * R.t * 1.5; R.ex = R.ey = R.t * 1.05;
    R.order = lay.tiles.map((t, i) => i).sort((a, b) => lay.tiles[a][2] - lay.tiles[b][2] || lay.tiles[a][0] - lay.tiles[b][0] || lay.tiles[a][1] - lay.tiles[b][1]);
    GL.build(R.tw, R.th); R.sec = { a: lay.hue || 0, b: lay.hue || 0, mix: 0 };
  };
  /* rebuild the sprites after a tile-style change; the layout and tile size stay */
  R.restyle = function () { if (R.layout) GL.build(R.tw, R.th, true); };
  R.setPointer = function (nx, ny) { R.tilt.tx = nx; R.tilt.ty = ny; };
  const px = (g, i) => R.ox + g.L.x[i] * R.ux - g.L.z[i] * R.ex, py = (g, i) => R.oy + g.L.y[i] * R.uy - g.L.z[i] * R.ey;
  R.pos = (g, i, o) => { o = o || {}; o.x = px(g, i); o.y = py(g, i); o.w = R.tw; o.h = R.th; return o; };
  R.center = (g, i, o) => { o = o || {}; o.x = px(g, i) + R.tw / 2; o.y = py(g, i) + R.th / 2; return o; };
  /* logical cells: (cx, cy) is the top-left corner of a 2 x 2 footprint in half-tile units, the same numbers tiles use. Layer 0 ignores the tilt */
  R.cellAt = (x, y) => ({ x: Math.round((x - R.ox) / (R.ux || 1) - 1) + 0, y: Math.round((y - R.oy) / (R.uy || 1) - 1) + 0 });
  R.cellCenter = (cx, cy, z, o) => { o = o || {}; z = z || 0; o.x = R.ox + cx * R.ux - z * R.ex + R.tw / 2; o.y = R.oy + cy * R.uy - z * R.ey + R.th / 2; return o; };
  /* top-most live tile under a device-pixel point, or -1 */
  R.hit = function (g, x, y) {
    if (!g.L) return -1;
    for (let k = R.order.length - 1; k >= 0; k--) {
      const i = R.order[k]; if (!g.alive[i] || g.introT < g.delay[i] + 0.35) continue;
      const tx = px(g, i), ty = py(g, i); if (x >= tx && x <= tx + R.tw && y >= ty && y <= ty + R.th) return i;
    }
    return -1;
  };
  /* ---------- ring and line helpers ---------- */
  /* strokes the current path as a ring line: additive glow on dark styles, a solid line over a dark outline on light ones */
  function stroke2(ctx, c, a, lw) {
    if (solid) { ctx.strokeStyle = rgba('10,10,20', 0.85 * a); ctx.lineWidth = lw * 2.3; ctx.stroke(); ctx.strokeStyle = rgba(c, a); ctx.lineWidth = lw * 1.15; ctx.stroke(); return; }
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(c, a * 0.28); ctx.lineWidth = lw * 3.4; ctx.stroke();
    ctx.strokeStyle = rgba(c, a); ctx.lineWidth = lw; ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  }
  function ring(ctx, x, y, w, h, rad, c, a, lw) { ctx.lineJoin = 'round'; GL.rr(ctx, x, y, w, h, rad); stroke2(ctx, c, a, lw); }
  /* four corner brackets just outside a tile-sized box */
  function brackets(ctx, x, y, w, h, o, len, c, a, lw) {
    const x0 = x - o, y0 = y - o, x1 = x + w + o, y1 = y + h + o; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    ctx.moveTo(x0, y0 + len); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0); ctx.moveTo(x1 - len, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + len);
    ctx.moveTo(x1, y1 - len); ctx.lineTo(x1, y1); ctx.lineTo(x1 - len, y1); ctx.moveTo(x0 + len, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - len);
    stroke2(ctx, c, a, lw); ctx.lineCap = 'butt';
  }
  /* strokes the current path as a hot beam (k = brightness 0..1, w = core width); the caller picks the blend mode */
  function line3(ctx, c, k, w, thin) {
    if (solid) { ctx.strokeStyle = rgba('10,10,20', k * 0.45); ctx.lineWidth = w * 1.7; ctx.stroke(); }
    else if (!thin) { ctx.strokeStyle = rgba(c, k * 0.22); ctx.lineWidth = w * 2.4; ctx.stroke(); }
    ctx.strokeStyle = rgba(c, k * (solid ? 0.95 : 0.6)); ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = rgba('255,255,255', k * (solid ? 0.85 : 1)); ctx.lineWidth = w * 0.36; ctx.stroke();
  }
  const hsh = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const topAt = (g, x, y) => { try { return K.cellTop ? K.cellTop(g.L, g.alive, x, y) : -1; } catch (e) { return -1; } };
  /* decoration must never stop the frame: a bad preview or zap is skipped and reported once */
  let warned = false;
  function guard(ctx, fn, a, b) {
    try { fn(ctx, a, b); } catch (e) { if (!warned) { warned = true; if (typeof console !== 'undefined') console.warn('SpaceJong render:', e); } ctx.setLineDash(NODASH); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  }
  /* ---------- overlay pass: every ring, after all tiles so a higher tile can never hide one ---------- */
  function overlays(ctx, g, time) {
    const L = g.L, n = L.n, free = g.freeSet || E, faces = g.faces || E, tw = R.tw, th = R.th, rad = GL.rad, d = R.dpr, lw = Math.max(1.5, d * 2), calm = !!S.reduced;
    const sel = g.sel >= 0 && PA[g.sel] > 0 ? g.sel : -1, live = (g.state === 'play' || g.state === 'stuck') && !g.demo, armed = live && g.armed ? g.armed : null;
    const same = (i) => sel >= 0 && i !== sel && faces[i] === faces[sel];
    const tr = (i, c, a, w) => { if (PA[i] > 0) ring(ctx, PX[i], PY[i], tw, th, rad, c, a * PA[i], w); };
    const wash = (i, c, a) => { if (PA[i] > 0) { GL.rr(ctx, PX[i], PY[i], tw, th, rad); ctx.fillStyle = rgba(c, a * PA[i]); ctx.fill(); } };
    if (sel >= 0) tr(sel, rc('sel'), calm ? 0.95 : 0.75 + Math.sin(time * 6) * 0.25, lw * 1.2);
    const hn = g.hint; if (hn) { const a = calm ? 0.9 : 0.4 + 0.6 * Math.abs(Math.sin(time * 5)); tr(hn.a, rc('hint'), a, lw * 1.3); tr(hn.b, rc('hint'), a, lw * 1.3); }
    const fl = g.flash; if (fl) for (let i = 0; i < n; i++) if (fl[i] > 0) tr(i, rc('flash'), Math.min(1, fl[i] * 3), lw * 1.2);
    // Time Lens: every tile that is part of an available match
    const ls = g.lensSet; if (g.lensT > 0 && ls) { const fade = Math.min(1, g.lensT), c = rc('lens'); for (let i = 0; i < n; i++) if (ls[i] && PA[i] > 0) { const a = fade * (calm ? 0.8 : 0.64 + 0.26 * Math.sin(time * 3.2 + i * 0.7)); wash(i, c, a * 0.16); tr(i, c, a, lw * 1.1); } }
    if (sel >= 0 && g.showMatches) { const a = calm ? 0.55 : 0.5 + 0.2 * Math.sin(time * 5); for (let i = 0; i < n; i++) if (free[i] && same(i)) tr(i, rc('match'), a, lw); }
    // mouse hover (free tiles only)
    const hv = g.hover; if (!g.useCursor && !armed && hv >= 0 && hv !== sel && free[hv]) tr(hv, same(hv) ? rc('match') : rc('cursor'), 0.85, lw);
    // power-up preview: exactly what the armed power-up would remove
    if (armed) {
      const pv = g.preview, ok = !!(pv && pv.ok), kind = (pv && pv.kind) || armed, ct = rc('target'), ce = rc('extra'), p = calm ? 0.8 : 0.7 + 0.3 * Math.sin(time * 4);
      // no preview in mouse mode means the pointer is off the board: nothing to show. With the cursor the aim is the cursor cell
      const aim = pv && num(pv.x) && num(pv.y) ? pv : g.useCursor && num(g.cx) && num(g.cy) ? { x: g.cx, y: g.cy } : null;
      let at = -1; if (aim) at = pv && num(pv.tile) ? pv.tile : aim.x === g.cx && aim.y === g.cy && g.cur >= 0 ? g.cur : topAt(g, aim.x, aim.y);
      if (!(PA[at] > 0)) at = -1;
      if (ok) {
        const main = pv.main || E, extra = pv.extra || E; let zt = 0; for (const i of main) if (L.z[i] > zt) zt = L.z[i];
        ctx.lineJoin = 'round';
        if (aim && kind === 'bomb') { // the 3 x 3 tile area, stretched up to the highest tile it takes
          GL.rr(ctx, R.ox + (aim.x - 2) * R.ux - zt * R.ex, R.oy + (aim.y - 2) * R.uy - zt * R.ey, tw * 3 + zt * R.ex, th * 3 + zt * R.ey, rad * 1.6); ctx.fillStyle = rgba(ct, 0.1 * p); ctx.fill(); stroke2(ctx, ct, 0.45 + 0.4 * p, lw * 1.2);
        } else if (aim && kind === 'laser') { // one tile high, right across the board
          const x0 = Math.max(0, R.bx - tw * 0.25), x1 = Math.min(R.W, R.bx + R.bw + tw * 0.25), y0 = R.oy + aim.y * R.uy - zt * R.ey, y1 = R.oy + aim.y * R.uy + th;
          ctx.fillStyle = rgba(ct, 0.13 * p); ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); stroke2(ctx, ct, 0.45 + 0.4 * p, lw);
        }
        for (const i of main) { wash(i, ct, 0.3 * p); tr(i, ct, 0.5 + 0.45 * p, i === at ? lw * 1.5 : lw * 1.1); }
        if (extra.length) {
          const a0 = at >= 0 ? { x: PX[at] + tw / 2, y: PY[at] + th / 2 } : aim ? R.cellCenter(aim.x, aim.y, 0, tmp) : null;
          for (const i of extra) { if (!(PA[i] > 0)) continue; wash(i, ce, 0.3 * p); tr(i, ce, 0.5 + 0.45 * p, lw * 1.1); if (a0) { ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(PX[i] + tw / 2, PY[i] + th / 2); stroke2(ctx, ce, 0.75 * p, lw * 0.55); } }
        }
      } else if (aim) { // nothing to hit here: a muted outline of the aim cell
        const q = at >= 0 ? null : R.cellCenter(aim.x, aim.y, 0, tmp), x = at >= 0 ? PX[at] : q.x - tw / 2, y = at >= 0 ? PY[at] : q.y - th / 2;
        ctx.setLineDash([tw * 0.16, tw * 0.11]); ring(ctx, x, y, tw, th, rad, ct, 0.45, lw); ctx.setLineDash(NODASH);
      }
    }
    // keyboard / gamepad cursor, last and thickest: on a tile (free, blocked or matching the selection) or as an outlined empty cell
    if (g.useCursor && live) {
      // the ring sits just outside the tile edge, so a selection, hint or target ring on the same tile stays visible inside it
      const cu = g.cur, g0 = lw * 1.8, o = g0 + lw * 1.6 + Math.max(d, tw * 0.03) + (calm ? 0 : (0.5 + 0.5 * Math.sin(time * 4)) * tw * 0.035), bl = tw * 0.24;
      if (cu >= 0 && PA[cu] > 0) {
        const c = armed ? rc('target') : !free[cu] ? rc('blocked') : same(cu) ? rc('match') : rc('cursor');
        ring(ctx, PX[cu] - g0, PY[cu] - g0, tw + g0 * 2, th + g0 * 2, rad + g0, c, 0.95, lw * 1.7); brackets(ctx, PX[cu], PY[cu], tw, th, o, bl, c, 0.95, lw * 1.5);
      } else if (num(g.cx) && num(g.cy)) {
        const q = R.cellCenter(g.cx, g.cy, 0, tmp), x = q.x - tw / 2, y = q.y - th / 2, c = armed ? rc('target') : rc('cursor');
        ctx.setLineDash([tw * 0.16, tw * 0.11]); ring(ctx, x, y, tw, th, rad, c, 0.8, lw * 1.2); ctx.setLineDash(NODASH); brackets(ctx, x, y, tw, th, o, bl, c, 0.9, lw * 1.5);
      }
    }
  }
  /* ---------- power-up effects (g.zaps): blast, band, bolt, pull, lens ---------- */
  function zaps(ctx, g, d) {
    const zs = g.zaps; if (!zs || !zs.length) return;
    const calm = !!S.reduced, ease = U.easeOutCubic; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const z of zs) {
      if (!z || !(z.life > 0) || !(z.age < z.life) || !num(z.x) || !num(z.y)) continue;
      const k = Math.max(0, z.age / z.life), f = 1 - k, c = z.col || '255,255,255', r = num(z.r) ? z.r : R.tw, x2 = num(z.x2) ? z.x2 : z.x, y2 = num(z.y2) ? z.y2 : z.y;
      if (z.kind === 'blast') { // flash disc and shock ring growing to radius r
        const rr = r * ease(k);
        if (!calm) { ctx.fillStyle = rgba(c, f * f * 0.3); ctx.beginPath(); ctx.arc(z.x, z.y, rr, 0, TAU); ctx.fill(); if (k < 0.35) { ctx.fillStyle = rgba('255,255,255', (1 - k / 0.35) * 0.5); ctx.beginPath(); ctx.arc(z.x, z.y, rr * 0.55, 0, TAU); ctx.fill(); } }
        ctx.beginPath(); ctx.arc(z.x, z.y, rr, 0, TAU); line3(ctx, c, f, d * (calm ? 2 : 5) * (0.4 + f * 0.6), calm);
      } else if (z.kind === 'band') { // beam along one row: sweeps out from x to x2, then fades
        const xe = z.x + (x2 - z.x) * (calm ? 1 : Math.min(1, z.age / (z.life * 0.18))), x0 = Math.min(z.x, xe), w = Math.abs(xe - z.x), h1 = r * (calm ? 0.2 : 0.45) * (0.4 + f * 0.6), h2 = Math.max(d, r * 0.12 * f);
        if (!calm) { ctx.fillStyle = rgba(c, f * 0.22); ctx.fillRect(x0, z.y - r / 2, w, r); }
        ctx.fillStyle = rgba(c, f * (solid ? 0.9 : 0.7)); ctx.fillRect(x0, z.y - h1 / 2, w, h1); ctx.fillStyle = rgba('255,255,255', f * (solid ? 0.85 : 1)); ctx.fillRect(x0, z.y - h2 / 2, w, h2);
      } else if (z.kind === 'bolt') { // jagged line that re-forks a few times a second
        const dx = x2 - z.x, dy = y2 - z.y, len = Math.hypot(dx, dy) || 1, sg = Math.max(4, Math.min(12, Math.round(len / (R.tw * 0.4)))), nx = -dy / len, ny = dx / len, amp = Math.min(r, R.tw * 0.4, len * 0.2), sd = z.x * 0.37 + z.y * 0.11 + x2 * 0.13 + y2 * 0.61 + (calm ? 0 : Math.floor(z.age * 22) * 7.3);
        ctx.beginPath(); ctx.moveTo(z.x, z.y); for (let j = 1; j < sg; j++) { const t = j / sg, o = (hsh(sd + j * 3.7) - 0.5) * 2 * amp; ctx.lineTo(z.x + dx * t + nx * o, z.y + dy * t + ny * o); } ctx.lineTo(x2, y2);
        line3(ctx, c, f, d * (calm ? 2 : 3.6) * (0.5 + f * 0.5), calm);
      } else if (z.kind === 'pull') { // faint track with a bright head sliding from x,y to x2,y2
        const e = ease(k), hx = z.x + (x2 - z.x) * e, hy = z.y + (y2 - z.y) * e, e0 = Math.max(0, e - 0.28), hr = Math.max(d * 3, Math.min(r * 0.3, d * 9)) * (calm ? 0.6 : 1) * (0.5 + f * 0.5);
        ctx.strokeStyle = rgba(c, f * (solid ? 0.6 : 0.35)); ctx.lineWidth = d * (calm ? 1 : 2); ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.lineTo(x2, y2); ctx.stroke();
        if (!calm) { ctx.beginPath(); ctx.moveTo(z.x + (x2 - z.x) * e0, z.y + (y2 - z.y) * e0); ctx.lineTo(hx, hy); line3(ctx, c, f, d * 4.5, false); }
        ctx.fillStyle = rgba(c, f); ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.fill();
      } else if (z.kind === 'lens') { // soft ring growing to radius r
        const rr = r * ease(k);
        if (!calm) { ctx.strokeStyle = rgba(c, f * 0.3); ctx.lineWidth = d * (2 + 12 * f); ctx.beginPath(); ctx.arc(z.x, z.y, rr, 0, TAU); ctx.stroke(); }
        ctx.strokeStyle = rgba(c, f * 0.85); ctx.lineWidth = d * (calm ? 1.5 : 2.5); ctx.beginPath(); ctx.arc(z.x, z.y, rr, 0, TAU); ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
  }
  /* ---------- the frame ---------- */
  R.draw = function (ctx, g, time, dt) {
    const W = R.W, H = R.H, d = R.dpr, L = g.L, lay = R.layout;
    if (lay) GL.build(R.tw, R.th); // a no-op unless the tile size or the tile style changed
    const st = GL.style(), dim = Math.min(0.9, +st.dim || 0); solid = st.ringMode === 'solid'; RG = st.rings;
    // backdrop at half resolution, refreshed every frame (every other frame on slow machines); light styles darken it so the tiles are not fighting the nebula
    R.bgFrame++; if (S.quality >= 0.8 || R.bgFrame % 2 === 0 || !R.bgReady) { GL.backdrop(R.bgx, R.bgc.width, R.bgc.height, time, R.sec || { a: 0, b: 0, mix: 0 }, 1 + (g.combo || 0) * 0.6); R.bgReady = true; }
    ctx.drawImage(R.bgc, 0, 0, W, H);
    if (dim > 0) { ctx.fillStyle = 'rgba(3,5,16,' + dim + ')'; ctx.fillRect(0, 0, W, H); }
    if (!L || !lay) return;
    if (PX.length < L.n) { PX = new Float32Array(L.n); PY = new Float32Array(L.n); PA = new Float32Array(L.n); }
    // parallax tilt: pointer on desktop, slow drift otherwise
    const T = R.tilt, drift = !S.tilt || S.reduced ? 0 : 1;
    T.x += (T.tx * drift - T.x) * Math.min(1, dt * 4); T.y += (T.ty * drift - T.y) * Math.min(1, dt * 4);
    const sx = drift ? T.x + Math.sin(time * 0.31) * 0.12 : 0, sy = drift ? T.y + Math.cos(time * 0.27) * 0.1 : 0;
    R.ex = R.t * (1.05 + 0.5 * sx); R.ey = R.t * (1.05 + 0.5 * sy);
    ctx.save();
    if (g.shakeA > 0.2 && S.shake && !S.reduced) ctx.translate((Math.random() - 0.5) * g.shakeA * d, (Math.random() - 0.5) * g.shakeA * d);
    // soft glow pool and drop shadow under the board
    const bx = R.bx, by = R.oy - lay.zmax * R.t * 1.5, cx = bx + R.bw / 2, cy = by + R.bh / 2, hue = GL.HUES[(lay.hue || 0) % 6], pc = GL.hsl(hue + 20, 80, 55).map(Math.round).join(','), pa = (0.2 + (g.pulse || 0) * 0.3) * (1 - dim * 0.6);
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R.bw * 0.62); gr.addColorStop(0, rgba(pc, pa)); gr.addColorStop(1, 'rgba(' + pc + ',0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(cx - R.bw * 0.65, cy - R.bh * 0.9, R.bw * 1.3, R.bh * 1.8); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(2,3,12,0.34)'; const tw = R.tw, th = R.th, sdx = R.ex * 2.6, sdy = R.ey * 2.6;
    for (const i of R.order) { if (L.z[i] !== 0 || !g.alive[i]) continue; const u = (g.introT - g.delay[i]) / 0.6; if (!(u > 0.3)) continue; ctx.beginPath(); ctx.roundRect(px(g, i) + sdx, py(g, i) + sdy, tw, th, GL.rad); ctx.fill(); }
    // tiles only, bottom layer first; the rings come afterwards
    const refr = !!st.refract, hq = refr && S.glass === 'high', shn = +st.sheen || 0, shA = Math.min(0.92, (+st.shadeA || 0) * (g.state === 'lost' ? 1.75 : 1)), free = g.freeSet || E, rad = GL.rad, ex = R.ex, ey = R.ey, bg = R.bgc, bs = 0.5;
    const sides = GL.sides, spr = GL.spr, ew = Math.max(1, d), sk = g.shuf ? Math.sin(U.clamp(g.shuf.t, 0, 1) * Math.PI) : 0;
    PA.fill(0);
    for (const i of R.order) {
      if (!g.alive[i]) continue;
      let u = (g.introT - g.delay[i]) / 0.6; if (!(u > 0)) continue; u = u > 1 ? 1 : u;
      const z = L.z[i], f = g.faces[i], sd = sides[f] || sides[0], lift = g.lift[i];
      let x = px(g, i), y = py(g, i), al = u < 1 ? Math.min(1, u * 4) : 1;
      if (!drift) { x = Math.round(x); y = Math.round(y); } // still board: keep the sprites on whole pixels
      if (lift) { x -= lift * R.t * 0.8; y -= lift * R.t * 1.1; }
      if (u < 1) y -= (1 - U.bounce(u)) * H * 0.7;
      if (sk) { x += (cx - tw / 2 - x) * sk * 0.92; y += (cy - th / 2 - y) * sk * 0.92 + (S.reduced ? 0 : Math.sin(time * 30 + i) * sk * 4 * d); al *= 1 - sk * 0.35; }
      if (g.shk[i] > 0) x += Math.sin(g.shk[i] * 70) * g.shk[i] * R.t * 1.6;
      if (g.appear[i] > 0) { const ap = Math.max(0, 1 - g.appear[i] / 0.5); al *= ap; y -= (1 - ap) * th * 0.5; }
      PX[i] = x; PY[i] = y; PA[i] = al; ctx.globalAlpha = al;
      // thickness: right and bottom walls and the line along their outer edge (opaque styles also fill the notch behind the rounded corner)
      ctx.fillStyle = sd.right; ctx.beginPath(); ctx.moveTo(x + tw, y + rad); ctx.lineTo(x + tw + ex, y + ey + rad); ctx.lineTo(x + tw + ex, y + th + ey); ctx.lineTo(x + tw, y + th); if (!refr) ctx.lineTo(x + tw - rad, y + th - rad); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sd.bottom; ctx.beginPath(); ctx.moveTo(x + rad, y + th); ctx.lineTo(x + ex + rad, y + th + ey); ctx.lineTo(x + tw + ex, y + th + ey); ctx.lineTo(x + tw, y + th); if (!refr) ctx.lineTo(x + tw - rad, y + th - rad); ctx.closePath(); ctx.fill();
      if (sd.edge) { ctx.strokeStyle = sd.edge; ctx.lineWidth = ew; ctx.beginPath(); ctx.moveTo(x + tw + ex, y + ey + rad); ctx.lineTo(x + tw + ex, y + th + ey); ctx.lineTo(x + ex + rad, y + th + ey); ctx.stroke(); }
      // see-through styles: a magnified, shifted slice of the live nebula inside the face (or a flat backing on low quality)
      if (hq) {
        const mag = 1.7 + z * 0.12, sw = tw / mag * bs, sh = th / mag * bs, lx = x + tw / 2 + (x - cx) * 0.1, ly = y + th / 2 + (y - cy) * 0.1 + Math.sin(time * 0.9 + x * 0.013) * th * 0.03;
        ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, tw, th, rad); ctx.clip();
        ctx.drawImage(bg, Math.max(0, Math.min(bg.width - sw, lx * bs - sw / 2)), Math.max(0, Math.min(bg.height - sh, ly * bs - sh / 2)), sw, sh, x, y, tw, th);
        ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x, y, tw, th); ctx.restore();
      } else if (refr) { ctx.fillStyle = GL.back[f] || GL.back[0]; ctx.beginPath(); ctx.roundRect(x, y, tw, th, rad); ctx.fill(); }
      ctx.drawImage(spr[f] || spr[0], x, y, tw, th);
      // blocked tiles sink into the style's shade; free ones catch the moving sheen
      if (!free[i]) { if (S.dim && shA > 0) { ctx.globalAlpha = al * shA; ctx.drawImage(GL.shade, x, y, tw, th); } }
      else if (shn > 0) { const sh = Math.sin((x + y) * 0.011 / (tw / 70) - time * 1.6) - 0.82; if (sh > 0) { ctx.globalAlpha = al * Math.min(1, sh * 3.5) * 0.6 * shn; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(GL.sheen, x, y, tw, th); ctx.globalCompositeOperation = 'source-over'; } }
    }
    ctx.globalAlpha = 1;
    guard(ctx, overlays, g, time);
    // effects (additive on dark styles; plain on light ones, where a glow would vanish)
    const fx = solid ? 'source-over' : 'lighter'; ctx.globalCompositeOperation = fx;
    for (const r of g.rings || E) { const k = r.age / r.life, rr = r.r0 + (r.r1 - r.r0) * U.easeOutCubic(k); ctx.strokeStyle = rgba(r.col, (1 - k) * 0.9); ctx.lineWidth = Math.max(1, d * 4 * (1 - k)); ctx.beginPath(); ctx.arc(r.x, r.y, rr, 0, TAU); ctx.stroke(); }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const b of g.beams || E) { const k = 1 - b.age / b.life; if (!(k > 0) || !b.pts) continue; ctx.beginPath(); b.pts.forEach((q, j) => (j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); line3(ctx, b.col, k, d * 5 * (0.6 + k * 0.6), false); }
    guard(ctx, zaps, g, d); ctx.globalCompositeOperation = fx;
    for (const s of g.sparks || E) { const k = 1 - s.age / s.life; ctx.fillStyle = rgba(s.col, k); const r = s.r * (0.4 + k * 0.6); ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2); }
    ctx.globalCompositeOperation = 'source-over';
    for (const s of g.shards || E) GL.drawShard(ctx, s);
    for (const p of g.pops || E) { const k = p.age / p.life; ctx.globalAlpha = Math.max(0, Math.min(1, (1 - k) * 2)); label(ctx, p.text, p.x, p.y - k * 60 * d, p.size * d * (1 + Math.min(0.3, (1 - k) * 0.3)), '#fff', 800, 'rgb(' + p.col + ')'); }
    ctx.globalAlpha = 1;
    ctx.restore();
    // banners and flash on top (not shaken)
    for (const b of g.banners || E) {
      const k = b.age / b.life, sc = k < 0.15 ? U.easeOutBack(k / 0.15) : 1, a = k > 0.75 ? (1 - k) / 0.25 : 1; ctx.save(); ctx.translate(W / 2, b.y !== undefined ? b.y : H * 0.46); ctx.scale(sc, sc); ctx.globalAlpha = Math.max(0, Math.min(1, a));
      label(ctx, b.text, 0, 0, b.size * d, b.col || '#fff', 900, b.glow || 'rgb(80,180,255)'); ctx.restore();
    }
    if (g.flashA > 0.01 && !S.reduced) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, g.flashA) + ')'; ctx.fillRect(0, 0, W, H); }
    if (g.state === 'lost') { ctx.fillStyle = 'rgba(40,0,10,' + Math.min(0.5, (g.endT || 0) * 0.4) + ')'; ctx.fillRect(0, 0, W, H); }
  };
})((window.SGS = window.SGS || {}));
