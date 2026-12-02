const KEY = 'neonDrift.leaderboard.v1';
const MAX_ENTRIES = 10;

export function loadScores() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function submitScore(name, score) {
  const scores = loadScores();
  const entry = { name: (name || 'AAA').slice(0, 3).toUpperCase(), score: Math.floor(score), ts: Date.now() };
  scores.push(entry);
  scores.sort((a, b) => b.score - a.score);
  const trimmed = scores.slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    /* storage unavailable, ignore */
  }
  return trimmed;
}

export function bestScore() {
  const scores = loadScores();
  return scores.length ? scores[0].score : 0;
}
