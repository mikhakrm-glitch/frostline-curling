// Deterministic showcase scenarios backed by real ice physics for play-testing and screenshot capture.

import { SHEET } from './constants.js';
import { resolveEndScoring } from './curling-rules.js';
import { createStone, predictShotTrajectory } from './ice-physics.js';
import { compareSkipShotTradeoffs } from './skip-tactical-tradeoffs.js';

/** Parse URL query parameters (?shot=cover|aim|impact|end&seed=N). */
export function readLaunchQuery() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const rawSeed = Number(params.get('seed'));
  const seed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : 42;
  return { shot, seed };
}

/** Apply a deterministic live curling scenario using genuine physics curves & rules. */
export function applyShowcaseScenario(state, shotName) {
  if (!shotName) return false;

  if (shotName === 'cover' || shotName === 'play') {
    // Cover shot: End 3 dramatic tied match, sweeping actively bends a Crimson draw past a guard into the 4-foot!
    state.phase = 'sliding';
    state.end = 3;
    state.hammer = 'yellow';
    state.currentTeam = 'red';
    state.isAITurn = false;
    state.scores = { red: [2, 0, null, null], yellow: [0, 2, null, null] };
    state.stonesRemaining = { red: 2, yellow: 2 };
    state.stonesThrownInEnd = 8;
    state.weight = 60;
    state.curlDir = -1;
    state.sweeping = true;
    state.sweepIntensity = 0.92;
    state.sweepStamina = 66;

    const placed = [
      createStone('c1', 'yellow', SHEET.farHogX + 2.45, SHEET.centerY - 0.36, 0, 0, -1, 1), // Center-left guard
      createStone('c2', 'yellow', SHEET.teeX - 0.20, SHEET.centerY + 0.36, 0, 0, 1, 2),    // Shot rock in 4-ft
      createStone('c3', 'red', SHEET.teeX + 0.72, SHEET.centerY - 0.76, 0, 0, -1, 1),      // Red in 8-ft
      createStone('c4', 'yellow', SHEET.teeX - 0.78, SHEET.centerY + 1.24, 0, 0, 1, 3),    // Yellow in 12-ft
      createStone('c5', 'red', SHEET.teeX + 0.45, SHEET.centerY + 1.18, 0, 0, -1, 2),      // Red lower-8 (leaves upper-left clean for un-swept arc!)
      createStone('c6', 'yellow', SHEET.teeX + 1.24, SHEET.centerY - 0.18, 0, 0, 1, 4),    // Yellow back-12
    ];

    // Active Crimson stone entering the house on a straighter swept line right toward the button!
    const active = createStone('c7', 'red', 26.25, SHEET.centerY + 0.14, 1.85, -0.09, -1, 3);
    active.crossedHog = true;
    active.moving = true;
    placed.push(active);

    state.stones = placed;
    state.activeStoneId = active.id;

    // Vivid swept brush trail from Far Hog right up to the dual animated brooms
    const trailPts = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const x = 20.6 + t * (active.x + 0.48 - 20.6);
      const y = SHEET.centerY + 0.58 - t * 0.44 - Math.sin(t * Math.PI) * 0.08;
      trailPts.push({
        x,
        y,
        ux: 0.996,
        uy: -0.085,
        heat: 0.4 + t * 0.58,
        life: 0.32 + t * 0.68,
        strokePhase: i * 1.1,
      });
    }
    state.sweepMarks = trailPts;
    state.polishedLanes = [
      {
        team: 'yellow',
        strength: 0.7,
        points: [
          { x: 20.8, y: SHEET.centerY - 0.72, ux: 0.99, uy: 0.1, heat: 0.5 },
          { x: 23.0, y: SHEET.centerY - 0.52, ux: 0.99, uy: 0.08, heat: 0.55 },
          { x: 25.4, y: SHEET.centerY - 0.34, ux: 0.99, uy: 0.06, heat: 0.6 },
        ],
      },
    ];

    // Un-swept reference curve visibly curling wider into open upper-left ice (zero overlap with stones!)
    state.unsweptReferencePath = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const x = 20.6 + t * (26.55 - 20.6);
      const y = SHEET.centerY + 0.58 - t * 0.95 - t * t * 0.92;
      state.unsweptReferencePath.push({ x, y });
    }

    // Frost spray flecks kicking off the scrubbing brooms
    state.frostParticles = [
      { x: active.x + 0.68, y: active.y - 0.34, vx: 0, vy: 0, life: 0.88, size: 0.042, kind: 'frost' },
      { x: active.x + 0.82, y: active.y + 0.32, vx: 0, vy: 0, life: 0.76, size: 0.036, kind: 'frost' },
      { x: active.x + 0.55, y: active.y + 0.28, vx: 0, vy: 0, life: 0.82, size: 0.038, kind: 'frost' },
      { x: active.x + 0.94, y: active.y - 0.26, vx: 0, vy: 0, life: 0.65, size: 0.034, kind: 'frost' },
      { x: active.x + 0.42, y: active.y - 0.30, vx: 0, vy: 0, life: 0.70, size: 0.032, kind: 'frost' },
    ];

    state.shotLog = [
      { end: 3, team: 'red', label: 'Out-Turn Button Draw', weight: 60 },
      { end: 3, team: 'yellow', label: 'In-Turn Freeze to Button', weight: 58 },
      { end: 3, team: 'red', label: 'Out-Turn Top-8 Guard', weight: 54 },
    ];
    state.banner = 'SWEEPING HARD — HOLDING LINE PAST THE GUARD!';
    state.bannerSub = 'Brooms warm the pebble ice to extend carry and cut curl into the 4-foot';
    return true;
  }

  if (shotName === 'aim') {
    // Tactical Aiming shot: End 3 Crimson with Hammer lining up an In-Turn Hit & Roll around a guard!
    state.phase = 'aiming';
    state.end = 3;
    state.hammer = 'red';
    state.currentTeam = 'red';
    state.isAITurn = false;
    state.scores = { red: [2, 0, null, null], yellow: [0, 1, null, null] };
    state.stonesRemaining = { red: 2, yellow: 1 };
    state.stonesThrownInEnd = 9;
    state.weight = 76;
    state.curlDir = 1; // In-Turn (curls smoothly downward around the guard!)

    const stones = [
      createStone('a1', 'yellow', SHEET.farHogX + 2.45, SHEET.centerY + 0.28, 0, 0, -1, 1), // Center guard we curl past!
      createStone('a2', 'yellow', SHEET.teeX - 0.10, SHEET.centerY + 0.22, 0, 0, 1, 2),     // Shot rock target!
      createStone('a3', 'red', SHEET.teeX + 0.68, SHEET.centerY - 0.78, 0, 0, -1, 1),       // Red back-8
      createStone('a4', 'yellow', SHEET.teeX - 0.82, SHEET.centerY + 1.14, 0, 0, 1, 3),     // Yellow 12-ft
      createStone('a5', 'red', SHEET.teeX - 0.96, SHEET.centerY - 0.92, 0, 0, -1, 2),       // Red 8-ft
    ];
    state.stones = stones;

    // Auto-solve the exact aim angle that produces a crisp nose/quarter takeout on stone a2!
    let bestAngle = -0.025;
    let bestScore = -Infinity;
    for (let deg = -4.2; deg <= 1.2; deg += 0.1) {
      const rad = (deg * Math.PI) / 180;
      const pred = predictShotTrajectory(stones, 'red', rad, state.weight, state.curlDir, 0);
      if (pred.firstImpact && pred.firstImpact.targetId === 'a2') {
        const sc = (pred.struckOut ? 100 : 20) - Math.hypot(pred.finalX - SHEET.teeX, pred.finalY - SHEET.centerY) * 15;
        if (sc > bestScore) {
          bestScore = sc;
          bestAngle = rad;
        }
      }
    }
    state.aimAngle = bestAngle;
    state.tacticalPlans = compareSkipShotTradeoffs(state);
    const drawAlt = state.tacticalPlans.find((p) => p.id === 'draw');
    state.comparePlanPath = drawAlt ? drawAlt.path : null;
    state.polishedLanes = [
      {
        team: 'red',
        strength: 0.68,
        points: [
          { x: 21.2, y: SHEET.centerY - 0.45, ux: 0.99, uy: -0.05, heat: 0.5 },
          { x: 24.0, y: SHEET.centerY - 0.62, ux: 0.99, uy: -0.06, heat: 0.55 },
          { x: 26.8, y: SHEET.centerY - 0.78, ux: 0.99, uy: -0.05, heat: 0.6 },
        ],
      },
    ];
    state.shotLog = [
      { end: 3, team: 'yellow', label: 'In-Turn Draw to Button', weight: 59 },
      { end: 3, team: 'red', label: 'Out-Turn Guard', weight: 43 },
      { end: 3, team: 'yellow', label: 'Center Guard', weight: 42 },
    ];
    state.banner = 'AIMING — IN-TURN HIT & ROLL WITH HAMMER';
    state.bannerSub = 'Curved trajectory shows granite impact deflection & shooter roll onto the button';
    return true;
  }

  if (shotName === 'impact') {
    // Live Granite Collision moment: End 4 decisive takeout smashing Amber's shot stone off the button!
    state.phase = 'sliding';
    state.end = 4;
    state.hammer = 'red';
    state.currentTeam = 'red';
    state.isAITurn = false;
    state.scores = { red: [2, 0, 1, null], yellow: [0, 2, 1, null] };
    state.stonesRemaining = { red: 1, yellow: 1 };
    state.stonesThrownInEnd = 10;
    state.weight = 88;
    state.curlDir = 1;
    state.sweeping = false;
    state.sweepIntensity = 0;

    const shooter = createStone('i_shoot', 'red', SHEET.teeX - 0.16, SHEET.centerY - 0.14, 1.35, -0.78, 1, 5);
    shooter.crossedHog = true;
    shooter.moving = true;

    const blasted = createStone('i_hit', 'yellow', SHEET.teeX + 0.24, SHEET.centerY + 0.14, 3.65, 1.48, -1, 4);
    blasted.crossedHog = true;
    blasted.moving = true;

    state.stones = [
      createStone('i1', 'yellow', SHEET.farHogX + 2.5, SHEET.centerY - 0.88, 0, 0, -1, 1),
      createStone('i2', 'red', SHEET.teeX - 0.92, SHEET.centerY - 0.84, 0, 0, -1, 2),
      createStone('i3', 'yellow', SHEET.teeX - 0.55, SHEET.centerY + 1.15, 0, 0, 1, 2),
      createStone('i4', 'red', SHEET.teeX + 0.88, SHEET.centerY - 0.52, 0, 0, -1, 3),
      shooter,
      blasted,
    ];
    state.activeStoneId = shooter.id;

    // Residual swept line leading right into the collision
    state.sweepMarks = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      state.sweepMarks.push({
        x: 21.4 + t * (shooter.x - 0.2 - 21.4),
        y: SHEET.centerY - 0.36 + t * 0.22,
        ux: 0.99,
        uy: 0.04,
        heat: 0.35 + t * 0.35,
        life: 0.25 + t * 0.45,
        strokePhase: i * 1.2,
      });
    }

    const hitX = (shooter.x + blasted.x) * 0.5;
    const hitY = (shooter.y + blasted.y) * 0.5;
    state.impacts = [
      { x: hitX, y: hitY, life: 0.82, intensity: 0.95 },
      { x: hitX, y: hitY, life: 0.46, intensity: 0.72 },
    ];
    state.frostParticles = [
      { x: hitX + 0.34, y: hitY - 0.28, vx: 0, vy: 0, life: 0.95, size: 0.055, kind: 'spark' },
      { x: hitX - 0.24, y: hitY + 0.36, vx: 0, vy: 0, life: 0.90, size: 0.048, kind: 'spark' },
      { x: hitX + 0.48, y: hitY + 0.16, vx: 0, vy: 0, life: 0.85, size: 0.052, kind: 'spark' },
      { x: hitX - 0.38, y: hitY - 0.22, vx: 0, vy: 0, life: 0.82, size: 0.044, kind: 'spark' },
      { x: hitX + 0.18, y: hitY + 0.44, vx: 0, vy: 0, life: 0.88, size: 0.046, kind: 'spark' },
      { x: hitX - 0.15, y: hitY - 0.42, vx: 0, vy: 0, life: 0.78, size: 0.045, kind: 'spark' },
      { x: hitX + 0.55, y: hitY - 0.12, vx: 0, vy: 0, life: 0.74, size: 0.040, kind: 'frost' },
    ];
    state.shotLog = [
      { end: 4, team: 'red', label: 'In-Turn Heavy Takeout', weight: 88 },
      { end: 4, team: 'yellow', label: 'Button Draw', weight: 59 },
      { end: 4, team: 'red', label: 'Back-8 Freeze', weight: 64 },
    ];
    state.banner = 'GRANITE IMPACT — TAKEOUT CLEARS THE BUTTON!';
    state.bannerSub = 'Crimson shooter rolls onto the 4-foot to lay 2 in the final end';
    return true;
  }

  if (shotName === 'end') {
    // Final End 4 Championship Climax & Brass Caliper Measurement (complete 4-end match arc!)
    state.phase = 'gameover';
    state.end = 4;
    state.hammer = 'yellow';
    state.currentTeam = 'red';
    state.isAITurn = false;
    state.scores = { red: [2, 0, 1, 2], yellow: [0, 2, 2, 0] };
    state.stonesRemaining = { red: 0, yellow: 0 };
    state.stonesThrownInEnd = 12;
    state.totalSweptMeters = 19.6;
    state.polishedLanes = [
      {
        team: 'red',
        strength: 0.7,
        points: [
          { x: 20.6, y: SHEET.centerY + 0.55, ux: 0.99, uy: -0.08, heat: 0.6 },
          { x: 23.6, y: SHEET.centerY + 0.36, ux: 0.99, uy: -0.06, heat: 0.65 },
          { x: 26.8, y: SHEET.centerY + 0.22, ux: 0.99, uy: -0.04, heat: 0.7 },
        ],
      },
      {
        team: 'yellow',
        strength: 0.65,
        points: [
          { x: 21.0, y: SHEET.centerY - 0.62, ux: 0.99, uy: 0.06, heat: 0.5 },
          { x: 24.4, y: SHEET.centerY - 0.44, ux: 0.99, uy: 0.05, heat: 0.55 },
          { x: 27.2, y: SHEET.centerY - 0.30, ux: 0.99, uy: 0.04, heat: 0.55 },
        ],
      },
    ];

    const finalStones = [
      createStone('e1', 'red', SHEET.teeX - 0.24, SHEET.centerY + 0.22, 0, 0, -1, 6),    // #1 counting (~11cm)
      createStone('e2', 'red', SHEET.teeX + 0.62, SHEET.centerY - 0.36, 0, 0, 1, 5),     // #2 counting (~50cm)
      createStone('e3', 'yellow', SHEET.teeX - 0.78, SHEET.centerY + 0.74, 0, 0, -1, 4), // #3 opponent (~86cm)
      createStone('e4', 'yellow', SHEET.teeX + 1.12, SHEET.centerY + 0.78, 0, 0, 1, 3),  // #4 opponent
      createStone('e5', 'red', SHEET.teeX - 1.24, SHEET.centerY - 0.92, 0, 0, -1, 2),    // #5 red
      createStone('e6', 'yellow', SHEET.farHogX + 2.8, SHEET.centerY - 0.25, 0, 0, 1, 1), // Guard
    ];
    state.stones = finalStones;

    const scoring = resolveEndScoring(finalStones, 'red', 4, 3, 4);
    state.lastEndResult = scoring;
    state.banner = 'FINAL END 4 MEASURED: CRIMSON WINS 5–4!';
    state.bannerSub = 'Brass caliper confirms 2 counting Crimson stones on the 4-foot button';
    return true;
  }

  return false;
}
