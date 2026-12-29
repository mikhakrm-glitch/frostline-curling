import { MATCH, SHEET, SHOT_PRESETS } from './constants.js';
import { createStone, evaluateHouse, weightToSpeed } from './physics.js';

export function createRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createMatchState(mode = '1p', seed = 1) {
  return {
    mode,
    seed,
    rng: createRng(seed),
    phase: 'title', // title | aiming | sliding | scoring | gameover
    end: 1,
    hammer: 'yellow', // Team with last stone advantage throws second
    currentTeam: 'red',
    isAITurn: false,
    stonesRemaining: { red: MATCH.stonesPerTeam, yellow: MATCH.stonesPerTeam },
    scores: {
      red: Array(MATCH.ends).fill(null),
      yellow: Array(MATCH.ends).fill(null),
    },
    stones: [],
    activeStoneId: null,
    aimAngle: 0, // radians
    weight: 62, // 15..100
    curlDir: -1, // -1 out-turn (CCW), +1 in-turn (CW)
    sweeping: false,
    sweepPos: null,
    brushTrail: [],
    impacts: [],
    banner: '',
    bannerTimer: 0,
    lastEndResult: null,
    frozenShot: false,
  };
}

export function getWeightLabel(weight) {
  for (const preset of SHOT_PRESETS) {
    if (weight <= preset.maxWeight) return preset.label;
  }
  return 'Peel';
}

export function startEnd(state) {
  state.stones = [];
  state.brushTrail = [];
  state.impacts = [];
  state.activeStoneId = null;
  state.sweeping = false;
  state.stonesRemaining = { red: MATCH.stonesPerTeam, yellow: MATCH.stonesPerTeam };
  // Team without hammer throws first
  state.currentTeam = state.hammer === 'red' ? 'yellow' : 'red';
  state.phase = 'aiming';
  state.isAITurn = state.mode === '1p' && state.currentTeam === 'yellow';
  state.aimAngle = 0;
  state.weight = 62;
  state.banner = `End ${state.end} — ${state.hammer === 'red' ? 'CRIMSON' : 'GLACIER'} holds Hammer`;
  state.bannerTimer = 2.6;
}

export function deliverStone(state) {
  if (state.phase !== 'aiming') return null;
  if (state.stonesRemaining[state.currentTeam] <= 0) return null;

  state.stonesRemaining[state.currentTeam]--;
  const speed = weightToSpeed(state.weight);
  const id = `e${state.end}_${state.currentTeam}_${state.stones.length + 1}`;
  const stone = createStone(
    id,
    state.currentTeam,
    SHEET.hackX,
    SHEET.centerY,
    Math.cos(state.aimAngle) * speed,
    Math.sin(state.aimAngle) * speed,
    state.curlDir
  );
  state.stones.push(stone);
  state.activeStoneId = id;
  state.brushTrail = [];
  state.phase = 'sliding';
  return stone;
}

export function finishTurnOrEnd(state) {
  // Remove hogged stones that did not reach the far hog line
  for (const s of state.stones) {
    if (!s.outOfPlay && !s.crossedHog) {
      s.outOfPlay = true;
    }
  }
  state.sweeping = false;
  state.activeStoneId = null;

  const leftRed = state.stonesRemaining.red;
  const leftYellow = state.stonesRemaining.yellow;

  if (leftRed === 0 && leftYellow === 0) {
    const res = evaluateHouse(state.stones);
    const idx = state.end - 1;
    if (res.team === 'red') {
      state.scores.red[idx] = res.points;
      state.scores.yellow[idx] = 0;
      state.hammer = 'yellow';
    } else if (res.team === 'yellow') {
      state.scores.yellow[idx] = res.points;
      state.scores.red[idx] = 0;
      state.hammer = 'red';
    } else {
      state.scores.red[idx] = 0;
      state.scores.yellow[idx] = 0;
      // Blank end keeps hammer
    }

    state.lastEndResult = {
      team: res.team,
      points: res.points,
      nextHammer: state.hammer,
    };
    state.phase = state.end >= MATCH.ends ? 'gameover' : 'scoring';
    return 'end_complete';
  }

  // Alternate to the other team if they still have stones
  const nextTeam = state.currentTeam === 'red' ? 'yellow' : 'red';
  state.currentTeam = state.stonesRemaining[nextTeam] > 0 ? nextTeam : state.currentTeam;
  state.phase = 'aiming';
  state.isAITurn = state.mode === '1p' && state.currentTeam === 'yellow';
  return 'next_turn';
}

export function getTotalScore(scoresArr) {
  return scoresArr.reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
}
