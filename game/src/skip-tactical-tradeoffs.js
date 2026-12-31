// Skip's live tactical shot comparison: prices 3 concrete curling plans (Draw, Hit & Roll, Guard) for the current end.

import { SHEET } from './constants.js';
import { isFreeGuardZoneActive, measureHouseStones } from './curling-rules.js';
import { predictShotTrajectory } from './ice-physics.js';

/**
 * Evaluate 3 distinct curling options (Draw, Takeout, Guard) for the current board state so the
 * Skip's Callboard displays concrete weight/curl/outcome tradeoffs (and lets players click to adopt).
 */
export function compareSkipShotTradeoffs(state) {
  const team = state.currentTeam;
  const opp = team === 'red' ? 'yellow' : 'red';
  const hasHammer = state.hammer === team;
  const house = measureHouseStones(state.stones);
  const oppShot = house.ranked.find((r) => r.stone.team === opp) || null;
  const nextRock = state.stonesThrownInEnd + (state.phase === 'aiming' ? 1 : 0);
  const fgzActive = isFreeGuardZoneActive(nextRock);

  const plans = [];

  // 1. Finesse Draw / Freeze around any guard to the 4-foot button
  const drawWeight = 59;
  let drawAngle = 0.024;
  let drawCurl = -1;
  let drawPred = predictShotTrajectory(state.stones, team, drawAngle, drawWeight, drawCurl, 0);
  let bestDrawDist = Infinity;
  for (const c of [-1, 1]) {
    for (let deg = -4.2; deg <= 4.2; deg += 0.4) {
      const rad = (deg * Math.PI) / 180;
      const p = predictShotTrajectory(state.stones, team, rad, drawWeight, c, 0, state.rink);
      if (p.firstImpact || p.outOfPlay || !p.crossedHog) continue;
      const d = Math.hypot(p.finalX - (SHEET.teeX - 0.15), p.finalY - (SHEET.centerY - 0.25));
      if (d < bestDrawDist) {
        bestDrawDist = d;
        drawAngle = rad;
        drawCurl = c;
        drawPred = p;
      }
    }
  }
  const drawDistCm = Math.round(Math.hypot(drawPred.finalX - SHEET.teeX, drawPred.finalY - SHEET.centerY) * 100);
  plans.push({
    id: 'draw',
    name: hasHammer ? 'Button Draw' : 'Freeze Draw',
    weight: drawWeight,
    curlDir: drawCurl,
    aimAngle: drawAngle,
    outcome: drawDistCm <= 65 ? `4-ft (${drawDistCm}cm)` : `House (${Math.min(183, drawDistCm)}cm)`,
    tradeoff: hasHammer ? '+1.4 EV · Score' : 'Steal 42% EV',
    recommended: !oppShot || fgzActive,
    path: drawPred.path,
  });

  // 2. Hit & Roll Takeout on opponent's shot stone (or Peel/Clear)
  let hitAngle = -0.018;
  let hitCurl = 1;
  let hitWeight = 78;
  let hitFound = false;
  if (oppShot) {
    let bestScore = -Infinity;
    for (const c of [1, -1]) {
      for (let deg = -3.8; deg <= 3.8; deg += 0.35) {
        const rad = (deg * Math.PI) / 180;
        const p = predictShotTrajectory(state.stones, team, rad, hitWeight, c, 0, state.rink);
        if (p.firstImpact && p.firstImpact.targetId === oppShot.stone.id) {
          const sc = (p.struckOut ? 90 : 20) - Math.hypot(p.finalX - SHEET.teeX, p.finalY - SHEET.centerY) * 18;
          if (sc > bestScore) {
            bestScore = sc;
            hitAngle = rad;
            hitCurl = c;
            hitFound = true;
          }
        }
      }
    }
  }
  const hitPred = predictShotTrajectory(state.stones, team, hitAngle, hitWeight, hitCurl, 0, state.rink);
  plans.push({
    id: 'hit',
    name: hasHammer ? 'Hit & Roll' : 'Nose Takeout',
    weight: hitWeight,
    curlDir: hitCurl,
    aimAngle: hitAngle,
    outcome: hitFound ? (hitPred.struckOut ? 'Clears #1' : 'Moves #1') : 'Open ice',
    tradeoff: hasHammer ? '+1.8 EV · Hammer' : 'Force +0.6 EV',
    recommended: Boolean(oppShot && hitFound && !fgzActive),
    path: hitPred.path,
  });

  // 3. Strategic Guard (Center or Corner based on Hammer)
  const guardWeight = 43;
  const guardCurl = -1;
  const guardAngle = hasHammer ? 0.032 : 0.014;
  const guardPred = predictShotTrajectory(state.stones, team, guardAngle, guardWeight, guardCurl, 0, state.rink);
  plans.push({
    id: 'guard',
    name: hasHammer ? 'Corner Guard' : 'Center Guard',
    weight: guardWeight,
    curlDir: guardCurl,
    aimAngle: guardAngle,
    outcome: fgzActive ? 'FGZ Protected' : 'Blocks draw',
    tradeoff: hasHammer ? '+2 End Setup' : 'Freeze/Steal',
    recommended: !oppShot && fgzActive,
    path: guardPred.path,
  });

  return plans;
}
