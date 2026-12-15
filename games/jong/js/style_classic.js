/* Classic White: ivory tiles with flat bold ink, the traditional set. Dots, bamboo, characters, two winds, three dragons and two flowers.
   Every symbol is a path scaled from w and h. Only the small corner index uses a font (plain ASCII). */
(function (G) {
  'use strict';
  const ST = G.styles, T = Math.PI * 2;
  const INK = [26, 24, 30], RED = [206, 34, 42], GRN = [22, 136, 70], BLU = [32, 92, 200], PNK = [226, 64, 108], GLD = [246, 190, 44], ORG = [232, 112, 16], BRN = [124, 62, 14], IVORY = '#fbf5e4';
  const col = (c, k) => ST.rgba(c, 1, k);
  /* effect colours: the main ink, or the accent ink on the black faces (black sparks would vanish on the nebula) */
  const TINT = [BLU, BLU, BLU, BLU, GRN, GRN, GRN, GRN, RED, RED, RED, BLU, BLU, RED, GRN, BLU, PNK, ORG];
  const NAMES = ['1 Dot', '3 Dots', '5 Dots', '7 Dots', 'Bamboo 1', 'Bamboo 2', 'Bamboo 4', 'Bamboo 8', 'Char 1', 'Char 3', 'Char 5', 'East', 'North', 'Red Dragon', 'Green Dragon', 'White Dragon', 'Plum', 'Chrysanthemum'];

  function disc(ctx, x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, T); ctx.fill(); }
  /* ivory face: soft diagonal gradient, dark rim, thin darker inner line */
  function base(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, w, h), i = w * 0.06;
    g.addColorStop(0, '#fffbee'); g.addColorStop(0.5, '#f8f1de'); g.addColorStop(1, '#ebe0c4');
    ST.body(ctx, w, h); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#7a6c50'; ctx.lineWidth = Math.max(1, w * 0.022); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(i, i, w - i * 2, h - i * 2, Math.max(1, ST.rad(w, h) - i * 0.55));
    ctx.strokeStyle = 'rgba(160,136,92,0.6)'; ctx.lineWidth = Math.max(1, w * 0.014); ctx.stroke();
  }
  /* small bold corner index for the faces a newcomer cannot read */
  function index(ctx, s, c, w) {
    ctx.font = 'bold ' + (w * 0.25).toFixed(2) + 'px Arial, "Helvetica Neue", Helvetica, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = col(c); ctx.fillText(s, w * 0.2, w * 0.288);
  }
  /* pip: flat disc with an ivory eye */
  function pip(ctx, x, y, r, c) { disc(ctx, x, y, r, col(c)); disc(ctx, x, y, r * 0.32, IVORY); }
  /* bamboo stick: green rounded bar, darker node band in the middle and at both ends */
  function stick(ctx, x, y, bw, len) {
    ctx.fillStyle = col(GRN); ctx.beginPath(); ctx.roundRect(x - bw / 2, y - len / 2, bw, len, bw * 0.32); ctx.fill();
    ctx.fillStyle = col(GRN, 0.5);
    ctx.beginPath(); ctx.roundRect(x - bw * 0.64, y - len * 0.075, bw * 1.28, len * 0.15, bw * 0.12); ctx.fill();
    ctx.beginPath(); ctx.roundRect(x - bw * 0.6, y - len / 2, bw * 1.2, len * 0.09, bw * 0.12); ctx.roundRect(x - bw * 0.6, y + len / 2 - len * 0.09, bw * 1.2, len * 0.09, bw * 0.12); ctx.fill();
  }
  /* one brush stroke: discs stamped along a polyline, filled as a single path. a and b scale the width at the two ends, waist thins the middle */
  function brush(ctx, pts, lw, a, b, waist) {
    const seg = []; let tot = 0, run = 0;
    if (a === undefined) a = 1; if (b === undefined) b = a;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); tot += d; }
    ctx.beginPath();
    for (let i = 1; i < pts.length; i++) {
      const n = Math.max(2, Math.ceil(seg[i - 1] / (lw * 0.1)));
      for (let k = 0; k <= n; k++) {
        const f = k / n, t = (run + seg[i - 1] * f) / tot, r = lw / 2 * (a + (b - a) * t) * (1 - (waist || 0) * Math.sin(Math.PI * t));
        const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, T);
      }
      run += seg[i - 1];
    }
    ctx.fill();
  }
  const quad = (p, q, r) => { const o = []; for (let i = 0; i <= 12; i++) { const t = i / 12, s = 1 - t; o.push([s * s * p[0] + 2 * s * t * q[0] + t * t * r[0], s * s * p[1] + 2 * s * t * q[1] + t * t * r[1]]); } return o; };
  /* glyph: strokes in a unit box. A stroke is [points, width scale, start scale, end scale, waist, curve]; with curve set the three points are a bezier */
  function glyph(ctx, S, x, y, bw, bh, lw, c) {
    ctx.fillStyle = col(c);
    for (const s of S) { let p = s[0].map((q) => [x + q[0] * bw, y + q[1] * bh]); if (s[5]) p = quad(p[0], p[1], p[2]); brush(ctx, p, lw * (s[1] || 1), s[2], s[3], s[4]); }
  }
  const ONE = [[[[0, 0.56], [1, 0.44]], 1, 1, 1.14, 0.24]];
  const THREE = [[[[0.2, 0.02], [0.8, 0]], 1, 1, 1.1, 0.18], [[[0.26, 0.5], [0.74, 0.48]], 1, 1, 1.1, 0.18], [[[0, 1], [1, 0.97]], 1, 1, 1.14, 0.2]];
  const FIVE = [[[[0.12, 0.02], [0.88, 0]], 1, 1, 1.1, 0.15], [[[0.5, 0.02], [0.37, 1]], 1, 1, 0.95], [[[0.2, 0.5], [0.78, 0.48], [0.74, 1]]], [[[0, 1.01], [1, 0.98]], 1, 1, 1.14, 0.18]];
  const EAST = [[[[0.16, 0.15], [0.88, 0.14]], 0.9, 1, 1.1, 0.12], [[[0.22, 0.3], [0.78, 0.3], [0.78, 0.62], [0.22, 0.62], [0.22, 0.3]], 0.85], [[[0.22, 0.46], [0.78, 0.46]], 0.8],
    [[[0.5, 0], [0.5, 1]], 1.05, 1, 0.9], [[[0.45, 0.66], [0.3, 0.86], [0.02, 0.96]], 1, 1, 0.5, 0, 1], [[[0.55, 0.66], [0.7, 0.86], [0.98, 0.96]], 1, 0.7, 1.15, 0, 1]];
  const NORTH = [[[[0.36, 0.02], [0.36, 1]], 1.05], [[[0.03, 0.36], [0.36, 0.33]], 1, 1.05, 0.9], [[[0, 0.88], [0.36, 0.7]], 1, 1.1, 0.6],
    [[[0.64, 0.02], [0.64, 0.86], [0.72, 0.98], [0.96, 0.98], [1, 0.78]], 1.05, 1, 0.7], [[[0.98, 0.24], [0.84, 0.4], [0.64, 0.48]], 1, 1.15, 0.6, 0, 1]];
  const CENTRE = [[[[0, 0.27], [1, 0.27], [1, 0.66], [0, 0.66], [0, 0.27]], 1], [[[0.5, 0], [0.5, 1]], 1.1, 1.05, 0.85]];
  const FA = [[[[0.34, 0.03], [0.2, 0.34], [0.94, 0.3]], 1, 1, 1.05], [[[0.52, 0], [0.46, 0.55], [0.02, 0.98]], 1, 1.05, 0.5, 0, 1], [[[0.42, 0.56], [0.82, 0.54]]],
    [[[0.82, 0.54], [0.66, 0.84], [0.3, 0.99]], 1, 1, 0.5, 0, 1], [[[0.46, 0.66], [0.66, 0.9], [1, 0.98]], 1, 0.7, 1.15, 0, 1], [[[0.72, 0.04], [0.84, 0.17]], 1, 0.8, 1.15]];
  /* red seal under the character numerals */
  function seal(ctx, w, h) { const s = w * 0.17; ctx.fillStyle = col(RED); ctx.beginPath(); ctx.roundRect(w / 2 - s / 2, h * 0.835 - s / 2, s, s, s * 0.22); ctx.fill(); }
  /* the bamboo one: a perched sparrow */
  function bird(ctx, u, cx, cy) {
    const P = (x, y) => [cx + x * u, cy + y * u];
    ctx.fillStyle = col(GRN, 0.55); ctx.beginPath(); ctx.roundRect(cx - 0.34 * u, cy + 0.36 * u, 0.68 * u, 0.09 * u, 0.04 * u); ctx.fill();
    ctx.fillStyle = col(RED); ST.poly(ctx, [P(-0.12, 0.04), P(-0.27, 0.04), P(-0.38, 0.5), P(-0.22, 0.52)]); ctx.fill();
    ctx.strokeStyle = col(INK); ctx.lineWidth = 0.055 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - 0.05 * u, cy + 0.2 * u); ctx.lineTo(cx - 0.05 * u, cy + 0.37 * u); ctx.moveTo(cx + 0.08 * u, cy + 0.18 * u); ctx.lineTo(cx + 0.08 * u, cy + 0.37 * u); ctx.stroke();
    ctx.fillStyle = col(GRN); ctx.beginPath(); ctx.ellipse(cx - 0.03 * u, cy + 0.06 * u, 0.26 * u, 0.185 * u, -0.5, 0, T); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 0.12 * u, cy - 0.2 * u, 0.155 * u, 0, T); ctx.fill();
    ctx.fillStyle = col(RED); ST.poly(ctx, [P(0.22, -0.28), P(0.38, -0.2), P(0.23, -0.11)]); ctx.fill();
    ctx.fillStyle = col(GRN, 0.5); ctx.beginPath(); ctx.ellipse(cx - 0.07 * u, cy + 0.07 * u, 0.17 * u, 0.09 * u, -0.3, 0, T); ctx.fill();
    disc(ctx, cx + 0.14 * u, cy - 0.23 * u, 0.06 * u, IVORY); disc(ctx, cx + 0.15 * u, cy - 0.23 * u, 0.03 * u, col(INK));
  }

  function face(ctx, id, w, h) {
    const cx = w / 2, cy = h / 2;
    base(ctx, w, h);
    ctx.lineJoin = 'round';
    if (id === 0) { // one dot: big ring and centre
      ctx.strokeStyle = col(BLU); ctx.lineWidth = w * 0.095; ctx.beginPath(); ctx.arc(cx, cy, w * 0.32, 0, T); ctx.stroke();
      disc(ctx, cx, cy, w * 0.19, col(RED)); disc(ctx, cx, cy, w * 0.07, IVORY);
    } else if (id === 1) { // three dots on a diagonal
      [[-1, BLU], [0, RED], [1, GRN]].forEach((p) => pip(ctx, cx + p[0] * w * 0.2, cy + p[0] * h * 0.275, w * 0.155, p[1]));
    } else if (id === 2) { // five dots: quincunx
      [[-1, -1, BLU], [1, -1, GRN], [0, 0, RED], [-1, 1, GRN], [1, 1, BLU]].forEach((p) => pip(ctx, cx + p[0] * w * 0.205, cy + p[1] * h * 0.28, w * 0.145, p[2]));
    } else if (id === 3) { // seven dots: a diagonal of three over a block of four
      [-1, 0, 1].forEach((k) => pip(ctx, cx + k * w * 0.22, cy - h * 0.245 + k * h * 0.08, w * 0.105, GRN));
      [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach((p) => pip(ctx, cx + p[0] * w * 0.155, cy + h * 0.09 + p[1] * h * 0.225, w * 0.12, RED));
    } else if (id === 4) bird(ctx, w, cx, cy - w * 0.08);
    else if (id === 5) [-1, 1].forEach((k) => stick(ctx, cx, cy + k * h * 0.2, w * 0.2, h * 0.34));
    else if (id === 6) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((p) => stick(ctx, cx + p[0] * w * 0.2, cy + p[1] * h * 0.2, w * 0.16, h * 0.34));
    else if (id === 7) for (let i = 0; i < 8; i++) stick(ctx, cx + ((i % 4) - 1.5) * w * 0.18, cy + (i < 4 ? -1 : 1) * h * 0.2, w * 0.1, h * 0.34);
    else if (id === 8) { glyph(ctx, ONE, w * 0.2, h * 0.36, w * 0.6, h * 0.2, w * 0.16, INK); seal(ctx, w, h); index(ctx, '1', RED, w); }
    else if (id === 9) { glyph(ctx, THREE, w * 0.2, h * 0.27, w * 0.6, h * 0.37, w * 0.105, INK); seal(ctx, w, h); index(ctx, '3', RED, w); }
    else if (id === 10) { glyph(ctx, FIVE, w * 0.2, h * 0.26, w * 0.6, h * 0.4, w * 0.1, INK); seal(ctx, w, h); index(ctx, '5', RED, w); }
    else if (id === 11) { glyph(ctx, EAST, w * 0.16, h * 0.19, w * 0.68, h * 0.68, w * 0.09, INK); index(ctx, 'E', BLU, w); }
    else if (id === 12) { glyph(ctx, NORTH, w * 0.16, h * 0.22, w * 0.68, h * 0.64, w * 0.1, INK); index(ctx, 'N', BLU, w); }
    else if (id === 13) { glyph(ctx, CENTRE, w * 0.21, h * 0.17, w * 0.58, h * 0.7, w * 0.11, RED); index(ctx, 'C', RED, w); }
    else if (id === 14) { glyph(ctx, FA, w * 0.17, h * 0.2, w * 0.66, h * 0.66, w * 0.095, GRN); index(ctx, 'F', GRN, w); }
    else if (id === 15) { // white dragon: empty frame with corner blocks
      const x0 = w * 0.21, y0 = h * 0.17, fw = w * 0.58, fh = h * 0.66, s = w * 0.07;
      ctx.strokeStyle = col(BLU); ctx.lineWidth = w * 0.08; ctx.lineJoin = 'miter'; ctx.strokeRect(x0, y0, fw, fh);
      ctx.fillStyle = col(BLU); [[0, 0], [1, 0], [0, 1], [1, 1]].forEach((p) => ctx.fillRect(x0 + p[0] * fw - s, y0 + p[1] * fh - s, s * 2, s * 2));
    } else if (id === 16) { // plum blossom: five round petals
      ctx.lineWidth = Math.max(1, w * 0.022); ctx.strokeStyle = col(PNK, 0.6);
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * T / 5; ctx.fillStyle = col(PNK); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * w * 0.21, cy + Math.sin(a) * w * 0.21, w * 0.16, 0, T); ctx.fill(); ctx.stroke(); }
      disc(ctx, cx, cy, w * 0.115, col(RED, 0.8)); disc(ctx, cx, cy, w * 0.085, col(GLD));
    } else { // chrysanthemum: narrow petals in two rings
      const petal = (a, len, wd, c) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.fillStyle = col(c); ctx.beginPath(); ctx.ellipse(len / 2 + w * 0.03, 0, len / 2, wd, 0, 0, T); ctx.fill(); ctx.stroke(); ctx.restore(); };
      ctx.lineWidth = Math.max(1, w * 0.02); ctx.strokeStyle = col(BRN);
      for (let i = 0; i < 16; i++) { const a = i * T / 16; petal(a, w * (0.34 + 0.13 * Math.sin(a) * Math.sin(a)), w * 0.05, ORG); }
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) * T / 8; petal(a, w * 0.2, w * 0.05, GLD); }
      disc(ctx, cx, cy, w * 0.075, col(BRN));
    }
  }

  ST.add({
    id: 'classic', name: 'Classic White', faces: NAMES, face: face,
    tint: (id) => TINT[id] || INK,
    side: () => ({ right: '#35a877', bottom: '#23815a', edge: '#0f4a33' }),
    shade: '70,60,50', shadeA: 0.38,
    rings: { sel: '10,110,245', cursor: '232,0,150', blocked: '122,112,124', match: '0,152,72', hint: '245,120,0', flash: '225,24,40', lens: '0,165,195', target: '255,60,20', extra: '140,70,235' },
    ringMode: 'solid', refract: false, sheen: 0, dim: 0.45,
    thumb: { top: '#fbf5e4', top2: '#e9dec2', side: '#23815a', line: '#6f6245' },
  });
})((window.SGS = window.SGS || {}));
