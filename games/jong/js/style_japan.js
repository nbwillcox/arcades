/* Tile style 'japan': washi-white faces, vermilion side walls, motifs in two inks (vermilion red and sumi black).
   Every motif is drawn with paths in a 100 x 130 unit box centred on the face (safe area about +-38 x +-50), so it scales to any tile size. */
(function (G) {
  'use strict';
  const ST = G.styles, T = Math.PI * 2, RED = '#d63a24', INK = '#1e1a1b', PAP = '#f8f2e4', WHT = '#fffdf6';
  const NAMES = ['Rising Sun', 'Torii', 'Mt Fuji', 'Great Wave', 'Sakura', 'Koi', 'Crane', 'Folding Fan', 'Crescent Moon', 'Pine', 'Maple Leaf', 'Bamboo', 'Daruma', 'Lantern', 'Umbrella', 'Gourd', 'Lucky Cat', 'Kabuto'];
  const REDS = { 0: 1, 1: 1, 4: 1, 5: 1, 7: 1, 10: 1, 12: 1, 13: 1, 14: 1 }, C_RED = [216, 67, 42], C_INK = [226, 170, 70]; /* effect colour of the black motifs (gold leaf): black sparks would vanish on the dimmed nebula */
  const P = ST.poly;
  const fill = (x, c) => { x.fillStyle = c; x.fill(); };
  const line = (x, c, lw) => { x.strokeStyle = c; x.lineWidth = lw; x.stroke(); };
  const circ = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, T); };
  const ell = (x, cx, cy, rx, ry, rot) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot || 0, 0, T); };
  const seg = (x, a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); };
  const bz = (t, a, b, c, d) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
  /* pointed leaf from (x0, y0) to (x1, y1), hw = half width at the middle */
  function leaf(x, x0, y0, x1, y1, hw) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * hw * 2, ny = (x1 - x0) / l * hw * 2; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(mx + nx, my + ny, x1, y1); x.quadraticCurveTo(mx - nx, my - ny, x0, y0); x.closePath(); }
  /* pine pad: flat bottom at cy, n scallops of radius r on top, the middle ones lifted */
  function pad(x, cx, cy, hw, n, b, lift, out) { const r = hw / n; x.beginPath(); x.moveTo(cx - hw, cy - 2); for (let i = 0; i < n; i++) { const k = 1 - Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2), ax = cx - hw + r * (2 * i + 1), ay = cy - b - lift * k; x.arc(ax, ay, r, Math.PI, 0); if (out) out.push([ax, ay, r]); } x.lineTo(cx + hw, cy - 2); x.quadraticCurveTo(cx + hw, cy, cx + hw - 2, cy); x.lineTo(cx - hw + 2, cy); x.quadraticCurveTo(cx - hw, cy, cx - hw, cy - 2); x.closePath(); }

  const ART = [
    /* 0 rising sun: disc with eight thick rays */
    (x) => { x.fillStyle = RED; circ(x, 0, 0, 21); x.fill(); for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * T / 8); P(x, [[27, -4], [38, -7.2], [38, 7.2], [27, 4]]); x.fill(); x.restore(); } },
    /* 1 torii gate */
    (x) => {
      x.fillStyle = RED;
      P(x, [[-26, 46], [-16.5, 46], [-13.5, -28], [-22, -28]]); x.fill(); P(x, [[26, 46], [16.5, 46], [13.5, -28], [22, -28]]); x.fill();
      x.fillRect(-34, -16, 68, 8.5); x.fillRect(-3.8, -28, 7.6, 13);
      x.beginPath(); x.moveTo(-32, -37); x.quadraticCurveTo(0, -31, 32, -37); x.lineTo(31, -27.5); x.quadraticCurveTo(0, -22.5, -31, -27.5); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(-38, -46); x.quadraticCurveTo(0, -37, 38, -46); x.lineTo(36.5, -35.5); x.quadraticCurveTo(0, -28, -36.5, -35.5); x.closePath(); fill(x, INK);
      x.fillRect(-28.5, 40, 14.5, 7); x.fillRect(14, 40, 14.5, 7);
    },
    /* 2 Mount Fuji: black cone, snow cap, small red sun */
    (x) => {
      const mt = () => { x.beginPath(); x.moveTo(-38, 42); x.bezierCurveTo(-24, 36, -15, 6, -11, -16); x.lineTo(11, -16); x.bezierCurveTo(15, 6, 24, 36, 38, 42); x.closePath(); };
      mt(); fill(x, INK);
      x.save(); mt(); x.clip(); P(x, [[-30, -24], [30, -24], [18.5, 10], [12, 0], [6, 13], [0, 2], [-6, 13], [-12, 0], [-18.5, 10]]); fill(x, WHT); x.restore();
      mt(); line(x, INK, 5.5);
      circ(x, 21, -36, 11); fill(x, RED);
    },
    /* 3 great wave: one curling crest with three foam claws */
    (x) => {
      x.beginPath(); x.moveTo(-38, 46); x.bezierCurveTo(-42, 6, -30, -44, 0, -44); x.bezierCurveTo(18, -44, 34, -34, 37, -14);
      x.bezierCurveTo(30, -24, 20, -28, 10, -27); x.bezierCurveTo(-6, -26, -12, -8, -6, 8); x.bezierCurveTo(0, 24, 18, 32, 38, 30); x.lineTo(38, 46); x.closePath(); fill(x, INK);
      for (const c of [[31.5, -22], [21.5, -27], [11, -27.5]]) { x.beginPath(); x.moveTo(c[0] - 6, c[1]); x.lineTo(c[0] + 6, c[1] + 1); x.quadraticCurveTo(c[0] + 5, c[1] + 11, c[0] - 5, c[1] + 17); x.quadraticCurveTo(c[0] - 3, c[1] + 8, c[0] - 6, c[1]); x.closePath(); x.fill(); }
      x.beginPath(); x.moveTo(-27, 34); x.bezierCurveTo(-31, 4, -22, -30, 2, -34); line(x, PAP, 4);
      x.beginPath(); x.moveTo(-14, 38); x.bezierCurveTo(-16, 24, -12, 14, -8, 12); line(x, PAP, 3.4);
      circ(x, 30, 4, 3.6); fill(x, INK); circ(x, 21, 10, 2.8); x.fill();
    },
    /* 4 sakura: five notched petals */
    (x) => {
      x.translate(0, 3); x.scale(1.06, 1.06);
      for (let i = 0; i < 5; i++) { x.save(); x.rotate(i * T / 5); x.beginPath(); x.moveTo(0, -4); x.bezierCurveTo(-18, -11, -16, -30, -7, -36); x.lineTo(0, -27.5); x.lineTo(7, -36); x.bezierCurveTo(16, -30, 18, -11, 0, -4); x.closePath(); fill(x, RED);
        seg(x, 0, -8, 0, -15.5); line(x, PAP, 2.6); circ(x, 0, -17, 2.5); fill(x, PAP); x.restore(); }
      circ(x, 0, 0, 5.2); fill(x, INK);
    },
    /* 5 koi seen from above: curved body, fan tail, two fins, black patches */
    (x) => {
      const X = [8, -12, 14, -6], Y = [-46, -20, 2, 24], A = [], B = [];
      const fr = (t) => { const e = 0.01, px = bz(t, X[0], X[1], X[2], X[3]), py = bz(t, Y[0], Y[1], Y[2], Y[3]), dx = bz(t + e, X[0], X[1], X[2], X[3]) - bz(t - e, X[0], X[1], X[2], X[3]), dy = bz(t + e, Y[0], Y[1], Y[2], Y[3]) - bz(t - e, Y[0], Y[1], Y[2], Y[3]), l = Math.hypot(dx, dy); return { x: px, y: py, dx: dx / l, dy: dy / l, nx: -dy / l, ny: dx / l }; };
      const wd = (t) => 14.5 * Math.sqrt(Math.min(1, t / 0.2)) * (t > 0.3 ? 1 - 0.7 * Math.pow((t - 0.3) / 0.7, 1.2) : 1);
      const at = (f, a, b) => [f.x + f.dx * a + f.nx * b, f.y + f.dy * a + f.ny * b];
      for (let i = 0; i <= 28; i++) { const t = i / 28, f = fr(t), w = wd(t); A.push(at(f, 0, w)); B.unshift(at(f, 0, -w)); }
      const body = () => P(x, A.concat(B));
      x.fillStyle = RED;
      const e = fr(1), q = (a, b) => at(e, a, b); let p;
      x.beginPath(); p = q(-2, 4.5); x.moveTo(p[0], p[1]); p = [q(10, 14), q(23, 13)]; x.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]); p = [q(17, 4), q(12, 0)]; x.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]);
      p = [q(17, -4), q(23, -13)]; x.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]); p = [q(10, -14), q(-2, -4.5)]; x.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]); x.closePath(); x.fill();
      const f = fr(0.27), w = wd(0.27);
      for (const s of [1, -1]) { x.beginPath(); p = at(f, -6, s * w * 0.6); x.moveTo(p[0], p[1]); p = [at(f, -5, s * (w + 15)), at(f, 9, s * (w + 13))]; x.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]); p = [at(f, 11, s * (w + 2)), at(f, 9, s * w * 0.6)]; x.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]); x.closePath(); x.fill(); }
      body(); x.fill();
      x.save(); body(); x.clip(); x.fillStyle = INK;
      p = at(fr(0.43), 0, 6); ell(x, p[0], p[1], 9.5, 11, 0.3); x.fill(); p = at(fr(0.72), 0, -3); ell(x, p[0], p[1], 6.5, 7.5, -0.4); x.fill(); x.restore();
      x.fillStyle = INK; const h = fr(0.1); for (const s of [1, -1]) { p = at(h, 0, s * 7.4); circ(x, p[0], p[1], 2.5); x.fill(); }
    },
    /* 6 crane standing: white body, black plumes and neck, red crown */
    (x) => {
      x.strokeStyle = INK; x.lineWidth = 6;
      x.beginPath(); x.moveTo(-7, 16); x.lineTo(-7, 46); x.lineTo(2, 46); x.moveTo(3, 16); x.lineTo(13, 29); x.lineTo(5, 40); x.stroke();
      x.beginPath(); x.moveTo(8, 3); x.bezierCurveTo(27, -3, 3, -25, 13, -40); line(x, INK, 7.4);
      x.beginPath(); x.moveTo(-16, -6); x.bezierCurveTo(-34, -5, -40, 8, -38, 26); x.lineTo(-32, 17); x.lineTo(-30, 31); x.lineTo(-24, 21); x.lineTo(-20, 32); x.bezierCurveTo(-13, 22, -11, 12, -13, 3); x.closePath(); fill(x, INK);
      ell(x, -5, 5, 20, 13, -0.22); fill(x, WHT); line(x, INK, 5);
      P(x, [[18, -47.5], [38, -41.5], [18, -38]]); fill(x, INK);
      circ(x, 14, -42.5, 7); fill(x, RED);
    },
    /* 7 folding fan: red leaf, black ribs, cord */
    (x) => {
      const py = 22, R = 46, r0 = 17, a = 0.975, up = -Math.PI / 2;
      x.beginPath(); x.moveTo(1, py + 3); x.bezierCurveTo(4, 36, 14, 34, 12, 46); line(x, RED, 3.6); P(x, [[8, 42], [16, 42], [17, 50], [7, 50]]); fill(x, RED);
      x.beginPath(); x.arc(0, py, R, up - a, up + a); x.arc(0, py, r0, up + a, up - a, true); x.closePath(); fill(x, RED);
      x.beginPath(); x.arc(0, py, 35, up - a, up + a); line(x, PAP, 3.4);
      x.lineCap = 'butt'; for (let i = 0; i < 5; i++) { const g = up - a + i * a / 2, e = i === 0 || i === 4; seg(x, 0, py, Math.cos(g) * (R - (e ? 0 : 1)), py + Math.sin(g) * (R - (e ? 0 : 1))); line(x, INK, e ? 6.4 : 4.6); }
      circ(x, 0, py, 5.6); fill(x, INK); circ(x, 0, py, 1.8); fill(x, PAP);
    },
    /* 8 crescent moon behind a red mist bar */
    (x) => {
      x.save(); x.beginPath(); x.rect(-60, -70, 120, 140); x.arc(12, -17, 26, 0, T); x.clip('evenodd'); circ(x, 0, -9, 32); fill(x, INK); x.restore();
      const bar = () => { x.beginPath(); x.roundRect(-4, 15, 42, 10, 5); x.roundRect(-38, 25, 52, 10, 5); x.rect(-4, 20, 18, 10); };
      bar(); line(x, PAP, 5); bar(); fill(x, RED);
    },
    /* 9 pine: three cloud tiers on a red trunk */
    (x) => {
      const B = []; x.translate(0, -3);
      x.beginPath(); x.moveTo(1, -20); x.quadraticCurveTo(-3, 14, 0, 49); line(x, RED, 9); P(x, [[-10, 50], [10, 50], [5, 41], [-5, 41]]); fill(x, RED);
      x.fillStyle = INK; pad(x, 1, -13.5, 15, 1, 4, 0, B); x.fill(); pad(x, -1, 6.5, 26, 2, 4, 0, B); x.fill(); pad(x, 0, 27, 38, 3, 4.5, 3, B); x.fill();
      x.strokeStyle = PAP; x.lineWidth = 2.4; for (const b of B) { x.beginPath(); x.arc(b[0], b[1] + 1, b[2] * 0.5, Math.PI + 0.35, -0.35); x.stroke(); }
    },
    /* 10 maple leaf: seven pointed lobes and a stem */
    (x) => {
      const cy = 10, L = [[0, 54, 10.5], [0.72, 46, 9.5], [-0.72, 46, 9.5], [1.42, 38, 8.5], [-1.42, 38, 8.5], [2.15, 23, 6.5], [-2.15, 23, 6.5]];
      seg(x, 0, cy, 3, 50); line(x, RED, 6);
      x.fillStyle = RED; for (const l of L) { const ax = Math.sin(l[0]), ay = -Math.cos(l[0]), nx = -ay, ny = ax, b = l[1] * 0.42;
        P(x, [[-nx * 3, cy - ny * 3], [ax * b - nx * l[2], cy + ay * b - ny * l[2]], [ax * l[1], cy + ay * l[1]], [ax * b + nx * l[2], cy + ay * b + ny * l[2]], [nx * 3, cy + ny * 3]]); x.fill(); }
      circ(x, 0, cy, 10); x.fill();
      x.strokeStyle = PAP; x.lineWidth = 1.7; x.beginPath(); for (const l of L.slice(0, 5)) { x.moveTo(0, cy); x.lineTo(Math.sin(l[0]) * l[1] * 0.62, cy - Math.cos(l[0]) * l[1] * 0.62); } x.stroke();
    },
    /* 11 bamboo: two segmented stalks and leaves */
    (x) => {
      const stalk = (sx, y0, y1, lw, nodes) => { x.lineCap = 'butt'; let a = y0; for (const n of nodes.concat([y1])) { seg(x, sx, a, sx, n === y1 ? n : n - 1.8); line(x, INK, lw); if (n !== y1) { seg(x, sx, n - 4.2, sx, n - 1.8); line(x, INK, lw + 3); seg(x, sx, n + 1.8, sx, n + 4.2); line(x, INK, lw + 3); } a = n + 1.8; } };
      stalk(-24, -48, 48, 12, [-20, 12, 36]); stalk(-3, -34, 48, 10.5, [-8, 24]);
      x.fillStyle = INK; for (const l of [[4, -34, 34, -46, 5], [5, -32, 38, -26, 5.2], [4, -30, 25, -9, 5], [4, -6, 36, 4, 5], [4, -4, 26, 20, 5]]) { leaf(x, l[0], l[1], l[2], l[3], l[4]); x.fill(); }
    },
    /* 12 daruma: round red doll, white face, heavy brows */
    (x) => {
      x.beginPath(); x.moveTo(0, -42); x.bezierCurveTo(22, -42, 37, -24, 37, 4); x.bezierCurveTo(37, 30, 24, 45, 0, 45); x.bezierCurveTo(-24, 45, -37, 30, -37, 4); x.bezierCurveTo(-37, -24, -22, -42, 0, -42); x.closePath(); fill(x, RED);
      x.beginPath(); x.moveTo(0, -32); x.bezierCurveTo(17, -32, 27, -24, 27, -11); x.bezierCurveTo(27, 2, 15, 9, 0, 9); x.bezierCurveTo(-15, 9, -27, 2, -27, -11); x.bezierCurveTo(-27, -24, -17, -32, 0, -32); x.closePath(); fill(x, WHT);
      x.strokeStyle = INK; x.lineWidth = 6.4; x.beginPath(); x.moveTo(-22, -18); x.quadraticCurveTo(-12, -29, -3.5, -19); x.moveTo(22, -18); x.quadraticCurveTo(12, -29, 3.5, -19); x.stroke();
      circ(x, -12, -8.5, 5.2); fill(x, INK); circ(x, 12, -8.5, 5.2); x.fill();
      x.beginPath(); x.moveTo(-17, -1); x.quadraticCurveTo(-9, 7, 0, 1); x.quadraticCurveTo(9, 7, 17, -1); line(x, INK, 3.6);
      x.lineWidth = 5; x.beginPath(); x.moveTo(0, 19); x.lineTo(0, 39); x.moveTo(-13, 18); x.quadraticCurveTo(-25, 28, -14, 40); x.moveTo(13, 18); x.quadraticCurveTo(25, 28, 14, 40); x.stroke();
    },
    /* 13 paper lantern: red oval, black caps, ribs and handle */
    (x) => {
      x.beginPath(); x.arc(0, -41, 7.5, Math.PI, 0); line(x, INK, 4.6);
      seg(x, 0, 38, 0, 45); line(x, RED, 5.5); P(x, [[-5, 44], [5, 44], [6.5, 51], [-6.5, 51]]); fill(x, RED);
      ell(x, 0, -1, 28, 33); fill(x, RED);
      x.save(); ell(x, 0, -1, 28, 33); x.clip(); x.strokeStyle = INK; x.lineWidth = 4.2; x.lineCap = 'butt';
      for (const y of [-17, -1, 15]) { x.beginPath(); x.moveTo(-30, y - 2); x.quadraticCurveTo(0, y + 4, 30, y - 2); x.stroke(); } x.restore();
      x.fillStyle = INK; x.beginPath(); x.roundRect(-16, -42, 32, 10, 2.5); x.fill(); x.beginPath(); x.roundRect(-15, 30, 30, 9, 2.5); x.fill();
    },
    /* 14 oil-paper umbrella from the side, tilted */
    (x) => {
      x.rotate(0.26); x.scale(0.98, 0.98);
      const top = () => { x.beginPath(); x.moveTo(-38, 6); x.quadraticCurveTo(-27, -27, 0, -34); x.quadraticCurveTo(27, -27, 38, 6); x.quadraticCurveTo(25.3, -1, 12.7, 6); x.quadraticCurveTo(0, -1, -12.7, 6); x.quadraticCurveTo(-25.3, -1, -38, 6); x.closePath(); };
      seg(x, 0, 0, 0, 47); line(x, INK, 6.6); seg(x, 0, 39, 0, 47); line(x, INK, 9.6);
      top(); fill(x, RED);
      x.save(); top(); x.clip(); x.beginPath(); x.moveTo(-40, -3); x.quadraticCurveTo(0, -13, 40, -3); line(x, PAP, 3.2);
      x.strokeStyle = INK; x.lineWidth = 3.6; x.beginPath(); for (const rx of [-12.7, 12.7]) { x.moveTo(0, -34); x.lineTo(rx, 6); } x.stroke(); x.restore();
      x.beginPath(); x.roundRect(-3.6, -42, 7.2, 10, 2); fill(x, INK);
    },
    /* 15 gourd: black double bulb tied with a red cord */
    (x) => {
      x.beginPath(); x.moveTo(0, -35); x.quadraticCurveTo(1, -44, 8, -47); line(x, INK, 6.4);
      x.beginPath(); x.moveTo(0, -36); x.bezierCurveTo(13, -36, 18, -27, 18, -19); x.bezierCurveTo(18, -10, 8, -7, 8, -1); x.bezierCurveTo(8, 5, 26, 8, 26, 24); x.bezierCurveTo(26, 38, 14, 46, 0, 46);
      x.bezierCurveTo(-14, 46, -26, 38, -26, 24); x.bezierCurveTo(-26, 8, -8, 5, -8, -1); x.bezierCurveTo(-8, -7, -18, -10, -18, -19); x.bezierCurveTo(-18, -27, -13, -36, 0, -36); x.closePath(); fill(x, INK);
      x.strokeStyle = PAP; x.lineWidth = 3.2; x.beginPath(); x.moveTo(-11, -26); x.quadraticCurveTo(-13, -21, -11, -16); x.moveTo(-18, 18); x.quadraticCurveTo(-20, 29, -12, 37); x.stroke();
      x.strokeStyle = RED; x.lineWidth = 4.4; x.beginPath(); x.moveTo(12, -1); x.quadraticCurveTo(25, 4, 22, 22); x.moveTo(12, -1); x.quadraticCurveTo(34, -2, 33, 14); x.stroke();
      ell(x, 22, -9, 8.5, 4.6, -0.7); x.stroke();
      P(x, [[18, 21], [26, 21], [28, 33], [16, 33]]); fill(x, RED); P(x, [[29.5, 13], [36.5, 13], [38, 24], [28, 24]]); x.fill();
      seg(x, -10.5, -1, 11, -1); line(x, RED, 7); circ(x, 12, -1, 5); fill(x, RED);
    },
    /* 16 lucky cat: seated, one paw raised, red collar */
    (x) => {
      const O = 5.2;
      x.beginPath(); x.moveTo(-20, 4); x.bezierCurveTo(-32, 16, -32, 46, -15, 46); x.lineTo(15, 46); x.bezierCurveTo(32, 46, 32, 16, 20, 4); x.closePath(); fill(x, WHT); line(x, INK, O);
      x.strokeStyle = INK; x.lineWidth = 3.6; x.beginPath(); x.moveTo(-15, 46); x.quadraticCurveTo(-8, 34, -1, 46); x.moveTo(1, 46); x.quadraticCurveTo(8, 34, 15, 46); x.moveTo(-21, 22); x.quadraticCurveTo(-10, 17, -9, 29); x.stroke();
      for (const e of [[[-26, -20], [-23, -45], [-7, -33]], [[4, -34], [15, -45], [20, -24]]]) { P(x, e); fill(x, WHT); line(x, INK, O); }
      P(x, [[-21.5, -27], [-20.5, -37.5], [-13.5, -32]]); fill(x, RED); P(x, [[9, -33], [14.5, -38.5], [16.5, -29]]); x.fill();
      ell(x, -3, -13, 25, 21); fill(x, WHT); line(x, INK, O);
      x.beginPath(); x.moveTo(25, 12); x.lineTo(29, -29); line(x, INK, 19); line(x, WHT, 19 - O * 2);
      x.strokeStyle = INK; x.lineWidth = 2.6; x.beginPath(); x.moveTo(26, -36); x.lineTo(26.6, -31); x.moveTo(31, -36); x.lineTo(30.6, -31); x.stroke();
      x.lineWidth = 3.8; x.beginPath(); x.arc(-13, -13, 4.6, Math.PI, 0); x.moveTo(11.6, -13); x.arc(7, -13, 4.6, 0, Math.PI, true); x.stroke();
      P(x, [[-5.6, -8], [-0.4, -8], [-3, -4.6]]); fill(x, RED);
      x.lineWidth = 2.6; x.beginPath(); x.moveTo(-8, -1.5); x.quadraticCurveTo(-5, 1.5, -3, -3); x.quadraticCurveTo(-1, 1.5, 2, -1.5); x.stroke();
      x.beginPath(); x.moveTo(-19, 5); x.quadraticCurveTo(-3, 15, 16, 6); line(x, RED, 7);
      circ(x, -3, 13.5, 5); fill(x, PAP); line(x, INK, 2.6); circ(x, -3, 14.5, 1.5); fill(x, INK);
    },
    /* 17 samurai helmet: black bowl, red horn crest, laced neck guard */
    (x) => {
      x.fillStyle = RED;
      for (const s of [1, -1]) { x.beginPath(); x.moveTo(s * 2, -8); x.quadraticCurveTo(s * 9, -37, s * 35, -49); x.quadraticCurveTo(s * 22, -30, s * 16, -6); x.closePath(); x.fill(); P(x, [[s * 24, -5], [s * 38, -12], [s * 38, 1], [s * 27, 7]]); x.fill(); }
      x.beginPath(); x.ellipse(0, 2, 25, 26, 0, Math.PI, 0); x.closePath(); fill(x, INK);
      x.beginPath(); x.moveTo(-28, 1); x.quadraticCurveTo(0, -6, 28, 1); x.lineTo(25, 10); x.quadraticCurveTo(0, 4, -25, 10); x.closePath(); fill(x, INK);
      x.beginPath(); x.moveTo(-26.5, 0.6); x.quadraticCurveTo(0, -6.4, 26.5, 0.6); line(x, PAP, 1.8);
      for (let k = 0; k < 3; k++) { const y = 12.5 + k * 12, o = 30 + k * 4; x.fillStyle = k === 1 ? RED : INK; for (const s of [1, -1]) { x.beginPath(); x.moveTo(s * 11, y - 1.5); x.lineTo(s * (o - 2), y + 1.5); x.quadraticCurveTo(s * o, y + 2, s * o, y + 4); x.lineTo(s * (o + 1.5), y + 11); x.quadraticCurveTo(s * 20, y + 9, s * 11, y + 8.5); x.closePath(); x.fill(); } }
      circ(x, 0, -21, 6); fill(x, RED);
      x.strokeStyle = RED; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 23); x.lineTo(-5, 43); x.moveTo(0, 23); x.lineTo(5, 43); x.stroke();
      x.fillStyle = RED; P(x, [[0, 23], [-10, 16.5], [-10, 29.5]]); x.fill(); P(x, [[0, 23], [10, 16.5], [10, 29.5]]); x.fill(); circ(x, 0, 23, 3.8); x.fill();
    },
  ];

  /* washi sheet: warm white, a few faint fibres, thin red inner line */
  function paper(ctx, id, w, h) {
    ctx.save(); ST.body(ctx, w, h); ctx.clip();
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#fefaf0'); g.addColorStop(0.55, PAP); g.addColorStop(1, '#eee4ce'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    let sd = 97 + id * 1319; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.6, w * 0.009);
    for (let i = 0; i < 10; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * T, l = w * (0.04 + rnd() * 0.07), b = a + (rnd() - 0.5) * 1.6; ctx.strokeStyle = i % 4 ? 'rgba(150,120,80,0.14)' : 'rgba(205,90,60,0.12)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(b) * l * 0.5, y + Math.sin(b) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
    ctx.restore();
    const k = w * 0.065; ctx.beginPath(); ctx.roundRect(k, k, w - k * 2, h - k * 2, Math.max(1, ST.rad(w, h) - k * 0.6)); ctx.strokeStyle = 'rgba(214,58,36,0.78)'; ctx.lineWidth = Math.max(1, w * 0.016); ctx.stroke();
    ST.body(ctx, w, h); ctx.strokeStyle = 'rgba(112,36,24,0.62)'; ctx.lineWidth = Math.max(1, w * 0.02); ctx.stroke();
  }
  function face(ctx, id, w, h) {
    paper(ctx, id, w, h);
    const s = Math.min(w / 100, h / 130);
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.lineCap = ctx.lineJoin = 'round'; ART[id](ctx); ctx.restore();
  }

  ST.add({
    id: 'japan', name: 'Japanese', faces: NAMES, face: face,
    tint: (id) => (REDS[id] ? C_RED : C_INK),
    side: () => ({ right: '#d8432a', bottom: '#a52d1b', edge: '#5c150d' }),
    shade: '60,50,45', shadeA: 0.36,
    rings: { sel: '20,100,240', cursor: '0,160,175', blocked: '125,108,100', match: '20,160,70', hint: '160,70,240', flash: '232,20,84', lens: '215,40,180', target: '240,112,0', extra: '150,95,35' },
    ringMode: 'solid', refract: false, sheen: 0, dim: 0.45,
    thumb: { top: '#f8f2e4', top2: '#e9dfc8', side: '#c63a24', line: '#6b1a10' },
  });
})((window.SGS = window.SGS || {}));
