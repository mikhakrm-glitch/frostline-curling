import { PHYSICS, SHEET, STONE } from './constants.js';

export function weightToSpeed(weightPct) {
  const clamped = Math.max(15, Math.min(100, weightPct));
  const t = (clamped - 15) / 85;
  // 2.8 m/s (short guard) up to 6.15 m/s (heavy peel)
  return 2.8 + t * 3.35;
}

export function createStone(id, team, x, y, vx = 0, vy = 0, curlDir = -1) {
  return {
    id,
    team,
    x,
    y,
    vx,
    vy,
    angle: 0,
    omega: curlDir * 3.2,
    curlDir,
    moving: Math.hypot(vx, vy) > STONE.stopSpeed,
    crossedHog: x >= SHEET.farHogX,
    outOfPlay: false,
  };
}

export function isSweepingStone(stone, sweepingActive, sweepPos) {
  if (!sweepingActive || !stone.moving) return false;
  if (!sweepPos) return true;
  const dx = sweepPos.x - stone.x;
  const dy = sweepPos.y - stone.y;
  return Math.hypot(dx, dy) < 3.5;
}

export function stepPhysics(stones, dt, options = {}) {
  const { sweeping = false, sweepPos = null, onCollision = null } = options;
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

    const swept = isSweepingStone(s, sweeping, sweepPos);
    const ux = s.vx / speed;
    const uy = s.vy / speed;

    // Stribeck-like ice friction: slightly higher drag as stone nears rest
    const lowSpeedFactor = Math.exp(-speed * 0.9);
    let decel = PHYSICS.baseDecel + PHYSICS.lowSpeedDecelBoost * lowSpeedFactor;
    if (swept) decel *= PHYSICS.sweepDecelFactor;

    const dv = Math.min(speed, decel * dt);
    s.vx -= ux * dv;
    s.vy -= uy * dv;

    // Lateral curl perpendicular to travel direction (stronger as stone slows)
    const speedCurlScale = 0.45 + 0.85 * Math.exp(-speed * 0.42);
    let curlMag = PHYSICS.curlAccel * speedCurlScale * Math.sign(s.omega || s.curlDir);
    if (swept) curlMag *= PHYSICS.sweepCurlFactor;

    // Perpendicular vector to (ux, uy): (-uy, ux)
    s.vx += -uy * curlMag * dt;
    s.vy += ux * curlMag * dt;

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.omega * dt;
    s.omega *= Math.max(0.25, 1 - PHYSICS.spinDecay * dt);

    if (s.x >= SHEET.farHogX) s.crossedHog = true;

    // Out-of-bounds: side boards or past back line
    if (
      s.y - STONE.radius < 0.04 ||
      s.y + STONE.radius > SHEET.width - 0.04 ||
      s.x - STONE.radius > SHEET.backX
    ) {
      s.outOfPlay = true;
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    }
  }

  // Pairwise elastic-damped stone collisions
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
      if (dist >= minDist || dist === 0) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const impulse = (-(1 + STONE.restitution) * velAlongNormal) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;

      a.moving = true;
      b.moving = true;
      anyMoving = true;

      if (onCollision) {
        onCollision({
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
          intensity: Math.min(1, Math.abs(velAlongNormal) / 4.5),
        });
      }
    }
  }

  return anyMoving;
}

export function predictPath(aimAngleRad, weightPct, curlDir, maxSteps = 220) {
  const speed = weightToSpeed(weightPct);
  const ghost = createStone(
    'ghost',
    'red',
    SHEET.hackX,
    SHEET.centerY,
    Math.cos(aimAngleRad) * speed,
    Math.sin(aimAngleRad) * speed,
    curlDir
  );
  const pts = [{ x: ghost.x, y: ghost.y }];
  for (let i = 0; i < maxSteps; i++) {
    const moving = stepPhysics([ghost], PHYSICS.dt * 2);
    if (i % 4 === 0) pts.push({ x: ghost.x, y: ghost.y });
    if (!moving || ghost.outOfPlay) break;
  }
  return pts;
}

export function evaluateHouse(stones) {
  const active = stones
    .filter((s) => !s.outOfPlay && s.crossedHog)
    .map((s) => ({
      stone: s,
      dist: Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centerY),
    }))
    .filter((item) => item.dist <= SHEET.houseRadii[0].r + STONE.radius)
    .sort((a, b) => a.dist - b.dist);

  if (active.length === 0) {
    return { team: null, points: 0, ranked: [] };
  }

  const shotTeam = active[0].stone.team;
  let points = 0;
  for (const item of active) {
    if (item.stone.team === shotTeam) points++;
    else break;
  }
  return { team: shotTeam, points, ranked: active };
}
