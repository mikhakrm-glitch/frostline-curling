// Desktop mouse & keyboard controller: dual-view aiming, weight presets, curl spin & live sweeping.

import { SHEET, WEIGHT_ZONES } from './constants.js';

/** Attach pointer and keyboard listeners for aiming, weight selection, delivery, and sweeping. */
export function attachInputController({
  canvas,
  renderer,
  getState,
  onDeliver,
  onSweepChange,
  onToggleSkipHint,
  onStateChange,
  onUnlockAudio,
}) {
  const pressedKeys = new Set();
  let pointerDown = false;

  const clampAim = (rad) => Math.max(-0.19, Math.min(0.19, rad));
  const clampWeight = (w) => Math.max(15, Math.min(100, w));

  function updateAimFromPointer(clientX, clientY) {
    const state = getState();
    const world = renderer.screenToWorld(clientX, clientY);
    if (state.phase === 'aiming' && !state.isAITurn) {
      const dx = Math.max(1.8, world.x - SHEET.hackX);
      const dy = world.y - SHEET.centerY;
      state.aimAngle = clampAim(Math.atan2(dy, dx));
      onStateChange();
    } else if (state.phase === 'sliding' && !state.isAITurn) {
      state.sweepPos = world;
    }
  }

  canvas.addEventListener('pointermove', (e) => {
    const state = getState();
    if (state.frozenShot) return;
    updateAimFromPointer(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointerdown', (e) => {
    onUnlockAudio();
    const state = getState();
    if (state.frozenShot) return;

    if (state.phase === 'aiming' && !state.isAITurn) {
      updateAimFromPointer(e.clientX, e.clientY);
      onDeliver();
    } else if (state.phase === 'sliding' && !state.isAITurn) {
      pointerDown = true;
      state.sweepPos = renderer.screenToWorld(e.clientX, e.clientY);
      onSweepChange(true);
    }
  });

  window.addEventListener('pointerup', () => {
    if (pointerDown) {
      pointerDown = false;
      onSweepChange(false);
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      const state = getState();
      if (state.phase !== 'aiming' || state.isAITurn || state.frozenShot) return;
      e.preventDefault();
      state.weight = clampWeight(state.weight + (e.deltaY < 0 ? 2 : -2));
      onStateChange();
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    onUnlockAudio();
    const state = getState();
    if (state.frozenShot) return;
    pressedKeys.add(e.code);

    if (e.code === 'Space' || e.code === 'Enter') {
      if (state.phase === 'aiming' && !state.isAITurn) {
        e.preventDefault();
        onDeliver();
      } else if (state.phase === 'sliding' && !state.isAITurn) {
        e.preventDefault();
        onSweepChange(true);
      }
    } else if (e.code === 'KeyQ' && state.phase === 'aiming' && !state.isAITurn) {
      state.curlDir = -1;
      onStateChange();
    } else if (e.code === 'KeyE' && state.phase === 'aiming' && !state.isAITurn) {
      state.curlDir = 1;
      onStateChange();
    } else if (e.code === 'KeyH' && state.phase === 'aiming' && !state.isAITurn) {
      onToggleSkipHint();
    } else if (state.phase === 'aiming' && !state.isAITurn) {
      const digitMatch = /^Digit([1-5])$/.exec(e.code);
      if (digitMatch) {
        const zone = WEIGHT_ZONES[Number(digitMatch[1]) - 1];
        if (zone) {
          state.weight = zone.targetWeight;
          onStateChange();
        }
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    pressedKeys.delete(e.code);
    if (e.code === 'Space') {
      onSweepChange(false);
    }
  });

  return function pollContinuousInput(dt) {
    const state = getState();
    if (state.phase !== 'aiming' || state.isAITurn || state.frozenShot) return;

    let changed = false;
    if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA')) {
      state.aimAngle = clampAim(state.aimAngle - 0.13 * dt);
      changed = true;
    }
    if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD')) {
      state.aimAngle = clampAim(state.aimAngle + 0.13 * dt);
      changed = true;
    }
    if (pressedKeys.has('ArrowUp') || pressedKeys.has('KeyW')) {
      state.weight = clampWeight(state.weight + 36 * dt);
      changed = true;
    }
    if (pressedKeys.has('ArrowDown') || pressedKeys.has('KeyS')) {
      state.weight = clampWeight(state.weight - 36 * dt);
      changed = true;
    }
    if (changed) onStateChange();
  };
}
