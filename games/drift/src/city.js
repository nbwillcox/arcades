import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const SIGN_WORDS = ['NEON', 'SYNTH', 'DRIFT', '電', 'RAMEN', 'ネオン', '合成', 'JACK IN', '雷電', 'OVERDRIVE'];
const SIGN_COLORS = ['#0ff0fc', '#ff2bd6', '#faff00'];

function makeSignTexture(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function buildCity(scene, { spawnZ, laneXs }) {
  const buildings = [];
  const lamps = [];

  // reflective wet-asphalt street
  const groundGeo = new THREE.PlaneGeometry(40, 400, 1, 1);
  const reflector = new Reflector(groundGeo, {
    textureWidth: 512,
    textureHeight: 512,
    color: 0x0a1018,
  });
  reflector.material.transparent = false;
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.z = -150;
  scene.add(reflector);

  const gridHelper = new THREE.GridHelper(40, 40, 0x0ff0fc, 0xff2bd6);
  gridHelper.position.y = 0.015;
  scene.add(gridHelper);
  const gridHelper2 = gridHelper.clone();
  gridHelper2.position.z = -200;
  scene.add(gridHelper2);

  const laneStripMat = new THREE.MeshBasicMaterial({ color: 0x0ff0fc, transparent: true, opacity: 0.55 });
  laneXs.forEach((lx) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 400), laneStripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(lx, 0.02, -150);
    scene.add(strip);
  });

  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  const buildingMats = [0x1a0f33, 0x0f1a33, 0x241033, 0x1a1a3a].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: 0x05030a, roughness: 0.65 })
  );
  const windowMat = new THREE.MeshBasicMaterial({ color: 0x9af7ff });

  function makeBuildingRow(z) {
    [-1, 1].forEach((side) => {
      const h = 6 + Math.random() * 28;
      const w = 3 + Math.random() * 4;
      const x = side * (9 + Math.random() * 6);
      const mesh = new THREE.Mesh(buildingGeo, buildingMats[Math.floor(Math.random() * buildingMats.length)]);
      mesh.scale.set(w, h, w);
      mesh.position.set(x, h / 2, z);
      scene.add(mesh);
      buildings.push(mesh);

      // scattered glowing windows
      const winCount = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < winCount; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5 + Math.random() * 0.5, 0.35), windowMat.clone());
        win.material.color.setHSL(Math.random() > 0.5 ? 0.5 : 0.85, 1, 0.6);
        win.rotation.y = -side * Math.PI / 2;
        win.position.set(x - side * (w / 2 + 0.02), Math.random() * h * 0.8 + h * 0.1, z + (Math.random() - 0.5) * w * 0.6);
        scene.add(win);
        buildings.push(win);
      }

      // neon sign sprite, sometimes
      if (Math.random() > 0.45) {
        const word = SIGN_WORDS[Math.floor(Math.random() * SIGN_WORDS.length)];
        const color = SIGN_COLORS[Math.floor(Math.random() * SIGN_COLORS.length)];
        const tex = makeSignTexture(word, color);
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 0.55),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
        );
        sign.rotation.y = -side * Math.PI / 2;
        sign.position.set(x - side * (w / 2 + 0.03), h * (0.35 + Math.random() * 0.45), z);
        scene.add(sign);
        buildings.push(sign);
      }
    });
  }
  for (let z = -10; z > spawnZ - 60; z -= 14) makeBuildingRow(z);

  // street lamps at the sidewalk edge
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x15151d, metalness: 0.6, roughness: 0.4 });
  function makeLamp(z) {
    [-1, 1].forEach((side) => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 8), lampPoleMat);
      pole.position.y = 1.7;
      g.add(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0ff0fc }));
      head.position.y = 3.4;
      g.add(head);
      g.position.set(side * 4.3, 0, z);
      scene.add(g);
      buildings.push(g);
    });
  }
  for (let z = -4; z > spawnZ - 40; z -= 20) makeLamp(z);

  // rain particle system (toggled on/off at random by the game loop)
  const RAIN_COUNT = 420;
  const rainPositions = new Float32Array(RAIN_COUNT * 6);
  const rainTop = new Float32Array(RAIN_COUNT);
  const rainLen = new Float32Array(RAIN_COUNT);
  const rainSpeed = new Float32Array(RAIN_COUNT);
  const rainX = new Float32Array(RAIN_COUNT);
  const rainZ = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainX[i] = (Math.random() - 0.5) * 34;
    rainZ[i] = -50 + Math.random() * 60;
    rainTop[i] = Math.random() * 18;
    rainLen[i] = 0.4 + Math.random() * 0.5;
    rainSpeed[i] = 9 + Math.random() * 6;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  scene.add(rainMesh);

  let rainCurrentOpacity = 0;
  function updateRain(dt, active) {
    const targetOpacity = active ? 0.45 : 0;
    rainCurrentOpacity += (targetOpacity - rainCurrentOpacity) * Math.min(1, dt * 1.5);
    rainMat.opacity = rainCurrentOpacity;
    if (rainCurrentOpacity < 0.01 && !active) return;
    const pos = rainGeo.attributes.position.array;
    for (let i = 0; i < RAIN_COUNT; i++) {
      rainTop[i] -= rainSpeed[i] * dt;
      if (rainTop[i] < 0) rainTop[i] = 16 + Math.random() * 4;
      const i6 = i * 6;
      pos[i6] = rainX[i];
      pos[i6 + 1] = rainTop[i];
      pos[i6 + 2] = rainZ[i];
      pos[i6 + 3] = rainX[i];
      pos[i6 + 4] = rainTop[i] - rainLen[i];
      pos[i6 + 5] = rainZ[i];
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  function scroll(dz) {
    buildings.forEach((b) => {
      b.position.z += dz;
      if (b.position.z > 20) b.position.z -= Math.abs(spawnZ) + 60;
    });
    reflector.position.z += dz;
    if (reflector.position.z > 50) reflector.position.z -= 400;
    [gridHelper, gridHelper2].forEach((g) => {
      g.position.z += dz;
      if (g.position.z > 50) g.position.z -= 400;
    });
  }

  return { scroll, updateRain };
}
