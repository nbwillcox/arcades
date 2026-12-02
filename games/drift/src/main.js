import * as THREE from 'three';
import { loadScores, submitScore, bestScore } from './leaderboard.js';
import * as Audio from './audio.js';
import { resolveQuality, getGfxChoice, cycleGfxChoice } from './config.js';
import { makeTextures } from './textures.js';
import { buildEnvironment } from './environment.js';
import { createWeather } from './weather.js';
import { createObstacles, JUMP_TYPES, DODGE_TYPES } from './obstacles.js';
import { loadModels, createRunner, createFallbackRunner, createPedestrians } from './runner.js';
import { createPostFX } from './postfx.js';

// ---------- tuning ----------
const LANES = [-2.4, 0, 2.4];
const LANE_RATE = 13;
const GRAVITY = -30;
const JUMP_VELOCITY = 9.6;
const BASE_SPEED = 12;
const MAX_SPEED = 28;
const ACCEL = 0.13;
const ATTRACT_SPEED = 7;
const SPAWN_RANGE = 175;
const PLAYER_HALF_W = 0.28;
const PLAYER_HALF_D = 0.3;
const BASE_FOV = 58;

const state = {
  ready: false,
  running: false,
  dying: false,
  attract: true,
  lane: 1,
  targetX: 0,
  x: 0,
  y: 0,
  vy: 0,
  grounded: true,
  speed: BASE_SPEED,
  distance: 0,
  startDistance: 0,
  bonus: 0,
  nextSpawn: 0,
};
const speed01 = () => (state.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
const score = () => Math.floor(state.distance - state.startDistance + state.bonus);

// ---------- renderer ----------
const quality = resolveQuality();
let pixelRatio = quality.pixelRatio;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
if (quality.shadows) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // refreshed once per frame by hand, so the mirror pass and the main pass share one shadow render
  renderer.shadowMap.autoUpdate = false;
}
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 1500);
const cam = { x: 0, y: 2.9, shake: 0, fall: 0 };

let audioOn = false;
const tex = makeTextures();
const env = buildEnvironment({ scene, renderer, quality, tex });
const weather = createWeather({
  scene,
  quality,
  onThunder: () => {
    if (audioOn) setTimeout(Audio.playThunder, 500);
  },
});
const obstacles = createObstacles({ scene, tex, registerWet: env.registerWet });
env.addProps(obstacles.buildStatic);
const fx = createPostFX(renderer, scene, camera, quality);
let runner = null;
let flash = 0;

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const hudScore = $('hudScore');
const hudSpeed = $('hudSpeed');
const hudBest = $('hudBest');
const startScreen = $('startScreen');
const gameOverScreen = $('gameOverScreen');
const startBtn = $('startBtn');
const saveBtn = $('submitScoreBtn');
const nameInput = $('nameInput');
const gfxBtn = $('gfxBtn');

function renderLeaderboard(target, highlightTs) {
  const scores = loadScores();
  target.innerHTML = '';
  target.style.display = scores.length ? '' : 'none';
  scores.forEach((entry, i) => {
    const li = document.createElement('li');
    if (entry.ts === highlightTs) li.classList.add('me');
    const cells = [`#${i + 1}`, entry.name, entry.score];
    cells.forEach((text, k) => {
      const span = document.createElement('span');
      if (k === 0) span.className = 'rank';
      span.textContent = text;
      li.appendChild(span);
    });
    target.appendChild(li);
  });
}

function updateHud() {
  hudScore.textContent = score();
  hudSpeed.textContent = `${Math.round(state.speed * 3.6)} KM/H`;
}
const refreshBest = () => (hudBest.textContent = `BEST: ${bestScore()}`);

const choice = getGfxChoice();
gfxBtn.textContent = `GFX: ${choice === 'auto' ? `AUTO (${quality.name})` : choice}`.toUpperCase();
gfxBtn.addEventListener('click', () => {
  const next = cycleGfxChoice();
  // inside a host frame (the arcade) a self-reload would drop the host's key hooks, so apply on next launch
  if (window.parent !== window) gfxBtn.textContent = `GFX: ${next} (NEXT LAUNCH)`.toUpperCase();
  else window.location.reload();
});

// ---------- actions ----------
function tryChangeLane(dir) {
  if (!state.running) return;
  const next = Math.min(2, Math.max(0, state.lane + dir));
  if (next === state.lane) return;
  state.lane = next;
  state.targetX = LANES[next];
  Audio.playSwitch();
}

function tryJump() {
  if (!state.running || !state.grounded) return;
  state.vy = JUMP_VELOCITY;
  state.grounded = false;
  runner.jump();
  Audio.playJump();
}

// ---------- obstacle rows ----------
function place(category, lane, z) {
  const types = category === 'jump' ? JUMP_TYPES : category === 'dodge' ? DODGE_TYPES : Math.random() < 0.58 ? JUMP_TYPES : DODGE_TYPES;
  const order = [...types].sort(() => Math.random() - 0.5);
  for (const type of order) {
    const o = obstacles.spawn(type, LANES[lane], z);
    if (o) return o;
  }
  return null;
}

// every row leaves at least one lane that is clear or can be jumped
function spawnRow(z) {
  const t = speed01();
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const roll = Math.random();
  let plan;
  if (roll < 0.55 - t * 0.25) plan = [[lanes[0], 'any']];
  else if (roll < 0.9 - t * 0.12) plan = [[lanes[0], 'any'], [lanes[1], 'any']];
  else plan = [[lanes[0], 'dodge'], [lanes[1], 'any'], [lanes[2], 'jump']];

  const placed = [null, null, null];
  for (const [lane, category] of plan) placed[lane] = place(category, lane, z);

  placed.forEach((o, lane) => {
    if (!o) {
      if (Math.random() < 0.55) for (let k = 0; k < 4; k++) obstacles.spawnShard(LANES[lane], 1.0, z - 3 + k * 2.2);
    } else if (o.userData.jumpable && Math.random() < 0.4) {
      for (let k = -2; k <= 2; k++) obstacles.spawnShard(LANES[lane], 1.2 + 1.1 * (1 - (k * k) / 4) + o.userData.top * 0.3, z + k * 1.6);
    }
  });
}

function fillRoad() {
  while (state.nextSpawn - state.distance < SPAWN_RANGE) {
    spawnRow(-(state.nextSpawn - state.distance));
    state.nextSpawn += state.speed * (1.25 - 0.6 * speed01());
  }
}

// ---------- game flow ----------
let quickStartAt = 0; // stops a mashed jump key from skipping the game-over screen
const quickStart = () => {
  if (performance.now() >= quickStartAt) startGame();
};

function startGame() {
  if (!state.ready || state.running || state.dying) return;
  Audio.unlockAudio();
  audioOn = true;
  obstacles.clear();
  Object.assign(state, {
    running: true,
    attract: false,
    lane: 1,
    targetX: 0,
    x: 0,
    y: 0,
    vy: 0,
    grounded: true,
    speed: BASE_SPEED,
    startDistance: state.distance,
    bonus: 0,
    nextSpawn: state.distance + 42,
  });
  runner.reset();
  runner.setMode('run');
  fillRoad();
  startScreen.classList.add('hidden');
  gameOverScreen.classList.add('hidden');
  Audio.startMusic();
  updateHud();
}

function crash() {
  state.running = false;
  state.dying = true;
  runner.die();
  Audio.stopMusic();
  Audio.playCrash();
  cam.shake = 1;
  flash = 0.8;
  setTimeout(() => {
    state.dying = false;
    quickStartAt = performance.now() + 700;
    $('finalScore').textContent = score();
    nameInput.value = '';
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save';
    renderLeaderboard($('leaderboard'), null);
    gameOverScreen.classList.remove('hidden');
  }, 950);
}

startBtn.addEventListener('click', startGame);
$('retryBtn').addEventListener('click', startGame);
saveBtn.addEventListener('click', () => {
  const name = (nameInput.value.trim() || 'AAA').toUpperCase();
  const saved = submitScore(name, score()).find((e) => e.name === name.slice(0, 3) && e.score === score());
  renderLeaderboard($('leaderboard'), saved ? saved.ts : null);
  refreshBest();
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saved';
});
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveBtn.click();
});

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  if (document.activeElement === nameInput) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') tryChangeLane(-1);
  else if (k === 'd' || k === 'arrowright') tryChangeLane(1);
  else if (k === ' ' || k === 'arrowup' || k === 'w') {
    if (state.running) tryJump();
    else quickStart();
  } else if (k === 'enter') quickStart();
});

let padLaneCooldown = 0;
let padJumpPrev = false;
function pollGamepad(dt) {
  const pad = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find((p) => p && p.connected);
  if (!pad) return;
  padLaneCooldown -= dt;
  const x = pad.axes[0] || 0;
  if (padLaneCooldown <= 0) {
    const dir = x < -0.5 || pad.buttons[14]?.pressed ? -1 : x > 0.5 || pad.buttons[15]?.pressed ? 1 : 0;
    if (dir) {
      tryChangeLane(dir);
      padLaneCooldown = 0.2;
    }
  }
  const press = !!(pad.buttons[0]?.pressed || pad.buttons[9]?.pressed);
  if (press && !padJumpPrev) {
    if (state.running) tryJump();
    else if (document.activeElement !== nameInput) quickStart();
  }
  padJumpPrev = press;
}

const touchControls = $('touchControls');
if (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) touchControls.classList.add('active');
function bindTouchZone(el, action) {
  const fire = () => {
    el.classList.add('active');
    setTimeout(() => el.classList.remove('active'), 120);
    action();
  };
  el.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      fire();
    },
    { passive: false }
  );
  el.addEventListener('mousedown', fire);
}
bindTouchZone($('tcLeft'), () => tryChangeLane(-1));
bindTouchZone($('tcRight'), () => tryChangeLane(1));
bindTouchZone($('tcJump'), tryJump);

let swipeX = null;
let swipeY = null;
renderer.domElement.addEventListener('touchstart', (e) => {
  swipeX = e.touches[0].clientX;
  swipeY = e.touches[0].clientY;
});
renderer.domElement.addEventListener('touchend', (e) => {
  if (swipeX === null) return;
  const dx = e.changedTouches[0].clientX - swipeX;
  const dy = e.changedTouches[0].clientY - swipeY;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) tryChangeLane(dx > 0 ? 1 : -1);
  else if (dy < -40) tryJump();
  swipeX = null;
});

// ---------- simulation ----------
function hitObstacle() {
  for (const o of obstacles.active) {
    const u = o.userData;
    if (Math.abs(o.position.x - state.x) > u.halfW + PLAYER_HALF_W) continue;
    const reach = u.halfD + PLAYER_HALF_D;
    // swept test: the obstacle travelled from prevZ to z this frame
    if (o.position.z < -reach || u.prevZ > reach) continue;
    if (state.y < u.top - 0.22) return o;
  }
  return null;
}

function stepGame(dt) {
  state.speed = Math.min(MAX_SPEED, state.speed + ACCEL * dt);
  state.distance += state.speed * dt;
  state.x += (state.targetX - state.x) * Math.min(1, LANE_RATE * dt);

  if (!state.grounded) {
    state.vy += GRAVITY * dt;
    state.y += state.vy * dt;
    if (state.y <= 0) {
      state.y = 0;
      state.vy = 0;
      state.grounded = true;
      runner.land();
      cam.shake = Math.max(cam.shake, 0.35);
      Audio.playStep(weather.state.wet);
    }
  }

  fillRoad();
  obstacles.update(dt, time, state.speed * dt, cam.x);

  for (let i = obstacles.shards.length - 1; i >= 0; i--) {
    const s = obstacles.shards[i].position;
    if (Math.abs(s.z) < 0.9 && Math.abs(s.x - state.x) < 0.9 && Math.abs(s.y - (state.y + 0.95)) < 1.15) {
      obstacles.collectShard(i);
      state.bonus += 10;
      Audio.playPickup();
    }
  }

  const hit = hitObstacle();
  if (hit) crash();
  Audio.setMusicIntensity(speed01());
  updateHud();
}

function updateCamera(dt, t) {
  cam.x += (state.x - cam.x) * (1 - Math.exp(-dt * 16));
  cam.y += (2.9 + state.y * 0.45 - cam.y) * (1 - Math.exp(-dt * 9));
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  const s = cam.shake * cam.shake * 0.25;
  // after a crash the camera lifts and tips down so the fallen runner stays in frame
  const down = state.dying || gameOverVisible() ? 1 : 0;
  cam.fall += (down - cam.fall) * (1 - Math.exp(-dt * 5));
  const f = cam.fall;
  camera.position.set(cam.x + (Math.random() - 0.5) * s, cam.y + (Math.random() - 0.5) * s + 1.3 * f, 4.9 + 1.4 * f);
  camera.lookAt(cam.x, 1.15 + state.y * 0.35 - 0.7 * f, -10 + 10.5 * f);
  // widen with speed; on portrait screens trade vertical FOV for keeping all three lanes in view
  const fov = BASE_FOV + 9 * t;
  camera.fov = camera.aspect >= 1.25 ? fov : Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 1.25) / camera.aspect)));
  camera.updateProjectionMatrix();
}

function applySize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);
  fx.resize(w, h, pixelRatio);
}
window.addEventListener('resize', applySize);

// drop internal resolution if the device can't hold a playable frame rate
let perfTime = 0;
let perfFrames = 0;
let warmup = 4;
function adaptResolution(dt) {
  if (warmup > 0) {
    warmup -= dt;
    return;
  }
  perfTime += dt;
  perfFrames++;
  if (perfTime < 2.5) return;
  const fps = perfFrames / perfTime;
  perfTime = 0;
  perfFrames = 0;
  if (fps < 42 && pixelRatio > 0.6) {
    pixelRatio = Math.max(0.6, pixelRatio - 0.2);
    applySize();
  }
}

const clock = new THREE.Clock();
let time = 0;

function frame() {
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  time += dt;
  pollGamepad(dt);

  let runSpeed = 0;
  if (state.running) {
    stepGame(dt);
    runSpeed = state.speed;
  } else if (state.attract) {
    runSpeed = ATTRACT_SPEED;
    state.distance += runSpeed * dt;
    obstacles.update(dt, time, runSpeed * dt, cam.x);
  } else {
    obstacles.update(dt, time, 0, cam.x);
  }
  const t = state.running ? speed01() : 0;

  const pixelAngle = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (window.innerHeight * pixelRatio);
  weather.update(dt, time, state.distance, cam.x, runSpeed, pixelAngle);
  env.update(dt, time, state.distance, weather.state);
  if (audioOn) Audio.setRain(state.running ? weather.state.rain : weather.state.rain * 0.4);

  if (runner) {
    runner.root.position.x = state.x;
    if (!state.dying && !gameOverVisible()) runner.root.position.y = state.y;
    runner.setWet(weather.state.rain);
    runner.update(dt, { speed01: t, jog: state.attract, grounded: state.grounded, vy: state.vy, lateral: state.targetX - state.x });
  }

  updateCamera(dt, t);
  flash = Math.max(0, flash - dt * 2.5);
  fx.lens.uTime.value = time;
  fx.lens.uFlash.value = flash;
  fx.lens.uBlur.value = runSpeed > 0 ? 0.015 + 0.07 * t : 0;

  if (quality.shadows) renderer.shadowMap.needsUpdate = true;
  env.renderReflection(camera);
  fx.composer.render(dt);
  if (state.running) adaptResolution(rawDt);
}

const gameOverVisible = () => !gameOverScreen.classList.contains('hidden');

renderLeaderboard($('leaderboardStart'), null);
refreshBest();
updateHud();
applySize();
frame();

loadModels().then(({ soldier, xbot }) => {
  const onStep = () => {
    if (state.running && state.grounded) Audio.playStep(weather.state.wet);
  };
  if (soldier) runner = createRunner(soldier, { onStep });
  else if (xbot) runner = createRunner(xbot, { flip: true, onStep });
  else runner = createFallbackRunner();
  scene.add(runner.root);
  runner.setMode('run');
  if (xbot) obstacles.addPedestrians(createPedestrians(xbot, 5));
  renderer.compile(scene, camera);
  state.ready = true;
  startBtn.disabled = false;
  startBtn.textContent = 'Jack In';
});
