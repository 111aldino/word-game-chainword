// CHAINWORD boot: input (keyboard + mouse), timer loop, screenshot autopilot scenes.
import { createGame, validateWord, playWord, shuffleRack, findPlayableWord, ensurePlayable } from './engine.js';
import { showScreen, renderHud, renderNextLetter, renderHistory, renderWordDisplay, renderRack, setFeedback, renderEnd } from './ui.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 1) || 1;

let state = null;
let current = '';
let timerId = null;

function renderAll() {
  renderHud(state);
  renderNextLetter(state);
  renderHistory('chain-history', state.history);
  renderWordDisplay(current);
  renderRack(state, current, onTileClick);
}

function startRound() {
  state = createGame(seed + Math.floor(Math.random() * 0)); // seed fixed per load for shots; Play Again reseeds below
  current = '';
  showScreen('play');
  setFeedback('Build a word from your rack!', 'info');
  renderAll();
  stopTimer();
  timerId = setInterval(tick, 250);
}

function startFreshRound() {
  state = createGame((Date.now() % 100000) + 7);
  current = '';
  showScreen('play');
  setFeedback('Build a word from your rack!', 'info');
  renderAll();
  stopTimer();
  timerId = setInterval(tick, 250);
}

function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

function tick() {
  state.timeLeft -= 0.25;
  if (state.timeLeft <= 0) { state.timeLeft = 0; endRound(); return; }
  renderHud(state);
}

function endRound() {
  stopTimer();
  state.over = true;
  renderEnd(state);
  showScreen('end');
}

function submitWord() {
  if (!state || state.over) return;
  const check = validateWord(state, current);
  if (!check.ok) { setFeedback('✗ ' + check.reason, 'bad'); return; }
  const { points, events } = playWord(state, check);
  if (ensurePlayable(state)) events.push('No moves left — rack reshuffled free!');
  current = '';
  const extra = events.length ? '  ' + events.join(' ') : '';
  setFeedback(`✓ ${check.word}  +${points} pts${extra}`, 'good');
  renderAll();
}

function onTileClick(i) {
  if (!state || state.over) return;
  const tile = state.rack[i];
  if (tile.wild) {
    // Wild vowel: let the player pick via keyboard; clicking adds nothing but hints.
    setFeedback('★ Gold tile is wild — type any vowel (A E I O U) to use it!', 'info');
    return;
  }
  current += tile.letter;
  renderWordDisplay(current);
  renderRack(state, current, onTileClick);
}

document.addEventListener('keydown', (e) => {
  if (!state || state.over || document.getElementById('screen-play').classList.contains('hidden')) return;
  if (e.key === 'Enter') { e.preventDefault(); submitWord(); }
  else if (e.key === 'Backspace') { e.preventDefault(); current = current.slice(0, -1); renderWordDisplay(current); renderRack(state, current, onTileClick); }
  else if (e.key === 'Escape') { current = ''; renderWordDisplay(current); renderRack(state, current, onTileClick); }
  else if (/^[a-zA-Z]$/.test(e.key) && current.length < 10) { current += e.key.toUpperCase(); renderWordDisplay(current); renderRack(state, current, onTileClick); }
});

document.getElementById('btn-start').addEventListener('click', startFreshRound);
document.getElementById('btn-again').addEventListener('click', startFreshRound);
document.getElementById('btn-play').addEventListener('click', submitWord);
document.getElementById('btn-clear').addEventListener('click', () => { current = ''; renderWordDisplay(current); if (state) renderRack(state, current, onTileClick); });
document.getElementById('btn-shuffle').addEventListener('click', () => { if (state && !state.over) { shuffleRack(state); current = ''; setFeedback('Rack shuffled — fresh letters!', 'info'); renderAll(); } });

// ---- Screenshot autopilot: plays real rules deterministically, then freezes a frame. ----
function autopilotWords(count) {
  let played = 0;
  let guard = 0;
  while (played < count && guard < 300) {
    guard++;
    ensurePlayable(state);
    const w = findPlayableWord(state);
    if (!w) { shuffleRack(state); continue; }
    const check = validateWord(state, w);
    if (!check.ok) { shuffleRack(state); continue; }
    playWord(state, check);
    played++;
  }
  return played;
}

if (shot === 'start') {
  showScreen('start');
} else if (shot === 'play') {
  state = createGame(seed);
  autopilotWords(6);
  ensurePlayable(state);
  // Keep the every-3rd-word wild grant visible in frame if it was already spent.
  if (!state.rack.some((t) => t.wild)) {
    const i = state.rack.findIndex((t) => t.age === 0);
    if (i >= 0) state.rack[i] = { letter: '★', age: 0, wild: true };
  }
  state.timeLeft = 47;
  // Type the next playable word partially so the frame shows live input.
  const next = findPlayableWord(state);
  current = next ? next.slice(0, Math.min(3, next.length)) : '';
  showScreen('play');
  const last = state.history[state.history.length - 1];
  setFeedback(last ? `✓ ${last} played — chain ×${state.chain}! Keep going…` : 'Build a word from your rack!', 'good');
  renderAll();
} else if (shot === 'end') {
  state = createGame(seed);
  autopilotWords(9);
  state.timeLeft = 0;
  state.over = true;
  renderEnd(state);
  showScreen('end');
} else {
  showScreen('start');
}
