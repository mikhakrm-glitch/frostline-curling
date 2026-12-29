// Official curling rules: 5-Rock Free Guard Zone, hog-line removal, house measurement & hammer rotation.

import { MATCH, SHEET, STONE } from './constants.js';

/** Check whether a stone currently rests inside the 12-foot house (biting outer edge counts). */
export function isStoneInHouse(stone) {
  if (!stone || stone.outOfPlay) return false;
  const dist = Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centerY);
  return dist <= SHEET.houseRadii[0].r + STONE.radius;
}

/** Check whether a stone rests in the Free Guard Zone (between Far Hog and Tee Line, outside the house). */
export function isInFreeGuardZone(stone) {
  if (!stone || stone.outOfPlay || !stone.crossedHog) return false;
  if (stone.x < SHEET.farHogX + STONE.radius || stone.x >= SHEET.teeX) return false;
  return !isStoneInHouse(stone);
}

/** Return true while the 5-Rock Free Guard Zone protection window is active for the current delivery. */
export function isFreeGuardZoneActive(stonesThrownInEnd) {
  return stonesThrownInEnd <= MATCH.freeGuardRockLimit;
}

/** Snapshot pre-delivery stone positions so a Free Guard Zone violation can restore displaced guards. */
export function capturePreShotSnapshot(stones) {
  return stones.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    angle: s.angle,
    outOfPlay: s.outOfPlay,
    crossedHog: s.crossedHog,
    inFGZ: isInFreeGuardZone(s),
    team: s.team,
  }));
}

/**
 * Enforce the 5-Rock Free Guard Zone rule after stones come to rest.
 * If an opponent stone that began in the FGZ was knocked out of play during the first 5 rocks,
 * restore all pre-existing stones and remove the delivered stone.
 */
export function enforceFreeGuardZone(stones, snapshot, deliveredStoneId, throwingTeam, stonesThrownInEnd) {
  if (!isFreeGuardZoneActive(stonesThrownInEnd) || !snapshot) {
    return { violated: false, restoredCount: 0 };
  }

  let violated = false;
  for (const prev of snapshot) {
    if (prev.team === throwingTeam || !prev.inFGZ || prev.outOfPlay) continue;
    const now = stones.find((s) => s.id === prev.id);
    if (!now || now.outOfPlay) {
      violated = true;
      break;
    }
  }

  if (!violated) return { violated: false, restoredCount: 0 };

  let restoredCount = 0;
  for (const prev of snapshot) {
    const target = stones.find((s) => s.id === prev.id);
    if (!target) continue;
    target.x = prev.x;
    target.y = prev.y;
    target.vx = 0;
    target.vy = 0;
    target.angle = prev.angle;
    target.moving = false;
    target.outOfPlay = prev.outOfPlay;
    target.crossedHog = prev.crossedHog;
    restoredCount++;
  }

  const shooter = stones.find((s) => s.id === deliveredStoneId);
  if (shooter) {
    shooter.outOfPlay = true;
    shooter.vx = 0;
    shooter.vy = 0;
    shooter.moving = false;
  }

  return { violated: true, restoredCount };
}

/** Remove any stone that failed to clear the far hog line without touching a stone in play. */
export function removeHoggedStones(stones) {
  const removed = [];
  for (const s of stones) {
    if (!s.outOfPlay && !s.crossedHog && !s.hitOtherStone) {
      s.outOfPlay = true;
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
      removed.push(s.id);
    }
  }
  return removed;
}

/**
 * Measure all legal stones biting the 12-foot house, sorted closest-to-button first.
 * Returns shot team, points scored, and exact distances in meters & centimeters.
 */
export function measureHouseStones(stones) {
  const inHouse = stones
    .filter((s) => !s.outOfPlay && s.crossedHog && isStoneInHouse(s))
    .map((s) => {
      const distMeters = Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centerY);
      const edgeDistMeters = Math.max(0, distMeters - STONE.radius);
      return {
        stone: s,
        dist: distMeters,
        cm: Math.round(edgeDistMeters * 100),
        centerCm: Math.round(distMeters * 100),
      };
    })
    .sort((a, b) => a.dist - b.dist);

  if (inHouse.length === 0) {
    return { team: null, points: 0, ranked: [], counting: [] };
  }

  const shotTeam = inHouse[0].stone.team;
  const counting = [];
  for (const entry of inHouse) {
    if (entry.stone.team === shotTeam) counting.push(entry);
    else break;
  }

  return {
    team: shotTeam,
    points: counting.length,
    ranked: inHouse,
    counting,
  };
}

/** Determine end score, next hammer holder (blank end retains hammer), and whether match needs an extra end. */
export function resolveEndScoring(stones, currentHammer, endNumber, redTotal, yellowTotal) {
  const house = measureHouseStones(stones);
  let nextHammer = currentHammer;
  let redPoints = 0;
  let yellowPoints = 0;

  if (house.team === 'red') {
    redPoints = house.points;
    nextHammer = 'yellow';
  } else if (house.team === 'yellow') {
    yellowPoints = house.points;
    nextHammer = 'red';
  }

  const newRedTotal = redTotal + redPoints;
  const newYellowTotal = yellowTotal + yellowPoints;
  const regulationDone = endNumber >= MATCH.regulationEnds;
  const needsExtraEnd = regulationDone && newRedTotal === newYellowTotal;
  const matchComplete = regulationDone && !needsExtraEnd;

  return {
    team: house.team,
    points: house.points,
    redPoints,
    yellowPoints,
    nextHammer,
    blankEnd: house.team === null,
    counting: house.counting,
    ranked: house.ranked,
    needsExtraEnd,
    matchComplete,
  };
}
