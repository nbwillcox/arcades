const KEY = 'neonDrift.settings.v1';

export const ACTIONS = ['left', 'right', 'jump', 'slide', 'pause'];
const DEFAULT_KEYS = { left: 'KeyA', right: 'KeyD', jump: 'Space', slide: 'KeyS', pause: 'Escape' };
// always-on alternates, shown next to the rebindable key
export const FIXED_KEYS = { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], slide: ['ArrowDown'], pause: ['KeyP'] };

export const settings = { music: 0.7, sfx: 0.8, blur: true, shake: true, keys: { ...DEFAULT_KEYS } };

try {
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of ['music', 'sfx']) if (typeof saved[k] === 'number') settings[k] = Math.min(1, Math.max(0, saved[k]));
  for (const k of ['blur', 'shake']) if (typeof saved[k] === 'boolean') settings[k] = saved[k];
  for (const a of ACTIONS) if (saved.keys && typeof saved.keys[a] === 'string') settings.keys[a] = saved.keys[a];
} catch {
  /* keep defaults */
}

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable */
  }
}

export function resetKeys() {
  settings.keys = { ...DEFAULT_KEYS };
  saveSettings();
}

export function bindKey(action, code) {
  // a key can only drive one action
  for (const a of ACTIONS) if (a !== action && settings.keys[a] === code) settings.keys[a] = settings.keys[action];
  settings.keys[action] = code;
  saveSettings();
}

export function actionFor(code) {
  for (const a of ACTIONS) if (settings.keys[a] === code) return a;
  for (const a of ACTIONS) if (FIXED_KEYS[a].includes(code)) return a;
  return null;
}

export function keyLabel(code) {
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, 'Arrow ').replace('Escape', 'Esc').toUpperCase();
}
