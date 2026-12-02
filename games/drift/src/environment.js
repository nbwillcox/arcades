import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LOOP = 288; // the street dressing repeats (re-randomised) every LOOP metres
const BLOCK = 24;
const LAMP_GAP = 16;
const ROAD_HALF = 4.4;
const FACADE_X = 8.8;
const MAX_Z = 30;
const LAMP_MAX_Z = MAX_Z - LAMP_GAP; // keeps the pooled lights in phase with the lamp posts
// every pattern in the road shader divides this, so wrapping the scroll offset is seamless
const GROUND_PERIOD = 336;

const wrap = (v, p) => ((v % p) + p) % p;

// the city shifts mood as the run goes on
export const DISTRICTS = [
  { name: 'NEON CORE', fog: 0x090c1a, glow: 0x4a1440, neon: [0xff2bd6, 0x18e0ff, 0xffa040] },
  { name: 'JADE MARKET', fog: 0x07140f, glow: 0x0f4a34, neon: [0x39ff88, 0xffd23f, 0x18e0ff] },
  { name: 'EMBER ROW', fog: 0x160a08, glow: 0x5a2208, neon: [0xff5a36, 0xffa040, 0xff2bd6] },
  { name: 'ULTRAVIOLET', fog: 0x0e0920, glow: 0x3a1a70, neon: [0xc77dff, 0x5ad1ff, 0xff2bd6] },
];

const HOLO_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const HOLO_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D map;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 uv = vUv;
  float band = step(0.985, fract(uv.y * 3.0 - uTime * 0.35));
  uv.x += band * 0.03 * sin(uTime * 40.0);
  vec3 c = texture2D(map, uv).rgb;
  c *= 1.7 * (0.88 + 0.12 * sin(uv.y * 420.0 + uTime * 6.0));
  c *= 0.9 + 0.1 * step(0.5, fract(sin(floor(uTime * 9.0)) * 43758.5));
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}
`;

const GROUND_PARS = /* glsl */ `
uniform sampler2D tAsphalt;
uniform sampler2D tAsphaltN;
uniform sampler2D tAux;
uniform sampler2D tReflection;
uniform float uWet;
uniform float uRain;
uniform float uTime;
varying vec4 vReflUv;
varying vec2 vStreet;
float gPuddle;
float gStud;
vec3 gWorldN;
float gHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 gRipple(vec2 p, float t) {
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  float h = gHash(cell);
  float life = fract(t * (0.7 + h * 0.6) + h * 9.0);
  float d = length(f);
  float r = life * 0.48;
  float ring = sin((d - r) * 46.0) * smoothstep(0.07, 0.0, abs(d - r)) * (1.0 - life);
  return (f / max(d, 0.001)) * ring;
}
`;

const GROUND_ALBEDO = /* glsl */ `
vec2 suv = vStreet;
vec3 asph = texture2D(tAsphalt, suv * 0.25).rgb;
vec3 aux1 = texture2D(tAux, suv / 28.0).rgb;
vec3 aux2 = texture2D(tAux, suv / 7.0 + 0.37).rgb;
float pth = 0.72 - uWet * 0.2;
gPuddle = smoothstep(pth, pth + 0.07, aux1.r * 0.7 + aux2.g * 0.3) * smoothstep(0.25, 0.55, uWet);
float ax = abs(suv.x);
float wear = smoothstep(0.2, 0.6, texture2D(tAux, suv / 1.2).b);
float dashT = fract(suv.y / 12.0);
float dash = step(dashT, 0.3);
float lane = (1.0 - smoothstep(0.05, 0.08, abs(ax - 1.2))) * dash;
float edge = 1.0 - smoothstep(0.06, 0.09, abs(ax - 3.8));
vec3 alb = mix(asph, vec3(0.62, 0.62, 0.58), (lane + edge) * (0.35 + 0.6 * wear));
alb *= mix(1.0, 0.5, uWet) * mix(1.0, 0.6, gPuddle);
diffuseColor.rgb = alb;
float sy = min(abs(dashT - 0.5), abs(dashT - 0.8)) * 12.0;
gStud = (1.0 - smoothstep(0.03, 0.06, abs(ax - 1.2))) * (1.0 - smoothstep(0.07, 0.13, sy));
`;

const GROUND_ROUGH = /* glsl */ `
roughnessFactor = mix(mix(0.95, 0.5, uWet), 0.03, gPuddle);
`;

const GROUND_NORMAL = /* glsl */ `
vec3 nT = texture2D(tAsphaltN, suv * 0.25).xyz * 2.0 - 1.0;
float nStr = mix(1.0, 0.45, uWet) * (1.0 - gPuddle);
vec2 rip = (gRipple(suv * 2.0, uTime) + gRipple(suv * 3.5 + 5.3, uTime * 1.31 + 2.0)) * uRain * (0.15 + 0.85 * gPuddle);
gWorldN = normalize(vec3(nT.x * nStr + rip.x * 0.3, 1.0, nT.y * nStr + rip.y * 0.3));
normal = normalize((viewMatrix * vec4(gWorldN, 0.0)).xyz);
`;

const GROUND_EMISSIVE = /* glsl */ `
totalEmissiveRadiance += vec3(0.15, 0.95, 1.0) * gStud * 2.2;
`;

const GROUND_REFLECT = /* glsl */ `
{
  float gNdv = saturate(dot(normal, normalize(vViewPosition)));
  float gFres = 0.06 + 0.94 * pow(1.0 - gNdv, 4.0);
  vec2 ruv = vReflUv.xy / vReflUv.w + gWorldN.xz * 0.05;
  float lod = roughnessFactor * 6.0;
  float streak = 0.006 + roughnessFactor * 0.05;
  vec3 refl = vec3(0.0);
  for (int i = -2; i <= 2; i++) refl += texture2D(tReflection, ruv + vec2(0.0, float(i) * streak), lod).rgb;
  refl = min(refl * 0.2, vec3(1.6));
  // mirror-smooth water turns each lamp's specular into a firefly; cap it
  outgoingLight = totalDiffuse + min(totalSpecular, vec3(1.2)) + totalEmissiveRadiance;
  outgoingLight = mix(outgoingLight, refl, saturate(gFres * mix(uWet * 0.7, 1.0, gPuddle)));
}
`;

// Planar mirror pass: render the scene from the camera's mirror image below the road.
// Nothing in the world sits below y=0, so no oblique clip plane is needed.
function createReflection(size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
  rt.texture.generateMipmaps = true;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const cam = new THREE.PerspectiveCamera();
  const texMatrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();

  function render(renderer, scene, camera, hide) {
    camera.updateMatrixWorld();
    pos.setFromMatrixPosition(camera.matrixWorld);
    fwd.set(0, 0, -1).transformDirection(camera.matrixWorld);
    up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    cam.position.set(pos.x, -pos.y, pos.z);
    cam.up.set(up.x, -up.y, up.z);
    cam.lookAt(pos.x + fwd.x, -(pos.y + fwd.y), pos.z + fwd.z);
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    cam.updateMatrixWorld();
    texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texMatrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    hide.visible = false;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    hide.visible = true;
  }

  return { rt, texMatrix, render };
}

function createGroundMaterial(tex, reflection) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mat.envMapIntensity = reflection ? 0.12 : 0.9;
  const uniforms = {
    uScroll: { value: 0 },
    uTime: { value: 0 },
    uWet: { value: 0.45 },
    uRain: { value: 0 },
    tAsphalt: { value: tex.asphalt },
    tAsphaltN: { value: tex.asphaltN },
    tAux: { value: tex.aux },
    tReflection: { value: reflection ? reflection.rt.texture : null },
    uTexMat: { value: reflection ? reflection.texMatrix : new THREE.Matrix4() },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uTexMat;\nuniform float uScroll;\nvarying vec4 vReflUv;\nvarying vec2 vStreet;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvec4 gWorld = modelMatrix * vec4(transformed, 1.0);\nvReflUv = uTexMat * gWorld;\nvStreet = vec2(gWorld.x, gWorld.z - uScroll);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GROUND_PARS)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + GROUND_ALBEDO)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + GROUND_ROUGH)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + GROUND_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GROUND_EMISSIVE)
      .replace('#include <opaque_fragment>', (reflection ? GROUND_REFLECT : '') + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'wet-road-' + (reflection ? 1 : 0);
  return { mat, uniforms };
}

// flat plane lying on XZ whose UVs are world metres / tile
function planeXZ(w, l, tile = 1) {
  const g = new THREE.PlaneGeometry(w, l);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
  return g;
}

// box whose side faces carry world-scaled UVs so one facade texture tiles across any size
function worldBox(w, h, d, tu, tv, ou = 0, ov = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, p.getZ(i) / tu + ou, p.getY(i) / tv + ov);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.004, 0.004);
    else uv.setXY(i, p.getX(i) / tu + ou, p.getY(i) / tv + ov);
  }
  return g;
}

export function buildEnvironment({ scene, renderer, quality, tex }) {
  const R = Math.random;
  const pickOf = (arr) => arr[(R() * arr.length) | 0];
  const scrollers = [];
  const wettable = [];
  const registerWet = (mat) => {
    wettable.push({ mat, dry: mat.roughness });
    return mat;
  };
  const addScroll = (obj, base, onWrap) => {
    scrollers.push({ obj, base, onWrap });
    scene.add(obj);
    return obj;
  };
  const hdr = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });

  // ---------- sky, fog, image-based lighting ----------
  const fogColor = new THREE.Color(0x090c1a);
  scene.background = fogColor.clone();
  scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0105);

  const skyUniforms = {
    uHorizon: { value: fogColor.clone() },
    uZenith: { value: new THREE.Color(0x03040a) },
    uGlow: { value: new THREE.Color(0x4a1440) },
    uFlash: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uGlow; uniform float uFlash;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.4));
          col += uGlow * exp(-h * 7.0) * (0.3 + 0.7 * pow(max(-d.z, 0.0), 2.0));
          col += uFlash * vec3(0.5, 0.6, 0.9) * (0.4 + 0.6 * exp(-h * 2.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  const skyline = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 240),
    new THREE.MeshBasicMaterial({ map: tex.skyline, transparent: true, opacity: 0.6, fog: false, depthWrite: false })
  );
  tex.skyline.repeat.x = 2;
  skyline.position.set(0, 112, -840);
  skyline.renderOrder = -9;
  scene.add(skyline);

  // a tiny neon "studio" baked into an environment map gives every PBR surface coloured reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x04060c);
  const panel = (w, h, p, hex, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(p[0], p[1], p[2]);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  panel(40, 10, [-30, 6, -10], 0xff2bd6, 5);
  panel(40, 10, [30, 8, -25], 0x18e0ff, 5);
  panel(14, 6, [-25, 3, 25], 0xffa040, 4);
  panel(14, 5, [28, 4, 30], 0x7dff9a, 2.5);
  panel(6, 3, [0, 9, -40], 0xffffff, 6);
  panel(140, 140, [0, 60, 0], 0x1a2a55, 0.3);
  scene.environment = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();

  // ---------- lights ----------
  const HEMI = 0.16;
  const SUN = 0.3;
  const hemi = new THREE.HemisphereLight(0x33487f, 0x150a18, HEMI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xa9bcff, SUN);
  sun.position.set(5, 24, 4);
  sun.target.position.set(0, 0, -14);
  scene.add(sun, sun.target);
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadows, quality.shadows);
    const c = sun.shadow.camera;
    c.left = -13;
    c.right = 13;
    c.top = 36;
    c.bottom = -30;
    c.near = 1;
    c.far = 70;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
  }

  // a small pool of real lights rides the scroll so the nearest lamps and signs always shine
  const LAMP_POWER = 220;
  const lampPeriod = quality.lamps * LAMP_GAP;
  const lampLights = [];
  for (let j = 0; j < quality.lamps; j++) {
    const l = new THREE.PointLight(0xcfe4ff, LAMP_POWER, 36, 2);
    scene.add(l);
    lampLights.push({ l, base: -j * LAMP_GAP });
  }
  const NEON_PERIOD = 96;
  const neonColors = [0xff2bd6, 0x18e0ff, 0xffa040];
  const neonLights = [];
  for (let j = 0; j < quality.neon; j++) {
    const l = new THREE.PointLight(neonColors[j % 3], 170, 26, 2);
    scene.add(l);
    neonLights.push({ l, base: -8 - j * (NEON_PERIOD / quality.neon) });
  }

  // ---------- road and sidewalks ----------
  const reflection = quality.reflection ? createReflection(quality.reflection) : null;
  const groundMat = createGroundMaterial(tex, reflection);
  const ground = new THREE.Mesh(planeXZ(ROAD_HALF * 2, 340), groundMat.mat);
  ground.position.z = -140;
  ground.receiveShadow = true;
  scene.add(ground);

  const walkMat = registerWet(new THREE.MeshStandardMaterial({ map: tex.concrete, color: 0x8c8c8c, roughness: 0.82, envMapIntensity: 0.7 }));
  const curbMat = registerWet(new THREE.MeshStandardMaterial({ color: 0x595b5e, roughness: 0.8 }));
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(planeXZ(FACADE_X - ROAD_HALF, 340, 2.4), walkMat);
    walk.position.set((side * (ROAD_HALF + FACADE_X)) / 2, 0.16, -140);
    walk.receiveShadow = true;
    scene.add(walk);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 340), curbMat);
    curb.position.set(side * (ROAD_HALF + 0.1), 0.08, -140);
    scene.add(curb);
  }

  // ---------- buildings ----------
  const facadeMats = tex.facades.map((f) =>
    registerWet(
      new THREE.MeshStandardMaterial({
        map: f.map,
        emissiveMap: f.emissive,
        emissive: 0xffffff,
        emissiveIntensity: 1.6,
        roughnessMap: f.orm,
        metalnessMap: f.orm,
        normalMap: f.normal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 1,
        metalness: 1,
      })
    )
  );
  const shopMats = tex.shops.map(
    (s) => new THREE.MeshStandardMaterial({ map: s.map, emissiveMap: s.emissive, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.35, metalness: 0.1 })
  );
  const SIGN_GLOW = 3;
  const bladeMats = tex.blades.map((t) => {
    const m = new THREE.MeshBasicMaterial({ map: t });
    m.color.setScalar(SIGN_GLOW);
    return m;
  });
  // animated holographic ad panels: scanlines, tearing and flicker
  const holoTime = { value: 0 };
  const boardMats = tex.boards.map((t) => {
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: HOLO_VERT,
      fragmentShader: HOLO_FRAG,
      fog: true,
      side: THREE.DoubleSide,
    });
    m.uniforms.map = { value: t };
    m.uniforms.uTime = holoTime;
    return m;
  });
  const trimMats = [0x18e0ff, 0xff2bd6, 0xffa040, 0x7dff9a].map((c) => hdr(c, 2.6));
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.5, metalness: 0.7 });
  const awningMats = [0x8c1f1f, 0x16595c, 0x8a6a16, 0x2b2f6b].map((c) => registerWet(new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })));
  const bladeGeo = new THREE.BoxGeometry(1.2, 3.6, 0.1);
  const bladeFaces = (m) => [frameMat, frameMat, frameMat, frameMat, m, m];

  function rerollBlock(g) {
    for (const s of g.userData.shops) s.material = pickOf(shopMats);
    for (const s of g.userData.signs) {
      s.material = bladeFaces(pickOf(bladeMats));
      s.position.y = 6.4 + R() * 8;
    }
  }

  function makeBlock(side) {
    const g = new THREE.Group();
    const gap = pickOf([0, 0, 0, 3, 5]);
    const len = BLOCK - gap;
    const depth = 12 + R() * 6;
    const tall = R() < 0.3;
    const h = tall ? 60 + R() * 60 : 18 + R() * 28;
    const podiumH = tall ? 14 + R() * 10 : h * (0.55 + R() * 0.25);
    const face = side * FACADE_X;
    const facade = pickOf(facadeMats);

    // massing: a street-wall podium with a narrower tower set back on top
    const podium = new THREE.Mesh(worldBox(depth, podiumH, len, 12, 18, R(), R()), facade);
    podium.position.set(face + (side * depth) / 2, podiumH / 2, 0);
    g.add(podium);
    const back = 1.5 + R() * 2.5;
    const upperLen = len - 2 - R() * 5;
    const upperH = h - podiumH;
    const upper = new THREE.Mesh(worldBox(depth - back, upperH, upperLen, 12, 18, R(), R()), tall ? pickOf(facadeMats) : facade);
    upper.position.set(face + side * (back + (depth - back) / 2), podiumH + upperH / 2, 0);
    g.add(upper);

    // all the dark relief (ledges, pilasters, balconies, AC units, roof plant) is merged into one draw call
    const relief = [];
    const trim = [];
    const put = (list, w, hh, d, x, y, z) => {
      const b = new THREE.BoxGeometry(w, hh, d);
      b.translate(x, y, z);
      list.push(b);
    };
    put(relief, 0.7, 0.3, len, face - side * 0.35, 4.55, 0);
    put(relief, 0.5, 0.36, len + 0.2, face - side * 0.1, podiumH + 0.18, 0);
    for (const z of [-len / 2 + 0.22, len / 2 - 0.22, 0]) put(relief, 0.34, podiumH, 0.44, face - side * 0.12, podiumH / 2, z);
    if (R() < 0.55) {
      for (let y = 7.6; y < podiumH - 2 && y < 27; y += 6) {
        put(relief, 0.9, 0.12, len * 0.82, face - side * 0.45, y, 0);
        put(relief, 0.05, 0.85, len * 0.82, face - side * 0.88, y + 0.48, 0);
      }
    }
    for (let k = (R() * 5) | 0; k > 0; k--) put(relief, 0.5, 0.45, 0.8, face - side * 0.25, 6 + R() * Math.max(1, podiumH - 8), (R() - 0.5) * len * 0.85);
    put(relief, 1.5, 1.2, 2.5, face + side * 0.9, podiumH + 0.6, (R() - 0.5) * len * 0.6);
    put(relief, 2 + R() * 2, 1.5 + R() * 2, 2 + R() * 3, face + side * (back + 2 + R() * 4), h + 1, (R() - 0.5) * upperLen * 0.5);
    put(relief, 0.09, 6 + R() * 9, 0.09, face + side * (back + 1.5), h + 4, (R() - 0.5) * upperLen * 0.5);
    g.add(new THREE.Mesh(mergeGeometries(relief), frameMat));

    // neon edge lighting
    for (const z of [-len / 2 + 0.22, len / 2 - 0.22]) put(trim, 0.07, podiumH - 5.2, 0.07, face - side * 0.31, (podiumH + 5.2) / 2, z);
    put(trim, 0.06, 0.06, len, face - side * 0.37, podiumH + 0.38, 0);
    if (tall) put(trim, 0.08, 0.08, upperLen, face + side * (back - 0.05), h - 0.1, 0);
    g.add(new THREE.Mesh(mergeGeometries(trim), pickOf(trimMats)));

    const shops = [];
    const sw = len / 3;
    for (let k = 0; k < 3; k++) {
      const z = -len / 2 + sw * (k + 0.5);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, 4.2), pickOf(shopMats));
      s.rotation.y = (-side * Math.PI) / 2;
      s.position.set(face - side * 0.03, 2.26, z);
      g.add(s);
      shops.push(s);
      if (R() < 0.4) {
        const a = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, sw * 0.8), pickOf(awningMats));
        a.position.set(face - side * 0.75, 3.5, z);
        a.rotation.z = side * 0.32;
        g.add(a);
      }
    }

    const signs = [];
    const count = 1 + ((R() * 3) | 0);
    for (let k = 0; k < count; k++) {
      const s = new THREE.Mesh(bladeGeo, bladeFaces(pickOf(bladeMats)));
      const sc = 0.8 + R() * 0.8;
      s.scale.setScalar(sc);
      s.position.set(face - side * (0.15 + 0.6 * sc), 6.4 + R() * 8, -len / 2 + R() * len);
      g.add(s);
      signs.push(s);
    }

    if (R() < 0.3) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), pickOf(boardMats));
      b.rotation.y = (-side * Math.PI) / 2;
      b.position.set(face - side * 0.5, 9 + R() * Math.max(1, Math.min(podiumH, 30) - 12), (R() - 0.5) * (len - 9));
      g.add(b);
    }
    if (R() < 0.45) {
      // holo board standing on the setback terrace, angled toward the oncoming runner
      const b = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), pickOf(boardMats));
      b.rotation.y = -side * (Math.PI / 2 - 0.75);
      b.position.set(face + side * 0.9, podiumH + 3.3, 0);
      g.add(b);
    }
    g.userData = { shops, signs };
    return g;
  }

  for (let i = 0; i < LOOP / BLOCK; i++) {
    for (const side of [-1, 1]) addScroll(makeBlock(side), -i * BLOCK, rerollBlock);
  }

  // taller towers behind the street wall, with aircraft warning beacons
  const beaconMat = hdr(0xff2a2a, 5);
  const beaconGeo = new THREE.SphereGeometry(0.6, 8, 6);
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const w = 16 + R() * 16;
    const d = 16 + R() * 16;
    const h = 70 + R() * 150;
    const m = new THREE.Mesh(worldBox(w, h, d, 16, 24, R(), R()), pickOf(facadeMats));
    m.position.set(side * (27 + w / 2 + R() * 30), h / 2, 0);
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = h / 2 + 1;
    m.add(beacon);
    addScroll(m, -i * 18 - R() * 8);
  }

  // ---------- street lamps ----------
  const poleMat = registerWet(new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.8, roughness: 0.45 }));
  const headMat = hdr(0xd8ecff, 3);
  const haloMat = new THREE.SpriteMaterial({ map: tex.glow, color: 0x9fc4ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 7, 8);
  const armGeo = new THREE.BoxGeometry(1.9, 0.08, 0.1);
  const headGeo = new THREE.BoxGeometry(0.8, 0.07, 0.26);
  for (let i = 0; i < LOOP / LAMP_GAP; i++) {
    const side = i & 1 ? 1 : -1;
    const g = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(side * 4.95, 3.66, 0);
    pole.castShadow = true;
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(side * 4.05, 7.1, 0);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(side * 3.15, 7.02, 0);
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(side * 3.15, 6.95, 0);
    halo.scale.setScalar(3.2);
    g.add(pole, arm, head, halo);
    addScroll(g, -i * LAMP_GAP);
  }

  // ---------- overhead clutter ----------
  const cableMat = new THREE.LineBasicMaterial({ color: 0x050608 });
  for (let i = 0; i < 16; i++) {
    const y0 = 7.5 + R() * 9;
    const sag = 0.5 + R() * 1.3;
    const pts = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      pts.push(new THREE.Vector3(-FACADE_X + t * 2 * FACADE_X, y0 - Math.sin(t * Math.PI) * sag, 0));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat);
    line.rotation.y = (R() - 0.5) * 0.5;
    addScroll(line, -R() * LOOP);
  }

  const lanternMat = hdr(0xff9a3c, 3.4);
  const lanternGeo = new THREE.SphereGeometry(0.17, 10, 8);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const p = new THREE.Vector3(-FACADE_X + t * 2 * FACADE_X, 6.3 - Math.sin(t * Math.PI) * 0.7, 0);
      pts.push(p);
      if (k > 0 && k < 10) {
        const l = new THREE.Mesh(lanternGeo, lanternMat);
        l.position.set(p.x, p.y - 0.22, 0);
        l.scale.y = 1.25;
        g.add(l);
      }
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    addScroll(g, -40 - i * 96 - R() * 20);
  }

  const stripMat = hdr(0xcfe4ff, 3);
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const bridge = new THREE.Mesh(worldBox(FACADE_X * 2 + 4, 3.4, 6, 12, 18, R(), R()), pickOf(facadeMats));
    bridge.position.y = 13.6;
    g.add(bridge);
    for (const dz of [-2, 2]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(FACADE_X * 2, 0.06, 0.2), stripMat);
      s.position.set(0, 11.86, dz);
      g.add(s);
    }
    addScroll(g, -90 - i * 144);
  }

  const gantryMats = tex.gantry.map((t) => {
    const m = new THREE.MeshBasicMaterial({ map: t });
    m.color.setScalar(1.5);
    return m;
  });
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6.6, 8), poleMat);
      post.position.set(side * 4.9, 3.46, 0);
      post.castShadow = true;
      g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 0.3), poleMat);
    beam.position.y = 6.7;
    g.add(beam);
    [-2.1, 2.1].forEach((x, k) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.95), gantryMats[(i + k) % 2]);
      s.position.set(x, 6.0, 0.18);
      g.add(s);
    });
    addScroll(g, -20 - i * 144);
  }

  // ---------- flying traffic ----------
  const carBody = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.3, metalness: 0.8 });
  const carHead = hdr(0xeaf4ff, 6);
  const carTail = hdr(0xff2020, 5);
  const lightGeo = new THREE.SphereGeometry(0.16, 6, 6);
  const cars = [];
  for (let i = 0; i < quality.cars; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.1), carBody));
    for (const dz of [-0.4, 0.4]) {
      const h = new THREE.Mesh(lightGeo, carHead);
      h.position.set(1.35, 0, dz);
      const t = new THREE.Mesh(lightGeo, carTail);
      t.position.set(-1.35, 0, dz);
      g.add(h, t);
    }
    const dir = R() < 0.5 ? 1 : -1;
    g.rotation.y = dir > 0 ? 0 : Math.PI;
    g.position.set((R() - 0.5) * 180, 24 + R() * 55, 0);
    cars.push({ g, dir, speed: 14 + R() * 16 });
    addScroll(g, -50 - R() * 200);
  }

  // ---------- steam vents ----------
  const vents = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const puffs = [];
    for (let k = 0; k < 7; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.puff, color: 0x8b93a8, transparent: true, opacity: 0, depthWrite: false }));
      g.add(s);
      puffs.push(s);
    }
    g.position.x = (i % 2 ? 1 : -1) * (ROAD_HALF - 0.3);
    vents.push({ puffs, phase: R() });
    addScroll(g, -30 - i * 96 - R() * 30);
  }

  function addProps(build) {
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? 1 : -1;
      const type = pickOf(['vending', 'vending', 'dumpster', 'trash', 'trash']);
      const p = build(type);
      if (!p) continue;
      if (type === 'trash') p.position.x = side * (ROAD_HALF + 0.9 + R() * 0.6);
      else {
        p.position.x = side * (FACADE_X - 0.75);
        p.rotation.y = (-side * Math.PI) / 2;
      }
      p.position.y = 0.16;
      addScroll(p, -i * 13 - R() * 6);
    }
  }

  const flickerA = bladeMats[1];
  const flickerB = bladeMats[6];

  const fogA = new THREE.Color();
  const fogB = new THREE.Color();
  const neonTmp = new THREE.Color();

  // mood: district index as a float; the last fifth of each district cross-fades into the next
  function applyMood(mood) {
    const n = DISTRICTS.length;
    const i = Math.floor(mood) % n;
    const a = DISTRICTS[i];
    const b = DISTRICTS[(i + 1) % n];
    const f = THREE.MathUtils.smoothstep(mood - Math.floor(mood), 0.8, 1);
    fogA.setHex(a.fog).lerp(fogB.setHex(b.fog), f);
    scene.fog.color.copy(fogA);
    scene.background.copy(fogA);
    skyUniforms.uHorizon.value.copy(fogA);
    skyUniforms.uGlow.value.setHex(a.glow).lerp(fogB.setHex(b.glow), f);
    neonLights.forEach((o, j) => o.l.color.setHex(a.neon[j % 3]).lerp(neonTmp.setHex(b.neon[j % 3]), f));
  }

  function update(dt, time, dist, w, mood) {
    applyMood(mood);
    holoTime.value = time;
    for (const s of scrollers) {
      const z = wrap(s.base + dist, LOOP) - LOOP + MAX_Z;
      if (s.onWrap && z < s.obj.position.z - 1) s.onWrap(s.obj);
      s.obj.position.z = z;
    }

    const u = groundMat.uniforms;
    u.uScroll.value = dist % GROUND_PERIOD;
    u.uTime.value = time;
    u.uWet.value = w.wet;
    u.uRain.value = w.rain;
    tex.concrete.offset.y = -wrap(dist / 2.4, 1);
    for (const m of wettable) m.mat.roughness = m.dry * (1 - 0.5 * w.wet);

    for (const o of lampLights) {
      const z = wrap(o.base + dist, lampPeriod) - lampPeriod + LAMP_MAX_Z;
      const slot = Math.round((MAX_Z - (z - dist)) / LAMP_GAP);
      const dying = slot % 11 === 5 && Math.sin(time * 37) * Math.sin(time * 11.3) > 0.2;
      o.l.intensity = dying ? 30 : LAMP_POWER;
      o.l.position.set((slot & 1 ? 1 : -1) * 3.1, 6.5, z);
    }
    for (const o of neonLights) {
      const raw = o.base + dist;
      const z = wrap(raw, NEON_PERIOD) - NEON_PERIOD + LAMP_MAX_Z;
      o.l.position.set((Math.floor(raw / NEON_PERIOD) & 1 ? 1 : -1) * 5.6, 3.8, z);
    }

    for (const c of cars) {
      c.g.position.x += c.dir * c.speed * dt;
      if (c.g.position.x * c.dir > 95) c.g.position.x = -95 * c.dir;
    }
    for (const v of vents) {
      v.puffs.forEach((s, k) => {
        const t = (time * 0.3 + k / v.puffs.length + v.phase) % 1;
        s.position.set(Math.sin(t * 5 + k) * 0.3 * t, 0.2 + t * 4.4, t * 0.8);
        s.scale.setScalar(0.6 + t * 2.8);
        s.material.opacity = (1 - t) * t * 0.9;
      });
    }

    scene.fog.density = 0.0105 + w.rain * 0.008;
    haloMat.opacity = 0.12 + w.rain * 0.22;
    skyUniforms.uFlash.value = w.flash;
    hemi.intensity = HEMI + w.flash * 3;
    sun.intensity = SUN + w.flash * 5;
    flickerA.color.setScalar(Math.sin(time * 23) * Math.sin(time * 7.1) > 0.55 ? 0.5 : SIGN_GLOW);
    flickerB.color.setScalar(Math.sin(time * 31 + 2) > 0.93 ? 0.4 : SIGN_GLOW);
  }

  function renderReflection(camera) {
    if (reflection) reflection.render(renderer, scene, camera, ground);
  }

  return { update, renderReflection, addProps, registerWet };
}
