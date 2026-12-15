/* Tile style 'matrix': near-black tiles, a thin phosphor border and ONE solid green terminal icon per face.
   Every face is the same colour, so the eighteen outlines do all the work. Icons are paths only (no fonts), in units of the
   tile width around the middle of the face: x stays inside +-0.37, y inside +-0.47. Faint code rain runs down the two edge strips. */
(function (G) {
  'use strict';
  const ST = G.styles, T = Math.PI * 2, PI = Math.PI, ON = '#3dff7a', OFF = '#04100a', GLOW = 'rgba(61,255,122,0.8)';
  const NAMES = ['Zero', 'One', 'Braces', 'Tag', 'Hash', 'Prompt', 'Key', 'Lock', 'Eye', 'Power', 'Chip', 'Signal', 'Alert', 'Disk', 'Bug', 'Loop', 'Download', 'Gear'];
  const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  /* stroke an open line / fill a disc / switch to the dark cut-out ink (no glow) */
  const L = (c, lw, pts) => { c.lineWidth = lw; ST.poly(c, pts, true); c.stroke(); };
  const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, T); c.fill(); };
  const cut = (c) => { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.fillStyle = c.strokeStyle = OFF; };

  const SYM = [
    /* 0 slashed zero */
    (c) => { c.lineWidth = 0.1; c.beginPath(); c.roundRect(-0.23, -0.4, 0.46, 0.8, 0.2); c.stroke(); L(c, 0.085, [[0.09, -0.17], [-0.09, 0.17]]); },
    /* 1 digit one */
    (c) => { L(c, 0.12, [[-0.2, -0.2], [0.03, -0.4], [0.03, 0.4]]); L(c, 0.12, [[-0.22, 0.4], [0.28, 0.4]]); },
    /* 2 curly braces */
    (c) => { c.lineWidth = 0.1; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.1, -0.4); c.quadraticCurveTo(s * 0.21, -0.4, s * 0.21, -0.28); c.lineTo(s * 0.21, -0.1); c.quadraticCurveTo(s * 0.21, 0, s * 0.32, 0); c.quadraticCurveTo(s * 0.21, 0, s * 0.21, 0.1); c.lineTo(s * 0.21, 0.28); c.quadraticCurveTo(s * 0.21, 0.4, s * 0.1, 0.4); c.stroke(); } },
    /* 3 angle brackets with a slash */
    (c) => { for (const s of [-1, 1]) L(c, 0.09, [[s * 0.17, -0.24], [s * 0.33, 0], [s * 0.17, 0.24]]); L(c, 0.085, [[0.05, -0.41], [-0.05, 0.41]]); },
    /* 4 hash */
    (c) => { for (const s of [-1, 1]) { L(c, 0.1, [[s * 0.13 + 0.04, -0.38], [s * 0.13 - 0.04, 0.38]]); L(c, 0.1, [[-0.3, s * 0.14], [0.3, s * 0.14]]); } },
    /* 5 terminal prompt */
    (c) => { L(c, 0.11, [[-0.28, -0.36], [0.04, -0.07], [-0.28, 0.22]]); L(c, 0.11, [[0.08, 0.36], [0.29, 0.36]]); },
    /* 6 key, bow up left */
    (c) => { c.translate(0.02, -0.01); c.rotate(-0.66); L(c, 0.11, [[0, -0.1], [0, 0.45]]); L(c, 0.09, [[0, 0.27], [-0.15, 0.27]]); L(c, 0.09, [[0, 0.43], [-0.15, 0.43]]); dot(c, 0, -0.29, 0.2); cut(c); dot(c, 0, -0.32, 0.08); },
    /* 7 padlock */
    (c) => { c.lineWidth = 0.1; c.beginPath(); c.moveTo(-0.17, 0); c.lineTo(-0.17, -0.2); c.arc(0, -0.2, 0.17, PI, 0); c.lineTo(0.17, 0); c.stroke(); c.beginPath(); c.roundRect(-0.28, -0.04, 0.56, 0.46, 0.06); c.fill(); cut(c); dot(c, 0, 0.13, 0.065); L(c, 0.055, [[0, 0.15], [0, 0.28]]); },
    /* 8 eye */
    (c) => { c.lineWidth = 0.095; c.beginPath(); c.moveTo(-0.33, 0); c.bezierCurveTo(-0.15, -0.36, 0.15, -0.36, 0.33, 0); c.bezierCurveTo(0.15, 0.36, -0.15, 0.36, -0.33, 0); c.closePath(); c.stroke(); dot(c, 0, 0, 0.12); },
    /* 9 power */
    (c) => { c.lineWidth = 0.105; c.beginPath(); c.arc(0, 0.08, 0.29, -PI / 2 + 0.68, PI * 1.5 - 0.68); c.stroke(); L(c, 0.105, [[0, -0.4], [0, 0.04]]); },
    /* 10 chip */
    (c) => { c.lineWidth = 0.09; c.beginPath(); c.roundRect(-0.21, -0.21, 0.42, 0.42, 0.04); c.stroke(); c.fillRect(-0.08, -0.08, 0.16, 0.16); c.lineCap = 'butt'; for (const k of [-0.14, 0, 0.14]) for (const s of [-1, 1]) { L(c, 0.07, [[k, s * 0.25], [k, s * 0.365]]); L(c, 0.07, [[s * 0.25, k], [s * 0.365, k]]); } },
    /* 11 signal arcs */
    (c) => { c.lineWidth = 0.09; for (const r of [0.2, 0.39, 0.58]) { c.beginPath(); c.arc(0, 0.34, r, -PI / 2 - 0.56, -PI / 2 + 0.56); c.stroke(); } dot(c, 0, 0.34, 0.075); },
    /* 12 warning triangle */
    (c) => { c.lineWidth = 0.09; ST.poly(c, [[0, -0.34], [0.3, 0.32], [-0.3, 0.32]]); c.fill(); c.stroke(); cut(c); L(c, 0.085, [[0, -0.11], [0, 0.1]]); dot(c, 0, 0.22, 0.048); },
    /* 13 floppy disk */
    (c) => { c.lineWidth = 0.05; ST.poly(c, [[-0.29, -0.36], [0.17, -0.36], [0.29, -0.24], [0.29, 0.36], [-0.29, 0.36]]); c.fill(); c.stroke(); cut(c); c.fillRect(-0.15, -0.33, 0.27, 0.21); c.fillRect(-0.19, 0.06, 0.38, 0.24); c.fillStyle = ON; c.fillRect(0.01, -0.3, 0.07, 0.15); },
    /* 14 bug */
    (c) => { c.beginPath(); c.ellipse(0, 0.08, 0.16, 0.25, 0, 0, T); c.fill(); dot(c, 0, -0.22, 0.1); for (const s of [-1, 1]) { L(c, 0.075, [[s * 0.12, -0.04], [s * 0.31, -0.17]]); L(c, 0.075, [[s * 0.14, 0.09], [s * 0.33, 0.09]]); L(c, 0.075, [[s * 0.12, 0.22], [s * 0.31, 0.37]]); L(c, 0.07, [[s * 0.05, -0.3], [s * 0.16, -0.42]]); } cut(c); L(c, 0.04, [[0, -0.08], [0, 0.3]]); },
    /* 15 infinity */
    (c) => { c.lineWidth = 0.1; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(0.09, -0.27, 0.32, -0.27, 0.32, 0); c.bezierCurveTo(0.32, 0.27, 0.09, 0.27, 0, 0); c.bezierCurveTo(-0.09, -0.27, -0.32, -0.27, -0.32, 0); c.bezierCurveTo(-0.32, 0.27, -0.09, 0.27, 0, 0); c.stroke(); },
    /* 16 down arrow into a tray */
    (c) => { L(c, 0.1, [[0, -0.4], [0, 0.1]]); L(c, 0.1, [[-0.19, -0.09], [0, 0.11], [0.19, -0.09]]); L(c, 0.1, [[-0.3, 0.2], [-0.3, 0.39], [0.3, 0.39], [0.3, 0.2]]); },
    /* 17 gear */
    (c) => { const p = []; for (let i = 0; i < 6; i++) { const a = i * T / 6 + T / 4; for (const q of [[-0.34, 0.26], [-0.2, 0.37], [0.2, 0.37], [0.34, 0.26]]) p.push([Math.cos(a + q[0]) * q[1], Math.sin(a + q[0]) * q[1]]); } c.lineWidth = 0.03; ST.poly(c, p); c.fill(); c.stroke(); cut(c); dot(c, 0, 0, 0.12); },
  ];

  /* code rain: two dim glyph columns in the outer strips, seeded by the face id so it never changes */
  function rain(ctx, id, w, h) {
    const R = rng(id * 7919 + 17), cw = w * 0.05, gh = h * 0.034, b = Math.max(0.6, cw * 0.32);
    for (const sx of [0.076, 0.924]) {
      const head = R(), len = 0.3 + R() * 0.4, x = sx * w - cw / 2;
      for (let k = 0; k < 16; k++) {
        const yn = 0.09 + k * 0.82 / 15, d = ((head - yn) % 1 + 1) % 1, a = 0.07 + (d < len ? 0.17 * (1 - d / len) : 0), t = (R() * 6) | 0, y = yn * h - gh / 2;
        ctx.fillStyle = 'rgba(61,255,122,' + a.toFixed(3) + ')'; ctx.beginPath();
        if (t === 0) ctx.rect(x + cw / 2 - b / 2, y, b, gh);
        else if (t === 1) ctx.rect(x, y + gh / 2 - b / 2, cw, b);
        else if (t === 2) { ctx.rect(x, y, b, b); ctx.rect(x + cw - b, y + gh - b, b, b); }
        else if (t === 3) { ctx.rect(x, y, b, gh); ctx.rect(x, y + gh - b, cw, b); }
        else if (t === 4) { ctx.rect(x, y, cw, b); ctx.rect(x + cw - b, y, b, gh); }
        ctx.fill(); // t === 5 leaves a gap
      }
    }
  }

  function face(ctx, id, w, h) {
    const m = ST.margin(w), u = Math.min(w, h / 1.3), lw = Math.max(1, w * 0.028);
    ctx.save(); ST.body(ctx, w, h); ctx.clip();
    const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#08170d'); bg.addColorStop(0.55, '#050b07'); bg.addColorStop(1, '#030604');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    rain(ctx, id, w, h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(61,255,122,0.8)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.roundRect(m + lw / 2, m + lw / 2, w - m * 2 - lw, h - m * 2 - lw, Math.max(0, ST.rad(w, h) - lw / 2)); ctx.stroke();
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(u, u);
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.fillStyle = ctx.strokeStyle = ON; ctx.shadowColor = GLOW; ctx.shadowBlur = w * 0.08;
    SYM[id % 18](ctx);
    ctx.restore();
  }

  ST.add({
    id: 'matrix', name: 'Matrix', faces: NAMES, face,
    tint: (id) => [61 + (id % 3) * 22, 255, 122 + (id % 4) * 16],
    side: () => ({ right: '#072c16', bottom: '#041b0d', edge: 'rgba(61,255,122,0.42)' }),
    shade: '0,0,0', shadeA: 0.5,
    /* no green rings: they would vanish against the border and the symbol */
    rings: { sel: '255,224,96', cursor: '80,215,255', blocked: '150,165,160', match: '240,255,246', hint: '255,160,50', flash: '255,64,72', lens: '190,140,255', target: '255,96,56', extra: '255,100,225' },
    ringMode: 'glow', refract: false, sheen: 0, dim: 0.55,
    thumb: { top: '#08170d', top2: '#030604', side: '#0b3a1d', line: '#3dff7a' },
  });
})((window.SGS = window.SGS || {}));
