// CHAINWORD engine: seeded RNG, rack with aging tiles + wild vowel, chain validation, scoring.
import { WORD_LIST, WORD_SET } from './words.js';

export const RACK_SIZE = 7;
export const ROUND_SECONDS = 90;
export const MIN_WORD = 3;
export const TILE_LIFETIME = 6; // turns before an unused tile expires
const VOWELS = 'AEIOU';
// Letter bag weighted like English text so racks stay playable.
const BAG = 'EEEEEEEEAAAAIIIIOOOOUUUUNNNNRRRRTTTTLLLLSSSSDDDDGGGBBCCMMPPFFHHVVWWYYKJXQZ';

export function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function drawLetter(rng) {
  return BAG[Math.floor(rng() * BAG.length)];
}

export function makeTile(rng) {
  return { letter: drawLetter(rng), age: 0, wild: false };
}

export function createGame(seed) {
  const rng = createRng(seed);
  const state = {
    rng,
    rack: [],
    history: [],
    score: 0,
    chain: 0,
    longestChain: 0,
    bestWord: '',
    bestWordScore: 0,
    timeLeft: ROUND_SECONDS,
    over: false,
  };
  for (let i = 0; i < RACK_SIZE; i++) state.rack.push(makeTile(rng));
  ensureVowels(state);
  return state;
}

function ensureVowels(state) {
  const vowels = state.rack.filter((t) => VOWELS.includes(t.letter)).length;
  if (vowels >= 2) return;
  for (let i = 0; i < state.rack.length && state.rack.filter((t) => VOWELS.includes(t.letter)).length < 2; i++) {
    if (!VOWELS.includes(state.rack[i].letter)) state.rack[i].letter = VOWELS[Math.floor(state.rng() * 5)];
  }
}

export function requiredStart(state) {
  if (state.history.length === 0) return null;
  const last = state.history[state.history.length - 1];
  return last[last.length - 1];
}

// Can `word` be built from rack tiles? Wild tiles stand for any vowel. Returns used indexes or null.
export function matchRack(state, word) {
  const used = new Array(state.rack.length).fill(false);
  const picks = [];
  for (const ch of word) {
    let idx = -1;
    for (let i = 0; i < state.rack.length; i++) {
      if (!used[i] && !state.rack[i].wild && state.rack[i].letter === ch) { idx = i; break; }
    }
    if (idx === -1 && VOWELS.includes(ch)) {
      for (let i = 0; i < state.rack.length; i++) {
        if (!used[i] && state.rack[i].wild) { idx = i; break; }
      }
    }
    if (idx === -1) return null;
    used[idx] = true;
    picks.push(idx);
  }
  return picks;
}

export function validateWord(state, raw) {
  const word = (raw || '').toUpperCase().trim();
  if (word.length < MIN_WORD) return { ok: false, word, reason: `Too short — need at least ${MIN_WORD} letters.` };
  if (!/^[A-Z]+$/.test(word)) return { ok: false, word, reason: 'Letters only, please.' };
  const need = requiredStart(state);
  if (need && word[0] !== need) return { ok: false, word, reason: `Chain broken! Next word must start with “${need}”.` };
  if (state.history.includes(word)) return { ok: false, word, reason: 'Already played that word.' };
  if (!WORD_SET.has(word.toLowerCase())) return { ok: false, word, reason: `“${word}” isn't in the dictionary.` };
  const picks = matchRack(state, word);
  if (!picks) return { ok: false, word, reason: 'Those letters aren\'t in your rack.' };
  return { ok: true, word, picks };
}

export function scoreFor(word, chain) {
  return Math.round(word.length * 10 * (1 + chain * 0.5));
}

// Plays a validated word: scores it, ages unused tiles (expiring old ones), refills, grants wild every 3rd word.
export function playWord(state, check) {
  const points = scoreFor(check.word, state.chain);
  state.score += points;
  state.chain += 1;
  state.longestChain = Math.max(state.longestChain, state.chain);
  state.history.push(check.word);
  if (points > state.bestWordScore) { state.bestWordScore = points; state.bestWord = check.word; }

  const usedSet = new Set(check.picks);
  const events = [];
  state.rack = state.rack.map((tile, i) => {
    if (usedSet.has(i)) return makeTile(state.rng);
    const aged = { ...tile, age: tile.age + 1 };
    if (aged.age >= TILE_LIFETIME) { events.push(`Tile “${tile.wild ? '★' : tile.letter}” expired!`); return makeTile(state.rng); }
    return aged;
  });
  ensureVowels(state);
  if (state.history.length % 3 === 0) {
    const fresh = state.rack.findIndex((t) => !t.wild && t.age === 0);
    const target = fresh >= 0 ? fresh : state.rack.findIndex((t) => !t.wild);
    if (target >= 0) { state.rack[target] = { letter: '★', age: 0, wild: true }; events.push('★ Wild vowel! Gold tile = any vowel.'); }
  }
  return { points, events };
}

export function shuffleRack(state) {
  state.rack = state.rack.map(() => makeTile(state.rng));
  ensureVowels(state);
}

// No-moves rescue: if no dictionary word fits rack + chain, reshuffle free until one does.
export function ensurePlayable(state) {
  let tries = 0;
  while (!findPlayableWord(state) && tries < 60) { shuffleRack(state); tries++; }
  return tries > 0;
}

// Finds a playable word for the autopilot (real rules: dictionary + rack + chain). Longest first.
export function findPlayableWord(state) {
  const need = requiredStart(state);
  let best = null;
  for (const w of WORD_LIST) {
    const word = w.toUpperCase();
    if (need && word[0] !== need) continue;
    if (state.history.includes(word)) continue;
    if (!matchRack(state, word)) continue;
    if (!best || word.length > best.length) best = word;
    if (best && best.length >= 6) break;
  }
  return best;
}
