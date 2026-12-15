/* Tile styles. Each style file (style_classic.js, style_glass.js, style_matrix.js, style_japan.js) registers one style with ST.add().
   Every style draws the same 18 face ids (0..17), so switching style never changes the deal.

   A style object:
     id, name                  'classic', 'Classic White'
     faces                     18 short names, e.g. '1 Dot' (dev sheet / labels)
     face(ctx, id, w, h)       paints the whole top face of one tile into the box 0,0,w,h: background (inside ST.body), border, symbol,
                               corner index. Called once per face per tile size, so gradients and shadows are fine.
     tint(id) -> [r, g, b]     colour of the sparks, beam and shards when that face is removed
     side(id) -> { right, bottom, edge }   CSS colours of the two visible side walls and the line along their outer edge
     shade, shadeA             'r,g,b' and alpha of the overlay on blocked tiles
     rings                     { sel, cursor, blocked, match, hint, flash, lens, target, extra } as 'r,g,b' strings
     ringMode                  'glow' (additive, for dark tiles) or 'solid' (opaque line over a dark outline, for light tiles)
     refract                   true = live nebula refraction inside the face
     sheen                     0..1 strength of the moving sheen on free tiles (0 = none)
     dim                       0..1 how much the nebula behind the board is darkened
     thumb                     { top, top2, side, line } CSS colours of the mini tiles in board thumbnails */
(function (G) {
  'use strict';
  const ST = { map: {}, ORDER: ['classic', 'glass', 'matrix', 'japan'], NFACE: 18 };
  G.styles = ST;
  ST.add = (s) => { ST.map[s.id] = s; };
  ST.get = (id) => ST.map[id] || ST.map.classic || ST.map[Object.keys(ST.map)[0]];
  ST.cur = () => ST.get(G.settings && G.settings.style);
  ST.list = () => ST.ORDER.filter((id) => ST.map[id]).map((id) => ST.map[id]);
  /* geometry shared by every style: the face is a rounded rect inset by a hairline margin */
  ST.margin = (w) => Math.max(1, w * 0.02);
  ST.rad = (w, h) => Math.min(w, h) * 0.12;
  ST.body = (ctx, w, h) => { const m = ST.margin(w); ctx.beginPath(); ctx.roundRect(m, m, w - m * 2, h - m * 2, ST.rad(w, h)); };
  /* path helpers */
  ST.poly = (ctx, pts, open) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (!open) ctx.closePath(); };
  ST.star = (cx, cy, n, ro, ri, rot) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = (rot || 0) + i * Math.PI / n, r = i & 1 ? ri : ro; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
  ST.rgba = (c, a, k) => 'rgba(' + Math.round(c[0] * (k || 1)) + ',' + Math.round(c[1] * (k || 1)) + ',' + Math.round(c[2] * (k || 1)) + ',' + a + ')';
})((window.SGS = window.SGS || {}));
