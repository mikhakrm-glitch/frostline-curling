// Deterministic match state container, delivery lifecycle, sweep telemetry, and juice feedback.

import { MATCH, PHYSICS, SHEET, WEIGHT_ZONES } from './constants.js';
import {
  capturePreShotSnapshot,
  enforceFreeGuardZone,
  removeHoggedStones,
  resolveEndScoring,
} from './curling-rules.js';
import { createStone, predictShotTrajectory, weightToDeliverySpeed } from './ice-physics.js';
import { getClubRinkById } from './rink-conditions-and-clubs.js';
import { archivePolishLaneForEnd, recordSweepPolishMark } from './sweeping-melts-pebble-line.js';

/** Deterministic Mulberry32 PRNG for repeatable AI and showcase matches. */
export function createSeededRng(seed = 1) {
  let state = seed >>> 0;
  return function nextRandom() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Create a fresh Alderwick Curling Hall match state. */
export function createMatchState(mode = '1p', seed = 1, rinkId = 'sheet3') {
  const rink = getClubRinkById(rinkId);
  return {
    mode,
    seed,
    rinkId: rink.id,
    rink,
    rng: createSeededRng(seed),
    phase: 'title', // title | aiming | sliding | scoring | gameover
    end: 1,
    totalEnds: MATCH.regulationEnds,
    hammer: 'yellow',
    currentTeam: 'red',
    isAITurn: false,
    stonesRemaining: { red: MATCH.stonesPerTeam, yellow: MATCH.stonesPerTeam },
    stonesThrownInEnd: 0,
    scores: {
      red: Array(MATCH.regulationEnds).fill(null),
      yellow: Array(MATCH.regulationEnds).fill(null),
    },
    stones: [],
    activeStoneId: null,
    preShotSnapshot: null,
    aimAngle: 0,
    weight: 59,
    curlDir: -1, // -1 Out-Turn (CCW curls down/right-to-left), +1 In-Turn (CW)
    sweeping: false,
    sweepIntensity: 0,
    sweepStamina: PHYSICS.sweepMaxStamina,
    sweepPos: null,
    sweepMarks: [],
    polishedLanes: [],
    totalSweptMeters: 0,
    tacticalPlans: [],
    comparePlanPath: null,
    unsweptReferencePath: [],
    actualDeliveryPath: [],
    frostParticles: [],
    impacts: [],
    shotLog: [],
    skipHint: null,
    showSkipHint: false,
    banner: '',
    bannerSub: '',
    bannerTimer: 0,
    lastEndResult: null,
    cameraTrauma: 0,
    hitStopTimer: 0,
    frozenShot: false,
    elapsedTime: 0,
  };
}

/** Return the human-readable curling shot weight classification for a percentage. */
export function describeWeightZone(weight) {
  for (const zone of WEIGHT_ZONES) {
    if (weight <= zone.maxWeight) return zone;
  }
  return WEIGHT_ZONES[WEIGHT_ZONES.length - 1];
}

/** Sum completed end scores for one team. */
export function getTeamTotalScore(scoresArr) {
  return scoresArr.reduce((sum, val) => sum + (typeof val === 'number' ? val : 0), 0);
}

/** Initialize a new end, giving first rock to the non-hammer team. */
export function beginEnd(state) {
  state.stones = [];
  state.sweepMarks = [];
  state.polishedLanes = [];
  state.comparePlanPath = null;
  state.unsweptReferencePath = [];
  state.actualDeliveryPath = [];
  state.frostParticles = [];
  state.impacts = [];
  state.activeStoneId = null;
  state.preShotSnapshot = null;
  archivePolishLaneForEnd(state.polishedLanes, state.sweepMarks, state.currentTeam);
  state.sweeping = false;
  state.sweepIntensity = 0;
  state.sweepStamina = PHYSICS.sweepMaxStamina;
  state.stonesThrownInEnd = 0;
  state.stonesRemaining = { red: MATCH.stonesPerTeam, yellow: MATCH.stonesPerTeam };
  state.currentTeam = state.hammer === 'red' ? 'yellow' : 'red';
  state.phase = 'aiming';
  state.isAITurn = state.mode === '1p' && state.currentTeam === 'yellow';
  state.aimAngle = 0;
  state.weight = 59;
  state.skipHint = null;
  state.showSkipHint = false;
  state.banner = state.end > MATCH.regulationEnds
    ? 'EXTRA END — SUDDEN DEATH'
    : `END ${state.end} — ${state.hammer === 'red' ? 'CRIMSON' : 'AMBER'} HOLDS HAMMER`;
  state.bannerSub = '5-Rock Free Guard Zone active for the opening 5 stones';
  state.bannerTimer = 3.0;
}

/** Launch the active team's stone from the hack and record its un-swept baseline arc. */
export function deliverStoneFromHack(state, shotIntent = null) {
  if (state.phase !== 'aiming') return null;
  if (state.stonesRemaining[state.currentTeam] <= 0) return null;

  state.preShotSnapshot = capturePreShotSnapshot(state.stones);

  // Record exact un-swept predicted curve so sweeping visibly shows line-bending divergence
  const baseline = predictShotTrajectory(
    state.stones,
    state.currentTeam,
    state.aimAngle,
    state.weight,
    state.curlDir,
    0,
    state.rink
  );
  state.unsweptReferencePath = baseline.path;

  state.stonesRemaining[state.currentTeam]--;
  state.stonesThrownInEnd++;
  const stoneIndex = MATCH.stonesPerTeam - state.stonesRemaining[state.currentTeam];
  const speed = weightToDeliverySpeed(state.weight);
  const id = `e${state.end}_${state.currentTeam}_${stoneIndex}`;

  const stone = createStone(
    id,
    state.currentTeam,
    SHEET.hackX,
    SHEET.centerY,
    Math.cos(state.aimAngle) * speed,
    Math.sin(state.aimAngle) * speed,
    state.curlDir,
    stoneIndex
  );

  state.stones.push(stone);
  state.activeStoneId = id;
  state.actualDeliveryPath = [{ x: stone.x, y: stone.y }];
  state.sweepMarks = [];
  archivePolishLaneForEnd(state.polishedLanes, state.sweepMarks, state.currentTeam);
  state.sweeping = false;
  state.sweepIntensity = 0;
  state.sweepStamina = PHYSICS.sweepMaxStamina;
  state.skipHint = null;
  state.showSkipHint = false;
  state.phase = 'sliding';

  const zone = describeWeightZone(state.weight);
  const turnText = state.curlDir < 0 ? 'Out-Turn' : 'In-Turn';
  state.shotLog.unshift({
    end: state.end,
    team: state.currentTeam,
    label: shotIntent || `${turnText} ${zone.label}`,
    weight: Math.round(state.weight),
  });
  if (state.shotLog.length > 8) state.shotLog.pop();

  return stone;
}

/** Add a brief trauma shake and micro hit-stop scaled to granite collision intensity. */
export function registerImpactJuice(state, hit) {
  state.impacts.push({
    x: hit.x,
    y: hit.y,
    life: 1.0,
    intensity: hit.intensity,
  });

  // Spawn bright granite/ice chips radiating from impact point
  const count = Math.round(6 + hit.intensity * 10);
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (state.rng() - 0.5) * 0.45;
    const spd = (0.7 + state.rng() * 1.9) * (0.4 + hit.intensity * 0.8);
    state.frostParticles.push({
      x: hit.x,
      y: hit.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 0.55 + state.rng() * 0.35,
      size: 0.035 + state.rng() * 0.035,
      kind: 'spark',
    });
  }

  state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.16 + hit.intensity * 0.44);
  if (hit.intensity >= 0.48 && state.hitStopTimer <= 0) {
    state.hitStopTimer = 0.032 + hit.intensity * 0.025;
  }
}

/** Record brush trail glaze and frost mist while brooms actively polish ice ahead of the sliding stone. */
export function updateSweepingState(state, frameDt) {
  const active = state.stones.find((s) => s.id === state.activeStoneId);
  const canSweep = Boolean(active && active.moving && !active.outOfPlay && state.sweeping && state.sweepStamina > 1);

  if (canSweep) {
    state.sweepIntensity = Math.min(1, state.sweepIntensity + PHYSICS.sweepHeatRate * frameDt);
    state.sweepStamina = Math.max(0, state.sweepStamina - PHYSICS.sweepDrainRate * frameDt);

    const mark = recordSweepPolishMark(state.sweepMarks, active, state.sweepIntensity);
    state.totalSweptMeters += Math.hypot(active.vx, active.vy) * frameDt;

    // Ice-frost bristle spray particles
    if (state.frostParticles.length < 70) {
      const side = (state.rng() - 0.5) * 2;
      state.frostParticles.push({
        x: mark.x - mark.uy * side * 0.16,
        y: mark.y + mark.ux * side * 0.16,
        vx: -mark.uy * side * (0.4 + state.rng() * 0.6) - mark.ux * 0.25,
        vy: mark.ux * side * (0.4 + state.rng() * 0.6) - mark.uy * 0.25,
        life: 0.45 + state.rng() * 0.25,
        size: 0.03 + state.rng() * 0.03,
        kind: 'frost',
      });
    }
  } else {
    state.sweepIntensity = Math.max(0, state.sweepIntensity - PHYSICS.sweepCoolRate * frameDt);
  }

  if (active && active.moving) {
    const lastActual = state.actualDeliveryPath[state.actualDeliveryPath.length - 1];
    if (!lastActual || Math.hypot(active.x - lastActual.x, active.y - lastActual.y) > 0.25) {
      state.actualDeliveryPath.push({ x: active.x, y: active.y });
    }
  }
}

/** Finalize a completed delivery: check FGZ, remove hogged stones, advance turn or score end. */
export function settleDeliveryOrEnd(state) {
  const fgz = enforceFreeGuardZone(
    state.stones,
    state.preShotSnapshot,
    state.activeStoneId,
    state.currentTeam,
    state.stonesThrownInEnd
  );

  const hogged = fgz.violated ? [] : removeHoggedStones(state.stones);

  archivePolishLaneForEnd(state.polishedLanes, state.sweepMarks, state.currentTeam);
  state.sweeping = false;
  state.sweepIntensity = 0;
  state.activeStoneId = null;
  state.preShotSnapshot = null;

  if (fgz.violated) {
    state.banner = 'FREE GUARD ZONE VIOLATION!';
    state.bannerSub = 'Guard restored to original position; delivered stone removed';
    state.bannerTimer = 3.2;
  } else if (hogged.length > 0) {
    state.banner = 'HOGGED STONE REMOVED';
    state.bannerSub = 'Stone must fully cross the Far Hog Line to stay in play';
    state.bannerTimer = 2.4;
  }

  const leftRed = state.stonesRemaining.red;
  const leftYellow = state.stonesRemaining.yellow;

  if (leftRed === 0 && leftYellow === 0) {
    const redTotal = getTeamTotalScore(state.scores.red);
    const yellowTotal = getTeamTotalScore(state.scores.yellow);
    const result = resolveEndScoring(state.stones, state.hammer, state.end, redTotal, yellowTotal);

    const idx = state.end - 1;
    while (state.scores.red.length <= idx) {
      state.scores.red.push(null);
      state.scores.yellow.push(null);
    }
    state.scores.red[idx] = result.redPoints;
    state.scores.yellow[idx] = result.yellowPoints;
    state.hammer = result.nextHammer;
    if (result.needsExtraEnd) {
      state.totalEnds = state.end + 1;
      state.scores.red.push(null);
      state.scores.yellow.push(null);
    }

    state.lastEndResult = result;
    state.phase = result.matchComplete ? 'gameover' : 'scoring';
    state.banner = result.team
      ? `END ${state.end}: ${result.team === 'red' ? 'CRIMSON' : 'AMBER'} SCORES ${result.points}!`
      : `END ${state.end}: BLANK END (0–0)`;
    state.bannerSub = result.matchComplete
      ? 'Match complete — view final standings'
      : result.needsExtraEnd
        ? `Tied match! Sudden-death Extra End — ${result.nextHammer === 'red' ? 'CRIMSON' : 'AMBER'} holds Hammer`
        : `Hammer passes to ${result.nextHammer === 'red' ? 'CRIMSON' : 'AMBER'} for End ${state.end + 1}`;
    state.bannerTimer = 0;
    return 'end_complete';
  }

  const nextTeam = state.currentTeam === 'red' ? 'yellow' : 'red';
  state.currentTeam = state.stonesRemaining[nextTeam] > 0 ? nextTeam : state.currentTeam;
  state.phase = 'aiming';
  state.isAITurn = state.mode === '1p' && state.currentTeam === 'yellow';
  return 'next_turn';
}
