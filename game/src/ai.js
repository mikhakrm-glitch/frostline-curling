import { PHYSICS, SHEET, STONE } from './constants.js';
import { createStone, evaluateHouse, stepPhysics, weightToSpeed } from './physics.js';

function simulateShotEndpoint(stones, team, aimAngle, weightPct, curlDir) {
  const clone = stones.map((s) => ({ ...s }));
  const speed = weightToSpeed(weightPct);
  const thrown = createStone(
    'sim',
    team,
    SHEET.hackX,
    SHEET.centerY,
    Math.cos(aimAngle) * speed,
    Math.sin(aimAngle) * speed,
    curlDir
  );
  clone.push(thrown);
  for (let i = 0; i < 650; i++) {
    const moving = stepPhysics(clone, PHYSICS.dt * 2);
    if (!moving) break;
  }
  return { stones: clone, thrown };
}

export function chooseAIShot(stones, aiTeam, hasHammer, stonesLeftAI, rng) {
  const oppTeam = aiTeam === 'red' ? 'yellow' : 'red';
  const houseEval = evaluateHouse(stones);
  const oppInHouse = houseEval.ranked.filter((r) => r.stone.team === oppTeam);
  const aiInHouse = houseEval.ranked.filter((r) => r.stone.team === aiTeam);

  // Target selection
  let targetX = SHEET.teeX;
  let targetY = SHEET.centerY;
  let baseWeight = 62;
  let intent = 'Draw to Button';

  if (oppInHouse.length > 0 && (houseEval.team === oppTeam || stonesLeftAI <= 2)) {
    // Attempt takeout on opponent's shot stone
    const shotStone = oppInHouse[0].stone;
    targetX = shotStone.x;
    targetY = shotStone.y;
    baseWeight = 84;
    intent = 'Takeout';
  } else if (!hasHammer && aiInHouse.length > 0 && stonesLeftAI >= 3) {
    // Place a center/top guard to protect our shot stone
    targetX = SHEET.farHogX + 3.8;
    targetY = SHEET.centerY + (rng() - 0.5) * 0.55;
    baseWeight = 43;
    intent = 'Center Guard';
  } else {
    // Draw near the button with slight strategic offset
    targetX = SHEET.teeX - 0.15 + (rng() - 0.5) * 0.35;
    targetY = SHEET.centerY + (rng() - 0.5) * 0.45;
    baseWeight = 61;
    intent = 'Draw to Button';
  }

  // Search over aim angle & curl direction to best reach (targetX, targetY) or score highest
  let best = {
    aimAngle: 0,
    weight: baseWeight,
    curlDir: -1,
    score: -Infinity,
    intent,
  };

  const curls = [-1, 1];
  const weights =
    intent === 'Takeout'
      ? [baseWeight - 4, baseWeight, baseWeight + 5]
      : [baseWeight - 3, baseWeight, baseWeight + 3];

  for (const curlDir of curls) {
    for (const w of weights) {
      for (let deg = -5.5; deg <= 5.5; deg += 0.55) {
        const rad = (deg * Math.PI) / 180;
        const { stones: after, thrown } = simulateShotEndpoint(stones, aiTeam, rad, w, curlDir);
        let score = 0;

        if (intent === 'Takeout') {
          const afterEval = evaluateHouse(after);
          const oppAfter = afterEval.ranked.filter((r) => r.stone.team === oppTeam).length;
          score += (oppInHouse.length - oppAfter) * 120;
          if (!thrown.outOfPlay && thrown.crossedHog) {
            const d = Math.hypot(thrown.x - SHEET.teeX, thrown.y - SHEET.centerY);
            score += Math.max(0, 3.0 - d) * 15;
          }
        } else {
          if (thrown.outOfPlay || !thrown.crossedHog) {
            score -= 200;
          } else {
            const distToTarget = Math.hypot(thrown.x - targetX, thrown.y - targetY);
            score -= distToTarget * 40;
          }
        }

        const evalAfter = evaluateHouse(after);
        if (evalAfter.team === aiTeam) score += evalAfter.points * 35;
        else if (evalAfter.team === oppTeam) score -= evalAfter.points * 25;

        if (score > best.score) {
          best = { aimAngle: rad, weight: w, curlDir, score, intent };
        }
      }
    }
  }

  // Add subtle human-like execution variance
  best.aimAngle += (rng() - 0.5) * 0.008;
  best.weight = Math.max(20, Math.min(96, best.weight + (rng() - 0.5) * 2.4));
  return best;
}
