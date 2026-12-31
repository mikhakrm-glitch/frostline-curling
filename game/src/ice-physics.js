// Stribeck pebble-ice physics, curl dynamics, thermal sweeping & granite-on-granite collision engine.

import { PHYSICS, SHEET, STONE } from './constants.js';
import { sampleResidualIcePolish } from './sweeping-melts-pebble-line.js';

/** Convert UI weight percentage (15..100) into calibrated launch velocity (m/s). */
export function weightToDeliverySpeed(weightPct) {
  const w = Math.max(15, Math.min(100, weightPct));
  if (w <= 72) {
    // Finesse draw/guard band: 15% (3.72 m/s) -> 42% (4.17 guard) -> 59% (4.46 button) -> 72% (4.68 back-12)
    const t = (w - 15) / 57;
    return 3.72 + t * 0.96;
  }
  // Power hit / peel band: 72% (4.68 m/s) -> 84% (5.42 m/s hit) -> 100% (6.52 m/s heavy peel)
  const t = (w - 72) / 28;
  return 4.68 + Math.pow(t, 1.06) * 1.84;
}

/** Construct a granite curling stone with spin, contact flags, and visual speckle seed. */
export function createStone(id, team, x, y, vx = 0, vy = 0, curlDir = -1, stoneIndex = 1) {
  return {
    id,
    team,
    stoneIndex,
    x,
    y,
    vx,
    vy,
    angle: (stoneIndex * 1.37) % (Math.PI * 2),
    omega: curlDir * STONE.deliverySpinRate,
    curlDir,
    moving: Math.hypot(vx, vy) > STONE.stopSpeed,
    crossedHog: x >= SHEET.farHogX + STONE.radius * 0.5,
    hitOtherStone: false,
    outOfPlay: false,
    sweptDistance: 0,
    peakSpeed: Math.hypot(vx, vy),
  };
}

/** Compute Stribeck-like pebble-ice deceleration, reduced when brooms warm the ice ahead. */
export function computeStribeckDrag(speed, sweepIntensity) {
  const lowSpeedFactor = Math.exp(-speed * PHYSICS.lowSpeedDecayRate);
  const base = PHYSICS.baseDecel + PHYSICS.lowSpeedDecelBoost * lowSpeedFactor;
  const sweepScale = 1 - (1 - PHYSICS.sweepDecelFactor) * sweepIntensity;
  return base * sweepScale;
}

/** Compute lateral curl acceleration perpendicular to motion; stronger as stone slows, straightened by sweeping. */
export function computeCurlAcceleration(speed, spinDir, sweepIntensity) {
  if (spinDir === 0 || speed <= STONE.stopSpeed) return 0;
  const slowCurlGain = 0.42 + 0.92 * Math.exp(-speed * PHYSICS.curlSpeedExponent);
  const sweepScale = 1 - (1 - PHYSICS.sweepCurlFactor) * sweepIntensity;
  return PHYSICS.curlAccel * slowCurlGain * Math.sign(spinDir) * sweepScale;
}

/** Advance all stones by one fixed physics substep (dt) with sweeping and elastic granite collisions. */
export function stepIcePhysics(stones, dt, options = {}) {
  const {
    activeStoneId = null,
    sweepIntensity = 0,
    polishedLanes = null,
    dragScale = 1,
    curlScale = 1,
    onCollision = null,
  } = options;

  let anyMoving = false;

  for (const s of stones) {
    if (s.outOfPlay) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed <= STONE.stopSpeed) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
      continue;
    }

    s.moving = true;
    anyMoving = true;

    const isSweptStone = s.id === activeStoneId && sweepIntensity > 0.02;
    const residualPolish = polishedLanes ? sampleResidualIcePolish(polishedLanes, s.x, s.y) : 0;
    const localSweep = Math.min(1, (isSweptStone ? sweepIntensity : 0) + residualPolish);

    const ux = s.vx / speed;
    const uy = s.vy / speed;

    const decel = computeStribeckDrag(speed, localSweep) * dragScale;
    const dv = Math.min(speed, decel * dt);
    s.vx -= ux * dv;
    s.vy -= uy * dv;

    const spinSign = Math.abs(s.omega) > 0.08 ? Math.sign(s.omega) : s.curlDir;
    const curlAcc = computeCurlAcceleration(speed, spinSign, localSweep) * curlScale;

    // Lateral axis perpendicular to velocity: (-uy, ux)
    s.vx += -uy * curlAcc * dt;
    s.vy += ux * curlAcc * dt;

    const stepX = s.vx * dt;
    const stepY = s.vy * dt;
    s.x += stepX;
    s.y += stepY;
    s.angle += s.omega * dt;
    s.omega *= Math.max(0.2, 1 - PHYSICS.spinDecay * dt);

    if (isSweptStone) {
      s.sweptDistance += Math.hypot(stepX, stepY);
    }

    if (s.x - STONE.radius >= SHEET.farHogX) {
      s.crossedHog = true;
    }

    // Out-of-bounds: side boards or completely past the back line
    if (
      s.y - STONE.radius <= 0.03 ||
      s.y + STONE.radius >= SHEET.width - 0.03 ||
      s.x - STONE.radius > SHEET.backX
    ) {
      s.outOfPlay = true;
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    }
  }

  // Pairwise granite-on-granite elastic impulse with subtle tangential gear-effect spin transfer
  const minDist = STONE.radius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.outOfPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.outOfPlay) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= minDist || dist < 1e-6) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      a.x -= nx * overlap * 0.505;
      a.y -= ny * overlap * 0.505;
      b.x += nx * overlap * 0.505;
      b.y += ny * overlap * 0.505;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const jn = (-(1 + STONE.restitution) * velAlongNormal) / 2;
      a.vx -= jn * nx;
      a.vy -= jn * ny;
      b.vx += jn * nx;
      b.vy += jn * ny;

      // Subtle tangential friction transfers a fraction of spin & roll
      const tx = -ny;
      const ty = nx;
      const velAlongTangent = rvx * tx + rvy * ty;
      const jt = -velAlongTangent * PHYSICS.tangentialFriction * 0.5;
      a.vx -= jt * tx;
      a.vy -= jt * ty;
      b.vx += jt * tx;
      b.vy += jt * ty;
      a.omega -= jt * 1.4;
      b.omega += jt * 1.4;

      a.hitOtherStone = true;
      b.hitOtherStone = true;
      a.moving = true;
      b.moving = true;
      anyMoving = true;

      if (onCollision) {
        onCollision({
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
          nx,
          ny,
          intensity: Math.min(1, Math.abs(velAlongNormal) / 4.2),
          stoneA: a,
          stoneB: b,
        });
      }
    }
  }

  return anyMoving;
}

/**
 * Simulate the exact physics path of a proposed delivery, including first-impact collision deflection
 * vectors so the player sees both the shooter's roll and the struck stone's exit direction.
 */
export function predictShotTrajectory(existingStones, team, aimAngleRad, weightPct, curlDir, sweepIntensity = 0, rinkPhysics = null) {
  const clones = existingStones
    .filter((s) => !s.outOfPlay)
    .map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));

  const dragScale = rinkPhysics ? rinkPhysics.dragScale : 1;
  const curlScale = rinkPhysics ? rinkPhysics.curlScale : 1;

  const speed = weightToDeliverySpeed(weightPct);
  const ghost = createStone(
    '__preview__',
    team,
    SHEET.hackX,
    SHEET.centerY,
    Math.cos(aimAngleRad) * speed,
    Math.sin(aimAngleRad) * speed,
    curlDir,
    0
  );
  clones.push(ghost);

  const path = [{ x: ghost.x, y: ghost.y }];
  let firstImpact = null;
  let struckStone = null;
  const struckPath = [];
  const rollPath = [];

  const dt = PHYSICS.dt;
  const maxSteps = 1900;

  for (let step = 0; step < maxSteps; step++) {
    const moving = stepIcePhysics(clones, dt, {
      activeStoneId: '__preview__',
      sweepIntensity,
      dragScale,
      curlScale,
      onCollision: (hit) => {
        if (!firstImpact && (hit.stoneA.id === '__preview__' || hit.stoneB.id === '__preview__')) {
          const target = hit.stoneA.id === '__preview__' ? hit.stoneB : hit.stoneA;
          firstImpact = { x: hit.x, y: hit.y, targetId: target.id, targetX: target.x, targetY: target.y };
          struckStone = target;
          struckPath.push({ x: target.x, y: target.y });
          rollPath.push({ x: ghost.x, y: ghost.y });
        }
      },
    });

    if (step % 8 === 0) {
      if (!firstImpact) {
        path.push({ x: ghost.x, y: ghost.y });
      } else {
        if (!ghost.outOfPlay && rollPath.length < 36) {
          rollPath.push({ x: ghost.x, y: ghost.y });
        }
        if (struckStone && !struckStone.outOfPlay && struckPath.length < 36) {
          struckPath.push({ x: struckStone.x, y: struckStone.y });
        }
      }
    }

    if (!moving) break;
  }

  if (!firstImpact && !ghost.outOfPlay) {
    path.push({ x: ghost.x, y: ghost.y });
  }

  return {
    path,
    finalX: ghost.x,
    finalY: ghost.y,
    outOfPlay: ghost.outOfPlay,
    crossedHog: ghost.crossedHog,
    firstImpact,
    rollPath,
    struckPath,
    struckOut: struckStone ? struckStone.outOfPlay : false,
  };
}
