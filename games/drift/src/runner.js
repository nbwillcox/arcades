import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createCharacter } from './character.js';

// Rigged, motion-captured characters from the three.js examples, pinned to the same release as the engine.
const MODEL_BASE = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/';

function load(file) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 25000);
    new GLTFLoader().load(
      MODEL_BASE + file,
      (gltf) => {
        clearTimeout(timer);
        resolve(gltf);
      },
      undefined,
      () => {
        clearTimeout(timer);
        resolve(null);
      }
    );
  });
}

export async function loadModels() {
  const [soldier, xbot] = await Promise.all([load('Soldier.glb'), load('Xbot.glb')]);
  return { soldier, xbot };
}

const findClip = (gltf, name) => gltf.animations.find((c) => c.name.toLowerCase() === name);

export function createRunner(gltf, { flip = false, onStep } = {}) {
  const root = new THREE.Group();
  const model = gltf.scene;
  if (flip) model.rotation.y = Math.PI;
  root.add(model);

  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    const m = o.material;
    m.metalness = Math.min(m.metalness, 0.25);
    m.roughness = 0.62;
    m.envMapIntensity = 1.1;
    mats.push(m);
  });

  const mixer = new THREE.AnimationMixer(model);
  const runClip = findClip(gltf, 'run');
  const idle = mixer.clipAction(findClip(gltf, 'idle'));
  const run = mixer.clipAction(runClip);
  // a second copy of the run clip, held near its widest stride, doubles as the mid-air hurdle pose
  const leap = mixer.clipAction(runClip.clone());
  const dur = runClip.duration;

  let tLeap = dur * 0.25;
  const lf = model.getObjectByName('mixamorigLeftFoot');
  const rf = model.getObjectByName('mixamorigRightFoot');
  if (lf && rf) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    let best = -1;
    run.play();
    for (let i = 0; i < 48; i++) {
      run.time = (i / 48) * dur;
      mixer.update(0);
      root.updateMatrixWorld(true);
      a.setFromMatrixPosition(lf.matrixWorld);
      b.setFromMatrixPosition(rf.matrixWorld);
      const stride = Math.abs(a.z - b.z);
      if (stride > best) {
        best = stride;
        tLeap = run.time;
      }
    }
    run.stop();
  }

  let current = idle;
  idle.play();
  let dead = false;
  let deadT = 0;
  let deadY = 0;
  let lastPhase = 0;
  let sliding = false;

  function fadeTo(next, d) {
    if (current === next) return;
    next.reset();
    next.setEffectiveWeight(1);
    next.fadeIn(d);
    next.play();
    current.fadeOut(d);
    current = next;
  }

  function setMode(mode) {
    fadeTo(mode === 'run' ? run : idle, 0.25);
  }

  function jump() {
    fadeTo(leap, 0.1);
    leap.time = tLeap - 0.04;
    leap.timeScale = 0.22;
  }

  function land() {
    fadeTo(run, 0.12);
    run.time = (tLeap + 0.1) % dur;
  }

  // knocked flat on his back, toward the camera, so the body never ends up inside the obstacle
  function slide() {
    sliding = true;
    fadeTo(leap, 0.08);
    leap.time = tLeap - 0.04;
    leap.timeScale = 0.05;
  }

  function endSlide() {
    sliding = false;
    land();
  }

  function die() {
    dead = true;
    deadT = 0;
    deadY = root.position.y;
    mixer.timeScale = 0;
  }

  function reset() {
    dead = false;
    sliding = false;
    mixer.timeScale = 1;
    root.rotation.set(0, 0, 0);
    root.position.z = 0;
  }

  function setWet(w) {
    for (const m of mats) m.roughness = 0.62 - 0.3 * w;
  }

  function update(dt, s) {
    mixer.update(dt);
    if (dead) {
      deadT += dt;
      const k = Math.min(1, deadT / 0.5);
      const e = 1 - (1 - k) * (1 - k);
      root.rotation.x = 1.48 * e;
      root.position.y = deadY * (1 - e) + 0.2 * e;
      root.position.z += 2.2 * dt * (1 - k);
      return;
    }
    if (current === run) {
      run.timeScale = s.jog ? 0.8 : 1.05 + s.speed01 * 0.55;
      const phase = ((((run.time - tLeap) / dur) * 2 + 0.6) % 1 + 1) % 1;
      if (phase < lastPhase && onStep) onStep();
      lastPhase = phase;
    }
    const k = 1 - Math.exp(-dt * 10);
    root.rotation.z += (-s.lateral * 0.16 - root.rotation.z) * k;
    root.rotation.y += (-s.lateral * 0.24 - root.rotation.y) * k;
    // no slide clip exists, so the held stride pose is tipped back onto the heels
    const pitch = sliding ? 1.15 : s.grounded ? -0.05 * s.speed01 : THREE.MathUtils.clamp(-s.vy * 0.022, -0.2, 0.22);
    root.rotation.x += (pitch - root.rotation.x) * k;
  }

  return { root, setMode, jump, land, slide, endSlide, die, reset, setWet, update };
}

// last-resort stand-in if the character models can't be fetched
export function createFallbackRunner() {
  const c = createCharacter();
  const root = c.group;
  let dead = false;
  let low = false;
  return {
    root,
    setMode() {},
    jump() {},
    land() {},
    slide() {
      low = true;
    },
    endSlide() {
      low = false;
    },
    setWet() {},
    die() {
      dead = true;
    },
    reset() {
      dead = false;
      root.rotation.set(0, 0, 0);
    },
    update(dt, s) {
      if (dead) {
        root.rotation.x = Math.min(1.45, root.rotation.x + dt * 5);
        return;
      }
      c.update(dt, { grounded: s.grounded, speed: 8 + s.speed01 * 14 });
      root.rotation.z = -s.lateral * 0.12;
      if (low) root.rotation.x = 1.1;
    },
  };
}

const PED_LOOKS = [
  [0xe6e7ea, 0x18e0ff],
  [0x15171b, 0xff2bd6],
  [0xc8581c, 0xffffff],
  [0x22386b, 0xffa040],
  [0x6b6f78, 0x7dff9a],
];

// android pedestrians: skinned clones that idle or stroll toward the runner
export function createPedestrians(gltf, count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const model = SkeletonUtils.clone(gltf.scene);
    const g = new THREE.Group();
    g.add(model);
    const [shell, glow] = PED_LOOKS[i % PED_LOOKS.length];
    const shellMat = new THREE.MeshStandardMaterial({ color: shell, roughness: 0.35, metalness: 0.3, envMapIntensity: 1.2 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x08090c, roughness: 0.4, metalness: 0.8, emissive: glow, emissiveIntensity: 1.8 });
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      o.material = /joint/i.test(o.name) || /joint/i.test(o.material.name) ? jointMat : shellMat;
    });
    const mixer = new THREE.AnimationMixer(model);
    const walking = i % 2 === 1;
    const clip = findClip(gltf, walking ? 'walk' : 'idle');
    const action = mixer.clipAction(clip);
    action.play();
    action.time = Math.random() * clip.duration;
    g.userData = {
      top: 1.85,
      halfW: 0.34,
      halfD: 0.3,
      jumpable: false,
      vz: walking ? 1.3 : 0,
      update: (dt) => mixer.update(dt),
    };
    list.push(g);
  }
  return list;
}
