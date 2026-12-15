/* Pure rules: free-tile test, solvable dealing (built backwards so every deal can be cleared), reshuffle, move finding, the grid cursor and the power-up targets. No DOM, so Node can test it. */
(function (G) {
  'use strict';
  const K = {};
  G.core = K;
  /* 18 faces, ids 0..17. What each one looks like is up to the tile style; a match is always two identical faces. */
  K.NFACE = 18;
  K.key = (f) => f;
  K.match = (a, b) => a === b;
  const ck = (x, y) => (y + 512) * 4096 + x + 512;
  K.build = function (tiles) {
    const n = tiles.length, x = [], y = [], z = [], above = [], left = [], right = [], at = new Map(), xi = {}, yi = {};
    let w = 0, h = 0, zmax = 0;
    for (let i = 0; i < n; i++) {
      const t = tiles[i]; x.push(t[0]); y.push(t[1]); z.push(t[2]); w = Math.max(w, t[0] + 2); h = Math.max(h, t[1] + 2); zmax = Math.max(zmax, t[2]);
      const k = ck(t[0], t[1]); if (at.has(k)) at.get(k).push(i); else at.set(k, [i]);
      xi[t[0]] = 0; yi[t[1]] = 0;
    }
    for (let i = 0; i < n; i++) {
      above.push([]); left.push([]); right.push([]);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = x[j] - x[i], dy = y[j] - y[i];
        if (z[j] > z[i] && Math.abs(dx) < 2 && Math.abs(dy) < 2) above[i].push(j);
        else if (z[j] === z[i] && Math.abs(dy) < 2) { if (dx === -2) left[i].push(j); else if (dx === 2) right[i].push(j); }
      }
    }
    /* at: tiles standing on exactly one cell. xs, ys: every column and row any tile uses (the cells the cursor can rest on are xs x ys). */
    const xs = Object.keys(xi).map(Number).sort((a, b) => a - b), ys = Object.keys(yi).map(Number).sort((a, b) => a - b);
    xs.forEach((v, k) => { xi[v] = k; }); ys.forEach((v, k) => { yi[v] = k; });
    return { n, x, y, z, above, left, right, w, h, zmax, at, xs, ys, xi, yi, nav: null };
  };
  K.free = function (L, alive, i) {
    if (!alive[i]) return false;
    const a = L.above[i]; for (let k = 0; k < a.length; k++) if (alive[a[k]]) return false;
    let l = true, ls = L.left[i]; for (let k = 0; k < ls.length; k++) if (alive[ls[k]]) { l = false; break; }
    if (l) return true;
    const rs = L.right[i]; for (let k = 0; k < rs.length; k++) if (alive[rs[k]]) return false;
    return true;
  };
  K.freeList = function (L, alive) { const o = []; for (let i = 0; i < L.n; i++) if (K.free(L, alive, i)) o.push(i); return o; };
  /* which tiles stop tile i from being free right now (for the red "blocked by" flash) */
  K.blockers = function (L, alive, i) {
    const o = []; for (const j of L.above[i]) if (alive[j]) o.push(j);
    if (o.length) return o;
    const lb = L.left[i].filter((j) => alive[j]), rb = L.right[i].filter((j) => alive[j]);
    return lb.length && rb.length ? lb.concat(rb) : o;
  };
  K.moves = function (L, alive, faces) {
    const f = K.freeList(L, alive), out = [];
    for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) if (faces[f[a]] === faces[f[b]]) out.push([f[a], f[b]]);
    return out;
  };
  K.counts = function (alive, faces) { const c = new Array(K.NFACE).fill(0); for (let i = 0; i < faces.length; i++) if (alive[i]) c[faces[i]]++; return c; };
  K.parityOk = function (alive, faces) { const c = K.counts(alive, faces); for (let f = 0; f < c.length; f++) if (c[f] & 1) return false; return true; };

  /* ---------- dealing ---------- */
  /* npairs pairs over min(nfaces, 18, npairs) faces picked at random; no face gets more than one pair more than another */
  K.deckPairs = function (npairs, nfaces, rng) {
    if (typeof nfaces === 'function') { rng = nfaces; nfaces = 0; }
    rng = rng || Math.random;
    const k = Math.max(1, Math.min(nfaces || K.NFACE, K.NFACE, npairs)), ids = [], pairs = [];
    for (let f = 0; f < K.NFACE; f++) ids.push(f);
    G.U.shuffle(ids, rng);
    for (let p = 0; p < npairs; p++) pairs.push([ids[p % k], ids[p % k]]);
    return pairs;
  };
  /* place the pairs in order onto positions that are free at that moment; replaying the order clears the board */
  K.assign = function (L, positions, pairs, rng) {
    rng = rng || Math.random;
    const alive = new Array(L.n).fill(false), faces = new Array(L.n).fill(0), order = [];
    for (const i of positions) alive[i] = true;
    for (const p of pairs) {
      const f = K.freeList(L, alive);
      if (f.length < 2) return null;
      const ai = Math.floor(rng() * f.length); let bi = Math.floor(rng() * (f.length - 1)); if (bi >= ai) bi++;
      const a = f[ai], b = f[bi];
      faces[a] = p[0]; faces[b] = p[1]; alive[a] = alive[b] = false; order.push([a, b]);
    }
    return { faces, order };
  };
  K.deal = function (L, rng, nfaces) {
    rng = rng || Math.random;
    if (L.n % 2) return null;
    const pos = []; for (let i = 0; i < L.n; i++) pos.push(i);
    for (let t = 0; t < 600; t++) {
      const r = K.assign(L, pos, G.U.shuffle(K.deckPairs(L.n >> 1, nfaces, rng), rng), rng);
      if (r) return r;
    }
    return null;
  };
  /* new faces for the tiles still on the board, same multiset, still solvable. null when they cannot be dealt (say two tiles stacked on each other). */
  K.reshuffle = function (L, alive, faces, rng) {
    rng = rng || Math.random;
    const pos = [], pairs = [], cnt = K.counts(alive, faces);
    for (let i = 0; i < L.n; i++) if (alive[i]) pos.push(i);
    for (let f = 0; f < cnt.length; f++) { if (cnt[f] & 1) return null; for (let k = 0; k < cnt[f]; k += 2) pairs.push([f, f]); }
    if (pos.length && K.freeList(L, alive).length < 2) return null;
    for (let t = 0; t < 600; t++) {
      const r = K.assign(L, pos, G.U.shuffle(pairs.slice(), rng), rng);
      if (r) { const out = faces.slice(); for (const i of pos) out[i] = r.faces[i]; return { faces: out, order: r.order }; }
    }
    return null;
  };

  /* ---------- grid cursor: a logical cell (cx, cy) in half-tile units; layers, pixels and tilt play no part ----------
     One press (K.step): walk the lane to the next cell that shows another tile, across gaps, lane coordinate unchanged. Nothing left in the
     lane: jump to the nearest tile inside the quadrant of the pressed direction, else stay put. No wrapping. _test_core.js proves that this
     reaches every free tile from anywhere, on every board. */
  /* which quarters of tile i live tiles on higher layers cover (bits 1 2 4 8 = top-left, top-right, bottom-left, bottom-right) */
  function cover(L, alive, i) {
    const a = L.above[i]; let m = 0;
    for (let k = 0; k < a.length && m !== 15; k++) {
      const j = a[k]; if (!alive[j]) continue;
      const dx = L.x[j] - L.x[i], dy = L.y[j] - L.y[i];
      m |= (dx < 0 ? 5 : dx > 0 ? 10 : 15) & (dy < 0 ? 3 : dy > 0 ? 12 : 15);
    }
    return m;
  }
  /* hidden = all four quarters covered */
  K.visible = function (L, alive, i) { return !!alive[i] && cover(L, alive, i) !== 15; };
  /* The tile shown at a cell. A tile standing exactly on the cell with at most one quarter covered (so every free tile, and the four under a
     half-offset cap) is shown there. Otherwise: of the live tiles within half a tile, the highest layer, then the nearest, then the lowest index
     (that one is never hidden). -1 = empty cell. */
  K.cellTop = function (L, alive, cx, cy) {
    let b = -1, bz = -1, bd = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const s = L.at.get(ck(cx + ox, cy + oy)); if (!s) continue;
      const d = Math.abs(ox) + Math.abs(oy);
      for (let k = 0; k < s.length; k++) { const i = s[k]; if (alive[i] && (L.z[i] > bz || (L.z[i] === bz && (d < bd || (d === bd && i < b))))) { b = i; bz = L.z[i]; bd = d; } }
    }
    if (bd) {
      const s = L.at.get(ck(cx, cy)); let e = -1;
      if (s) for (let k = 0; k < s.length; k++) if (alive[s[k]] && (e < 0 || L.z[s[k]] > L.z[e])) e = s[k];
      if (e >= 0) { const m = cover(L, alive, e); if (!(m & (m - 1))) return e; }
    }
    return b;
  };
  /* per-position cache, hung on L: visible tiles, tiles shown on their own cell, remembered steps */
  function nav(L, alive) {
    let c = L.nav, i = 0;
    if (c) { while (i < L.n && !alive[i] === !c.a[i]) i++; if (i === L.n) return c; }
    c = L.nav = { a: alive.slice(0, L.n), vis: [], own: [], memo: new Map(), bad: null };
    for (let i = 0; i < L.n; i++) { c.vis.push(K.visible(L, alive, i)); c.own.push(c.vis[i] && K.cellTop(L, alive, L.x[i], L.y[i]) === i); }
    return c;
  }
  /* lane walk: along the pressed axis to the next cell that shows another tile; tiles half a tile off the lane count and the lane coordinate
     stays. Where that cell still shows the current tile (a half-offset cap over the lane), side-step half a tile onto a tile that is shown on
     its own cell there, so the press still moves exactly one tile. */
  function lane(L, alive, c, cx, cy, d, cur) {
    const hz = !(d & 1), s = d < 2 ? 1 : -1, p = hz ? L.x : L.y, o = hz ? L.y : L.x, p0 = hz ? cx : cy, o0 = hz ? cy : cx, as = [];
    for (let i = 0; i < L.n; i++) { const a = (p[i] - p0) * s; if (c.vis[i] && a > 0 && Math.abs(o[i] - o0) <= 1 && as.indexOf(a) < 0) as.push(a); }
    as.sort((u, v) => u - v);
    for (const a of as) {
      const x = hz ? cx + a * s : cx, y = hz ? cy : cy + a * s, t = K.cellTop(L, alive, x, y);
      if (t !== cur) return { x, y, i: t, jump: false };
      for (let i = 0; i < L.n; i++) if (c.own[i] && i !== cur && p[i] === p0 + a * s && Math.abs(o[i] - o0) <= 1 && (p[i] - p[cur]) * s > 0) return { x: L.x[i], y: L.y[i], i, jump: true };
    }
    return null;
  }
  /* quadrant jump: onto the own cell of the nearest tile (|dx| + |dy|, then nearest ahead) inside the 90 degree quadrant of the pressed direction.
     Each diagonal belongs to one quadrant only (right owns down-right, down owns down-left, and so on round). Used on its own, every press brings
     a wanted tile no further away and it cannot circle, so every tile shown on its own cell can be reached.
     ahead = only tiles further along the pressed axis than the tile shown now. */
  function quad(L, alive, c, cx, cy, d, ahead) {
    const cur = K.cellTop(L, alive, cx, cy), p = d & 1 ? L.y : L.x, s = d < 2 ? 1 : -1; let b = -1, bl = 0, ba = 0;
    for (let i = 0; i < L.n; i++) {
      if (!c.own[i] || i === cur || (ahead && cur >= 0 && (p[i] - p[cur]) * s <= 0)) continue;
      const ex = L.x[i] - cx, ey = L.y[i] - cy, a = d === 0 ? ex : d === 1 ? ey : d === 2 ? -ex : -ey, o = d === 0 ? ey : d === 1 ? -ex : d === 2 ? -ey : ex;
      if (a <= 0 || o <= -a || o > a) continue;
      const l = a + Math.abs(o);
      if (b < 0 || l < bl || (l === bl && a < ba)) { b = i; bl = l; ba = a; }
    }
    return b < 0 ? null : { x: L.x[b], y: L.y[b], i: b, jump: true };
  }
  /* lane rule: the lane walk, or with nothing left in the lane the quadrant jump, or stay put */
  function base(L, alive, c, cx, cy, d) {
    const key = ck(cx, cy) * 4 + d; let r = c.memo.get(key);
    if (r === undefined) { r = lane(L, alive, c, cx, cy, d, K.cellTop(L, alive, cx, cy)) || quad(L, alive, c, cx, cy, d, true); c.memo.set(key, r); }
    return r;
  }
  /* Where can the lane rule be trusted? Resting cells are xs x ys. A cell is sound when the lane rule alone reaches every tile shown on its own
     cell (every free tile is) from it. bad[v] = 1 for cells that are not sound or that the lane rule can lead to one: there every press is a
     quadrant jump (four tiles round a fifth, say, where each lane always holds another tile). */
  function scan(L, alive, c) {
    if (c.bad) return c.bad;
    const W = L.xs.length, V = W * L.ys.length, to = new Int32Array(V * 4), back = [], top = new Int32Array(V), seen = new Int32Array(V), st = new Uint8Array(V), bad = new Uint8Array(V), hit = new Int32Array(L.n).fill(-1), p = [];
    let need = 0; for (let i = 0; i < L.n; i++) if (c.own[i]) need++;
    for (let v = 0; v < V; v++) back.push([]);
    for (let v = 0; v < V; v++) {
      const x = L.xs[v % W], y = L.ys[(v / W) | 0]; top[v] = K.cellTop(L, alive, x, y);
      for (let d = 0; d < 4; d++) { const r = base(L, alive, c, x, y, d), u = r ? L.yi[r.y] * W + L.xi[r.x] : -1; to[v * 4 + d] = u; if (u >= 0) back[u].push(v); }
    }
    for (let v = 0; v < V; v++) {
      if (st[v]) continue;
      let got = 0; const q = [v]; seen[v] = v + 1;
      for (let h = 0; h < q.length; h++) {
        const u = q[h], t = top[u]; if (t >= 0 && c.own[t] && hit[t] !== v) { hit[t] = v; got++; }
        for (let d = 0; d < 4; d++) { const n = to[u * 4 + d]; if (n >= 0 && seen[n] !== v + 1) { seen[n] = v + 1; q.push(n); } }
      }
      /* not sound: nothing v leads to sees more than v does. sound: so is every cell that can walk to v. */
      if (got < need) { for (const u of q) if (st[u] !== 2) { st[u] = 2; bad[u] = 1; p.push(u); } continue; }
      const g = [v]; st[v] = 1;
      for (let h = 0; h < g.length; h++) for (const n of back[g[h]]) if (!st[n]) { st[n] = 1; g.push(n); }
    }
    for (let h = 0; h < p.length; h++) for (const n of back[p[h]]) if (!bad[n]) { bad[n] = 1; p.push(n); }
    return (c.bad = bad);
  }
  const DIR = (dx, dy) => (dx > 0 ? 0 : dx < 0 ? 2 : dy > 0 ? 1 : 3);
  const quadAt = (L, alive, c, cx, cy) => !(cx in L.xi) || !(cy in L.yi) || !!scan(L, alive, c)[L.yi[cy] * L.xs.length + L.xi[cx]];
  /* true when every press from this cell is a quadrant jump */
  K.sparse = function (L, alive, cx, cy) { return quadAt(L, alive, nav(L, alive), cx, cy); };
  /* the lane walk on its own (null = nothing further in this lane; jump = true for a half-tile side-step) */
  K.lane = function (L, alive, cx, cy, dx, dy) { const r = lane(L, alive, nav(L, alive), cx, cy, DIR(dx, dy), K.cellTop(L, alive, cx, cy)); return r ? { x: r.x, y: r.y, i: r.i, jump: r.jump } : null; };
  /* one press: { x, y, i } = the new cell and the tile shown there (never the tile shown now), jump = true when it left the lane; null = stay put */
  K.step = function (L, alive, cx, cy, dx, dy) {
    const c = nav(L, alive), d = DIR(dx, dy), r = quadAt(L, alive, c, cx, cy) ? quad(L, alive, c, cx, cy, d, false) : base(L, alive, c, cx, cy, d);
    return r ? { x: r.x, y: r.y, i: r.i, jump: r.jump } : null;
  };
  /* start cell of a new deal: the tile nearest the middle of the board that is shown on its own cell (the higher one on a tie) */
  K.home = function (L, alive) {
    const mx = (L.w - 2) / 2, my = (L.h - 2) / 2; let b = -1, bd = 0;
    for (let i = 0; i < L.n; i++) {
      if (!alive[i] || K.cellTop(L, alive, L.x[i], L.y[i]) !== i) continue;
      const d = (L.x[i] - mx) * (L.x[i] - mx) + (L.y[i] - my) * (L.y[i] - my);
      if (b < 0 || d < bd || (d === bd && L.z[i] > L.z[b])) { b = i; bd = d; }
    }
    return b < 0 ? { x: Math.max(0, Math.round(mx)), y: Math.max(0, Math.round(my)), i: -1 } : { x: L.x[b], y: L.y[b], i: b };
  };

  /* ---------- power-ups: what one use at cell (cx, cy) removes. main = the tiles hit (lightning and magnet list the target first),
     extra = one more tile of every face the main hit leaves with an odd count, so every face stays even ---------- */
  K.power = function (L, alive, faces, kind, cx, cy) {
    const tile = K.cellTop(L, alive, cx, cy), main = [], extra = [];
    if (kind === 'bomb' || kind === 'laser') {
      for (let i = 0; i < L.n; i++) if (alive[i] && Math.abs(L.y[i] - cy) <= (kind === 'bomb' ? 2 : 1) && (kind === 'laser' || Math.abs(L.x[i] - cx) <= 2)) main.push(i);
      if (main.length) {
        const al = alive.slice(); for (const i of main) al[i] = false;
        const cnt = K.counts(al, faces);
        /* prefer a blocked tile, then the lowest layer, then the lowest index */
        for (let f = 0; f < cnt.length; f++) {
          if (!(cnt[f] & 1)) continue;
          let b = -1, bs = 0;
          for (let i = 0; i < L.n; i++) { if (!al[i] || faces[i] !== f) continue; const s = (K.free(L, al, i) ? 1000 : 0) + L.z[i]; if (b < 0 || s < bs) { b = i; bs = s; } }
          if (b >= 0) extra.push(b);
        }
      }
    } else if (kind === 'lightning' && tile >= 0) {
      main.push(tile); for (let i = 0; i < L.n; i++) if (alive[i] && i !== tile && faces[i] === faces[tile]) main.push(i);
    } else if (kind === 'magnet' && tile >= 0) {
      /* the twin: a hidden one first, then one under another tile, then one blocked at the sides, then a free one; lowest layer, lowest index */
      let b = -1, bs = 0;
      for (let i = 0; i < L.n; i++) {
        if (!alive[i] || i === tile || faces[i] !== faces[tile]) continue;
        const s = (!K.visible(L, alive, i) ? 0 : L.above[i].some((j) => alive[j]) ? 1000 : !K.free(L, alive, i) ? 2000 : 3000) + L.z[i];
        if (b < 0 || s < bs) { b = i; bs = s; }
      }
      if (b >= 0) main.push(tile, b);
    }
    return { ok: main.length > 0, main, extra, tile };
  };
  if (typeof module !== 'undefined') module.exports = K;
})((typeof window !== 'undefined' ? (window.SGS = window.SGS || {}) : (global.SGS = global.SGS || {})));
