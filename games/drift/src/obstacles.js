import * as THREE from 'three';

// Street obstacles, pre-built into pools so nothing is allocated (or compiled) mid-run.
// userData: top (collider height), bottom (clearance for sliding under), halfW / halfD (footprint),
// jumpable / slidable, optional vz + update().

export const JUMP_TYPES = ['dumpster', 'trash', 'barrier', 'robodog', 'cat'];
export const DODGE_TYPES = ['vending', 'cart', 'arrowboard', 'pedestrian'];
export const SLIDE_TYPES = ['boom', 'drone'];
export const POWER_TYPES = ['magnet', 'shield', 'double'];
const DESPAWN_Z = 12;

export function createObstacles({ scene, tex, registerWet }) {
  const R = Math.random;
  const pickOf = (arr) => arr[(R() * arr.length) | 0];
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const wet = (o) => registerWet(std(o));
  const hdr = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  };

  const M = {
    dumpster: [wet({ map: tex.metal, color: 0x3f7d5a, roughness: 0.6, metalness: 0.4 }), wet({ map: tex.metal, color: 0x3d6ca3, roughness: 0.6, metalness: 0.4 })],
    plastic: wet({ color: 0x0c0c0f, roughness: 0.5 }),
    bag: std({ color: 0x060607, roughness: 0.28, envMapIntensity: 1.5 }),
    cardboard: std({ color: 0x8f6f48, roughness: 0.92 }),
    concrete: wet({ color: 0x9c9c96, roughness: 0.85 }),
    gunmetal: std({ color: 0x343a42, metalness: 0.9, roughness: 0.3 }),
    steel: std({ color: 0x9aa2ac, metalness: 1, roughness: 0.28 }),
    rubber: std({ color: 0x0a0a0a, roughness: 0.92 }),
    wood: wet({ color: 0x5d4028, roughness: 0.8 }),
    hazard: std({ map: tex.hazard, roughness: 0.6 }),
    canopy: wet({ map: tex.canopy, roughness: 0.8, side: THREE.DoubleSide }),
    vendBody: [wet({ color: 0x8e1b24, roughness: 0.4, metalness: 0.3 }), wet({ color: 0x1b4f96, roughness: 0.4, metalness: 0.3 })],
    vendFront: tex.vending.map((t) => std({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.1 })),
    fur: [std({ color: 0x0b0b0c, roughness: 0.95 }), std({ color: 0x55504a, roughness: 0.95 }), std({ color: 0x9a5a1e, roughness: 0.95 })],
    red: hdr(0xff2414, 4),
    lantern: hdr(0xff9a3c, 3.6),
    eyes: hdr(0xb6ff5a, 3),
    rotor: new THREE.MeshBasicMaterial({ color: 0x1a1d22, transparent: true, opacity: 0.45 }),
    cyan: hdr(0x18e0ff, 3.5),
    shard: std({ color: 0x2a1f00, emissive: 0xffc21a, emissiveIntensity: 3.2, roughness: 0.2, metalness: 0.4 }),
  };
  const cartSign = new THREE.MeshBasicMaterial({ map: tex.cartSign });
  cartSign.color.setScalar(2.4);
  const arrowMat = new THREE.MeshBasicMaterial({ map: tex.arrowBoard });

  const G = {
    wheel: new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10),
    cartWheel: new THREE.CylinderGeometry(0.3, 0.3, 0.07, 18),
    bag: (() => {
      const g = new THREE.SphereGeometry(0.34, 14, 10);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const k = 1 + 0.2 * Math.sin(x * 9 + 1) * Math.sin(y * 7) * Math.sin(z * 8 + 1.3);
        p.setXYZ(i, x * k, Math.max(y * k, -0.22), z * k);
      }
      g.computeVertexNormals();
      return g;
    })(),
    knot: new THREE.ConeGeometry(0.07, 0.14, 6),
    limb: new THREE.CapsuleGeometry(0.035, 0.22, 3, 8),
    sphere: new THREE.SphereGeometry(1, 14, 10),
    cone: new THREE.ConeGeometry(1, 1, 4),
    lantern: new THREE.SphereGeometry(0.13, 10, 8),
    shard: new THREE.OctahedronGeometry(0.24, 0),
  };

  // extrude a (depth, height) side profile across the lane
  function profile(points, width) {
    const s = new THREE.Shape();
    points.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
    g.translate(0, 0, -width / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }
  G.dumpster = profile([[-0.4, 0.14], [0.4, 0.14], [0.5, 1.0], [-0.5, 1.0]], 1.6);
  G.barrier = profile([[-0.3, 0], [0.3, 0], [0.3, 0.1], [0.11, 0.32], [0.08, 0.82], [-0.08, 0.82], [-0.11, 0.32], [-0.3, 0.1]], 1.9);

  const builders = {
    dumpster() {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(G.dumpster, pickOf(M.dumpster)));
      g.add(box(1.68, 0.06, 1.08, M.plastic, 0, 1.01, 0));
      const lidA = box(0.82, 0.05, 1.06, M.plastic, -0.42, 1.06, 0);
      lidA.rotation.z = 0.04;
      const lidB = box(0.82, 0.05, 1.06, M.plastic, 0.42, 1.09, -0.06);
      lidB.rotation.x = -0.18;
      g.add(lidA, lidB);
      for (const x of [-0.5, 0, 0.5]) g.add(box(0.05, 0.7, 0.03, M.plastic, x, 0.58, 0.47));
      for (const x of [-0.68, 0.68]) {
        g.add(box(0.1, 0.12, 0.5, M.plastic, x > 0 ? 0.84 : -0.84, 0.72, 0));
        for (const z of [-0.3, 0.3]) {
          const w = new THREE.Mesh(G.wheel, M.rubber);
          w.rotation.z = Math.PI / 2;
          w.position.set(x, 0.07, z);
          g.add(w);
        }
      }
      g.userData = { top: 1.1, halfW: 0.85, halfD: 0.55, jumpable: true };
      return g;
    },

    trash() {
      const g = new THREE.Group();
      [
        [-0.35, 0.22, 0.05, 1.0],
        [0.3, 0.2, -0.12, 0.9],
        [0.02, 0.5, 0.0, 0.85],
        [-0.12, 0.2, -0.42, 0.8],
      ].forEach(([x, y, z, s]) => {
        const b = new THREE.Mesh(G.bag, M.bag);
        b.position.set(x, y, z);
        b.scale.setScalar(s);
        b.rotation.y = R() * 6;
        const knot = new THREE.Mesh(G.knot, M.bag);
        knot.position.y = 0.36;
        b.add(knot);
        g.add(b);
      });
      const c1 = box(0.5, 0.36, 0.42, M.cardboard, 0.52, 0.18, 0.3);
      c1.rotation.y = 0.5;
      const c2 = box(0.36, 0.28, 0.3, M.cardboard, -0.6, 0.14, 0.34);
      c2.rotation.set(0.1, -0.4, 0.2);
      g.add(c1, c2);
      g.userData = { top: 0.82, halfW: 0.8, halfD: 0.6, jumpable: true };
      return g;
    },

    barrier() {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(G.barrier, M.concrete));
      g.add(box(1.7, 0.22, 0.02, M.hazard, 0, 0.56, 0.1));
      const beacon = new THREE.Mesh(G.lantern, new THREE.MeshBasicMaterial());
      beacon.position.set(0.7, 0.92, 0);
      beacon.scale.setScalar(0.7);
      g.add(box(0.1, 0.1, 0.1, M.plastic, 0.7, 0.85, 0), beacon);
      const seed = R() * 6;
      const amber = new THREE.Color(0xffa21a);
      g.userData = {
        top: 0.9,
        halfW: 0.95,
        halfD: 0.32,
        jumpable: true,
        update: (dt, t) => beacon.material.color.copy(amber).multiplyScalar(Math.sin(t * 7 + seed) > 0 ? 4 : 0.2),
      };
      return g;
    },

    robodog() {
      const g = new THREE.Group();
      const body = new THREE.Group();
      body.add(box(0.3, 0.18, 0.72, M.gunmetal, 0, 0, 0));
      body.add(box(0.32, 0.05, 0.5, M.steel, 0, 0.11, -0.04));
      body.add(box(0.2, 0.15, 0.22, M.gunmetal, 0, 0.05, 0.45));
      body.add(box(0.17, 0.035, 0.02, M.red, 0, 0.07, 0.565));
      body.position.y = 0.54;
      g.add(body);
      const legs = [];
      [
        [-0.19, 0.27],
        [0.19, 0.27],
        [-0.19, -0.27],
        [0.19, -0.27],
      ].forEach(([x, z]) => {
        const hip = new THREE.Group();
        hip.position.set(x, 0.52, z);
        const upper = new THREE.Mesh(G.limb, M.steel);
        upper.position.y = -0.13;
        const knee = new THREE.Group();
        knee.position.y = -0.26;
        const lower = new THREE.Mesh(G.limb, M.gunmetal);
        lower.position.y = -0.13;
        const foot = new THREE.Mesh(G.sphere, M.rubber);
        foot.scale.setScalar(0.045);
        foot.position.y = -0.27;
        knee.add(lower, foot);
        hip.add(upper, knee);
        g.add(hip);
        legs.push({ hip, knee });
      });
      const seed = R() * 6;
      g.userData = {
        top: 0.72,
        halfW: 0.26,
        halfD: 0.5,
        jumpable: true,
        vz: 1.8,
        update(dt, t) {
          legs.forEach((l, i) => {
            const ph = t * 11 + seed + (i === 0 || i === 3 ? 0 : Math.PI);
            l.hip.rotation.x = 0.55 + Math.sin(ph) * 0.4;
            l.knee.rotation.x = -1.1 - Math.max(0, Math.cos(ph)) * 0.5;
          });
          body.position.y = 0.54 + Math.sin(t * 22 + seed) * 0.012;
        },
      };
      return g;
    },

    cat() {
      const g = new THREE.Group();
      const fur = pickOf(M.fur);
      const part = (sx, sy, sz, x, y, z) => {
        const m = new THREE.Mesh(G.sphere, fur);
        m.scale.set(sx, sy, sz);
        m.position.set(x, y, z);
        g.add(m);
        return m;
      };
      part(0.13, 0.17, 0.16, 0, 0.17, -0.03);
      part(0.1, 0.13, 0.1, 0, 0.27, 0.05);
      part(0.085, 0.08, 0.085, 0, 0.42, 0.1);
      part(0.035, 0.09, 0.035, -0.05, 0.09, 0.13);
      part(0.035, 0.09, 0.035, 0.05, 0.09, 0.13);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(G.cone, fur);
        ear.scale.set(0.032, 0.07, 0.032);
        ear.position.set(s * 0.05, 0.5, 0.09);
        const eye = new THREE.Mesh(G.sphere, M.eyes);
        eye.scale.setScalar(0.014);
        eye.position.set(s * 0.032, 0.43, 0.18);
        g.add(ear, eye);
      }
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.06, -0.17), new THREE.Vector3(0.16, 0.04, -0.2), new THREE.Vector3(0.24, 0.05, -0.02), new THREE.Vector3(0.18, 0.06, 0.14)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.022, 6), fur));
      g.userData = { top: 0.5, halfW: 0.22, halfD: 0.25, jumpable: true };
      return g;
    },

    vending() {
      const g = new THREE.Group();
      [-0.5, 0.5].forEach((x, i) => {
        const k = (i + ((R() * 2) | 0)) % 2;
        const body = M.vendBody[k];
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.9, 0.74), [body, body, body, body, M.vendFront[k], body]);
        m.position.set(x, 0.95, 0);
        g.add(m);
      });
      g.userData = { top: 1.9, halfW: 0.98, halfD: 0.4, jumpable: false };
      return g;
    },

    cart() {
      const g = new THREE.Group();
      g.add(box(1.7, 0.72, 0.8, M.wood, 0, 0.66, 0));
      g.add(box(1.8, 0.05, 0.9, M.steel, 0, 1.04, 0));
      g.add(box(1.5, 0.3, 0.02, cartSign, 0, 0.68, 0.41));
      for (const x of [-0.9, 0.9]) {
        const w = new THREE.Mesh(G.cartWheel, M.rubber);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.3, 0);
        g.add(w);
      }
      for (const x of [-0.84, 0.84]) for (const z of [-0.4, 0.4]) g.add(box(0.04, 1.2, 0.04, M.steel, x, 1.65, z));
      const roof = box(2.0, 0.05, 1.25, M.canopy, 0, 2.27, 0.05);
      roof.rotation.x = 0.1;
      g.add(roof);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.26, 14), M.steel);
      pot.position.set(-0.45, 1.2, 0);
      g.add(pot);
      for (const x of [-0.6, 0, 0.6]) {
        const l = new THREE.Mesh(G.lantern, M.lantern);
        l.position.set(x, 1.98, 0.5);
        l.scale.y = 1.3;
        g.add(l);
      }
      g.userData = { top: 2.3, halfW: 0.95, halfD: 0.55, jumpable: false };
      return g;
    },

    arrowboard() {
      const g = new THREE.Group();
      g.add(box(1.4, 0.22, 0.6, M.gunmetal, 0, 0.42, 0));
      for (const x of [-0.72, 0.72]) {
        const w = new THREE.Mesh(G.cartWheel, M.rubber);
        w.rotation.z = Math.PI / 2;
        w.scale.setScalar(0.85);
        w.position.set(x, 0.26, 0);
        g.add(w);
      }
      for (const x of [-0.5, 0.5]) g.add(box(0.07, 1.0, 0.07, M.steel, x, 1.0, 0));
      const lit = arrowMat.clone();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 0.12), [M.plastic, M.plastic, M.plastic, M.plastic, lit, M.plastic]);
      panel.position.y = 1.95;
      g.add(panel);
      const seed = R() * 6;
      g.userData = {
        top: 2.45,
        halfW: 0.95,
        halfD: 0.35,
        jumpable: false,
        update: (dt, t) => lit.color.setScalar(Math.sin(t * 5 + seed) > -0.2 ? 2.6 : 0.25),
      };
      return g;
    },
  };

  builders.boom = function () {
    const g = new THREE.Group();
    for (const x of [-1.0, 1.0]) {
      g.add(box(0.5, 0.12, 0.5, M.rubber, x, 0.06, 0));
      g.add(box(0.09, 2.3, 0.09, M.steel, x, 1.2, 0));
    }
    g.add(box(2.1, 0.2, 0.1, M.hazard, 0, 1.36, 0));
    const lit = arrowMat.clone();
    lit.color.setScalar(2.2);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 0.08), [M.plastic, M.plastic, M.plastic, M.plastic, lit, M.plastic]);
    plate.position.y = 1.95;
    g.add(plate);
    g.userData = { top: 2.4, bottom: 1.22, halfW: 1.05, halfD: 0.2, jumpable: false, slidable: true };
    return g;
  };

  builders.drone = function () {
    const g = new THREE.Group();
    const hull = new THREE.Group();
    hull.add(box(0.9, 0.22, 0.9, M.gunmetal, 0, 0.5, 0));
    hull.add(box(0.5, 0.42, 0.5, M.cardboard, 0, 0.21, 0));
    hull.add(box(0.5, 0.04, 0.03, M.red, 0, 0.5, 0.46));
    const rotors = [];
    for (const x of [-0.6, 0.6]) {
      for (const z of [-0.6, 0.6]) {
        hull.add(box(0.06, 0.05, 0.06, M.steel, x, 0.62, z));
        const r = new THREE.Mesh(G.cartWheel, M.rotor);
        r.scale.set(1, 0.15, 1);
        r.position.set(x, 0.66, z);
        hull.add(r);
        rotors.push(r);
        const arm = box(Math.abs(x) * 1.6, 0.04, 0.05, M.steel, x / 2, 0.56, z / 2);
        arm.rotation.y = Math.atan2(-z, x);
        hull.add(arm);
      }
    }
    for (const x of [-0.3, 0.3]) {
      const l = new THREE.Mesh(G.lantern, M.cyan);
      l.scale.setScalar(0.35);
      l.position.set(x, 0.44, 0.46);
      hull.add(l);
    }
    hull.position.y = 1.25;
    g.add(hull);
    const seed = R() * 6;
    g.userData = {
      top: 2.05,
      bottom: 1.22,
      halfW: 0.8,
      halfD: 0.5,
      jumpable: false,
      slidable: true,
      update(dt, t) {
        hull.position.y = 1.25 + Math.sin(t * 2.4 + seed) * 0.05;
        hull.rotation.z = Math.sin(t * 1.7 + seed) * 0.04;
        for (const r of rotors) r.rotation.y += dt * 40;
      },
    };
    return g;
  };

  const pools = {};
  const active = [];

  function prep(inst, type) {
    inst.userData.type = type;
    inst.visible = false;
    inst.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    scene.add(inst);
    return inst;
  }
  for (const type of Object.keys(builders)) pools[type] = Array.from({ length: 4 }, () => prep(builders[type](), type));
  pools.pedestrian = [];

  function addPedestrians(list) {
    pools.pedestrian = list.map((p) => prep(p, 'pedestrian'));
  }

  function spawn(type, x, z) {
    const inst = pools[type].find((o) => !o.visible);
    if (!inst) return null;
    inst.visible = true;
    inst.position.set(x, 0, z);
    inst.userData.prevZ = z;
    inst.userData.cleared = false;
    active.push(inst);
    return inst;
  }

  // ---------- collectibles ----------
  const shardPool = Array.from({ length: 64 }, () => {
    const m = new THREE.Mesh(G.shard, M.shard);
    m.scale.y = 1.5;
    m.visible = false;
    scene.add(m);
    return m;
  });
  const shards = [];

  function spawnShard(x, y, z) {
    const s = shardPool.find((o) => !o.visible);
    if (!s) return;
    s.visible = true;
    s.position.set(x, y, z);
    shards.push(s);
  }

  function collectShard(i) {
    shards[i].visible = false;
    shards.splice(i, 1);
  }

  // anything that has passed the runner is dropped before it can sweep through the chase camera
  const inCameraPath = (p, camX, half) => p.z > 1.4 && Math.abs(p.x - camX) < half;

  function dismiss(inst) {
    inst.visible = false;
    const i = active.indexOf(inst);
    if (i >= 0) active.splice(i, 1);
  }

  // ---------- power-ups ----------
  const POWER_LOOK = { magnet: [0x18e0ff, new THREE.TorusGeometry(0.3, 0.09, 8, 20)], shield: [0x5a8bff, new THREE.IcosahedronGeometry(0.36, 0)], double: [0xff2bd6, new THREE.OctahedronGeometry(0.34, 0)] };
  const powerPool = {};
  for (const type of POWER_TYPES) {
    const [hex, geo] = POWER_LOOK[type];
    powerPool[type] = Array.from({ length: 2 }, () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, hdr(hex, 3.2)));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.02, 6, 28), hdr(hex, 2));
      g.add(ring);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(2.2);
      g.add(halo);
      g.userData = { type, ring };
      g.visible = false;
      scene.add(g);
      return g;
    });
  }
  const powers = [];

  function spawnPower(type, x, z) {
    const p = powerPool[type].find((o) => !o.visible);
    if (!p) return;
    p.visible = true;
    p.position.set(x, 1.15, z);
    powers.push(p);
  }

  function collectPower(i) {
    powers[i].visible = false;
    powers.splice(i, 1);
  }

  function update(dt, time, dz, camX, magnet) {
    for (let i = active.length - 1; i >= 0; i--) {
      const o = active[i];
      const u = o.userData;
      u.prevZ = o.position.z;
      // walkers only advance while the world is moving, so they freeze with it on a crash
      o.position.z += dz + (dz > 0 ? (u.vz || 0) * dt : 0);
      if (u.update) u.update(dt, time);
      if (o.position.z > DESPAWN_Z || inCameraPath(o.position, camX, u.halfW + 0.7)) {
        o.visible = false;
        active.splice(i, 1);
      }
    }
    for (let i = powers.length - 1; i >= 0; i--) {
      const p = powers[i];
      p.position.z += dz;
      p.rotation.y += dt * 2.5;
      p.userData.ring.rotation.x += dt * 3;
      p.position.y = 1.15 + Math.sin(time * 3 + i) * 0.12;
      if (p.position.z > DESPAWN_Z || inCameraPath(p.position, camX, 1.0)) collectPower(i);
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.position.z += dz;
      s.rotation.y += dt * 3.5;
      if (magnet && s.position.z > -11 && s.position.z < 1.5) {
        const k = Math.min(1, dt * 9);
        s.position.x += (magnet.x - s.position.x) * k;
        s.position.y += (magnet.y - s.position.y) * k;
        s.position.z += Math.min(-s.position.z, 14 * dt);
      }
      if (s.position.z > DESPAWN_Z || inCameraPath(s.position, camX, 1.0)) collectShard(i);
    }
  }

  function clear() {
    for (const p of powers) p.visible = false;
    powers.length = 0;
    for (const o of active) o.visible = false;
    active.length = 0;
    for (const s of shards) s.visible = false;
    shards.length = 0;
  }

  // un-pooled copies used as sidewalk dressing
  function buildStatic(type) {
    const inst = builders[type]();
    inst.userData = {};
    inst.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    return inst;
  }

  return { active, shards, powers, spawn, spawnShard, collectShard, spawnPower, collectPower, dismiss, update, clear, addPedestrians, buildStatic, hasPedestrians: () => pools.pedestrian.length > 0 };
}
