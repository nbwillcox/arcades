import * as THREE from 'three';
import { loadScores, submitScore, bestScore } from './leaderboard.js';
import * as Audio from './audio.js';
import { createCharacter } from './character.js';
import { buildObstacleMesh, buildShard, pickObstacleType } from './obstacles.js';
import { buildCity } from './city.js';
import { createComposer } from './postfx.js';

// ---------- constants ----------
const LANES = [-2.4, 0, 2.4];
const LANE_SWITCH_SPEED = 14;
const GRAVITY = -32;
const JUMP_VELOCITY = 11;
const BASE_SPEED = 16;
const MAX_SPEED = 46;
const SPEED_RAMP = 0.045;
const SPAWN_Z = -140;
const DESPAWN_Z = 14;
const PLAYER_HEIGHT = 1.9;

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
  nextObstacleAt: -20,
  rainActive: false,
  nextRainToggleAt: 30,
};

const input = {};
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
scene.fog = new THREE.FogExp2(0x05030a, 0.018);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0.9, 3.1, 5.4);

scene.add(new THREE.AmbientLight(0x33224a, 0.85));
const magentaLight = new THREE.PointLight(0xff2bd6, 3.2, 60);
magentaLight.position.set(-8, 10, -20);
scene.add(magentaLight);
const cyanLight = new THREE.PointLight(0x0ff0fc, 3.2, 60);
cyanLight.position.set(8, 10, -40);
scene.add(cyanLight);
const headGlow = new THREE.PointLight(0x9af7ff, 1.4, 16);
scene.add(headGlow);

const city = buildCity(scene, { spawnZ: SPAWN_Z, laneXs: LANES });

// player character
const character = createCharacter();
scene.add(character.group);

const { composer, resize: resizeComposer } = createComposer(renderer, scene, camera);

// obstacles / collectibles pools
const activeObstacles = [];
const activeCollectibles = [];

function spawnObstacle(z) {
  const lane = Math.floor(Math.random() * 3);
  const entry = pickObstacleType();
  const mesh = buildObstacleMesh(entry.type);
  mesh.position.set(LANES[lane], 0, z);
  mesh.userData.baseY = 0;
  scene.add(mesh);
  activeObstacles.push(mesh);

  LANES.forEach((lx, i) => {
    if (i !== lane && Math.random() > 0.5) {
      const c = buildShard();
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
  const jumpBtn = pad.buttons[0]?.pressed;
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
  state.rainActive = Math.random() > 0.6;
  state.nextRainToggleAt = state.distance + 20 + Math.random() * 25;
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
    if (Math.abs(o.position.z - playerZ) < 0.65 && Math.abs(o.position.x - state.x) < 0.95) {
      const playerBottom = state.y;
      const playerTop = state.y + PLAYER_HEIGHT;
      const overlap = playerBottom < o.userData.top && playerTop > 0;
      if (overlap) {
        endGame();
        return;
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
  const now = performance.now();

  if (state.running) {
    pollGamepad(dt);

    state.speed = Math.min(MAX_SPEED, state.speed + SPEED_RAMP * dt * 10);
    state.distance += state.speed * dt;
    state.score += state.speed * dt * 0.6;

    if (state.distance > state.nextRainToggleAt) {
      state.rainActive = !state.rainActive;
      state.nextRainToggleAt = state.distance + 20 + Math.random() * 30;
    }
    city.updateRain(dt, state.rainActive);

    Audio.setMusicIntensity((state.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED));

    state.x += (state.targetX - state.x) * Math.min(1, LANE_SWITCH_SPEED * dt);

    if (!state.grounded) {
      state.vy += GRAVITY * dt;
      state.y += state.vy * dt;
      if (state.y <= 0) {
        state.y = 0;
        state.vy = 0;
        state.grounded = true;
      }
    }

    const dz = state.speed * dt;
    for (let i = activeObstacles.length - 1; i >= 0; i--) {
      const o = activeObstacles[i];
      o.position.z += dz;
      if (o.userData.bob) o.position.y = o.userData.baseY + Math.sin(now * 0.004 + o.userData.seed) * 0.04;
      if (o.position.z > DESPAWN_Z) {
        scene.remove(o);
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
    city.scroll(dz);

    state.nextObstacleAt += dz;
    const gap = Math.max(9, 22 - state.speed * 0.3);
    if (state.nextObstacleAt > gap) {
      state.nextObstacleAt = 0;
      spawnObstacle(SPAWN_Z);
    }

    checkCollisions();

    character.group.position.x = state.x;
    character.group.position.y = state.y;
    character.group.rotation.z = (state.targetX - state.x) * -0.12;
    character.update(dt, { grounded: state.grounded, speed: state.speed });
    headGlow.position.set(state.x, state.y + 1.5, 0.5);

    camera.position.x += (state.x * 0.6 + 0.9 - camera.position.x) * 0.08;
    camera.position.y = 3.1 + Math.sin(now * 0.006) * 0.04;
    camera.lookAt(state.x * 0.25, 1.5 + state.y * 0.4, -14);

    updateHud();
  } else {
    camera.position.x = 0.9 + Math.sin(now * 0.0003) * 2;
    camera.lookAt(0, 1.5, -14);
    character.update(dt, { grounded: true, speed: 0 });
  }

  composer.render();
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizeComposer();
});

animate();
