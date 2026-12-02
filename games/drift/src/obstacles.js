import * as THREE from 'three';

// Every obstacle is a small THREE.Group with userData.top (world-space height of its
// collider, bottom is always 0 — everything here sits on the street) and
// userData.requireJump telling the spawner/collision code whether a jump clears it.

const mats = {
  dumpster: new THREE.MeshStandardMaterial({ color: 0x2c3a1f, roughness: 0.8, metalness: 0.1 }),
  dumpsterLid: new THREE.MeshStandardMaterial({ color: 0x3a4a28, roughness: 0.7 }),
  rim: new THREE.MeshBasicMaterial({ color: 0xff8a00 }),
  crate: new THREE.MeshStandardMaterial({ color: 0x5a4328, roughness: 0.9 }),
  hydrantBody: new THREE.MeshStandardMaterial({ color: 0xaa1030, emissive: 0x330008, roughness: 0.5, metalness: 0.4 }),
  stallBody: new THREE.MeshStandardMaterial({ color: 0x241038, emissive: 0xff2bd6, emissiveIntensity: 0.25, roughness: 0.6 }),
  stallAwning: new THREE.MeshStandardMaterial({ color: 0xff2bd6, emissive: 0xff2bd6, emissiveIntensity: 0.4, roughness: 0.5 }),
  pole: new THREE.MeshStandardMaterial({ color: 0x1a1a22, metalness: 0.6, roughness: 0.4 }),
  pedJacket: [0x1a3a4a, 0x4a1a3a, 0x3a4a1a, 0x1a1a4a],
  pedSkin: new THREE.MeshStandardMaterial({ color: 0xc9966e, roughness: 0.8 }),
  catBody: [0xd98c2b, 0x777777, 0x2a2a2a],
  shard: new THREE.MeshStandardMaterial({ color: 0xfaff00, emissive: 0xfaff00, emissiveIntensity: 0.95, roughness: 0.3 }),
};

export const OBSTACLE_TYPES = [
  { type: 'dumpster', weight: 3, requireJump: true },
  { type: 'crate', weight: 3, requireJump: true },
  { type: 'hydrant', weight: 2, requireJump: true },
  { type: 'animal', weight: 2, requireJump: true },
  { type: 'stall', weight: 2, requireJump: false },
  { type: 'pedestrian', weight: 2, requireJump: false },
];
const TOTAL_WEIGHT = OBSTACLE_TYPES.reduce((a, o) => a + o.weight, 0);

export function pickObstacleType() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const o of OBSTACLE_TYPES) {
    if (r < o.weight) return o;
    r -= o.weight;
  }
  return OBSTACLE_TYPES[0];
}

function buildDumpster() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.95), mats.dumpster);
  body.position.y = 0.42;
  g.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 1.0), mats.dumpsterLid);
  lid.position.set(0, 0.87, -0.05);
  lid.rotation.x = -0.12;
  g.add(lid);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 0.04), mats.rim);
  rim.position.set(0, 0.42, 0.48);
  g.add(rim);
  g.userData = { top: 0.95, requireJump: true };
  return g;
}

function buildCrate() {
  const g = new THREE.Group();
  const positions = [
    [0, 0.3, 0, 0.9],
    [0.3, 0.75, 0.1, 0.7],
    [-0.25, 0.68, -0.15, 0.65],
  ];
  positions.forEach(([x, y, z, s]) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mats.crate);
    c.position.set(x, y, z);
    c.rotation.y = Math.random() * 0.4 - 0.2;
    g.add(c);
  });
  g.userData = { top: 1.1, requireJump: true };
  return g;
}

function buildHydrant() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.6, 10), mats.hydrantBody);
  body.position.y = 0.35;
  g.add(body);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mats.hydrantBody);
  cap.position.y = 0.68;
  g.add(cap);
  const armGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6);
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(armGeo, mats.hydrantBody);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(side * 0.2, 0.45, 0);
    g.add(arm);
  });
  g.userData = { top: 0.78, requireJump: true };
  return g;
}

function buildAnimal() {
  const g = new THREE.Group();
  const color = mats.catBody[Math.floor(Math.random() * mats.catBody.length)];
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.32), mat);
  body.position.y = 0.2;
  g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.2), mat);
  head.position.set(0.3, 0.26, 0);
  g.add(head);
  const earGeo = new THREE.ConeGeometry(0.06, 0.1, 4);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(earGeo, mat);
    ear.position.set(0.3, 0.38, s * 0.07);
    g.add(ear);
  });
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.4, 6), mat);
  tail.rotation.z = Math.PI / 2.3;
  tail.position.set(-0.32, 0.3, 0);
  g.add(tail);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0ff0fc });
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
    eye.position.set(0.41, 0.28, s * 0.06);
    g.add(eye);
  });
  g.userData = { top: 0.42, requireJump: true, bob: true, seed: Math.random() * 10 };
  return g;
}

function buildStall() {
  const g = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 0.6), mats.stallBody);
  counter.position.y = 0.42;
  g.add(counter);
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6);
  [-0.8, 0.8].forEach((x) => {
    const pole = new THREE.Mesh(poleGeo, mats.pole);
    pole.position.set(x, 1.25, -0.2);
    g.add(pole);
  });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.9), mats.stallAwning);
  awning.position.set(0, 1.9, -0.05);
  awning.rotation.x = -0.1;
  g.add(awning);
  g.userData = { top: 2.1, requireJump: false };
  return g;
}

function buildPedestrian() {
  const g = new THREE.Group();
  const jacket = new THREE.MeshStandardMaterial({
    color: mats.pedJacket[Math.floor(Math.random() * mats.pedJacket.length)],
    emissive: 0x111133,
    roughness: 0.6,
  });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.7, 0.3), jacket);
  torso.position.y = 1.0;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), mats.pedSkin);
  head.position.y = 1.52;
  g.add(head);
  const legGeo = new THREE.BoxGeometry(0.17, 0.75, 0.17);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x15151d, roughness: 0.7 });
  [-0.13, 0.13].forEach((x) => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(x, 0.38, 0);
    g.add(leg);
  });
  const armGeo = new THREE.BoxGeometry(0.13, 0.55, 0.13);
  [-0.32, 0.32].forEach((x) => {
    const arm = new THREE.Mesh(armGeo, jacket);
    arm.position.set(x, 1.0, 0);
    g.add(arm);
  });
  g.userData = { top: 1.95, requireJump: false, bob: true, seed: Math.random() * 10 };
  return g;
}

export function buildObstacleMesh(type) {
  switch (type) {
    case 'dumpster':
      return buildDumpster();
    case 'crate':
      return buildCrate();
    case 'hydrant':
      return buildHydrant();
    case 'animal':
      return buildAnimal();
    case 'stall':
      return buildStall();
    case 'pedestrian':
      return buildPedestrian();
    default:
      return buildDumpster();
  }
}

export function buildShard() {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), mats.shard);
  return m;
}
