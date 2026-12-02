// CHAINWORD rendering: screens, HUD, rack tiles, chain history, feedback.
import { TILE_LIFETIME, requiredStart } from './engine.js';

const $ = (id) => document.getElementById(id);

export function showScreen(name) {
  for (const s of ['start', 'play', 'end']) {
    $('screen-' + s).classList.toggle('hidden', s !== name);
  }
}

export function renderHud(state) {
  $('hud-score').textContent = String(state.score);
  $('hud-time').textContent = String(Math.max(0, Math.ceil(state.timeLeft)));
  $('hud-chain').textContent = '×' + state.chain;
  $('hud-words').textContent = String(state.history.length);
  const fill = $('timebar-fill');
  fill.style.width = Math.max(0, (state.timeLeft / 90) * 100) + '%';
  fill.classList.toggle('low', state.timeLeft <= 15);
}

export function renderNextLetter(state) {
  const need = requiredStart(state);
  $('next-letter').innerHTML = need
    ? `Next word must start with: <b>${need}</b>`
    : 'First word: any start letter!';
}

export function renderHistory(elId, history) {
  const el = $(elId);
  el.innerHTML = '';
  history.forEach((w, i) => {
    if (i > 0) { const a = document.createElement('span'); a.className = 'chain-arrow'; a.textContent = '→'; el.appendChild(a); }
    const s = document.createElement('span');
    s.className = 'chain-word';
    s.textContent = w;
    el.appendChild(s);
  });
}

export function renderWordDisplay(current) {
  const el = $('word-display');
  if (!current) {
    el.innerHTML = '<span class="placeholder">type or click letters…</span>';
  } else {
    el.textContent = current;
  }
}

export function renderRack(state, current, onTile) {
  const rackEl = $('rack');
  rackEl.innerHTML = '';
  // Mark tiles already consumed by the typed word (display only).
  const remaining = current.split('');
  const usedFlags = state.rack.map((tile) => {
    const i = remaining.indexOf(tile.wild ? '★' : tile.letter);
    if (i >= 0) { remaining.splice(i, 1); return true; }
    return false;
  });
  state.rack.forEach((tile, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile' + (tile.wild ? ' wild' : '') + (usedFlags[i] ? ' used' : '') + (!tile.wild && tile.age >= TILE_LIFETIME - 2 ? ' fading' : '');
    b.dataset.index = String(i);
    const letter = document.createElement('span');
    letter.textContent = tile.wild ? '★' : tile.letter;
    b.appendChild(letter);
    if (tile.wild) { const t = document.createElement('span'); t.className = 'wild-tag'; t.textContent = 'WILD'; b.appendChild(t); }
    const age = document.createElement('span');
    age.className = 'age';
    age.textContent = '●'.repeat(Math.max(0, TILE_LIFETIME - tile.age));
    b.appendChild(age);
    b.addEventListener('click', () => onTile(i));
    rackEl.appendChild(b);
  });
}

export function setFeedback(text, kind) {
  const el = $('feedback');
  el.textContent = text;
  el.className = 'feedback ' + (kind || '');
}

export function renderEnd(state) {
  $('end-score').textContent = String(state.score);
  $('end-words').textContent = String(state.history.length);
  $('end-chain').textContent = String(state.longestChain);
  $('end-best').textContent = state.bestWord || '—';
  renderHistory('end-history', state.history);
}
