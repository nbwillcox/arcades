/* Tile sprites in the current tile style (see styles.js): one cached canvas per face plus its side-wall colours, the blocked-tile shade and the moving sheen.
   Also board thumbnails, the Settings style preview, the nebula backdrop and the shatter shards. */
(function (G) {
  'use strict';
  const GL = {};
  G.glass = GL;
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  GL.rr = rr;
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  GL.cv = cv;
  const rgba = (c, a, k) => 'rgba(' + Math.round(c[0] * (k || 1)) + ',' + Math.round(c[1] * (k || 1)) + ',' + Math.round(c[2] * (k || 1)) + ',' + a + ')';
  GL.rgba = rgba;
  const NF = (G.styles && G.styles.NFACE) || 18;
  const radOf = (w, h) => (G.styles && G.styles.rad ? G.styles.rad(w, h) : Math.min(w, h) * 0.12);
  const body = (x, w, h) => { const m = Math.max(1, w * 0.02); rr(x, m, m, w - m * 2, h - m * 2, radOf(w, h)); };
  /* plain stand-in tile with the face number: used when no style is registered or a style's face() throws, so the game still runs */
  function plain(x, id, w, h) {
    body(x, w, h); x.fillStyle = '#e8ecf6'; x.fill(); x.strokeStyle = '#34405f'; x.lineWidth = Math.max(1, w * 0.045); x.stroke();
    x.fillStyle = '#18203a'; x.font = '900 ' + Math.round(h * 0.42) + 'px "Segoe UI", "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(id), w / 2, h * 0.53);
  }
  GL.plain = {
    id: 'plain', name: 'Plain', faces: [], face: plain, tint: () => [150, 190, 255], side: () => ({ right: '#27325a', bottom: '#3a4a7c', edge: 'rgba(170,205,255,0.6)' }),
    shade: '14,18,40', shadeA: 0.42, ringMode: 'solid', refract: false, sheen: 0, dim: 0.45, thumb: { top: '#eef2fa', top2: '#b9c4dc', side: '#27325a', line: 'rgba(20,28,56,0.7)' },
    rings: { sel: '255,196,60', cursor: '70,190,255', blocked: '255,110,120', match: '70,220,130', hint: '255,170,40', flash: '255,60,80', lens: '120,200,255', target: '255,130,50', extra: '235,90,220' },
  };
  /* the style in use; never undefined */
  GL.style = () => (G.styles && G.styles.cur && G.styles.cur()) || GL.plain;
  const sideOf = (st, id) => { try { const s = st.side(id); if (s && s.right && s.bottom) return s; } catch (e) { /* fall through */ } return GL.plain.side(id); };
  const tintOf = (st, id) => { try { const c = st.tint(id); if (c && c.length >= 3) return c; } catch (e) { /* fall through */ } return GL.plain.tint(id); };
  function sprite(st, id, w, h) {
    let c = cv(w, h); const x = c.getContext('2d');
    try { x.save(); st.face(x, id, w, h); x.restore(); } catch (e) {
      c = cv(w, h); plain(c.getContext('2d'), id, w, h);
      if (!GL.err) { GL.err = String((e && e.message) || e); if (typeof console !== 'undefined') console.warn('SpaceJong: tile style "' + st.id + '" face ' + id + ' failed: ' + GL.err); }
    }
    return c;
  }
  function shade(st, w, h) { const c = cv(w, h), x = c.getContext('2d'); body(x, w, h); x.fillStyle = 'rgb(' + (st.shade || GL.plain.shade) + ')'; x.fill(); return c; }
  function sheen(w, h) { const c = cv(w, h), x = c.getContext('2d'), gr = x.createLinearGradient(0, h, w, 0); gr.addColorStop(0.3, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.7, 'rgba(255,255,255,0)'); body(x, w, h); x.fillStyle = gr; x.fill(); return c; }
  GL.tw = 0; GL.th = 0; GL.styleId = ''; GL.spr = []; GL.sides = []; GL.back = []; GL.rad = 0; GL.solid = false; GL.err = '';
  /* build every face sprite (and the side colours, shade and sheen) for a tile of tw x th device pixels; a no-op unless the size or the tile style changed */
  GL.build = function (tw, th, force) {
    tw = Math.round(tw); th = Math.round(th); if (!(tw > 0 && th > 0)) return;
    const st = GL.style(); if (!force && tw === GL.tw && th === GL.th && st.id === GL.styleId) return;
    GL.tw = tw; GL.th = th; GL.styleId = st.id; GL.err = ''; GL.solid = st.ringMode === 'solid'; GL.spr = []; GL.sides = []; GL.back = [];
    for (let id = 0; id < NF; id++) {
      GL.spr.push(sprite(st, id, tw, th)); GL.sides.push(sideOf(st, id));
      const c = tintOf(st, id); GL.back.push('rgba(' + Math.round(c[0] * 0.25) + ',' + Math.round(c[1] * 0.25) + ',' + Math.round(40 + c[2] * 0.3) + ',0.8)'); // backing for see-through faces when refraction is off
    }
    GL.shade = shade(st, tw, th); GL.sheen = sheen(tw, th); GL.rad = radOf(tw, th);
  };
  /* ---------- board thumbnail (gallery cards) in the current style ---------- */
  GL.thumb = function (c, lay) {
    const x = c.getContext('2d'), W = c.width, H = c.height, tc = GL.style().thumb || GL.plain.thumb, zm = lay.zmax || 0; x.clearRect(0, 0, W, H);
    const sc = Math.min((W - 10) / (lay.w + zm * 0.6 + 0.8), (H - 10) / (lay.h * 1.25 + zm * 0.6 + 0.8)), tw = 2 * sc, th = 2 * sc * 1.25, t = sc * 0.3;
    const ox = (W - lay.w * sc - zm * t) / 2 + zm * t, oy = (H - lay.h * sc * 1.25 - zm * t) / 2 + zm * t;
    const ord = lay.tiles.map((q, i) => i).sort((a, b) => lay.tiles[a][2] - lay.tiles[b][2] || lay.tiles[a][0] - lay.tiles[b][0] || lay.tiles[a][1] - lay.tiles[b][1]);
    for (const i of ord) {
      const q = lay.tiles[i], px = ox + q[0] * sc - q[2] * t, py = oy + q[1] * sc * 1.25 - q[2] * t;
      x.fillStyle = tc.side; x.fillRect(px + t * 0.6, py + t * 0.6, tw, th);
      const gr = x.createLinearGradient(px, py, px + tw, py + th); gr.addColorStop(0, tc.top); gr.addColorStop(1, tc.top2 || tc.top);
      rr(x, px, py, tw, th, tw * 0.14); x.fillStyle = gr; x.fill();
      if (q[2] < zm) { x.fillStyle = 'rgba(0,2,14,' + Math.min(0.24, (zm - q[2]) * 0.07) + ')'; x.fill(); } // lower layers sit a little darker
      x.strokeStyle = tc.line; x.lineWidth = 1; x.stroke();
    }
  };
  /* ---------- Settings preview: three sample tiles of one style on a dark panel ---------- */
  function sample(x, st, f, px, py, tw, th, t) {
    const rad = radOf(tw, th), sd = sideOf(st, f), op = !st.refract;
    x.fillStyle = sd.right; x.beginPath(); x.moveTo(px + tw, py + rad); x.lineTo(px + tw + t, py + t + rad); x.lineTo(px + tw + t, py + th + t); x.lineTo(px + tw, py + th); if (op) x.lineTo(px + tw - rad, py + th - rad); x.closePath(); x.fill();
    x.fillStyle = sd.bottom; x.beginPath(); x.moveTo(px + rad, py + th); x.lineTo(px + t + rad, py + th + t); x.lineTo(px + tw + t, py + th + t); x.lineTo(px + tw, py + th); if (op) x.lineTo(px + tw - rad, py + th - rad); x.closePath(); x.fill();
    x.strokeStyle = sd.edge || sd.bottom; x.lineWidth = 1; x.beginPath(); x.moveTo(px + tw + t, py + t + rad); x.lineTo(px + tw + t, py + th + t); x.lineTo(px + t + rad, py + th + t); x.stroke();
    if (!op) { x.save(); x.translate(px, py); body(x, tw, th); x.clip(); x.drawImage(anyNeb(), 50 + f * 11, 30 + f * 4, 64, 64 * th / tw, 0, 0, tw, th); x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(0, 0, tw, th); x.restore(); }
    x.drawImage(sprite(st, f, tw, th), px, py);
  }
  GL.preview = function (c, id) {
    const x = c.getContext('2d'), W = c.width, H = c.height, SS = G.styles, st = (SS && SS.get && SS.get(id)) || GL.plain, pr = Math.min(W, H) * 0.16; x.clearRect(0, 0, W, H);
    x.save(); rr(x, 0.5, 0.5, W - 1, H - 1, pr); x.clip(); x.fillStyle = '#070a1c'; x.fillRect(0, 0, W, H);
    x.globalAlpha = 0.9; x.drawImage(anyNeb(), 0, 0, W, H); x.globalAlpha = 1; x.fillStyle = 'rgba(3,5,16,' + Math.min(0.85, 0.25 + (+st.dim || 0) * 0.7) + ')'; x.fillRect(0, 0, W, H); x.restore();
    rr(x, 0.5, 0.5, W - 1, H - 1, pr); x.strokeStyle = 'rgba(150,210,255,0.4)'; x.lineWidth = 1; x.stroke();
    const asp = 1.3, gk = 0.24, tk = 0.15, tw = Math.max(8, Math.floor(Math.min(W * 0.88 / (3 + gk * 2 + tk), H * 0.8 / (asp + tk)))), th = Math.round(tw * asp), t = tw * tk, gap = tw * gk;
    let px = Math.round((W - (tw * 3 + gap * 2 + t)) / 2); const py = Math.round((H - (th + t)) / 2);
    for (const f of [0, 9, 13]) { sample(x, st, f, px, py, tw, th, t); px += Math.round(tw + gap); }
  };

  /* ---------- the nebula backdrop ---------- */
  const hash = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const fbm = (x, y, s) => { let t = 0, a = 0.5; for (let i = 0; i < 5; i++) { t += a * vn(x, y, s + i); x *= 2.03; y *= 2.03; a *= 0.5; } return t; };
  const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0) * 255, f(8) * 255, f(4) * 255]; };
  GL.hsl = hsl;
  GL.HUES = [205, 285, 22, 150, 330, 48];
  const neb = [], anyNeb = () => { for (const n of neb) if (n) return n; return GL.nebula(0); }; // a nebula that is already painted (making one costs a few frames)
  GL.nebula = function (i) {
    if (neb[i]) return neb[i];
    const W = 320, H = 180, c = cv(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, hue = GL.HUES[i % 6], seed = 11 + i * 17;
    const c1 = hsl(hue, 78, 24), c2 = hsl(hue + 42, 90, 52), c3 = hsl(hue - 34, 95, 70), c0 = hsl(hue, 60, 5), mx = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
      const w2 = fbm(xx / 38 + 7, yy / 38, seed + 9), n = fbm(xx / 60 + w2 * 1.4, yy / 60 + w2 * 0.9, seed), lane = Math.max(0, Math.min(1, (fbm(xx / 46, yy / 30, seed + 21) - 0.5) * 3.4));
      const t = Math.max(0, Math.min(1, (n - 0.32) * 2.6)), col = t < 0.45 ? mx(c0, c1, t / 0.45) : t < 0.8 ? mx(c1, c2, (t - 0.45) / 0.35) : mx(c2, c3, (t - 0.8) / 0.2);
      const dk = (1 - lane * 0.55) * 0.84, o = (yy * W + xx) * 4; d[o] = col[0] * dk; d[o + 1] = col[1] * dk; d[o + 2] = col[2] * dk; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); return (neb[i] = c);
  };
  const stars = []; for (let i = 0; i < 150; i++) stars.push({ x: Math.random(), y: Math.random(), s: Math.random() < 0.12 ? 2 : 1, p: Math.random() * 6.28, z: 0.2 + Math.random() * 0.8 });
  /* sec = { a, b, mix }: two sector palettes cross-fading */
  GL.backdrop = function (ctx, w, h, time, sec, level) {
    ctx.fillStyle = '#04050f'; ctx.fillRect(0, 0, w, h);
    const sc = Math.max(w / 320, h / 180) * 1.3;
    const layer = (i, a, k, ox, oy, op) => { const nb = GL.nebula(i), s2 = sc * k; ctx.globalAlpha = a; ctx.globalCompositeOperation = op || 'source-over'; ctx.drawImage(nb, (w - 320 * s2) / 2 + ox, (h - 180 * s2) / 2 + oy, 320 * s2, 180 * s2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
    const dx = Math.sin(time * 0.07) * w * 0.03, dy = Math.cos(time * 0.05) * h * 0.02;
    layer(sec.a, 1 - sec.mix, 1, dx, dy);
    if (sec.mix > 0) layer(sec.b, sec.mix, 1, dx, dy);
    layer(sec.mix > 0.5 ? sec.b : sec.a, 0.3, 1.7, -Math.sin(time * 0.05) * w * 0.05, Math.cos(time * 0.04) * h * 0.04, 'lighter');
    // planet with a ring
    const hue = GL.HUES[(sec.mix > 0.5 ? sec.b : sec.a) % 6], px = w * 0.84, py = h * 0.8, pr = Math.min(w, h) * 0.3, pc = hsl(hue + 20, 55, 46), pd = hsl(hue + 20, 60, 10), rgb = (c) => c.map(Math.round).join(',');
    ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, 6.2832); ctx.clip();
    let gr = ctx.createRadialGradient(px - pr * 0.45, py - pr * 0.5, pr * 0.05, px, py, pr * 1.15); gr.addColorStop(0, 'rgb(' + rgb(pc) + ')'); gr.addColorStop(1, 'rgb(' + rgb(pd) + ')'); ctx.fillStyle = gr; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    ctx.globalAlpha = 0.18; ctx.fillStyle = '#fff'; for (let i = 0; i < 7; i++) ctx.fillRect(px - pr, py - pr + pr * (0.2 + i * 0.27) + Math.sin(time * 0.3 + i) * 3, pr * 2, pr * 0.08);
    ctx.globalAlpha = 1; gr = ctx.createRadialGradient(px + pr * 0.5, py + pr * 0.4, pr * 0.2, px + pr * 0.5, py + pr * 0.4, pr * 1.3); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(2,3,12,0.9)'); ctx.fillStyle = gr; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2); ctx.restore();
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(' + rgb(pc) + ',0.5)'; ctx.lineWidth = pr * 0.04; ctx.beginPath(); ctx.arc(px, py, pr * 1.01, 0, 6.2832); ctx.stroke();
    ctx.lineWidth = pr * 0.1; ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.ellipse(px, py, pr * 1.7, pr * 0.34, -0.4, 0, 6.2832); ctx.stroke();
    ctx.lineWidth = pr * 0.03; ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(px, py, pr * 1.9, pr * 0.38, -0.4, 0, 6.2832); ctx.stroke();
    // wandering light orbs: glass tiles refract these into colour
    for (let i = 0; i < 3; i++) {
      const ox = w * (0.5 + Math.sin(time * (0.13 + i * 0.05) + i * 2) * 0.42), oy = h * (0.5 + Math.cos(time * (0.11 + i * 0.04) + i * 3) * 0.42), rad = Math.min(w, h) * 0.45, c = hsl(hue + i * 70 - 40, 90, 55);
      gr = ctx.createRadialGradient(ox, oy, 0, ox, oy, rad); gr.addColorStop(0, 'rgba(' + rgb(c) + ',0.28)'); gr.addColorStop(1, 'rgba(' + rgb(c) + ',0)'); ctx.fillStyle = gr; ctx.fillRect(ox - rad, oy - rad, rad * 2, rad * 2);
    }
    // stars (they stretch into streaks as the level climbs)
    const spd = Math.min(1, (level - 1) / 14);
    for (const s of stars) { const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2 * s.z + s.p)), yy = ((s.y + time * 0.012 * s.z * (1 + spd * 4)) % 1) * h, q = s.s * (w > 900 ? 1.6 : 1); ctx.fillStyle = 'rgba(255,255,255,' + (a * s.z).toFixed(2) + ')'; ctx.fillRect(s.x * w, yy, q, q * (1 + spd * 3 * s.z)); }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- shatter shards: a removed tile breaks into 8 triangles flying away from (ox, oy) ---------- */
  GL.shards = function (out, cx, cy, w, h, col, ox, oy, power) {
    const hw = w / 2, hh = h / 2, P = [[-hw, -hh], [0, -hh], [hw, -hh], [hw, 0], [hw, hh], [0, hh], [-hw, hh], [-hw, 0]], jx = (Math.random() - 0.5) * w * 0.2, jy = (Math.random() - 0.5) * h * 0.2;
    for (let i = 0; i < 8; i++) {
      const a = P[i], b = P[(i + 1) % 8], gx = (a[0] + b[0] + jx) / 3, gy = (a[1] + b[1] + jy) / 3, mx = cx + gx, my = cy + gy, dx = mx - ox, dy = my - oy, d = Math.hypot(dx, dy) || 1;
      out.push({ x: mx, y: my, vx: dx / d * (150 + Math.random() * 260) * power + (Math.random() - 0.5) * 140, vy: dy / d * (90 + Math.random() * 180) * power - 160 - Math.random() * 200, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16, life: 0.8 + Math.random() * 0.7, age: 0, col, tri: [[a[0] - gx, a[1] - gy], [b[0] - gx, b[1] - gy], [jx - gx, jy - gy]] });
    }
  };
  /* light (solid ring mode) styles get opaque chips with a dark rim, since a white glow is lost on ivory or paper */
  GL.drawShard = function (ctx, s) {
    const k = 1 - s.age / s.life, [r, g, b] = s.col, so = GL.solid;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.4));
    ctx.beginPath(); ctx.moveTo(s.tri[0][0], s.tri[0][1]); ctx.lineTo(s.tri[1][0], s.tri[1][1]); ctx.lineTo(s.tri[2][0], s.tri[2][1]); ctx.closePath();
    ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + (so ? 0.85 : 0.5) + ')'; ctx.fill(); ctx.strokeStyle = so ? 'rgba(16,18,34,0.75)' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.3; ctx.stroke();
    if (!so) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,' + (0.25 * k) + ')'; ctx.fill(); }
    ctx.restore();
  };
})((window.SGS = window.SGS || {}));
