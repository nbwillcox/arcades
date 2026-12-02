import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Lens pass, run on the HDR image before tone mapping: speed blur at the frame edges,
// chromatic fringing, vignette, film grain and the crash flash.
const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uBlur: { value: 0 },
    uAberration: { value: 0.006 },
    uFlash: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uBlur;
    uniform float uAberration;
    uniform float uFlash;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec2 c = vUv - vec2(0.5, 0.45);
      float r2 = dot(c, c);
      vec3 col;
      #ifdef RADIAL_BLUR
        float amt = uBlur * smoothstep(0.03, 0.3, r2);
        float jitter = hash(vUv * 917.0 + fract(uTime));
        col = vec3(0.0);
        for (int i = 0; i < 6; i++) col += texture2D(tDiffuse, vUv - c * amt * ((float(i) + jitter) / 6.0)).rgb;
        col /= 6.0;
      #else
        col = texture2D(tDiffuse, vUv).rgb;
      #endif
      vec2 off = c * r2 * uAberration * 4.0;
      col.r = mix(col.r, texture2D(tDiffuse, vUv + off).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, vUv - off).b, 0.6);
      col *= 1.0 - 0.6 * smoothstep(0.1, 0.7, r2);
      col += (hash(vUv * vec2(1387.13, 947.91) + fract(uTime) * 71.0) - 0.5) * 0.035 * (0.3 + col);
      col += uFlash * vec3(1.0, 0.85, 0.8);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export function createPostFX(renderer, scene, camera, quality) {
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.msaa });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(size.clone(), 0.4, 0.6, 1.0);
  composer.addPass(bloom);
  const lens = new ShaderPass({ ...LensShader, defines: quality.radialBlur ? { RADIAL_BLUR: 1 } : {} });
  composer.addPass(lens);
  composer.addPass(new OutputPass());

  function resize(w, h, pixelRatio) {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
  }
  resize(size.x, size.y, renderer.getPixelRatio());

  return { composer, lens: lens.uniforms, resize };
}
