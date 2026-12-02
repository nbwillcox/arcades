const KEY = 'neonDrift.gfx';
const ORDER = ['auto', 'high', 'medium', 'low'];

const TIERS = {
  high: { pixelRatio: 1.5, msaa: 4, reflection: 1024, shadows: 2048, lamps: 6, neon: 3, rain: 3400, cars: 10, radialBlur: true },
  medium: { pixelRatio: 1.25, msaa: 0, reflection: 512, shadows: 1024, lamps: 4, neon: 2, rain: 1800, cars: 6, radialBlur: true },
  low: { pixelRatio: 1, msaa: 0, reflection: 0, shadows: 0, lamps: 3, neon: 1, rain: 700, cars: 3, radialBlur: false },
};

export function getGfxChoice() {
  try {
    const v = localStorage.getItem(KEY);
    return ORDER.includes(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function cycleGfxChoice() {
  const next = ORDER[(ORDER.indexOf(getGfxChoice()) + 1) % ORDER.length];
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage unavailable */
  }
  return next;
}

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

// Mirror pass + MSAA + shadows only pay off on a discrete GPU; everything else starts lower.
function autoTier() {
  if (window.matchMedia('(pointer: coarse)').matches) return 'low';
  const gpu = gpuName();
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
  if (/nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|arc\(tm\) [ab]\d/i.test(gpu)) return 'high';
  return 'medium';
}

export function resolveQuality() {
  let name = getGfxChoice();
  if (name === 'auto') name = autoTier();
  const dpr = window.devicePixelRatio || 1;
  const q = { name, ...TIERS[name] };
  q.pixelRatio = Math.min(dpr, q.pixelRatio);
  // MSAA on top of a high-DPI backbuffer costs far more than it shows
  if (dpr >= 1.5) q.msaa = 0;
  return q;
}
