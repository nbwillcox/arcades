import * as THREE from 'three';
import { loadScores, submitScore, bestScore } from './leaderboard.js';
import * as Audio from './audio.js';
import { resolveQuality, getGfxChoice, cycleGfxChoice } from './config.js';
import { settings, saveSettings, resetKeys, bindKey, actionFor, keyLabel, ACTIONS, FIXED_KEYS } from './settings.js';
import { makeTextures } from './textures.js';
import { buildEnvironment, DISTRICTS } from './environment.js';
import { createWeather } from './weather.js';
import { createObstacles, JUMP_TYPES, DODGE_TYPES, SLIDE_TYPES, POWER_TYPES } from './obstacles.js';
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
const STAND_HEIGHT = 1.75;
const SLIDE_HEIGHT = 0.9;
const SLIDE_TIME = 0.75;
const DISTRICT_LENGTH = 600;
const BASE_FOV = 58;
const ARCADE_URL = 'https://nbwillcox.github.io/arcades/';

const state = {
  ready: false,
  running: false,
  paused: false,
  dying: false,
  attract: true,
  lane: 1,
  targetX: 0,
  x: 0,
  y: 0,
  vy: 0,
  grounded: true,
  slide: 0,
  slideQueued: false,
  speed: BASE_SPEED,
  distance: 0,
  startDistance: 0,
  nextSpawn: 0,
  points: 0,
  shards: 0,
  combo: 0,
  comboTimer: 0,
  bestCombo: 0,
  magnet: 0,
  double: 0,
  shield: false,
  invuln: 0,
  district: 0,
  rowsSincePower: 0,
};
const speed01 = () => (state.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
const score = () => Math.floor(state.points);
const runDistance = () => state.distance - state.startDistance;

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
const clock = new THREE.Clock();
let time = 0;

let audioOn = false;
Audio.setVolumes(settings.music, settings.sfx);
const tex = makeTextures();
const env = buildEnvironment({ scene, renderer, quality, tex });
const weather = createWeather({
  scene,
  quality,
  onThunder: () => {
    if (audioOn && !state.paused) setTimeout(Audio.playThunder, 500);
  },
});
const obstacles = createObstacles({ scene, tex, registerWet: env.registerWet });
env.addProps(obstacles.buildStatic);
const fx = createPostFX(renderer, scene, camera, quality);
let runner = null;
let flash = 0;

// spray kicked up from the heels while sliding
const spray = Array.from({ length: 12 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.puff, color: 0xaab6cc, transparent: true, opacity: 0, depthWrite: false }));
  s.visible = false;
  s.userData.life = 0;
  scene.add(s);
  return s;
});
let sprayTimer = 0;
function updateSpray(dt, speed) {
  sprayTimer -= dt;
  if (state.slide > 0 && sprayTimer <= 0) {
    sprayTimer = 0.035;
    const s = spray.find((p) => !p.visible);
    if (s) {
      s.visible = true;
      s.userData.life = 1;
      s.position.set(state.x + (Math.random() - 0.5) * 0.5, 0.12, -0.7);
    }
  }
  for (const s of spray) {
    if (!s.visible) continue;
    s.userData.life -= dt * 2.6;
    s.position.z += speed * dt * 0.55;
    s.position.y += dt * 1.1;
    s.scale.setScalar(0.35 + (1 - s.userData.life) * 1.3);
    s.material.opacity = Math.max(0, s.userData.life) * (0.25 + 0.3 * weather.state.wet);
    if (s.userData.life <= 0) s.visible = false;
  }
}

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const hudScore = $('hudScore');
const hudSpeed = $('hudSpeed');
const startScreen = $('startScreen');
const gameOverScreen = $('gameOverScreen');
const pauseScreen = $('pauseScreen');
const panels = { main: $('pauseMain'), settings: $('settingsPanel'), controls: $('controlsPanel') };
const startBtn = $('startBtn');
const saveBtn = $('submitScoreBtn');
const nameInput = $('nameInput');
const pauseBtn = $('pauseBtn');
const chips = $('chips');
const isHidden = (el) => el.classList.contains('hidden');
const gameOverVisible = () => !isHidden(gameOverScreen);

function renderLeaderboard(target, highlightTs) {
  const scores = loadScores();
  target.innerHTML = '';
  target.style.display = scores.length ? '' : 'none';
  scores.forEach((entry, i) => {
    const li = document.createElement('li');
    if (entry.ts === highlightTs) li.classList.add('me');
    [`#${i + 1}`, entry.name, entry.score].forEach((text, k) => {
      const span = document.createElement('span');
      if (k === 0) span.className = 'rank';
      span.textContent = text;
      li.appendChild(span);
    });
    target.appendChild(li);
  });
}

let chipText = '';
function updateHud() {
  hudScore.textContent = score();
  hudSpeed.textContent = `${Math.round(state.speed * 3.6)} KM/H`;
  const parts = [];
  if (state.shield) parts.push('SHIELD');
  if (state.magnet > 0) parts.push(`MAGNET ${Math.ceil(state.magnet)}`);
  if (state.double > 0) parts.push(`x2 ${Math.ceil(state.double)}`);
  if (state.combo > 1) parts.push(`COMBO x${state.combo}`);
  const text = parts.join('|');
  if (text === chipText) return;
  chipText = text;
  chips.innerHTML = '';
  for (const p of parts) {
    const el = document.createElement('span');
    el.className = 'chip';
    el.textContent = p;
    chips.appendChild(el);
  }
}
const refreshBest = () => ($('hudBest').textContent = `BEST: ${bestScore()}`);

function popup(id, text, ms) {
  const el = $(id);
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}
const toast = (text) => popup('toast', text, 900);
const banner = (text) => popup('banner', text, 2600);

// ---------- arcade ----------
const arcade = (() => {
  try {
    return window.parent !== window && window.parent.ARCADE ? window.parent.ARCADE : null;
  } catch {
    return null;
  }
})();
function backToArcade() {
  if (arcade) arcade.exitGame();
  else window.location.href = ARCADE_URL;
}
document.querySelectorAll('[data-arcade]').forEach((b) => b.addEventListener('click', backToArcade));

// ---------- pause, settings, controls ----------
let rebinding = null;

function showPanel(name) {
  pauseScreen.classList.remove('hidden');
  for (const k of Object.keys(panels)) panels[k].classList.toggle('hidden', k !== name);
}

function closePanel() {
  rebinding = null;
  if (state.paused) showPanel('main');
  else pauseScreen.classList.add('hidden');
}

function pause() {
  if (!state.running || state.paused) return;
  state.paused = true;
  Audio.stopMusic();
  Audio.setRain(0);
  pauseBtn.classList.add('hidden');
  showPanel('main');
}

function resume() {
  if (!state.paused) return;
  state.paused = false;
  pauseScreen.classList.add('hidden');
  pauseBtn.classList.remove('hidden');
  Audio.startMusic();
  clock.getDelta();
}

document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => showPanel(b.dataset.open)));
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', closePanel));
$('resumeBtn').addEventListener('click', resume);
$('restartBtn').addEventListener('click', () => {
  state.paused = false;
  state.running = false;
  pauseScreen.classList.add('hidden');
  startGame();
});
pauseBtn.addEventListener('click', pause);
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

const musicVol = $('musicVol');
const sfxVol = $('sfxVol');
musicVol.value = settings.music;
sfxVol.value = settings.sfx;
function onVolume() {
  settings.music = Number(musicVol.value);
  settings.sfx = Number(sfxVol.value);
  Audio.setVolumes(settings.music, settings.sfx);
  saveSettings();
}
musicVol.addEventListener('input', onVolume);
sfxVol.addEventListener('input', onVolume);

function bindToggle(id, key) {
  const btn = $(id);
  const paint = () => (btn.textContent = settings[key] ? 'ON' : 'OFF');
  paint();
  btn.addEventListener('click', () => {
    settings[key] = !settings[key];
    saveSettings();
    paint();
  });
}
bindToggle('blurBtn', 'blur');
bindToggle('shakeBtn', 'shake');

const gfxBtn = $('gfxBtn');
const gfxChoice = getGfxChoice();
gfxBtn.textContent = (gfxChoice === 'auto' ? `AUTO (${quality.name})` : gfxChoice).toUpperCase();
gfxBtn.addEventListener('click', () => {
  const next = cycleGfxChoice();
  // a tier change rebuilds the renderer; mid-run or inside a host frame it waits for the next launch
  if (window.parent !== window || state.paused) gfxBtn.textContent = `${next} (NEXT LAUNCH)`.toUpperCase();
  else window.location.reload();
});

const ACTION_NAMES = { left: 'MOVE LEFT', right: 'MOVE RIGHT', jump: 'JUMP', slide: 'SLIDE', pause: 'PAUSE' };
function renderBindings() {
  const list = $('bindList');
  list.innerHTML = '';
  for (const action of ACTIONS) {
    const row = document.createElement('div');
    row.className = 'field';
    const label = document.createElement('span');
    label.textContent = ACTION_NAMES[action];
    const alt = document.createElement('small');
    alt.textContent = `also ${FIXED_KEYS[action].map(keyLabel).join(' / ')}`;
    label.append(document.createElement('br'), alt);
    const btn = document.createElement('button');
    btn.className = 'btn small';
    btn.textContent = rebinding === action ? 'PRESS A KEY' : keyLabel(settings.keys[action]);
    btn.addEventListener('click', () => {
      rebinding = action;
      renderBindings();
    });
    row.append(label, btn);
    list.appendChild(row);
  }
}
renderBindings();
$('resetKeysBtn').addEventListener('click', () => {
  resetKeys();
  rebinding = null;
  renderBindings();
});

// ---------- actions ----------
function tryChangeLane(dir) {
  if (!state.running || state.paused) return;
  const next = Math.min(2, Math.max(0, state.lane + dir));
  if (next === state.lane) return;
  state.lane = next;
  state.targetX = LANES[next];
  Audio.playSwitch();
}

function endSlide() {
  if (state.slide <= 0) return;
  state.slide = 0;
  runner.endSlide();
}

function tryJump() {
  if (!state.running || state.paused || !state.grounded) return;
  endSlide();
  state.vy = JUMP_VELOCITY;
  state.grounded = false;
  state.slideQueued = false;
  runner.jump();
  Audio.playJump();
}

function beginSlide() {
  state.slide = SLIDE_TIME;
  state.slideQueued = false;
  runner.slide();
  Audio.playSlide();
}

// in the air, slide slams the runner down and starts the slide on landing
function trySlide() {
  if (!state.running || state.paused) return;
  if (!state.grounded) {
    state.vy = Math.min(state.vy, -18);
    state.slideQueued = true;
  } else if (state.slide <= 0) beginSlide();
}

// ---------- obstacle rows ----------
function place(category, lane, z) {
  let types = category === 'jump' ? JUMP_TYPES : category === 'dodge' ? DODGE_TYPES : SLIDE_TYPES;
  if (category === 'any') {
    const r = Math.random();
    types = r < 0.45 ? JUMP_TYPES : r < 0.75 ? DODGE_TYPES : SLIDE_TYPES;
  }
  for (const type of [...types].sort(() => Math.random() - 0.5)) {
    const o = obstacles.spawn(type, LANES[lane], z);
    if (o) return o;
  }
  return null;
}

// every row leaves at least one lane that is clear, jumpable or slidable
function spawnRow(z) {
  const t = speed01();
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const roll = Math.random();
  let plan;
  if (roll < 0.55 - t * 0.25) plan = [[lanes[0], 'any']];
  else if (roll < 0.9 - t * 0.12) plan = [[lanes[0], 'any'], [lanes[1], 'any']];
  else plan = [[lanes[0], 'dodge'], [lanes[1], 'any'], [lanes[2], Math.random() < 0.6 ? 'jump' : 'slide']];

  const placed = [null, null, null];
  for (const [lane, category] of plan) placed[lane] = place(category, lane, z);

  state.rowsSincePower++;
  placed.forEach((o, lane) => {
    const x = LANES[lane];
    if (!o) {
      if (state.rowsSincePower > 9 && Math.random() < 0.35) {
        state.rowsSincePower = 0;
        obstacles.spawnPower(POWER_TYPES[(Math.random() * POWER_TYPES.length) | 0], x, z);
      } else if (Math.random() < 0.55) {
        for (let k = 0; k < 4; k++) obstacles.spawnShard(x, 1.0, z - 3 + k * 2.2);
      }
    } else if (o.userData.jumpable && Math.random() < 0.4) {
      for (let k = -2; k <= 2; k++) obstacles.spawnShard(x, 1.2 + 1.1 * (1 - (k * k) / 4) + o.userData.top * 0.3, z + k * 1.6);
    } else if (o.userData.slidable && Math.random() < 0.5) {
      for (let k = -1; k <= 1; k++) obstacles.spawnShard(x, 0.5, z + k * 1.8);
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
  if (performance.now() >= quickStartAt && isHidden(pauseScreen)) startGame();
};

function startGame() {
  if (!state.ready || state.running || state.dying) return;
  Audio.unlockAudio();
  audioOn = true;
  obstacles.clear();
  Object.assign(state, {
    running: true,
    paused: false,
    attract: false,
    lane: 1,
    targetX: 0,
    x: 0,
    y: 0,
    vy: 0,
    grounded: true,
    slide: 0,
    slideQueued: false,
    speed: BASE_SPEED,
    startDistance: state.distance,
    nextSpawn: state.distance + 42,
    points: 0,
    shards: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    magnet: 0,
    double: 0,
    shield: false,
    invuln: 0,
    district: 0,
    rowsSincePower: 0,
  });
  runner.reset();
  runner.setMode('run');
  fillRoad();
  startScreen.classList.add('hidden');
  gameOverScreen.classList.add('hidden');
  pauseBtn.classList.remove('hidden');
  Audio.startMusic();
  banner(`SECTOR 1 // ${DISTRICTS[0].name}`);
  updateHud();
}

function crash() {
  state.running = false;
  state.dying = true;
  state.slide = 0;
  pauseBtn.classList.add('hidden');
  runner.die();
  Audio.stopMusic();
  Audio.playCrash();
  cam.shake = 1;
  flash = 0.8;
  setTimeout(() => {
    state.dying = false;
    quickStartAt = performance.now() + 700;
    $('finalScore').textContent = score();
    $('runStats').textContent = `${Math.floor(runDistance())} M  ·  ${state.shards} SHARDS  ·  BEST COMBO x${state.bestCombo}`;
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
  if (rebinding) {
    e.preventDefault();
    if (e.code !== 'Escape') bindKey(rebinding, e.code);
    rebinding = null;
    renderBindings();
    return;
  }
  if (document.activeElement === nameInput) return;
  const action = actionFor(e.code);
  if (action || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;

  if (!isHidden(pauseScreen)) {
    if (action === 'pause') {
      if (state.paused && !isHidden(panels.main)) resume();
      else closePanel();
    }
    return;
  }
  if (!state.running) {
    if (action === 'jump' || e.code === 'Enter') quickStart();
    return;
  }
  if (action === 'left') tryChangeLane(-1);
  else if (action === 'right') tryChangeLane(1);
  else if (action === 'jump') tryJump();
  else if (action === 'slide') trySlide();
  else if (action === 'pause') pause();
});

let padLaneCooldown = 0;
const padPrev = { a: false, b: false, start: false };
function pollGamepad(dt) {
  const pad = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find((p) => p && p.connected);
  if (!pad) return;
  const btn = (i) => !!pad.buttons[i]?.pressed;
  const a = btn(0);
  const b = btn(1) || btn(13) || (pad.axes[1] || 0) > 0.6;
  const start = btn(9);
  if (start && !padPrev.start) {
    if (state.paused) resume();
    else if (state.running) pause();
    else quickStart();
  }
  if (!state.paused) {
    padLaneCooldown -= dt;
    const x = pad.axes[0] || 0;
    if (padLaneCooldown <= 0) {
      const dir = x < -0.5 || btn(14) ? -1 : x > 0.5 || btn(15) ? 1 : 0;
      if (dir) {
        tryChangeLane(dir);
        padLaneCooldown = 0.2;
      }
    }
    if (a && !padPrev.a) {
      if (state.running) tryJump();
      else if (document.activeElement !== nameInput) quickStart();
    }
    if (b && !padPrev.b) trySlide();
  } else if (btn(1) && !padPrev.b) {
    resume();
  }
  padPrev.a = a;
  padPrev.b = b;
  padPrev.start = start;
}

const touchControls = $('touchControls');
if (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) touchControls.classList.add('active');

// Thumb joystick. Touch anywhere in the lower area and the stick re-centres under the thumb; each
// push past the threshold fires once (left / right lane, up jump, down slide) and re-arms near centre.
const stick = $('stick');
const knob = $('knob');
const STICK_RANGE = 44;
const STICK_FIRE = 24;
const STICK_REARM = 11;
const joy = { id: null, ox: 0, oy: 0, armedX: true, armedY: true };

function stickMove(t) {
  let dx = t.clientX - joy.ox;
  let dy = t.clientY - joy.oy;
  const len = Math.hypot(dx, dy);
  if (len > STICK_RANGE) {
    dx *= STICK_RANGE / len;
    dy *= STICK_RANGE / len;
  }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  if (Math.abs(dx) < STICK_REARM) joy.armedX = true;
  if (Math.abs(dy) < STICK_REARM) joy.armedY = true;
  if (joy.armedX && Math.abs(dx) > STICK_FIRE && Math.abs(dx) >= Math.abs(dy)) {
    joy.armedX = false;
    tryChangeLane(dx > 0 ? 1 : -1);
  } else if (joy.armedY && Math.abs(dy) > STICK_FIRE && Math.abs(dy) > Math.abs(dx)) {
    joy.armedY = false;
    if (dy < 0) tryJump();
    else trySlide();
  }
}

function stickRelease() {
  joy.id = null;
  stick.classList.remove('held');
  stick.style.left = '';
  stick.style.bottom = '';
  knob.style.transform = '';
}

touchControls.addEventListener(
  'touchstart',
  (e) => {
    e.preventDefault();
    if (joy.id !== null) return;
    const t = e.changedTouches[0];
    const box = touchControls.getBoundingClientRect();
    joy.id = t.identifier;
    joy.ox = Math.min(box.right - 64, Math.max(box.left + 64, t.clientX));
    joy.oy = Math.min(box.bottom - 64, Math.max(box.top + 64, t.clientY));
    joy.armedX = true;
    joy.armedY = true;
    stick.classList.add('held');
    stick.style.left = `${joy.ox - box.left}px`;
    stick.style.bottom = `${box.bottom - joy.oy - 60}px`;
    stickMove(t);
  },
  { passive: false }
);
touchControls.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joy.id) stickMove(t);
  },
  { passive: false }
);
for (const type of ['touchend', 'touchcancel']) {
  touchControls.addEventListener(type, (e) => {
    for (const t of e.changedTouches) if (t.identifier === joy.id) stickRelease();
  });
}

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
  else if (dy > 40) trySlide();
  swipeX = null;
});

// ---------- simulation ----------
const mult = () => (state.double > 0 ? 2 : 1);
const magnetTarget = { x: 0, y: 0 };

function onClear() {
  state.combo++;
  state.comboTimer = 4;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  const bonus = 20 * Math.min(state.combo, 5) * mult();
  state.points += bonus;
  toast(state.combo > 1 ? `COMBO x${state.combo}  +${bonus}` : `CLEAR  +${bonus}`);
}

function checkObstacles() {
  const top = state.y + (state.slide > 0 ? SLIDE_HEIGHT : STAND_HEIGHT);
  let hit = null;
  for (const o of obstacles.active) {
    const u = o.userData;
    if (u.cleared) continue;
    const sameLane = Math.abs(o.position.x - state.x) <= u.halfW + PLAYER_HALF_W;
    const reach = u.halfD + PLAYER_HALF_D;
    // swept test: the obstacle travelled from prevZ to z this frame
    const overlapsZ = o.position.z >= -reach && u.prevZ <= reach;
    if (sameLane && overlapsZ && state.y < u.top - 0.22 && top > (u.bottom || 0)) hit = o;
    else if (o.position.z > reach) {
      // passed without a hit: going over or under it in the same lane counts as a clear
      u.cleared = true;
      if (sameLane) onClear();
    }
  }
  if (!hit || state.invuln > 0) return;
  if (state.shield) {
    state.shield = false;
    state.invuln = 1;
    obstacles.dismiss(hit);
    cam.shake = 0.7;
    flash = 0.45;
    Audio.playCrash();
    toast('SHIELD BROKEN');
  } else crash();
}

function collectPickups() {
  for (let i = obstacles.shards.length - 1; i >= 0; i--) {
    const s = obstacles.shards[i].position;
    if (Math.abs(s.z) < 0.9 && Math.abs(s.x - state.x) < 0.9 && Math.abs(s.y - (state.y + 0.95)) < 1.15) {
      obstacles.collectShard(i);
      state.shards++;
      state.points += 10 * mult();
      Audio.playPickup();
    }
  }
  for (let i = obstacles.powers.length - 1; i >= 0; i--) {
    const p = obstacles.powers[i];
    if (Math.abs(p.position.z) < 1 && Math.abs(p.position.x - state.x) < 1 && state.y < 1.6) {
      const type = p.userData.type;
      obstacles.collectPower(i);
      if (type === 'magnet') state.magnet = 8;
      else if (type === 'double') state.double = 10;
      else state.shield = true;
      Audio.playPower();
      toast(type === 'double' ? 'DOUBLE SCORE' : type.toUpperCase());
    }
  }
}

function stepGame(dt) {
  state.speed = Math.min(MAX_SPEED, state.speed + ACCEL * dt);
  state.distance += state.speed * dt;
  state.points += state.speed * dt * mult();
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
      if (state.slideQueued) beginSlide();
    }
  }
  if (state.slide > 0 && state.slide - dt <= 0) endSlide();
  else if (state.slide > 0) state.slide -= dt;

  state.magnet = Math.max(0, state.magnet - dt);
  state.double = Math.max(0, state.double - dt);
  state.invuln = Math.max(0, state.invuln - dt);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  const district = Math.floor(runDistance() / DISTRICT_LENGTH);
  if (district !== state.district) {
    state.district = district;
    state.points += 250 * mult();
    banner(`SECTOR ${district + 1} // ${DISTRICTS[district % DISTRICTS.length].name}  +${250 * mult()}`);
  }

  fillRoad();
  magnetTarget.x = state.x;
  magnetTarget.y = state.y + 1;
  obstacles.update(dt, time, state.speed * dt, cam.x, state.magnet > 0 ? magnetTarget : null);
  collectPickups();
  checkObstacles();
  Audio.setMusicIntensity(speed01());
  updateHud();
}

function updateCamera(dt, t) {
  cam.x += (state.x - cam.x) * (1 - Math.exp(-dt * 16));
  const low = state.slide > 0 ? 0.55 : 0;
  cam.y += (2.9 + state.y * 0.45 - low - cam.y) * (1 - Math.exp(-dt * 9));
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  const s = settings.shake ? cam.shake * cam.shake * 0.25 : 0;
  // after a crash the camera lifts and tips down so the fallen runner stays in frame
  const down = state.dying || gameOverVisible() ? 1 : 0;
  cam.fall += (down - cam.fall) * (1 - Math.exp(-dt * 5));
  const f = cam.fall;
  camera.position.set(cam.x + (Math.random() - 0.5) * s, cam.y + (Math.random() - 0.5) * s + 1.3 * f, 4.9 + 1.4 * f);
  camera.lookAt(cam.x, 1.15 + state.y * 0.35 - low * 0.5 - 0.7 * f, -10 + 10.5 * f);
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

function frame() {
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  pollGamepad(dt);
  // paused: keep the last frame on screen and draw nothing (saves battery on phones)
  if (state.paused) return;
  time += dt;

  let runSpeed = 0;
  if (state.running) {
    stepGame(dt);
    runSpeed = state.speed;
  } else if (state.attract) {
    runSpeed = ATTRACT_SPEED;
    state.distance += runSpeed * dt;
    obstacles.update(dt, time, runSpeed * dt, cam.x, null);
  } else {
    obstacles.update(dt, time, 0, cam.x, null);
  }
  const t = state.running ? speed01() : 0;

  const pixelAngle = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (window.innerHeight * pixelRatio);
  weather.update(dt, time, state.distance, cam.x, runSpeed, pixelAngle);
  env.update(dt, time, state.distance, weather.state, state.attract ? 0 : runDistance() / DISTRICT_LENGTH);
  if (audioOn) Audio.setRain(state.running ? weather.state.rain : weather.state.rain * 0.4);

  if (runner) {
    runner.root.position.x = state.x;
    if (!state.dying && !gameOverVisible()) runner.root.position.y = state.y;
    // blink while the broken shield's grace period lasts
    runner.root.visible = state.invuln <= 0 || Math.sin(time * 40) > 0;
    runner.setWet(weather.state.rain);
    runner.update(dt, { speed01: t, jog: state.attract, grounded: state.grounded, vy: state.vy, lateral: state.targetX - state.x });
  }

  updateSpray(dt, runSpeed);
  updateCamera(dt, t);
  flash = Math.max(0, flash - dt * 2.5);
  fx.lens.uTime.value = time;
  fx.lens.uFlash.value = flash;
  fx.lens.uBlur.value = runSpeed > 0 && settings.blur ? 0.015 + 0.07 * t : 0;

  if (quality.shadows) renderer.shadowMap.needsUpdate = true;
  env.renderReflection(camera);
  fx.composer.render(dt);
  if (state.running) adaptResolution(rawDt);
}

renderLeaderboard($('leaderboardStart'), null);
refreshBest();
updateHud();
applySize();
frame();

loadModels().then(({ soldier, xbot }) => {
  const onStep = () => {
    if (state.running && state.grounded && state.slide <= 0) Audio.playStep(weather.state.wet);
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
