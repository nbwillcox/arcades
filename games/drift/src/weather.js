import * as THREE from 'three';

const RAIN_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute float aSpeed;
uniform float uTime;
uniform float uDist;
uniform float uRun;
uniform float uCamX;
uniform float uPixel;
varying vec2 vQ;
varying float vFade;
const vec3 VOL = vec3(28.0, 18.0, 52.0);
void main() {
  vec3 p;
  p.x = mod(aOffset.x + uTime * 1.5, VOL.x) - VOL.x * 0.5 + uCamX;
  p.y = mod(aOffset.y - uTime * aSpeed, VOL.y);
  p.z = mod(aOffset.z + uDist, VOL.z) - VOL.z + 8.0;
  // streaks follow the drop's velocity relative to the runner, so they lean in as speed builds
  vec3 vel = vec3(1.5, -aSpeed, uRun);
  vec3 dir = normalize(vel);
  float len = 0.07 * length(vel);
  vec3 toCam = cameraPosition - p;
  float dist = length(toCam);
  vec3 side = normalize(cross(dir, toCam));
  // never thinner than ~1.3 screen pixels, or the streaks break up into dashes
  float w = max(0.004, dist * uPixel * 1.3);
  vec3 wp = p + dir * (position.y * len) + side * (position.x * w);
  vQ = vec2(position.x + 0.5, position.y);
  vFade = smoothstep(52.0, 30.0, dist) * smoothstep(0.3, 1.5, dist);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const RAIN_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec2 vQ;
varying float vFade;
void main() {
  float a = (1.0 - abs(vQ.x * 2.0 - 1.0)) * sin(vQ.y * 3.14159);
  gl_FragColor = vec4(vec3(0.55, 0.66, 0.82) * a * vFade * uOpacity, 1.0);
}
`;

export function createWeather({ scene, quality, onThunder }) {
  const R = Math.random;
  const count = quality.rain;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const off = new Float32Array(count * 3);
  const spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    off[i * 3] = R() * 28;
    off[i * 3 + 1] = R() * 18;
    off[i * 3 + 2] = R() * 52;
    spd[i] = 9 + R() * 5;
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(spd, 1));
  geo.instanceCount = count;

  const uniforms = { uTime: { value: 0 }, uDist: { value: 0 }, uRun: { value: 0 }, uCamX: { value: 0 }, uPixel: { value: 0.0015 }, uOpacity: { value: 0 } };
  const rain = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  rain.frustumCulled = false;
  rain.renderOrder = 5;
  scene.add(rain);

  const state = { rain: 0, wet: 0.45, flash: 0 };
  let target = R() < 0.5 ? 0.8 : 0;
  let timer = 10 + R() * 14;
  let flashTimer = 6 + R() * 8;
  let echo = 0;

  function update(dt, time, dist, camX, runSpeed, pixelAngle) {
    timer -= dt;
    if (timer <= 0) {
      target = target > 0 ? 0 : 0.6 + R() * 0.4;
      timer = target > 0 ? 18 + R() * 22 : 14 + R() * 22;
    }
    state.rain += (target - state.rain) * Math.min(1, dt * 0.5);
    state.wet = Math.min(1, Math.max(0.45, state.wet + (state.rain > 0.1 ? 0.07 * state.rain : -0.012) * dt));

    if (state.rain > 0.5) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        state.flash = 1;
        echo = 0.14;
        flashTimer = 8 + R() * 14;
        if (onThunder) onThunder();
      }
    }
    if (echo > 0) {
      echo -= dt;
      if (echo <= 0) state.flash = 0.7;
    }
    state.flash = Math.max(0, state.flash - dt * 4.5);

    uniforms.uTime.value = time;
    uniforms.uDist.value = dist % 52;
    uniforms.uRun.value = runSpeed;
    uniforms.uCamX.value = camX;
    uniforms.uPixel.value = pixelAngle;
    uniforms.uOpacity.value = state.rain * 0.3;
    rain.visible = state.rain > 0.01;
  }

  return { state, update };
}
