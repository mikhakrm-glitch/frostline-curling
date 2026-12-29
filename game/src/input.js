import { SHEET } from './constants.js';

export function attachInputHandlers({ canvas, renderer, getState, onThrow, onSweepChange, onStateChange, onUnlockAudio }) {
  const keys = new Set();
  let pointerDown = false;

  function clampAim(rad) {
    return Math.max(-0.18, Math.min(0.18, rad));
  }

  function clampWeight(w) {
    return Math.max(15, Math.min(100, w));
  }

  canvas.addEventListener('pointermove', (e) => {
    const state = getState();
    const world = renderer.screenToWorld(e.clientX, e.clientY);

    if (state.phase === 'aiming' && !state.isAITurn) {
      const dx = Math.max(1.5, world.x - SHEET.hackX);
      const dy = world.y - SHEET.centerY;
      state.aimAngle = clampAim(Math.atan2(dy, dx));
      onStateChange();
    } else if (state.phase === 'sliding' && !state.isAITurn) {
      state.sweepPos = world;
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    onUnlockAudio();
    const state = getState();
    if (state.frozenShot) return;

    if (state.phase === 'aiming' && !state.isAITurn) {
      const world = renderer.screenToWorld(e.clientX, e.clientY);
      const dx = Math.max(1.5, world.x - SHEET.hackX);
      const dy = world.y - SHEET.centerY;
      state.aimAngle = clampAim(Math.atan2(dy, dx));
      onThrow();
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
      if (state.phase !== 'aiming' || state.isAITurn) return;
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
    keys.add(e.code);

    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (state.phase === 'aiming' && !state.isAITurn) {
        onThrow();
      } else if (state.phase === 'sliding' && !state.isAITurn) {
        onSweepChange(true);
      }
    } else if (e.code === 'KeyQ') {
      if (state.phase === 'aiming' && !state.isAITurn) {
        state.curlDir = -1;
        onStateChange();
      }
    } else if (e.code === 'KeyE') {
      if (state.phase === 'aiming' && !state.isAITurn) {
        state.curlDir = 1;
        onStateChange();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') {
      onSweepChange(false);
    }
  });

  return function pollContinuousKeys(dt) {
    const state = getState();
    if (state.phase !== 'aiming' || state.isAITurn || state.frozenShot) return;

    let changed = false;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) {
      state.aimAngle = clampAim(state.aimAngle - 0.14 * dt);
      changed = true;
    }
    if (keys.has('ArrowRight') || keys.has('KeyD')) {
      state.aimAngle = clampAim(state.aimAngle + 0.14 * dt);
      changed = true;
    }
    if (keys.has('ArrowUp') || keys.has('KeyW')) {
      state.weight = clampWeight(state.weight + 38 * dt);
      changed = true;
    }
    if (keys.has('ArrowDown') || keys.has('KeyS')) {
      state.weight = clampWeight(state.weight - 38 * dt);
      changed = true;
    }
    if (changed) onStateChange();
  };
}
