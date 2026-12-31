// Alderwick Curling Hall bootstrap & fixed-timestep 120Hz simulation loop.

import { MATCH, PHYSICS } from './constants.js';
import { bindHudElements, buildPresetButtons, renderHud } from './hud-controller.js';
import { stepIcePhysics } from './ice-physics.js';
import { attachInputController } from './input-controller.js';
import {
  beginEnd,
  createMatchState,
  deliverStoneFromHack,
  registerImpactJuice,
  settleDeliveryOrEnd,
  updateSweepingState,
} from './match-state.js';
import { SheetRenderer } from './sheet-renderer.js';
import { applyShowcaseScenario, readLaunchQuery } from './showcase-scenarios.js';
import { CLUB_RINKS } from './rink-conditions-and-clubs.js';
import { planSkipShot } from './skip-ai.js';
import { compareSkipShotTradeoffs } from './skip-tactical-tradeoffs.js';
import { SoundEngine } from './sound-engine.js';

const canvas = document.getElementById('game');
const renderer = new SheetRenderer(canvas);
const sound = new SoundEngine();
const ui = bindHudElements();

const launch = readLaunchQuery();
let state = createMatchState('1p', launch.seed);
let aiTimerId = null;

function syncAllUI() {
  if (state.phase === 'aiming' && !state.frozenShot) {
    state.tacticalPlans = compareSkipShotTradeoffs(state);
  }
  renderHud(ui, state, (plan) => {
    if (state.phase !== 'aiming' || state.isAITurn) return;
    sound.unlock();
    state.aimAngle = plan.aimAngle;
    state.weight = plan.weight;
    state.curlDir = plan.curlDir;
    state.banner = `SKIP PLAN: ${plan.name.toUpperCase()}`;
    state.bannerSub = `${plan.weight}% · ${plan.curlDir < 0 ? 'Out-Turn' : 'In-Turn'} · ${plan.tradeoff}`;
    state.bannerTimer = 2.4;
    syncAllUI();
  });
}

function scheduleSkipAITurn() {
  if (aiTimerId) {
    clearTimeout(aiTimerId);
    aiTimerId = null;
  }
  if (state.phase !== 'aiming' || !state.isAITurn || state.frozenShot) return;

  state.banner = 'AMBER SKIP READING THE ICE…';
  state.bannerSub = 'Evaluating hammer, guards, and house geometry';
  state.bannerTimer = 1.4;
  syncAllUI();

  aiTimerId = setTimeout(() => {
    if (state.phase !== 'aiming' || !state.isAITurn) return;
    const plan = planSkipShot(
      state.stones,
      'yellow',
      state.hammer === 'yellow',
      state.stonesRemaining.yellow,
      state.stonesThrownInEnd,
      state.rng,
      true,
      state.rink
    );
    state.aimAngle = plan.aimAngle;
    state.weight = plan.weight;
    state.curlDir = plan.curlDir;
    state.banner = `AMBER SKIP: ${plan.intent.toUpperCase()}`;
    state.bannerSub = `${Math.round(plan.weight)}% · ${plan.curlDir < 0 ? 'Out-Turn' : 'In-Turn'}`;
    state.bannerTimer = 2.2;
    sound.playRelease();
    deliverStoneFromHack(state, plan.intent);
    syncAllUI();
  }, 620);
}

function handleDeliver() {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  sound.playRelease();
  if (deliverStoneFromHack(state)) {
    state.banner = '';
    state.bannerSub = '';
    syncAllUI();
  }
}

function handleToggleSkipHint() {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.showSkipHint = !state.showSkipHint;
  if (state.showSkipHint) {
    state.skipHint = planSkipShot(
      state.stones,
      state.currentTeam,
      state.hammer === state.currentTeam,
      state.stonesRemaining[state.currentTeam],
      state.stonesThrownInEnd,
      state.rng,
      false,
      state.rink
    );
    state.banner = `SKIP HINT: ${state.skipHint.intent.toUpperCase()}`;
    state.bannerSub = `Recommended ${Math.round(state.skipHint.weight)}% · ${state.skipHint.curlDir < 0 ? 'Out-Turn (Q)' : 'In-Turn (E)'}`;
    state.bannerTimer = 3.2;
  } else {
    state.skipHint = null;
  }
  syncAllUI();
}

function startNewMatch(mode, rinkId = state.rinkId || 'sheet3') {
  if (aiTimerId) clearTimeout(aiTimerId);
  state = createMatchState(mode, launch.seed, rinkId);
  state.frozenShot = false;
  beginEnd(state);
  syncAllUI();
  scheduleSkipAITurn();
}

// Wire quick weight preset buttons
buildPresetButtons(ui.presetButtonsWrap, (targetWeight) => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  sound.unlock();
  state.weight = targetWeight;
  syncAllUI();
});

// Wire top scoreboard & overlay controls
ui.btnPlayAI.addEventListener('click', () => {
  sound.unlock();
  startNewMatch('1p');
});

ui.btnPlay2P.addEventListener('click', () => {
  sound.unlock();
  startNewMatch('2p');
});

ui.btnRink.addEventListener('click', () => {
  sound.unlock();
  const idx = CLUB_RINKS.findIndex((r) => r.id === state.rinkId);
  const next = CLUB_RINKS[(idx + 1) % CLUB_RINKS.length];
  startNewMatch(state.mode, next.id);
});

ui.btnMode.addEventListener('click', () => {
  sound.unlock();
  startNewMatch(state.mode === '1p' ? '2p' : '1p');
});

ui.btnRestart.addEventListener('click', () => {
  sound.unlock();
  startNewMatch(state.mode);
});

ui.btnSound.addEventListener('click', () => {
  sound.unlock();
  sound.setEnabled(!sound.enabled);
  ui.btnSound.textContent = sound.enabled ? '🔊' : '🔇';
});

ui.btnSkipHint.addEventListener('click', () => {
  sound.unlock();
  handleToggleSkipHint();
});

ui.weightSlider.addEventListener('input', (e) => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.weight = Number(e.target.value);
  syncAllUI();
});

ui.btnSpinCCW.addEventListener('click', () => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.curlDir = -1;
  syncAllUI();
});

ui.btnSpinCW.addEventListener('click', () => {
  if (state.phase !== 'aiming' || state.isAITurn) return;
  state.curlDir = 1;
  syncAllUI();
});

ui.btnDeliver.addEventListener('click', () => {
  sound.unlock();
  handleDeliver();
});

ui.btnSweep.addEventListener('pointerdown', () => {
  sound.unlock();
  if (state.phase === 'sliding' && !state.isAITurn) {
    state.sweeping = true;
    syncAllUI();
  }
});

window.addEventListener('pointerup', () => {
  if (state.sweeping && !state.frozenShot) {
    state.sweeping = false;
    syncAllUI();
  }
});

ui.btnNextEnd.addEventListener('click', () => {
  sound.unlock();
  if (state.phase === 'gameover') {
    startNewMatch(state.mode);
  } else if (state.phase === 'scoring') {
    state.end++;
    beginEnd(state);
    syncAllUI();
    scheduleSkipAITurn();
  }
});

const pollContinuousInput = attachInputController({
  canvas,
  renderer,
  getState: () => state,
  onDeliver: handleDeliver,
  onSweepChange: (active) => {
    if (state.phase === 'sliding' && !state.isAITurn) {
      state.sweeping = active;
      syncAllUI();
    }
  },
  onToggleSkipHint: handleToggleSkipHint,
  onStateChange: syncAllUI,
  onUnlockAudio: () => sound.unlock(),
});

// Boot either deterministic showcase scenario (?shot=...) or interactive live curling match
if (launch.shot) {
  state.frozenShot = applyShowcaseScenario(state, launch.shot);
} else {
  applyShowcaseScenario(state, 'cover');
  state.phase = 'title';
  state.frozenShot = false;
  state.banner = '';
  state.bannerSub = '';
}
syncAllUI();

let lastFrameMs = performance.now();
let physicsAccumulator = 0;
let hudRefreshTimer = 0;

function gameLoop(nowMs) {
  const realDt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  if (!state.frozenShot) {
    state.elapsedTime += realDt;

    // Decay camera trauma in real time even during micro hit-stop
    if (state.cameraTrauma > 0) {
      state.cameraTrauma = Math.max(0, state.cameraTrauma - realDt * 2.1);
    }

    pollContinuousInput(realDt);

    if (state.bannerTimer > 0) {
      state.bannerTimer -= realDt;
      if (state.bannerTimer <= 0) {
        state.banner = '';
        state.bannerSub = '';
        syncAllUI();
      }
    }

    // Brief granite impact hit-stop for tactile punch without feeling laggy
    let simDt = realDt;
    if (state.hitStopTimer > 0) {
      state.hitStopTimer = Math.max(0, state.hitStopTimer - realDt);
      simDt = realDt * 0.12;
    }

    if (state.phase === 'sliding') {
      updateSweepingState(state, simDt);
      physicsAccumulator += simDt;
      let anyMoving = true;

      while (physicsAccumulator >= PHYSICS.dt) {
        anyMoving = stepIcePhysics(state.stones, PHYSICS.dt, {
          activeStoneId: state.activeStoneId,
          sweepIntensity: state.sweepIntensity,
          polishedLanes: state.polishedLanes,
          dragScale: state.rink ? state.rink.dragScale : 1,
          curlScale: state.rink ? state.rink.curlScale : 1,
          onCollision: (hit) => {
            sound.playGraniteCollision(hit.intensity);
            registerImpactJuice(state, hit);
          },
        });
        physicsAccumulator -= PHYSICS.dt;
      }

      const active = state.stones.find((s) => s.id === state.activeStoneId);
      if (active && active.moving && !active.outOfPlay) {
        sound.updateStoneSlide(Math.hypot(active.vx, active.vy));
        if (state.sweeping && state.sweepStamina > 1) {
          sound.playSweepStroke();
        }
      } else {
        sound.updateStoneSlide(0);
      }

      hudRefreshTimer += realDt;
      if (hudRefreshTimer >= 0.08) {
        hudRefreshTimer = 0;
        syncAllUI();
      }

      if (!anyMoving) {
        sound.updateStoneSlide(0);
        const outcome = settleDeliveryOrEnd(state);
        if (outcome === 'end_complete') {
          sound.playEndFanfare(state.lastEndResult ? state.lastEndResult.points : 0);
        }
        syncAllUI();
        scheduleSkipAITurn();
      }
    }

    // Animate frost particles, impact rings, and gentle sweep-glaze cooling
    for (const m of state.sweepMarks) {
      m.life = Math.max(0.18, m.life - realDt * 0.12);
    }
    for (let i = state.impacts.length - 1; i >= 0; i--) {
      state.impacts[i].life -= realDt * 2.2;
      if (state.impacts[i].life <= 0) state.impacts.splice(i, 1);
    }
    for (let i = state.frostParticles.length - 1; i >= 0; i--) {
      const p = state.frostParticles[i];
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= realDt * 1.8;
      if (p.life <= 0) state.frostParticles.splice(i, 1);
    }
  }

  renderer.render(state);
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
