// Persistent pebble-ice thermal polish lanes: sweeping warms & smooths pebble for both active and later stones.

import { PHYSICS, SHEET } from './constants.js';

/** Record a new brush-polish segment ahead of the actively swept stone. */
export function recordSweepPolishMark(sweepMarks, activeStone, sweepIntensity) {
  const speed = Math.hypot(activeStone.vx, activeStone.vy);
  const ux = speed > 0.01 ? activeStone.vx / speed : 1;
  const uy = speed > 0.01 ? activeStone.vy / speed : 0;
  const brushX = activeStone.x + ux * 0.42;
  const brushY = activeStone.y + uy * 0.42;

  const prev = sweepMarks[sweepMarks.length - 1];
  if (!prev || Math.hypot(brushX - prev.x, brushY - prev.y) > 0.16) {
    sweepMarks.push({
      x: brushX,
      y: brushY,
      ux,
      uy,
      heat: sweepIntensity,
      life: 1.0,
      strokePhase: sweepMarks.length * 1.15,
    });
    return { x: brushX, y: brushY, ux, uy, added: true };
  }
  return { x: brushX, y: brushY, ux, uy, added: false };
}

/** Archive the active delivery's brush trail into persistent end-long polished ice tracks. */
export function archivePolishLaneForEnd(polishedLanes, sweepMarks, team) {
  if (!sweepMarks || sweepMarks.length < 4) return;
  const sampled = [];
  for (let i = 0; i < sweepMarks.length; i += 2) {
    const m = sweepMarks[i];
    sampled.push({ x: m.x, y: m.y, ux: m.ux, uy: m.uy, heat: m.heat });
  }
  const last = sweepMarks[sweepMarks.length - 1];
  if (sampled[sampled.length - 1] !== last) {
    sampled.push({ x: last.x, y: last.y, ux: last.ux, uy: last.uy, heat: last.heat });
  }
  polishedLanes.push({ team, points: sampled, strength: 0.72 });
  if (polishedLanes.length > 6) polishedLanes.shift();
}

/**
 * Sample residual ice-polish factor (0..0.28) at world (x, y) from earlier swept lanes in this end.
 * Subsequent stones sliding across a previously swept line experience slightly faster, straighter ice.
 */
export function sampleResidualIcePolish(polishedLanes, x, y) {
  if (!polishedLanes || polishedLanes.length === 0) return 0;
  if (x < SHEET.nearHogX || x > SHEET.backX) return 0;

  let best = 0;
  const radiusSq = 0.34 * 0.34;
  for (const lane of polishedLanes) {
    for (const pt of lane.points) {
      const dx = x - pt.x;
      const dy = y - pt.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < radiusSq) {
        const proximity = 1 - Math.sqrt(dSq) / 0.34;
        const val = proximity * lane.strength * 0.28;
        if (val > best) best = val;
      }
    }
  }
  return best;
}

/** Compute live sweep telemetry gain (carry meters & curl reduction %) for HUD and ice callouts. */
export function computeSweepLineBendMetrics(sweepIntensity) {
  const clamped = Math.max(0, Math.min(1, sweepIntensity));
  const carryMeters = clamped > 0.05 ? 0.65 + clamped * 1.95 : 0;
  const curlCutPct = Math.round(clamped * (1 - PHYSICS.sweepCurlFactor) * 100);
  return { carryMeters, curlCutPct };
}
