/* Glass tile style: the original crystal look, calmed down. A translucent tinted slab (the nebula refracts through it), a dark plate behind the symbol,
   and ONE bold glowing shape in ONE colour per face. Eighteen silhouettes on eighteen hues: no two faces differ by colour alone. */
(function (G) {
  'use strict';
  const ST = G.styles, T = Math.PI * 2, rgba = ST.rgba;
  const NAMES = ['Disc', 'Ring', 'Triangle', 'Square', 'Diamond', 'Plus', 'Star', 'Hexagon', 'Moon', 'Heart', 'Bolt', 'Drop', 'Arrow', 'Hourglass', 'X', 'Bars', 'Planet', 'Spiral'];
  /* one hue per face, spread round the wheel (packed tighter where the eye tells hues apart best); look-alike silhouettes (disc / ring / hexagon / planet,
     plus / X, triangle / arrow / drop, star / bolt) sit far apart, and neighbouring hues always carry very different shapes */
  const HUE = [52, 196, 126, 226, 302, 172, 38, 322, 244, 342, 68, 210, 282, 152, 22, 0, 262, 95];
  const hsl = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))); return [f(0), f(8), f(4)]; };
  /* blues and violets are lifted so every colour is about as bright on the dark plate */
  const TINT = HUE.map((h) => hsl(h, 100, 60 + 14 * Math.max(0, Math.cos((h - 250) * Math.PI / 180))));
  const lite = (c, k) => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
  /* glass walls: deep tinted right wall, slightly lighter bottom wall, bright tinted edge line */
  const SIDE = TINT.map((c) => ({
    right: 'rgb(' + Math.round(c[0] * 0.3) + ',' + Math.round(c[1] * 0.33) + ',' + Math.round(50 + c[2] * 0.36) + ')',
    bottom: 'rgb(' + Math.round(30 + c[0] * 0.45) + ',' + Math.round(30 + c[1] * 0.45) + ',' + Math.round(62 + c[2] * 0.45) + ')',
    edge: rgba(lite(c, 0.25), 0.75) }));

  const sub = (x, pts, sx, sy) => { pts.forEach((p, i) => (i ? x.lineTo(p[0] * sx, p[1] * sy) : x.moveTo(p[0] * sx, p[1] * sy))); x.closePath(); };
  const plus = (a, t) => [[-t, -a], [t, -a], [t, -t], [a, -t], [a, t], [t, t], [t, a], [-t, a], [-t, t], [-a, t], [-a, -t], [-t, -t]];
  /* one path per face around 0,0, filled with the even-odd rule. u = half the safe width; tall shapes reach about 1.3 u up and down */
  const PATH = [
    (x, u) => { x.arc(0, 0, u * 0.96, 0, T); },
    (x, u) => { x.arc(0, 0, u, 0, T); x.moveTo(u * 0.54, 0); x.arc(0, 0, u * 0.54, 0, T); },
    (x, u) => sub(x, [[0, -1.04], [1.04, 0.8], [-1.04, 0.8]], u, u),
    (x, u) => { x.roundRect(-u * 0.9, -u * 0.9, u * 1.8, u * 1.8, u * 0.14); },
    (x, u) => sub(x, [[0, -1.3], [0.84, 0], [0, 1.3], [-0.84, 0]], u, u),
    (x, u) => sub(x, plus(1, 0.33), u, u),
    (x, u) => sub(x, ST.star(0, 0.07, 5, 1.12, 0.52, -Math.PI / 2), u, u),
    (x, u) => { sub(x, ST.star(0, 0, 3, 1.14, 1.14, -Math.PI / 2), u, u); sub(x, ST.star(0, 0, 3, 0.72, 0.72, -Math.PI / 2), u, u); x.moveTo(u * 0.29, 0); x.arc(0, 0, u * 0.29, 0, T); },
    (x, u) => { // crescent: a big circle with a smaller one bitten out of its upper right
      const ax = 0.09, r1 = 1.02, bx = 0.63, by = -0.2, r2 = 0.84, d = Math.hypot(bx - ax, by), th = Math.atan2(by, bx - ax), a = Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1)), b = Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
      x.arc(ax * u, 0, r1 * u, th + a, th - a + T); x.arc(bx * u, by * u, r2 * u, th + Math.PI + b, th + Math.PI - b, true); x.closePath(); },
    (x, u) => { // heart
      const s = u * 1.02, o = u * 0.04, C = (a, b, c, d, e, f) => x.bezierCurveTo(a * s, b * s + o, c * s, d * s + o, e * s, f * s + o);
      x.moveTo(0, 0.92 * s + o); C(-0.22, 0.7, -1, 0.32, -1, -0.32); C(-1, -0.76, -0.68, -0.96, -0.47, -0.96); C(-0.2, -0.96, 0, -0.76, 0, -0.5);
      C(0, -0.76, 0.2, -0.96, 0.47, -0.96); C(0.68, -0.96, 1, -0.76, 1, -0.32); C(1, 0.32, 0.22, 0.7, 0, 0.92); x.closePath(); },
    (x, u) => sub(x, [[-0.1, -1.3], [0.6, -1.3], [0.15, -0.3], [0.72, -0.3], [-0.35, 1.3], [-0.02, 0.2], [-0.7, 0.2]], u * 1.15, u),
    (x, u) => { x.moveTo(0, -1.3 * u); x.arc(0, 0.42 * u, 0.86 * u, -Math.PI / 6, Math.PI * 7 / 6); x.closePath(); },
    (x, u) => sub(x, [[0, -1.3], [1.02, -0.2], [0.38, -0.2], [0.38, 1.3], [-0.38, 1.3], [-0.38, -0.2], [-1.02, -0.2]], u, u),
    (x, u) => sub(x, [[-0.92, -1.3], [0.92, -1.3], [0.15, 0], [0.92, 1.3], [-0.92, 1.3], [-0.15, 0]], u, u),
    (x, u) => sub(x, plus(1.2, 0.3).map((p) => [(p[0] - p[1]) * Math.SQRT1_2, (p[0] + p[1]) * Math.SQRT1_2]), u * 0.9, u * 1.12),
    (x, u) => { for (let i = -1; i <= 1; i++) x.roundRect(-u, (i * 0.9 - 0.28) * u, u * 2, u * 0.56, u * 0.12); },
  ];
  /* solid shape: modest glow, top-lit fill, thin white highlight just inside the upper left edges */
  function solid(x, c, w, u, path) {
    x.save(); x.shadowColor = rgba(c, 0.9); x.shadowBlur = w * 0.1; x.fillStyle = rgba(c, 1); x.beginPath(); path(x, u); x.fill('evenodd'); x.restore();
    let g = x.createLinearGradient(0, -u * 1.3, 0, u * 1.3); g.addColorStop(0, rgba(lite(c, 0.28), 1)); g.addColorStop(0.5, rgba(c, 1)); g.addColorStop(1, rgba(c, 1, 0.76));
    x.fillStyle = g; x.beginPath(); path(x, u); x.fill('evenodd');
    x.save(); x.beginPath(); path(x, u); x.clip('evenodd');
    g = x.createLinearGradient(-u, -u * 1.3, u, u * 1.3); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.strokeStyle = g; x.lineWidth = Math.max(1.6, w * 0.055); x.lineJoin = 'round'; x.stroke(); x.restore();
  }
  /* thick round line: same glow, thin white highlight riding its upper left side */
  function line(x, c, w, lw, path) {
    x.save(); x.lineCap = x.lineJoin = 'round'; x.lineWidth = lw; x.shadowColor = rgba(c, 0.9); x.shadowBlur = w * 0.1; x.strokeStyle = rgba(c, 1); x.beginPath(); path(); x.stroke();
    x.shadowColor = 'transparent'; x.shadowBlur = 0; x.translate(-lw * 0.16, -lw * 0.16); x.lineWidth = Math.max(1, lw * 0.26); x.strokeStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); path(); x.stroke(); x.restore();
  }
  const DRAW = {
    16: (x, c, w, u) => { // ringed planet: far half of the ring, ball, near half over a dark gap
      const lw = u * 0.28, ring = (a0, a1) => () => x.ellipse(0, 0, u * 1.02, u * 0.4, -0.42, a0, a1);
      line(x, c, w, lw, ring(Math.PI, T));
      solid(x, c, w, u, (x2, u2) => { x2.arc(0, 0, u2 * 0.7, 0, T); });
      x.save(); x.beginPath(); x.arc(0, 0, u * 0.76, 0, T); x.clip(); x.strokeStyle = 'rgba(4,8,24,0.92)'; x.lineWidth = lw + u * 0.2; x.beginPath(); ring(0, Math.PI)(); x.stroke(); x.restore();
      line(x, lite(c, 0.25), w, lw, ring(0, Math.PI));
    },
    17: (x, c, w, u) => { // spiral: a thick round line wound not quite one and a half times
      line(x, c, w, u * 0.3, () => { for (let i = 0; i <= 60; i++) { const k = i / 60, a = 0.9 + k * 1.4 * T, r = u * (0.1 + 0.8 * k), px = Math.cos(a) * r, py = Math.sin(a) * r; if (i) x.lineTo(px, py); else x.moveTo(px, py); } });
    },
  };

  function face(x, id, w, h) {
    const c = TINT[id] || TINT[0], m = ST.margin(w), rad = ST.rad(w, h), u = Math.min(w * 0.355, h * 0.273);
    // milky tinted glass body (it keeps alpha: the refracted nebula shows through)
    ST.body(x, w, h); x.fillStyle = rgba(c, 0.24); x.fill();
    x.save(); ST.body(x, w, h); x.clip();
    let g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.24)'); g.addColorStop(0.4, 'rgba(255,255,255,0.03)'); g.addColorStop(1, rgba(c, 0.42, 0.28)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    g = x.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.9); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(c, 0.45, 0.5)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    // dark, nearly opaque plate so the symbol always reads over a busy nebula
    const px = w * 0.1, py = h * 0.075, pw = w - px * 2, ph = h - py * 2;
    x.beginPath(); x.roundRect(px, py, pw, ph, rad * 0.7); x.fillStyle = 'rgba(4,8,24,0.78)'; x.fill();
    g = x.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, rgba(c, 0.1)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fill();
    x.strokeStyle = rgba(c, 0.5); x.lineWidth = Math.max(1, w * 0.016); x.stroke();
    // the symbol
    x.save(); x.translate(w / 2, h / 2); if (DRAW[id]) DRAW[id](x, c, w, u); else solid(x, c, w, u, PATH[id] || PATH[0]); x.restore();
    // caustic, dispersion fringes and gloss at about a quarter of the old strength
    x.globalCompositeOperation = 'lighter';
    g = x.createRadialGradient(w * 0.72, h * 0.78, 0, w * 0.72, h * 0.78, w * 0.4); g.addColorStop(0, rgba(c, 0.12)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const f = Math.max(1, w * 0.02), fo = m + w * 0.04;
    x.fillStyle = 'rgba(255,70,70,0.1)'; x.fillRect(fo, 0, f, h); x.fillStyle = 'rgba(70,130,255,0.1)'; x.fillRect(w - fo - f, 0, f, h);
    x.fillStyle = 'rgba(255,255,110,0.07)'; x.fillRect(0, fo, w, f); x.fillStyle = 'rgba(255,70,255,0.07)'; x.fillRect(0, h - fo - f, w, f);
    x.globalCompositeOperation = 'source-over';
    g = x.createLinearGradient(0, 0, w * 0.7, h * 0.5); g.addColorStop(0, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.06, h * 0.07); x.lineTo(w * 0.68, h * 0.04); x.lineTo(w * 0.06, h * 0.42); x.closePath(); x.fill();
    x.restore();
    // double bevel and a small specular in the top left corner
    const lw = Math.max(1.2, w * 0.04), b1 = m + lw / 2, b2 = m + w * 0.05;
    g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, rgba(c, 0.8, 1.15)); g.addColorStop(1, rgba(c, 0.92, 0.4));
    x.beginPath(); x.roundRect(b1, b1, w - b1 * 2, h - b1 * 2, rad); x.strokeStyle = g; x.lineWidth = lw; x.stroke();
    g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(0.5, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    x.beginPath(); x.roundRect(b2, b2, w - b2 * 2, h - b2 * 2, rad * 0.75); x.strokeStyle = g; x.lineWidth = Math.max(1, w * 0.015); x.stroke();
    g = x.createRadialGradient(w * 0.17, h * 0.115, 0, w * 0.17, h * 0.115, w * 0.1); g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w * 0.4, h * 0.3);
  }

  ST.add({
    id: 'glass', name: 'Glass', faces: NAMES, face,
    tint: (id) => TINT[id] || TINT[0],
    side: (id) => SIDE[id] || SIDE[0],
    shade: '3,6,22', shadeA: 0.42,
    rings: { sel: '255,226,122', cursor: '150,225,255', blocked: '165,175,205', match: '120,255,170', hint: '255,170,60', flash: '255,80,90', lens: '205,150,255', target: '255,110,70', extra: '255,110,225' },
    ringMode: 'glow', refract: true, sheen: 0.25, dim: 0,
    thumb: { top: '#93a4ff', top2: '#5a52d8', side: '#241f6b', line: 'rgba(216,226,255,0.9)' },
  });
})((window.SGS = window.SGS || {}));
