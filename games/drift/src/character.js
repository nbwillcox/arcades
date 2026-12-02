import * as THREE from 'three';

// A small procedural low-poly runner rig: hips -> torso/head, shoulder->elbow arms,
// hip->knee legs. Everything is boxes/spheres animated with simple sine gait curves —
// no external model files, so there's nothing to license or fail to load.
export function createCharacter() {
  const group = new THREE.Group();

  const jacket = new THREE.MeshStandardMaterial({ color: 0x0b1326, emissive: 0x0ff0fc, emissiveIntensity: 0.4, roughness: 0.35, metalness: 0.4 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x120e1d, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a37e, roughness: 0.75 });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x090912, emissive: 0xfaff00, emissiveIntensity: 0.7 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0x0ff0fc });

  const hips = new THREE.Group();
  hips.position.y = 1.0;
  group.add(hips);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), jacket);
  torso.position.y = 0.33;
  hips.add(torso);

  const trimStripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.27), trimMat);
  trimStripe.position.y = 0.2;
  hips.add(trimStripe);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), skin);
  head.position.y = 0.75;
  hips.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.05), visorMat);
  visor.position.set(0, 0.77, 0.15);
  hips.add(visor);

  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 0.56, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.12), jacket);
    upper.position.y = -0.16;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    elbow.rotation.x = 0.35;
    shoulder.add(elbow);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), skin);
    lower.position.y = -0.14;
    elbow.add(lower);
    hips.add(shoulder);
    return { shoulder, elbow };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.15), pants);
    upper.position.y = -0.2;
    hip.add(upper);
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    hip.add(knee);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.13), pants);
    lower.position.y = -0.19;
    knee.add(lower);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.26), shoeMat);
    foot.position.set(0, -0.4, 0.07);
    knee.add(foot);
    hips.add(hip);
    return { hip, knee };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const trailLight = new THREE.PointLight(0x0ff0fc, 1.1, 5);
  trailLight.position.set(0, 1, -0.3);
  group.add(trailLight);

  let phase = 0;
  const baseHipsY = hips.position.y;

  function update(dt, s) {
    const runIntensity = Math.min(1, s.speed / 22);
    if (s.grounded) {
      phase += dt * (7.5 + runIntensity * 9);
      const swing = Math.sin(phase);
      legL.hip.rotation.x = swing * 0.95;
      legR.hip.rotation.x = -swing * 0.95;
      legL.knee.rotation.x = Math.max(0, -swing) * 1.2;
      legR.knee.rotation.x = Math.max(0, swing) * 1.2;
      armL.shoulder.rotation.x = -swing * 0.75;
      armR.shoulder.rotation.x = swing * 0.75;
      hips.position.y = baseHipsY + Math.abs(Math.sin(phase * 2)) * 0.06 * runIntensity;
      group.rotation.x = -0.05 - runIntensity * 0.07;
    } else {
      const lerp = THREE.MathUtils.lerp;
      legL.hip.rotation.x = lerp(legL.hip.rotation.x, 0.85, dt * 10);
      legR.hip.rotation.x = lerp(legR.hip.rotation.x, 0.85, dt * 10);
      legL.knee.rotation.x = lerp(legL.knee.rotation.x, 1.35, dt * 10);
      legR.knee.rotation.x = lerp(legR.knee.rotation.x, 1.35, dt * 10);
      armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, -0.5, dt * 10);
      armR.shoulder.rotation.x = lerp(armR.shoulder.rotation.x, -0.5, dt * 10);
      hips.position.y = lerp(hips.position.y, baseHipsY, dt * 8);
      group.rotation.x = lerp(group.rotation.x, -0.15, dt * 8);
    }
  }

  return { group, update };
}
