import { chooseAIShot } from './ai.js';
import { CurlingAudio } from './audio.js';
import { MATCH, PHYSICS, TEAMS } from './constants.js';
import { attachInputHandlers } from './input.js';
import { stepPhysics } from './physics.js';
import { SheetRenderer } from './renderer.js';
import { applyShotPreset, getQueryConfig } from './shots.js';
import {
  createMatchState,
  deliverStone,
  finishTurnOrEnd,
  getTotalScore,
  getWeightLabel,
  startEnd,
} from './state.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = new SheetRenderer(canvas);
const audio = new CurlingAudio();

const ui = {
  modeLabel: document.getElementById('mode-label'),
  rowRed: document.getElementById('row-red'),
  rowYellow: document.getElementById('row-yellow'),
  hammerRed: document.getElementById('hammer-red'),
  hammerYellow: document.getElementById('hammer-yellow'),
  stonesRed: document.getElementById('stones-red'),
  stonesYellow: document.getElementById('stones-yellow'),
  totalRed: document.getElementById('total-red'),
  totalYellow: document.getElementById('total-yellow'),
  hudEnd: document.getElementById('hud-end'),
  hudTurn: document.getElementById('hud-turn'),
  btnSound: document.getElementById('btn-sound'),
  btnMode: document.getElementById('btn-mode'),
  btnRestart: document.getElementById('btn-restart'),
  titleOverlay: document.getElementById('title-overlay'),
  endOverlay: document.getElementById('end-overlay'),
  endBadge: document.getElementById('end-badge'),
  endTitle: document.getElementById('end-title'),
  endSubtitle: document.getElementById('end-subtitle'),
  endSummary: document.getElementById('end-stones-summary'),
  btnPlayAI: document.getElementById('btn-play-ai'),
  btnPlay2P: document.getElementById('btn-play-2p'),
  btnNextEnd: document.getElementById('btn-next-end'),
  weightSlider: document.getElementById('weight-slider'),
  weightReadout: document.getElementById('weight-readout'),
  btnSpinCCW: document.getElementById('btn-spin-ccw'),
  btnSpinCW: document.getElementById('btn-spin-cw'),
  aimReadout: document.getElementById('aim-readout'),
  btnThrow: document.getElementById('btn-throw'),
  btnSweep: document.getElementById('btn-sweep'),
  bannerToast: document.getElementById('banner-toast'),
};

const query = getQueryConfig();
let state = createMatchState('1p', query.seed);
let aiTimer = null;

function syncUI() {
  ui.modeLabel.textContent =
    state.mode === '1p' ? `1P vs AI · ${MATCH.ends}-End Match` : `2P Local · ${MATCH.ends}-End Match`;
  ui.btnMode.textContent = state.mode === '1p' ? '1P vs AI' : '2P Local';

  // End-by-end scoreboard cells
  const redCells = ui.rowRed.querySelectorAll('.end-cell');
  const yellowCells = ui.rowYellow.querySelectorAll('.end-cell');
  for (let i = 0; i < MATCH.ends; i++) {
    redCells[i].textContent = state.scores.red[i] === null ? '-' : String(state.scores.red[i]);
    yellowCells[i].textContent = state.scores.yellow[i] === null ? '-' : String(state.scores.yellow[i]);
  }
  ui.totalRed.textContent = String(getTotalScore(state.scores.red));
  ui.totalYellow.textContent = String(getTotalScore(state.scores.yellow));

  ui.hammerRed.classList.toggle('hidden', state.hammer !== 'red');
  ui.hammerYellow.classList.toggle('hidden', state.hammer !== 'yellow');

  renderPips(ui.stonesRed, 'red', state.stonesRemaining.red);
  renderPips(ui.stonesYellow, 'yellow', state.stonesRemaining.yellow);

  ui.hudEnd.textContent = `${state.end} / ${MATCH.ends}`;
  ui.hudTurn.textContent = TEAMS[state.currentTeam].name;
  ui.hudTurn.className = `meta-value ${state.currentTeam === 'red' ? 'red-text' : 'yellow-text'}`;

  ui.weightSlider.value = String(Math.round(state.weight));
  ui.weightSlider.disabled = state.phase !== 'aiming' || state.isAITurn;
  ui.weightReadout.textContent = `${Math.round(state.weight)}% · ${getWeightLabel(state.weight)}`;

  ui.btnSpinCCW.classList.toggle('active', state.curlDir === -1);
  ui.btnSpinCW.classList.toggle('active', state.curlDir === 1);

  const deg = (state.aimAngle * 180) / Math.PI;
  const side = Math.abs(deg) < 0.25 ? 'Center' : deg < 0 ? 'Left' : 'Right';
  ui.aimReadout.textContent = `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}° ${side}`;

  ui.btnThrow.classList.toggle('hidden', state.phase === 'sliding');
  ui.btnThrow.disabled = state.phase !== 'aiming' || state.isAITurn;
  ui.btnSweep.classList.toggle('hidden', state.phase !== 'sliding' || state.isAITurn);

  ui.titleOverlay.classList.toggle('hidden', state.phase !== 'title');
  const showEndModal = state.phase === 'scoring' || state.phase === 'gameover';
  ui.endOverlay.classList.toggle('hidden', !showEndModal);

  if (showEndModal && state.lastEndResult) {
    const { team, points, nextHammer } = state.lastEndResult;
    const redTot = getTotalScore(state.scores.red);
    const yellowTot = getTotalScore(state.scores.yellow);

    if (state.phase === 'gameover') {
      ui.endBadge.textContent = 'FINAL RESULT';
      if (redTot === yellowTot) ui.endTitle.textContent = `Draw Match (${redTot} – ${yellowTot})`;
      else ui.endTitle.textContent = `${redTot > yellowTot ? 'Crimson' : 'Glacier'} Wins ${Math.max(redTot, yellowTot)} – ${Math.min(redTot, yellowTot)}!`;
      ui.endSubtitle.textContent = 'Complete 4-end match finished.';
      ui.btnNextEnd.textContent = 'Play New Match';
    } else {
      ui.endBadge.textContent = `END ${state.end} COMPLETE`;
      ui.endTitle.textContent = team ? `${TEAMS[team].name} Scores ${points}!` : 'Blank End (0 – 0)';
      ui.endSubtitle.textContent = `${TEAMS[nextHammer].name} holds the Hammer for End ${state.end + 1}.`;
      ui.btnNextEnd.textContent = `Start End ${state.end + 1}`;
    }
    ui.endSummary.textContent = `Match Score: CRIMSON ${redTot}  —  GLACIER ${yellowTot}`;
  }

  if (state.banner) {
    ui.bannerToast.textContent = state.banner;
    ui.bannerToast.classList.remove('hidden');
  } else {
    ui.bannerToast.classList.add('hidden');
  }

  statusEl.textContent = `End ${state.end} of ${MATCH.ends}, ${TEAMS[state.currentTeam].name} turn, ${state.phase}`;
}

function renderPips(container, team, remaining) {
  container.innerHTML = '';
  for (let i = 0; i < MATCH.stonesPerTeam; i++) {
    const dot = document.createElement('span');
    dot.className = `pip ${team}${i >= remaining ? ' used' : ''}`;
    container.appendChild(dot);
  }
}

function scheduleAITurnIfNeeded() {
  if (aiTimer) {
    clearTimeout(aiTimer);
    aiTimer = null;
  }
  if (state.phase !== 'aiming' || !state.isAITurn || state.frozenShot) return;

  state.banner = 'GLACIER AI is reading the ice…';
  state.bannerTimer = 1.2;
  syncUI();

  aiTimer = setTimeout(() => {
    if (state.phase !== 'aiming' || !state.isAITurn) return;
    const plan = chooseAIShot(
      state.stones,
      'yellow',
      state.hammer === 'yellow',
      state.stonesRemaining.yellow,
      state.rng
    );
    state.aimAngle = plan.aimAngle;
    state.weight = plan.weight;
    state.curlDir = plan.curlDir;
    state.banner = `GLACIER AI: ${plan.intent}`;
    state.bannerTimer = 2.0;
    deliverStone(state);
    syncUI();
  }, 650);
}

function handleThrow() {
  if (deliverStone(state)) {
    syncUI();
  }
}

function startNewMatch(mode) {
  if (aiTimer) clearTimeout(aiTimer);
  state = createMatchState(mode, query.seed);
  state.frozenShot = false;
  startEnd(state);
  syncUI();
  scheduleAITurnIfNeeded();
}

// Wire DOM controls
ui.btnPlayAI.addEventListener('click', () => {
  audio.unlock();
  startNewMatch('1p');
});

ui.btnPlay2P.addEventListener('click', () => {
  audio.unlock();
  startNewMatch('2p');
});

ui.btnMode.addEventListener('click', () => {
  audio.unlock();
  startNewMatch(state.mode === '1p' ? '2p' : '1p');
});

ui.btnRestart.addEventListener('click', () => {
  audio.unlock();
  startNewMatch(state.mode);
});

ui.btnSound.addEventListener('click', () => {
  audio.unlock();
  audio.setEnabled(!audio.enabled);
  ui.btnSound.textContent = audio.enabled ? '🔊' : '🔇';
});

ui.weightSlider.addEventListener('input', (e) => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.weight = Number(e.target.value);
  syncUI();
});

ui.btnSpinCCW.addEventListener('click', () => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.curlDir = -1;
  syncUI();
});

ui.btnSpinCW.addEventListener('click', () => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.curlDir = 1;
  syncUI();
});

ui.btnThrow.addEventListener('click', () => {
  audio.unlock();
  handleThrow();
});

ui.btnSweep.addEventListener('pointerdown', () => {
  audio.unlock();
  if (state.phase === 'sliding' && !state.isAITurn) state.sweeping = true;
});
window.addEventListener('pointerup', () => {
  if (state.sweeping && !state.frozenShot) state.sweeping = false;
});

ui.btnNextEnd.addEventListener('click', () => {
  audio.unlock();
  if (state.phase === 'gameover') {
    startNewMatch(state.mode);
  } else if (state.phase === 'scoring') {
    state.end++;
    startEnd(state);
    syncUI();
    scheduleAITurnIfNeeded();
  }
});

const pollKeys = attachInputHandlers({
  canvas,
  renderer,
  getState: () => state,
  onThrow: handleThrow,
  onSweepChange: (active) => {
    if (state.phase === 'sliding' && !state.isAITurn) {
      state.sweeping = active;
    }
  },
  onStateChange: syncUI,
  onUnlockAudio: () => audio.unlock(),
});

// Apply ?shot=start|play|end if present for deterministic screenshot capture
if (query.shot) {
  state.frozenShot = applyShotPreset(state, query.shot);
} else {
  // Interactive default opens on title menu
  applyShotPreset(state, 'start');
  state.frozenShot = false;
}
syncUI();

let lastTime = performance.now();
let accumulator = 0;

function tick(now) {
  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!state.frozenShot) {
    pollKeys(frameDt);

    if (state.bannerTimer > 0) {
      state.bannerTimer -= frameDt;
      if (state.bannerTimer <= 0) {
        state.banner = '';
        syncUI();
      }
    }

    if (state.phase === 'sliding') {
      accumulator += frameDt;
      let stillMoving = true;
      while (accumulator >= PHYSICS.dt) {
        stillMoving = stepPhysics(state.stones, PHYSICS.dt, {
          sweeping: state.sweeping,
          sweepPos: state.sweepPos,
          onCollision: (hit) => {
            audio.playCollision(hit.intensity);
            state.impacts.push({ x: hit.x, y: hit.y, life: 1.0 });
          },
        });
        accumulator -= PHYSICS.dt;
      }

      const active = state.stones.find((s) => s.id === state.activeStoneId);
      if (active && active.moving) {
        audio.updateSlide(Math.hypot(active.vx, active.vy));
        if (state.sweeping) {
          audio.playSweep();
          const lastPt = state.brushTrail[state.brushTrail.length - 1];
          if (!lastPt || Math.hypot(active.x - lastPt.x, active.y - lastPt.y) > 0.22) {
            state.brushTrail.push({ x: active.x, y: active.y, life: 1.0 });
          }
        }
      } else {
        audio.updateSlide(0);
      }

      if (!stillMoving) {
        audio.updateSlide(0);
        const outcome = finishTurnOrEnd(state);
        if (outcome === 'end_complete') {
          audio.playEndChime(state.lastEndResult ? state.lastEndResult.points : 0);
        }
        syncUI();
        scheduleAITurnIfNeeded();
      }
    }

    // Fade brush trail & impact rings
    for (const pt of state.brushTrail) pt.life = Math.max(0.15, pt.life - frameDt * 0.25);
    for (let i = state.impacts.length - 1; i >= 0; i--) {
      state.impacts[i].life -= frameDt * 2.4;
      if (state.impacts[i].life <= 0) state.impacts.splice(i, 1);
    }
  }

  renderer.render(state);
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
