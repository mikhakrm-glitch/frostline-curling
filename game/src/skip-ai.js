// Tactical Skip AI & Player Skip-Hint advisor: evaluates FGZ, hammer, draws, guards, freezes & takeouts.

import { PHYSICS, SHEET } from './constants.js';
import {
  capturePreShotSnapshot,
  enforceFreeGuardZone,
  isFreeGuardZoneActive,
  isInFreeGuardZone,
  measureHouseStones,
  removeHoggedStones,
} from './curling-rules.js';
import { createStone, stepIcePhysics, weightToDeliverySpeed } from './ice-physics.js';

/** Fast physics rollout used by the Skip to score candidate curling deliveries. */
function simulateCandidateDelivery(stones, team, aimAngle, weightPct, curlDir, stonesThrownNext, rink) {
  const clone = stones.filter((s) => !s.outOfPlay).map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
  const snapshot = capturePreShotSnapshot(clone);
  const speed = weightToDeliverySpeed(weightPct);
  const thrown = createStone(
    '__sim__',
    team,
    SHEET.hackX,
    SHEET.centerY,
    Math.cos(aimAngle) * speed,
    Math.sin(aimAngle) * speed,
    curlDir,
    0
  );
  clone.push(thrown);

  const dragScale = rink ? rink.dragScale : 1;
  const curlScale = rink ? rink.curlScale : 1;
  for (let i = 0; i < 900; i++) {
    const moving = stepIcePhysics(clone, PHYSICS.dt * 2, { dragScale, curlScale });
    if (!moving) break;
  }

  const fgz = enforceFreeGuardZone(clone, snapshot, '__sim__', team, stonesThrownNext);
  if (!fgz.violated) removeHoggedStones(clone);

  return { stones: clone, thrown, fgzViolated: fgz.violated };
}

/** Plan the strongest legal curling shot for a team given hammer, Free Guard Zone, and house layout. */
export function planSkipShot(stones, team, hasHammer, stonesLeft, stonesThrownInEnd, rng = Math.random, addNoise = true, rink = null) {
  const oppTeam = team === 'red' ? 'yellow' : 'red';
  const house = measureHouseStones(stones);
  const oppInHouse = house.ranked.filter((r) => r.stone.team === oppTeam);
  const ourInHouse = house.ranked.filter((r) => r.stone.team === team);
  const nextStoneNum = stonesThrownInEnd + 1;
  const fgzActive = isFreeGuardZoneActive(nextStoneNum);
  const ourGuards = stones.filter((s) => !s.outOfPlay && s.team === team && isInFreeGuardZone(s));

  // Select tactical shot archetype based on curling strategy
  let intent = 'Draw to Button';
  let targetX = SHEET.teeX - 0.12;
  let targetY = SHEET.centerY;
  let candidateWeights = [56, 59, 62];

  if (oppInHouse.length > 0 && (house.team === oppTeam || (hasHammer && stonesLeft <= 2))) {
    // Takeout / Hit & Roll on opponent's shot rock
    const target = oppInHouse[0].stone;
    intent = stonesLeft === 1 && hasHammer ? 'Last-Rock Hit & Stick' : 'Hit & Roll Takeout';
    targetX = target.x;
    targetY = target.y;
    candidateWeights = [79, 84, 90];
  } else if (!hasHammer && ourInHouse.length === 0 && ourGuards.length === 0 && stonesLeft >= 4) {
    // Classic non-hammer opening: place a tight Center Guard to set up a steal
    intent = 'Center Guard';
    targetX = SHEET.farHogX + 3.0;
    targetY = SHEET.centerY + (rng() - 0.5) * 0.4;
    candidateWeights = [39, 42, 45];
  } else if (hasHammer && ourInHouse.length === 0 && stonesLeft >= 4 && oppInHouse.length === 0) {
    // Classic hammer opening: Corner Guard to open up a multi-point end
    intent = 'Corner Guard';
    const side = rng() < 0.5 ? -1 : 1;
    targetX = SHEET.farHogX + 3.3;
    targetY = SHEET.centerY + side * 1.45;
    candidateWeights = [41, 44, 47];
  } else if (ourInHouse.length > 0 && house.team === team && ourGuards.length === 0 && stonesLeft >= 2) {
    // Protect our shot rock with a top guard
    intent = 'Guard Shot Rock';
    targetX = SHEET.farHogX + 3.2;
    targetY = ourInHouse[0].stone.y * 0.75 + SHEET.centerY * 0.25;
    candidateWeights = [40, 43, 46];
  } else if (oppInHouse.length > 0 && fgzActive) {
    // Freeze right in front of opponent's shot stone
    intent = 'Freeze to Button';
    targetX = Math.max(SHEET.teeX - 1.1, oppInHouse[0].stone.x - 0.46);
    targetY = oppInHouse[0].stone.y;
    candidateWeights = [55, 58, 61];
  } else {
    intent = stonesLeft === 1 && hasHammer ? 'Hammer Draw to Button' : 'Come-Around Draw';
    targetX = SHEET.teeX - 0.08 + (rng() - 0.5) * 0.25;
    targetY = SHEET.centerY + (rng() - 0.5) * 0.35;
    candidateWeights = [56, 59, 62];
  }

  let best = {
    aimAngle: 0,
    weight: candidateWeights[1],
    curlDir: -1,
    score: -Infinity,
    intent,
  };

  for (const curlDir of [-1, 1]) {
    for (const w of candidateWeights) {
      for (let deg = -6.2; deg <= 6.2; deg += 0.52) {
        const rad = (deg * Math.PI) / 180;
        const sim = simulateCandidateDelivery(stones, team, rad, w, curlDir, nextStoneNum, rink);

        if (sim.fgzViolated) continue;

        let score = 0;
        const afterHouse = measureHouseStones(sim.stones);
        const oppAfter = afterHouse.ranked.filter((r) => r.stone.team === oppTeam).length;

        if (intent.includes('Hit') || intent.includes('Takeout')) {
          score += (oppInHouse.length - oppAfter) * 145;
          if (!sim.thrown.outOfPlay && sim.thrown.crossedHog) {
            const dBtn = Math.hypot(sim.thrown.x - SHEET.teeX, sim.thrown.y - SHEET.centerY);
            score += Math.max(0, 2.4 - dBtn) * 26;
          }
        } else if (intent.includes('Guard')) {
          if (sim.thrown.outOfPlay || !sim.thrown.crossedHog) {
            score -= 220;
          } else {
            const dTarget = Math.hypot(sim.thrown.x - targetX, sim.thrown.y - targetY);
            score -= dTarget * 48;
            if (isInFreeGuardZone(sim.thrown)) score += 32;
          }
        } else {
          if (sim.thrown.outOfPlay || !sim.thrown.crossedHog) {
            score -= 240;
          } else {
            const dTarget = Math.hypot(sim.thrown.x - targetX, sim.thrown.y - targetY);
            score -= dTarget * 54;
          }
        }

        if (afterHouse.team === team) score += afterHouse.points * 48;
        else if (afterHouse.team === oppTeam) score -= afterHouse.points * 36;

        if (score > best.score) {
          best = { aimAngle: rad, weight: w, curlDir, score, intent };
        }
      }
    }
  }

  if (addNoise) {
    const nAng = rink && rink.rivalSkip ? rink.rivalSkip.noiseAngle : 0.0065;
    const nW = rink && rink.rivalSkip ? rink.rivalSkip.noiseWeight : 1.8;
    best.aimAngle += (rng() - 0.5) * nAng;
    best.weight = Math.max(20, Math.min(98, best.weight + (rng() - 0.5) * nW));
  }
  return best;
}
