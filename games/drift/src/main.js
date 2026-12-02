import * as THREE from 'three';
import { loadScores, submitScore, bestScore } from './leaderboard.js';
import * as Audio from './audio.js';

// ---------- constants ----------
const LANES = [-2.4, 0, 2.4];
const LANE_SWITCH_SPEED = 14;
const GRAVITY = -32;
const JUMP_VELOCITY = 11;
const BASE_SPEED = 16;
const MAX_SPEED = 46;
const SPEED_RAMP = 0.045; // units/sec^2 of speed increase
const SPAWN_Z = -140;
const DESPAWN_Z = 14;
const LANE_WIDTH = 2.4;

// ---------- state ----------
const state = {
  running: false,
  over: false,
  lane: 1,
  targetX: LANES[1],
  x: LANES[1],
  y: 0,
  vy: 0,
  grounded: true,
  speed: BASE_SPEED,
  distance: 0,
  score: 0,
  lastSpawnZ: -20,
  nextObstacleAt: -20,
};

const input = { left: false, right: false, jump: false };
let gamepadIndex = null;
let gpLaneCooldown = 0;
let gpJumpPrev = false;

// ---------- three.js setup ----------
const canvasHost = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x05030a, 1);
canvasHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05030a, 0.016);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 4.4, 8);

// lights
scene.add(new THREE.AmbientLight(0x33224a, 0.9));
const magentaLight = new THREE.PointLight(0xff2bd6, 3.2, 60);
magentaLight.position.set(-8, 10, -20);
scene.add(magentaLight);
const cyanLight = new THREE.PointLight(0x0ff0fc, 3.2, 60);
cyanLight.position.set(8, 10, -40);
scene.add(cyanLight);
const headGlow = new THREE.PointLight(0x9af7ff, 1.6, 20);
scene.add(headGlow);

// ground grid
const groundGeo = new THREE.PlaneGeometry(40, 400, 20, 80);
const groundMat = new THREE.MeshBasicMaterial({ color: 0x120a24, wireframe: false });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.z = -150;
scene.add(ground);

const gridHelper = new THREE.GridHelper(40, 40, 0x0ff0fc, 0xff2bd6);
gridHelper.position.y = 0.01;
scene.add(gridHelper);
const gridHelper2 = gridHelper.clone();
gridHelper2.position.z = -200;
scene.add(gridHelper2);

// lane glow strips
const laneStripMat = new THREE.MeshBasicMaterial({ color: 0x0ff0fc, transparent: true, opacity: 0.55 });
LANES.forEach((lx) => {
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 400), laneStripMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(lx, 0.02, -150);
  scene.add(strip);
});

// city buildings either side (instanced-ish simple loop)
const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
const buildingMats = [0x1a0f33, 0x0f1a33, 0x241033].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, emissive: 0x05030a, roughness: 0.6 })
);
const buildings = [];
function makeBuildingRow(z) {
  [-1, 1].forEach((side) => {
    const h = 6 + Math.random() * 26;
    const w = 3 + Math.random() * 4;
    const mesh = new THREE.Mesh(buildingGeo, buildingMats[Math.floor(Math.random() * buildingMats.length)]);
    mesh.scale.set(w, h, w);
    mesh.position.set(side * (9 + Math.random() * 6), h / 2, z);
    scene.add(mesh);
    buildings.push(mesh);

    // window glow accent
    if (Math.random() > 0.4) {
      const glowColor = Math.random() > 0.5 ? 0x0ff0fc : 0xff2bd6;
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(w * 1.02, 0.3, w * 1.02),
        new THREE.MeshBasicMaterial({ color: glowColor })
      );
      edge.position.set(side * (9 + Math.random() * 6), h * (0.3 + Math.random() * 0.6), z);
      edge.userData.isBuildingDeco = true;
      scene.add(edge);
      buildings.push(edge);
    }
  });
}
for (let z = -10; z > SPAWN_Z - 60; z -= 14) makeBuildingRow(z);

// player
const player = new THREE.Group();
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0ff0fc, emissive: 0x0ff0fc, emissiveIntensity: 0.6, roughness: 0.3 });
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 4, 8), bodyMat);
body.position.y = 0.95;
player.add(body);
const visorMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6 });
const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.1), visorMat);
visor.position.set(0, 1.5, 0.35);
player.add(visor);
const trailLight = new THREE.PointLight(0x0ff0fc, 1.4, 6);
trailLight.position.set(0, 1, -0.4);
player.add(trailLight);
scene.add(player);

// obstacles / collectibles pools
const activeObstacles = [];
const activeCollectibles = [];
const obstacleGeo = new THREE.BoxGeometry(1.6, 1.8, 1.0);
const obstacleMat = new THREE.MeshStandardMaterial({ color: 0xff1050, emissive: 0xff1050, emissiveIntensity: 0.5 });
const lowObstacleGeo = new THREE.BoxGeometry(1.6, 1.0, 1.0); // must jump
const collectibleGeo = new THREE.OctahedronGeometry(0.35, 0);
const collectibleMat = new THREE.MeshStandardMaterial({ color: 0xfaff00, emissive: 0xfaff00, emissiveIntensity: 0.9 });

function spawnObstacle(z) {
  const lane = Math.floor(Math.random() * 3);
  const isLow = Math.random() > 0.55; // must jump over
  const mesh = new THREE.Mesh(isLow ? lowObstacleGeo : obstacleGeo, obstacleMat);
  mesh.position.set(LANES[lane], isLow ? 0.5 : 0.9, z);
  mesh.userData = { lane, isLow };
  scene.add(mesh);
  activeObstacles.push(mesh);

  // sometimes spawn collectibles in the other lanes
  LANES.forEach((lx, i) => {
    if (i !== lane && Math.random() > 0.5) {
      const c = new THREE.Mesh(collectibleGeo, collectibleMat);
      c.position.set(lx, 1.1, z + (Math.random() - 0.5) * 4);
      scene.add(c);
      activeCollectibles.push(c);
    }
  });
}

function clearWorld() {
  [...activeObstacles, ...activeCollectibles].forEach((m) => scene.remove(m));
  activeObstacles.length = 0;
  activeCollectibles.length = 0;
}

// ---------- HUD ----------
const hudScore = document.getElementById('hudScore');
const hudSpeed = document.getElementById('hudSpeed');
const hudBest = document.getElementById('hudBest');
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const finalScoreEl = document.getElementById('finalScore');
const nameInput = document.getElementById('nameInput');
const leaderboardEl = document.getElementById('leaderboard');
const leaderboardStartEl = document.getElementById('leaderboardStart');

function renderLeaderboard(target, highlightTs) {
  const scores = loadScores();
  target.innerHTML = '';
  if (!scores.length) {
    target.style.display = 'none';
    return;
  }
  target.style.display = '';
  scores.forEach((entry, i) => {
    const li = document.createElement('li');
    if (entry.ts === highlightTs) li.classList.add('me');
    li.innerHTML = `<span class="rank">#${i + 1}</span><span>${entry.name}</span><span>${entry.score}</span>`;
    target.appendChild(li);
  });
}

function updateHud() {
  hudScore.textContent = Math.floor(state.score);
  hudSpeed.textContent = `SPEED ${(state.speed / BASE_SPEED).toFixed(1)}x`;
  hudBest.textContent = `BEST: ${bestScore()}`;
}

// ---------- input: keyboard ----------
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
  if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') tryChangeLane(-1);
  if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') tryChangeLane(1);
  if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') tryJump();
  if (e.key === 'Enter' && !state.running && !state.over) startGame();
});

// ---------- input: gamepad ----------
window.addEventListener('gamepadconnected', (e) => {
  gamepadIndex = e.gamepad.index;
});
window.addEventListener('gamepaddisconnected', () => {
  gamepadIndex = null;
});

function pollGamepad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = gamepadIndex !== null ? pads[gamepadIndex] : pads.find((p) => p);
  if (!pad) return;
  gpLaneCooldown -= dt;
  const axisX = pad.axes[0] || 0;
  const dpadLeft = pad.buttons[14]?.pressed;
  const dpadRight = pad.buttons[15]?.pressed;
  const jumpBtn = pad.buttons[0]?.pressed; // A / X
  if (gpLaneCooldown <= 0) {
    if (axisX < -0.5 || dpadLeft) {
      tryChangeLane(-1);
      gpLaneCooldown = 0.22;
    } else if (axisX > 0.5 || dpadRight) {
      tryChangeLane(1);
      gpLaneCooldown = 0.22;
    }
  }
  if (jumpBtn && !gpJumpPrev) tryJump();
  gpJumpPrev = !!jumpBtn;
}

// ---------- input: touch ----------
const touchControls = document.getElementById('touchControls');
const tcLeft = document.getElementById('tcLeft');
const tcJump = document.getElementById('tcJump');
const tcRight = document.getElementById('tcRight');

function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}
if (isTouchDevice()) touchControls.classList.add('active');

function bindTouchZone(el, action) {
  const flash = () => {
    el.classList.add('active');
    setTimeout(() => el.classList.remove('active'), 120);
  };
  el.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      flash();
      action();
    },
    { passive: false }
  );
  el.addEventListener('click', () => {
    flash();
    action();
  });
}
bindTouchZone(tcLeft, () => tryChangeLane(-1));
bindTouchZone(tcRight, () => tryChangeLane(1));
bindTouchZone(tcJump, () => tryJump());

// swipe support on the whole canvas as a fallback
let touchStartX = null;
let touchStartY = null;
renderer.domElement.addEventListener('touchstart', (e) => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
});
renderer.domElement.addEventListener('touchend', (e) => {
  if (touchStartX === null) return;
  const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
  const dy = (e.changedTouches[0]?.clientY ?? touchStartY) - touchStartY;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    tryChangeLane(dx > 0 ? 1 : -1);
  } else if (dy < -40) {
    tryJump();
  }
  touchStartX = null;
  touchStartY = null;
});

// ---------- actions ----------
function tryChangeLane(dir) {
  if (!state.running) return;
  const next = Math.min(2, Math.max(0, state.lane + dir));
  if (next !== state.lane) {
    state.lane = next;
    state.targetX = LANES[next];
    Audio.playSwitch();
  }
}

function tryJump() {
  if (!state.running) return;
  if (state.grounded) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    Audio.playJump();
  }
}

// ---------- game flow ----------
function resetState() {
  state.running = false;
  state.over = false;
  state.lane = 1;
  state.targetX = LANES[1];
  state.x = LANES[1];
  state.y = 0;
  state.vy = 0;
  state.grounded = true;
  state.speed = BASE_SPEED;
  state.distance = 0;
  state.score = 0;
  state.nextObstacleAt = -24;
  clearWorld();
}

function startGame() {
  Audio.unlockAudio();
  resetState();
  state.running = true;
  startScreen.classList.add('hidden');
  gameOverScreen.classList.add('hidden');
  Audio.startMusic();
  updateHud();
}

function endGame() {
  state.running = false;
  state.over = true;
  Audio.stopMusic();
  Audio.playCrash();
  finalScoreEl.textContent = Math.floor(state.score);
  nameInput.value = '';
  renderLeaderboard(leaderboardEl, null);
  gameOverScreen.classList.remove('hidden');
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('retryBtn').addEventListener('click', startGame);
document.getElementById('submitScoreBtn').addEventListener('click', () => {
  const name = nameInput.value.trim() || 'AAA';
  const updated = submitScore(name, state.score);
  const justSaved = updated.find((e) => e.name === name.toUpperCase() && e.score === Math.floor(state.score));
  renderLeaderboard(leaderboardEl, justSaved ? justSaved.ts : null);
  updateHud();
  document.getElementById('submitScoreBtn').disabled = true;
  document.getElementById('submitScoreBtn').textContent = 'Saved';
});
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('submitScoreBtn').click();
});

renderLeaderboard(leaderboardStartEl, null);
updateHud();

// ---------- collision ----------
function checkCollisions() {
  const playerZ = 0;
  for (let i = activeObstacles.length - 1; i >= 0; i--) {
    const o = activeObstacles[i];
    if (Math.abs(o.position.z - playerZ) < 0.65) {
      const sameLane = Math.abs(o.position.x - state.x) < 1.0;
      if (sameLane) {
        const playerBottom = state.y;
        const playerTop = state.y + 1.85;
        const obstBottom = o.userData.isLow ? 0 : 0.4;
        const obstTop = o.userData.isLow ? 1.0 : 1.8;
        const overlap = playerBottom < obstTop && playerTop > obstBottom;
        if (overlap) {
          endGame();
          return;
        }
      }
    }
  }
  for (let i = activeCollectibles.length - 1; i >= 0; i--) {
    const c = activeCollectibles[i];
    if (Math.abs(c.position.z - playerZ) < 0.8 && Math.abs(c.position.x - state.x) < 1.0 && Math.abs(c.position.y - (state.y + 0.9)) < 1.2) {
      scene.remove(c);
      activeCollectibles.splice(i, 1);
      state.score += 25;
      Audio.playPickup();
    }
  }
}

// ---------- main loop ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.running) {
    pollGamepad(dt);

    // speed ramp
    state.speed = Math.min(MAX_SPEED, state.speed + SPEED_RAMP * dt * 10);
    state.distance += state.speed * dt;
    state.score += state.speed * dt * 0.6;

    Audio.setMusicIntensity((state.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED));

    // lane lerp
    state.x += (state.targetX - state.x) * Math.min(1, LANE_SWITCH_SPEED * dt);

    // jump physics
    if (!state.grounded) {
      state.vy += GRAVITY * dt;
      state.y += state.vy * dt;
      if (state.y <= 0) {
        state.y = 0;
        state.vy = 0;
        state.grounded = true;
      }
    }

    // move world: shift obstacles/collectibles/buildings toward camera
    const dz = state.speed * dt;
    for (let i = activeObstacles.length - 1; i >= 0; i--) {
      activeObstacles[i].position.z += dz;
      if (activeObstacles[i].position.z > DESPAWN_Z) {
        scene.remove(activeObstacles[i]);
        activeObstacles.splice(i, 1);
      }
    }
    for (let i = activeCollectibles.length - 1; i >= 0; i--) {
      activeCollectibles[i].position.z += dz;
      activeCollectibles[i].rotation.y += dt * 4;
      if (activeCollectibles[i].position.z > DESPAWN_Z) {
        scene.remove(activeCollectibles[i]);
        activeCollectibles.splice(i, 1);
      }
    }
    buildings.forEach((b) => {
      b.position.z += dz;
      if (b.position.z > 20) b.position.z -= (Math.abs(SPAWN_Z) + 60);
    });
    ground.position.z += dz;
    if (ground.position.z > 50) ground.position.z -= 400;
    [gridHelper, gridHelper2].forEach((g) => {
      g.position.z += dz;
      if (g.position.z > 50) g.position.z -= 400;
    });

    // spawn obstacles ahead on a distance-based cadence
    state.nextObstacleAt += dz;
    const gap = Math.max(9, 22 - state.speed * 0.3);
    if (state.nextObstacleAt > gap) {
      state.nextObstacleAt = 0;
      spawnObstacle(SPAWN_Z);
    }

    checkCollisions();

    // apply to player mesh
    player.position.x = state.x;
    player.position.y = state.y;
    player.rotation.z = (state.targetX - state.x) * -0.12;
    body.rotation.x = Math.sin(performance.now() * 0.02) * (state.grounded ? 0.06 : 0);
    headGlow.position.set(state.x, state.y + 1.2, 0.5);

    // camera follow (over-the-shoulder)
    camera.position.x += (state.x * 0.6 - (camera.position.x - 0)) * 0.08;
    camera.position.y = 4.4 + Math.sin(performance.now() * 0.006) * 0.05;
    camera.lookAt(state.x * 0.3, 1.6 + state.y * 0.4, -14);

    updateHud();
  } else {
    // idle slow camera drift on menus
    camera.position.x = Math.sin(performance.now() * 0.0003) * 2;
    camera.lookAt(0, 1.6, -14);
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
