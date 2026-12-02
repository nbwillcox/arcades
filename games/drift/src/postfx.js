import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Cheap neon glow: render at a reduced resolution so the extra blur passes stay fast
// on low-end hardware, which matters more here than pixel-perfect bloom.
export function createComposer(renderer, scene, camera) {
  const scale = 0.75;
  const composer = new EffectComposer(renderer);
  composer.setSize(window.innerWidth * scale, window.innerHeight * scale);
  composer.setPixelRatio(1);

  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth * scale, window.innerHeight * scale),
    0.55,
    0.35,
    0.45
  );
  composer.addPass(bloom);

  function resize() {
    composer.setSize(window.innerWidth * scale, window.innerHeight * scale);
    bloom.setSize(window.innerWidth * scale, window.innerHeight * scale);
  }

  return { composer, resize };
}
