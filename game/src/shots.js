import { SHEET } from './constants.js';
import { createStone } from './physics.js';

export function getQueryConfig() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedRaw = Number(params.get('seed'));
  const seed = Number.isFinite(seedRaw) && seedRaw > 0 ? Math.floor(seedRaw) : 1;
  return { shot, seed };
}

export function applyShotPreset(state, shotName) {
  if (!shotName) return false;

  if (shotName === 'start') {
    state.phase = 'title';
    state.end = 1;
    state.hammer = 'yellow';
    state.scores = { red: [0, null, null, null], yellow: [0, null, null, null] };
    state.stones = [
      createStone('s1', 'red', SHEET.teeX - 0.55, SHEET.centerY - 0.42),
      createStone('s2', 'yellow', SHEET.teeX + 0.35, SHEET.centerY + 0.25),
      createStone('s3', 'red', SHEET.farHogX + 3.2, SHEET.centerY - 0.18),
    ];
    return true;
  }

  if (shotName === 'play') {
    state.phase = 'sliding';
    state.end = 2;
    state.hammer = 'yellow';
    state.currentTeam = 'red';
    state.scores = { red: [2, null, null, null], yellow: [0, null, null, null] };
    state.stonesRemaining = { red: 2, yellow: 3 };
    state.sweeping = true;

    const placed = [
      createStone('p1', 'yellow', SHEET.teeX - 0.18, SHEET.centerY + 0.12),
      createStone('p2', 'red', SHEET.teeX + 0.55, SHEET.centerY - 0.48),
      createStone('p3', 'yellow', SHEET.teeX - 0.85, SHEET.centerY + 0.72),
      createStone('p4', 'red', SHEET.farHogX + 3.6, SHEET.centerY - 0.25),
      createStone('p5', 'yellow', SHEET.teeX + 0.95, SHEET.centerY + 0.42),
    ];

    // Active sliding stone approaching the house with visible brush trail
    const active = createStone('p6', 'red', SHEET.farHogX + 4.4, SHEET.centerY + 0.22, 2.35, -0.14, -1);
    active.crossedHog = true;
    active.moving = true;
    placed.push(active);

    state.stones = placed;
    state.activeStoneId = active.id;
    state.sweepPos = { x: active.x + 0.52, y: active.y };
    state.brushTrail = [
      { x: SHEET.farHogX - 1.2, y: SHEET.centerY + 0.52, life: 0.35 },
      { x: SHEET.farHogX + 0.4, y: SHEET.centerY + 0.46, life: 0.52 },
      { x: SHEET.farHogX + 2.0, y: SHEET.centerY + 0.36, life: 0.74 },
      { x: SHEET.farHogX + 3.4, y: SHEET.centerY + 0.28, life: 0.92 },
      { x: active.x + 0.15, y: active.y + 0.02, life: 1.0 },
    ];
    state.banner = 'SWEEPING — Holding the line into the 4-foot!';
    return true;
  }

  if (shotName === 'aim') {
    state.phase = 'aiming';
    state.end = 2;
    state.hammer = 'red';
    state.currentTeam = 'red';
    state.isAITurn = false;
    state.scores = { red: [2, null, null, null], yellow: [0, null, null, null] };
    state.stonesRemaining = { red: 2, yellow: 1 };
    state.aimAngle = -0.028;
    state.weight = 78;
    state.curlDir = 1;
    state.stones = [
      createStone('a1', 'yellow', SHEET.teeX - 0.12, SHEET.centerY - 0.14),
      createStone('a2', 'red', SHEET.teeX + 0.62, SHEET.centerY + 0.35),
      createStone('a3', 'yellow', SHEET.farHogX + 3.1, SHEET.centerY - 0.42),
      createStone('a4', 'red', SHEET.teeX - 0.72, SHEET.centerY + 0.75),
    ];
    state.banner = 'AIMING — In-Turn Hit & Roll around the guard';
    return true;
  }

  if (shotName === 'end') {
    state.phase = 'scoring';
    state.end = 3;
    state.hammer = 'red';
    state.scores = { red: [2, 0, 2, null], yellow: [0, 1, 0, null] };
    state.stonesRemaining = { red: 0, yellow: 0 };
    state.stones = [
      createStone('e1', 'red', SHEET.teeX - 0.14, SHEET.centerY + 0.08),
      createStone('e2', 'red', SHEET.teeX + 0.38, SHEET.centerY - 0.24),
      createStone('e3', 'yellow', SHEET.teeX - 0.68, SHEET.centerY + 0.42),
      createStone('e4', 'yellow', SHEET.teeX + 0.88, SHEET.centerY + 0.65),
      createStone('e5', 'red', SHEET.teeX - 1.15, SHEET.centerY - 0.82),
    ];
    state.lastEndResult = {
      team: 'red',
      points: 2,
      nextHammer: 'yellow',
    };
    return true;
  }

  return false;
}
