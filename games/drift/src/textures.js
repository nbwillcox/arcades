import * as THREE from 'three';

// Every surface in the game is generated here at startup — no image files to host or license.

const FONT = '"Arial Black", "Segoe UI Black", Impact, "Yu Gothic", "Meiryo", "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", sans-serif';

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[(r() * arr.length) | 0];

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function canvasTex(c, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function dataTex(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// tileable value-noise fBm
function fbm(size, baseCells, octaves, rand) {
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = baseCells << o;
    if (cells > size) break;
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = rand();
    const k = cells / size;
    for (let y = 0; y < size; y++) {
      const fy = y * k;
      const iy = fy | 0;
      const ty = fy - iy;
      const sy = ty * ty * (3 - 2 * ty);
      const y0 = iy * cells;
      const y1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = x * k;
        const ix = fx | 0;
        const tx = fx - ix;
        const sx = tx * tx * (3 - 2 * tx);
        const x1 = (ix + 1) % cells;
        const a = lat[y0 + ix];
        const b = lat[y0 + x1];
        const c = lat[y1 + ix];
        const d = lat[y1 + x1];
        out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function stretch(a) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < lo) lo = a[i];
    if (a[i] > hi) hi = a[i];
  }
  const k = 1 / (hi - lo);
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k;
  return a;
}

function neonText(ctx, text, x, y, size, color, maxW) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${size}px ${FONT}`;
  if (maxW) {
    const w = ctx.measureText(text).width;
    if (w > maxW) ctx.font = `900 ${Math.floor((size * maxW) / w)}px ${FONT}`;
  }
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.45;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function normalFromHeight(canvas, strength) {
  const W = canvas.width;
  const H = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const [c, x] = cv(W, H);
  const out = x.createImageData(W, H);
  const hAt = (px, py) => src[(((py + H) % H) * W + ((px + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) {
    for (let px = 0; px < W; px++) {
      const nx = (hAt(px - 1, y) - hAt(px + 1, y)) * strength;
      const ny = (hAt(px, y + 1) - hAt(px, y - 1)) * strength;
      const il = 1 / Math.hypot(nx, ny, 1);
      const i = (y * W + px) * 4;
      out.data[i] = (nx * il * 0.5 + 0.5) * 255;
      out.data[i + 1] = (ny * il * 0.5 + 0.5) * 255;
      out.data[i + 2] = (il * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  x.putImageData(out, 0, 0);
  return canvasTex(c, { srgb: false, repeat: true });
}

function makeAsphalt() {
  const S = 512;
  const r = makeRng(7);
  const coarse = fbm(S, 4, 6, r);
  const patch = stretch(fbm(S, 2, 3, r));
  const h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = coarse[i] * 0.4 + r() * 0.6;
  for (let n = 0; n < 6; n++) {
    let x = r() * S;
    let y = r() * S;
    let a = r() * 6.28;
    const len = 160 + r() * 320;
    for (let k = 0; k < len; k++) {
      a += (r() - 0.5) * 0.7;
      x += Math.cos(a);
      y += Math.sin(a);
      h[((((y | 0) % S) + S) % S) * S + ((((x | 0) % S) + S) % S)] = -0.6;
    }
  }
  const alb = new Uint8Array(S * S * 4);
  const nrm = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const tone = (0.15 + Math.max(h[i], 0) * 0.14) * (0.8 + patch[i] * 0.4) * (h[i] < 0 ? 0.45 : 1) * 255;
      alb[i * 4] = tone * 0.97;
      alb[i * 4 + 1] = tone * 0.99;
      alb[i * 4 + 2] = Math.min(255, tone * 1.05);
      alb[i * 4 + 3] = 255;
      const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)];
      const hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
      const nx = -hx * 1.1;
      const ny = -hy * 1.1;
      const il = 1 / Math.hypot(nx, ny, 1);
      nrm[i * 4] = (nx * il * 0.5 + 0.5) * 255;
      nrm[i * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
      nrm[i * 4 + 2] = (il * 0.5 + 0.5) * 255;
      nrm[i * 4 + 3] = 255;
    }
  }
  return { asphalt: dataTex(alb, S, true), asphaltN: dataTex(nrm, S, false) };
}

// R: large puddle shapes, G: mid-size variation, B: fine wear mask
function makeAux() {
  const S = 256;
  const r = makeRng(23);
  const a = stretch(fbm(S, 2, 5, r));
  const b = stretch(fbm(S, 4, 5, r));
  const c = stretch(fbm(S, 16, 3, r));
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    d[i * 4] = a[i] * 255;
    d[i * 4 + 1] = b[i] * 255;
    d[i * 4 + 2] = c[i] * 255;
    d[i * 4 + 3] = 255;
  }
  return dataTex(d, S, false);
}

function makeConcrete() {
  const S = 256;
  const r = makeRng(31);
  const [c, x] = cv(S, S);
  x.fillStyle = '#6e7174';
  x.fillRect(0, 0, S, S);
  for (let i = 0; i < 5200; i++) {
    x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.04 + r() * 0.1})` : `rgba(255,255,255,${0.03 + r() * 0.07})`;
    x.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 9; i++) {
    const g = x.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 20 + r() * 50);
    g.addColorStop(0, `rgba(0,0,0,${0.1 + r() * 0.16})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }
  x.fillStyle = 'rgba(0,0,0,0.5)';
  for (let k = 0; k < 4; k++) {
    x.fillRect(k * 64, 0, 2, S);
    x.fillRect(0, k * 64, S, 2);
  }
  return canvasTex(c, { repeat: true });
}

function makeMetal() {
  const S = 256;
  const r = makeRng(41);
  const [c, x] = cv(S, S);
  x.fillStyle = '#a5a5a5';
  x.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.08})`;
    x.fillRect(r() * S, 0, 1 + r() * 5, S);
  }
  for (let i = 0; i < 16; i++) {
    const px = r() * S;
    const py = r() * S;
    const g = x.createRadialGradient(px, py, 0, px, py, 10 + r() * 34);
    g.addColorStop(0, `rgba(120,58,18,${0.25 + r() * 0.3})`);
    g.addColorStop(1, 'rgba(120,58,18,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }
  x.strokeStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 40; i++) {
    x.beginPath();
    const px = r() * S;
    const py = r() * S;
    x.moveTo(px, py);
    x.lineTo(px + (r() - 0.5) * 60, py + (r() - 0.5) * 20);
    x.stroke();
  }
  return canvasTex(c, { repeat: true });
}

const WALLS = ['#3a3e47', '#453d36', '#303844', '#42424b', '#34303a'];
const WINDOW_LIGHTS = ['#ffcf8a', '#ffd9a8', '#ffc070', '#cfe6ff', '#9fd4ff', '#ff8ad6', '#8affe1'];

// 12m x 18m of facade: albedo, emissive (lit windows) and a roughness(G)/metalness(B) map
function makeFacade(seed) {
  const r = makeRng(seed);
  const W = 512;
  const H = 512;
  const [c, x] = cv(W, H);
  const [ec, ex] = cv(W, H);
  const [oc, ox] = cv(W, H);
  x.fillStyle = pick(r, WALLS);
  x.fillRect(0, 0, W, H);
  ex.fillStyle = '#000';
  ex.fillRect(0, 0, W, H);
  ox.fillStyle = 'rgb(0,215,0)';
  ox.fillRect(0, 0, W, H);
  // height field: recessed glass, proud ledges and units — turned into a normal map below
  const [hc, hx] = cv(W, H);
  hx.fillStyle = '#808080';
  hx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.09})`;
    x.fillRect(r() * W, 0, 1 + r() * 4, H);
  }
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(255,255,255,${0.01 + r() * 0.03})`;
    x.fillRect(r() * W, 0, 1 + r() * 3, H);
  }
  const style = (r() * 3) | 0;
  const cols = style === 2 ? 8 : 6;
  const rows = 6;
  const cw = W / cols;
  const rh = H / rows;
  const lit = 0.16 + r() * 0.22;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let wx = col * cw + cw * 0.2;
      let ww = cw * 0.6;
      let wy = row * rh + rh * 0.22;
      let wh = rh * 0.55;
      if (style === 1) {
        wx = col * cw + 2;
        ww = cw - 4;
        wy = row * rh + rh * 0.3;
        wh = rh * 0.42;
      } else if (style === 2) {
        wx = col * cw + 2;
        ww = cw - 4;
        wy = row * rh + 3;
        wh = rh - 6;
      }
      x.fillStyle = '#070b12';
      x.fillRect(wx, wy, ww, wh);
      ox.fillStyle = 'rgb(0,26,235)';
      ox.fillRect(wx, wy, ww, wh);
      hx.fillStyle = '#b8b8b8';
      hx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      hx.fillStyle = '#282828';
      hx.fillRect(wx, wy, ww, wh);
      if (r() < lit) {
        const col2 = pick(r, WINDOW_LIGHTS);
        const b = 0.45 + r() * 0.55;
        const mode = r();
        const cover = 0.2 + r() * 0.35;
        for (const ctx of [x, ex]) {
          ctx.globalAlpha = b;
          ctx.fillStyle = col2;
          ctx.fillRect(wx, wy, ww, wh);
          ctx.globalAlpha = 1;
          const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
          g.addColorStop(0, 'rgba(0,0,0,0.5)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(wx, wy, ww, wh);
          if (mode < 0.35) {
            ctx.fillStyle = 'rgba(0,0,0,0.38)';
            for (let yy = wy; yy < wy + wh; yy += 4) ctx.fillRect(wx, yy, ww, 1.5);
          } else if (mode < 0.65) {
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(wx, wy, ww * cover, wh);
          }
        }
        ox.fillStyle = 'rgb(0,95,0)';
        ox.fillRect(wx, wy, ww, wh);
      }
      x.strokeStyle = 'rgba(0,0,0,0.65)';
      x.lineWidth = 2;
      x.strokeRect(wx, wy, ww, wh);
      if (style === 0 && r() < 0.22) {
        x.fillStyle = '#5a5e66';
        x.fillRect(wx + ww * 0.2, wy + wh + 3, ww * 0.6, rh * 0.14);
        ox.fillStyle = 'rgb(0,130,160)';
        ox.fillRect(wx + ww * 0.2, wy + wh + 3, ww * 0.6, rh * 0.14);
        hx.fillStyle = '#f0f0f0';
        hx.fillRect(wx + ww * 0.2, wy + wh + 3, ww * 0.6, rh * 0.14);
      }
    }
    x.fillStyle = 'rgba(255,255,255,0.06)';
    x.fillRect(0, row * rh, W, 2);
    x.fillStyle = 'rgba(0,0,0,0.35)';
    x.fillRect(0, row * rh + 2, W, 3);
    hx.fillStyle = '#e0e0e0';
    hx.fillRect(0, row * rh, W, 5);
  }
  return {
    map: canvasTex(c, { repeat: true }),
    emissive: canvasTex(ec, { repeat: true }),
    orm: canvasTex(oc, { srgb: false, repeat: true }),
    normal: normalFromHeight(hc, 2.2),
  };
}

const SHOPS = [
  ['RAMEN', 'ラーメン', 18],
  ['PHARMACY', '薬局', 150],
  ['CYBER CAFE', '24H', 190],
  ['ARCADE', 'ゲーム', 300],
  ['BAR', '酒場', 330],
  ['PAWN', '質屋', 48],
  ['TATTOO', '刺青', 350],
  ['NOODLES', '麺', 30],
  ['HOTEL', 'ホテル', 265],
  ['SUSHI', '寿司', 5],
  ['MART', 'コンビニ', 120],
  ['REPAIR', '修理', 210],
];

// 8m x 4m shopfront; the emissive copy leaves the walls black so only glass and neon glow
function makeShop(def, seed, closed) {
  const r = makeRng(seed);
  const W = 512;
  const H = 256;
  const [c, x] = cv(W, H);
  const [ec, ex] = cv(W, H);
  const [name, sub, hue] = def;
  const items = Array.from({ length: 60 }, () => [r(), r(), r()]);
  const tags = Array.from({ length: 6 }, () => [r(), r(), r(), r()]);
  for (const ctx of [x, ex]) {
    const em = ctx === ex;
    ctx.fillStyle = em ? '#000' : '#1b1d23';
    ctx.fillRect(0, 0, W, H);
    if (!em) {
      ctx.fillStyle = '#08090c';
      ctx.fillRect(8, 6, W - 16, 56);
    }
    neonText(ctx, name, W * 0.37, 35, 40, `hsl(${hue},100%,60%)`, W * 0.6);
    neonText(ctx, sub, W * 0.84, 35, 30, `hsl(${(hue + 160) % 360},100%,66%)`, W * 0.26);
    const wx = 18;
    const wy = 78;
    const ww = W - 150;
    const wh = 160;
    if (closed) {
      if (!em) {
        ctx.fillStyle = '#3a3e45';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        for (let yy = wy; yy < wy + wh; yy += 7) ctx.fillRect(wx, yy, ww, 3);
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        for (const t of tags) {
          ctx.strokeStyle = `hsla(${(t[0] * 360) | 0},90%,60%,0.75)`;
          ctx.beginPath();
          const px = wx + 30 + t[1] * (ww - 120);
          const py = wy + 40 + t[2] * (wh - 80);
          ctx.moveTo(px, py);
          ctx.bezierCurveTo(px + 30, py - 50 * t[3], px + 60, py + 50 * t[3], px + 95, py - 12);
          ctx.stroke();
        }
      }
    } else {
      const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
      g.addColorStop(0, `hsl(${hue},75%,${em ? 50 : 58}%)`);
      g.addColorStop(1, `hsl(${hue},60%,22%)`);
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      const iw = (ww - 24) / 20;
      for (let row = 0; row < 3; row++) {
        const sy = wy + 26 + row * 46;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(wx + 8, sy + 22, ww - 16, 4);
        for (let k = 0; k < 20; k++) {
          const it = items[row * 20 + k];
          const ih = 10 + it[2] * 12;
          ctx.fillStyle = `hsla(${(it[0] * 360) | 0},80%,${35 + it[1] * 35}%,0.9)`;
          ctx.fillRect(wx + 12 + k * iw, sy + 22 - ih, iw - 3, ih);
        }
      }
      ctx.fillStyle = em ? '#000' : '#0b0c10';
      for (let k = 1; k < 3; k++) ctx.fillRect(wx + (ww / 3) * k - 2, wy, 4, wh);
    }
    const dx = W - 118;
    const dy = 84;
    ctx.fillStyle = closed ? (em ? '#000' : '#24262c') : `hsl(${hue},60%,${em ? 30 : 38}%)`;
    ctx.fillRect(dx, dy, 96, 160);
    if (!em) {
      ctx.strokeStyle = '#05060a';
      ctx.lineWidth = 5;
      ctx.strokeRect(dx, dy, 96, 160);
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = '#9aa0a8';
      ctx.fillRect(dx + 10, dy + 80, 5, 26);
      ctx.fillStyle = '#0d0e11';
      ctx.fillRect(0, H - 12, W, 12);
    }
  }
  return { map: canvasTex(c), emissive: canvasTex(ec) };
}

const BLADES = [
  ['ラーメン', '#ff3b6b'],
  ['HOTEL', '#18e0ff'],
  ['酒', '#ffb020'],
  ['BAR', '#ff2bd6'],
  ['電脳', '#7dff9a'],
  ['24H', '#ffffff'],
  ['薬', '#39ff88'],
  ['SUSHI', '#ff5a36'],
  ['カラオケ', '#c77dff'],
  ['NEON', '#18e0ff'],
  ['麻雀', '#ffd23f'],
  ['CLUB', '#ff2bd6'],
  ['SAUNA', '#5ad1ff'],
  ['質', '#ff8a00'],
];

function makeBlade([text, color]) {
  const W = 128;
  const H = 384;
  const [c, x] = cv(W, H);
  x.fillStyle = '#05060a';
  x.fillRect(0, 0, W, H);
  x.strokeStyle = color;
  x.lineWidth = 5;
  x.shadowColor = color;
  x.shadowBlur = 14;
  x.strokeRect(9, 9, W - 18, H - 18);
  x.strokeRect(9, 9, W - 18, H - 18);
  x.shadowBlur = 0;
  const chars = [...text];
  const step = (H - 50) / chars.length;
  const size = Math.min(84, step * 0.92);
  chars.forEach((ch, i) => neonText(x, ch, W / 2, 25 + step * (i + 0.5), size, color, W - 34));
  return canvasTex(c);
}

const BOARDS = [
  ['NICTOOLS.DEV', 'free tools // no ads', 190, 320],
  ['SYNTHLIFE', 'upgrade yourself', 300, 30],
  ['KIRO COLA', '飲めば、光る', 5, 45],
  ['未来都市', 'TOMORROW IS LOUD', 160, 280],
  ['NEON DRIFT', 'run the grid', 330, 190],
];

function makeBoard([text, tag, h1, h2], seed) {
  const r = makeRng(seed);
  const W = 512;
  const H = 256;
  const [c, x] = cv(W, H);
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, `hsl(${h1},85%,26%)`);
  g.addColorStop(1, `hsl(${h2},85%,14%)`);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) {
    x.fillStyle = `hsla(${r() < 0.5 ? h1 : h2},100%,60%,${0.08 + r() * 0.14})`;
    x.beginPath();
    x.arc(r() * W, r() * H, 30 + r() * 110, 0, 6.3);
    x.fill();
  }
  neonText(x, text, W / 2, H * 0.44, 78, `hsl(${h1},100%,72%)`, W - 60);
  neonText(x, tag, W / 2, H * 0.78, 26, `hsl(${h2},100%,74%)`, W - 80);
  x.fillStyle = 'rgba(0,0,0,0.22)';
  for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1);
  x.strokeStyle = 'rgba(255,255,255,0.5)';
  x.lineWidth = 4;
  x.strokeRect(4, 4, W - 8, H - 8);
  return canvasTex(c);
}

function makeVending(hue, label, seed) {
  const r = makeRng(seed);
  const W = 256;
  const H = 512;
  const [c, x] = cv(W, H);
  x.fillStyle = `hsl(${hue},70%,30%)`;
  x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 28, 0, 300);
  g.addColorStop(0, '#f4fbff');
  g.addColorStop(1, '#b9d8ee');
  x.fillStyle = g;
  x.fillRect(22, 28, 212, 272);
  for (let row = 0; row < 5; row++) {
    x.fillStyle = 'rgba(40,60,80,0.55)';
    x.fillRect(22, 78 + row * 54, 212, 5);
    for (let k = 0; k < 6; k++) {
      x.fillStyle = `hsl(${(r() * 360) | 0},85%,${40 + r() * 20}%)`;
      x.fillRect(32 + k * 34, 40 + row * 54, 24, 38);
      x.fillStyle = 'rgba(255,255,255,0.5)';
      x.fillRect(35 + k * 34, 44 + row * 54, 5, 30);
    }
  }
  x.fillStyle = '#07080b';
  x.fillRect(22, 312, 212, 70);
  neonText(x, label, W / 2, 348, 40, `hsl(${(hue + 170) % 360},100%,68%)`, 190);
  x.fillStyle = '#14161b';
  x.fillRect(180, 392, 54, 30);
  x.fillStyle = '#030304';
  x.fillRect(40, 436, 176, 50);
  x.strokeStyle = 'rgba(0,0,0,0.6)';
  x.lineWidth = 4;
  x.strokeRect(22, 28, 212, 272);
  return canvasTex(c);
}

function makeHazard() {
  const [c, x] = cv(256, 64);
  x.fillStyle = '#f2c200';
  x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#111';
  for (let i = -2; i < 10; i++) {
    x.beginPath();
    x.moveTo(i * 40, 64);
    x.lineTo(i * 40 + 20, 64);
    x.lineTo(i * 40 + 60, 0);
    x.lineTo(i * 40 + 40, 0);
    x.fill();
  }
  return canvasTex(c);
}

function makeArrowBoard() {
  const W = 256;
  const H = 128;
  const [c, x] = cv(W, H);
  x.fillStyle = '#050505';
  x.fillRect(0, 0, W, H);
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 20; col++) {
      const on = (col + Math.abs(row - 4.5) + 0.5) % 6 < 2;
      x.shadowColor = '#ffa000';
      x.shadowBlur = on ? 8 : 0;
      x.fillStyle = on ? '#ffb020' : '#231a08';
      x.beginPath();
      x.arc(10 + col * 12.4, 10 + row * 12, on ? 4.2 : 3, 0, 6.3);
      x.fill();
    }
  }
  return canvasTex(c);
}

function makeCanopy() {
  const [c, x] = cv(128, 128);
  for (let i = 0; i < 8; i++) {
    x.fillStyle = i % 2 ? '#d8d2c4' : '#b3261e';
    x.fillRect(i * 16, 0, 16, 128);
  }
  x.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 300; i++) x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  return canvasTex(c, { repeat: true });
}

function makeCartSign() {
  const [c, x] = cv(256, 96);
  x.fillStyle = '#0a0607';
  x.fillRect(0, 0, 256, 96);
  neonText(x, '麺 NOODLES', 128, 50, 40, '#ffb020', 236);
  return canvasTex(c);
}

function makeGantry(text, bg) {
  const W = 512;
  const H = 128;
  const [c, x] = cv(W, H);
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  x.strokeStyle = '#e8f2ff';
  x.lineWidth = 6;
  x.strokeRect(8, 8, W - 16, H - 16);
  x.fillStyle = '#eef6ff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `900 46px ${FONT}`;
  x.fillText(text, W / 2, H / 2 + 2, W - 50);
  return canvasTex(c);
}

function makeSkyline() {
  const r = makeRng(77);
  const W = 1024;
  const H = 256;
  const [c, x] = cv(W, H);
  for (let i = 0; i < 80; i++) {
    const bw = 14 + r() * 40;
    const bh = 40 + r() * r() * 200;
    const bx = r() * W;
    x.fillStyle = `rgb(${8 + r() * 8},${11 + r() * 8},${22 + r() * 12})`;
    x.fillRect(bx, H - bh, bw, bh);
    for (let k = 0; k < bh * bw * 0.012; k++) {
      x.fillStyle = r() < 0.7 ? 'rgba(255,214,150,0.75)' : 'rgba(150,215,255,0.75)';
      x.fillRect(bx + 2 + r() * (bw - 4), H - bh + 3 + r() * (bh - 6), 2, 2);
    }
    if (r() < 0.3) {
      x.fillStyle = '#ff3030';
      x.fillRect(bx + bw / 2, H - bh - 3, 3, 3);
    }
  }
  const t = canvasTex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function makeGlow() {
  const [c, x] = cv(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}

function makePuff() {
  const r = makeRng(91);
  const [c, x] = cv(128, 128);
  for (let i = 0; i < 9; i++) {
    const px = 40 + r() * 48;
    const py = 40 + r() * 48;
    const g = x.createRadialGradient(px, py, 0, px, py, 22 + r() * 22);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  return canvasTex(c);
}

export function makeTextures() {
  return {
    ...makeAsphalt(),
    aux: makeAux(),
    concrete: makeConcrete(),
    metal: makeMetal(),
    facades: [101, 202, 303, 404, 505, 606].map(makeFacade),
    shops: SHOPS.map((def, i) => makeShop(def, 900 + i, i % 4 === 3)),
    blades: BLADES.map(makeBlade),
    boards: BOARDS.map((b, i) => makeBoard(b, 700 + i)),
    vending: [makeVending(355, 'DRINK', 61), makeVending(205, '飲料', 62)],
    hazard: makeHazard(),
    arrowBoard: makeArrowBoard(),
    canopy: makeCanopy(),
    cartSign: makeCartSign(),
    gantry: [makeGantry('SECTOR 7  ↑   港区 2km', '#0b4a33'), makeGantry('NEON EXPWY  ↑  出口 12', '#0c2f66')],
    skyline: makeSkyline(),
    glow: makeGlow(),
    puff: makePuff(),
  };
}
