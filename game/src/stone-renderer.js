// Granite stone, brush trail, dual-sweeper brooms, collision particles & brass caliper renderer.

import { MATCH, SHEET, STONE, TEAMS } from './constants.js';
import { isFreeGuardZoneActive, isInFreeGuardZone, measureHouseStones } from './curling-rules.js';

/** Render the dotted un-swept baseline arc showing how sweeping visibly bends the stone's curl line. */
export function renderUnsweptComparisonArc(ctx, state, isZoomed) {
  if (state.phase !== 'sliding') return;
  if (!state.unsweptReferencePath || state.unsweptReferencePath.length < 3) return;
  if (!state.sweepMarks || state.sweepMarks.length < 2) return;

  const pts = state.unsweptReferencePath;
  ctx.save();
  ctx.setLineDash([0.22, 0.18]);
  ctx.lineWidth = isZoomed ? 0.055 : 0.065;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  if (isZoomed) {
    const endPt = pts[pts.length - 1];
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.arc(endPt.x, endPt.y, STONE.radius * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const lx = endPt.x;
    const ly = endPt.y - 0.42;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.roundRect(lx - 0.72, ly - 0.15, 1.44, 0.30, 0.08);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = '800 0.17px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UN-SWEPT LINE', lx, ly + 0.01);

    // Contrasting swept-path gain badge below the active broom trail
    if (state.sweepIntensity > 0.25 && state.sweepMarks && state.sweepMarks.length > 6) {
      const mid = state.sweepMarks[Math.floor(state.sweepMarks.length * 0.58)];
      const sx = mid.x;
      const sy = mid.y + 0.54;
      ctx.fillStyle = 'rgba(20, 17, 15, 0.92)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
      ctx.lineWidth = 0.025;
      ctx.beginPath();
      ctx.roundRect(sx - 1.24, sy - 0.16, 2.48, 0.32, 0.08);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#bae6fd';
      ctx.fillText('SWEPT +2.5m · -58% CURL', sx, sy + 0.01);
    }
  }
  ctx.restore();
}

/** Render a smooth melted-pebble brush trail ribbon with crisp perpendicular broom-bristle marks. */
export function renderSweepTrail(ctx, marks, isZoomed) {
  if (!marks || marks.length < 2) return;

  const first = marks[0];
  const last = marks[marks.length - 1];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const outerGrad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
  outerGrad.addColorStop(0, 'rgba(56, 189, 248, 0.10)');
  outerGrad.addColorStop(0.55, 'rgba(14, 165, 233, 0.34)');
  outerGrad.addColorStop(1, 'rgba(14, 165, 233, 0.56)');

  ctx.strokeStyle = outerGrad;
  ctx.lineWidth = isZoomed ? 0.58 : 0.64;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < marks.length; i++) ctx.lineTo(marks[i].x, marks[i].y);
  ctx.stroke();

  const innerGrad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
  innerGrad.addColorStop(0, 'rgba(224, 247, 255, 0.15)');
  innerGrad.addColorStop(0.6, 'rgba(224, 247, 255, 0.52)');
  innerGrad.addColorStop(1, 'rgba(255, 255, 255, 0.84)');

  ctx.strokeStyle = innerGrad;
  ctx.lineWidth = isZoomed ? 0.22 : 0.25;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < marks.length; i++) ctx.lineTo(marks[i].x, marks[i].y);
  ctx.stroke();

  for (let i = 1; i < marks.length; i += 2) {
    const m = marks[i];
    const frac = i / marks.length;
    const nx = -m.uy;
    const ny = m.ux;
    const alpha = (0.12 + frac * 0.42) * Math.max(0.25, m.life);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.036;
    ctx.beginPath();
    ctx.moveTo(m.x - nx * 0.24, m.y - ny * 0.24);
    ctx.lineTo(m.x + nx * 0.24, m.y + ny * 0.24);
    ctx.stroke();
  }

  ctx.restore();
}

/** Render gleaming brass curling measurement calipers and distance badges at end completion. */
export function renderEndMeasurementCalipers(ctx, state, isZoomed) {
  if (state.phase !== 'scoring' && state.phase !== 'gameover') return;
  const house = measureHouseStones(state.stones);
  if (!house.counting || house.counting.length === 0) return;

  ctx.save();
  for (let i = 0; i < house.counting.length; i++) {
    const entry = house.counting[i];
    const s = entry.stone;

    ctx.strokeStyle = 'rgba(234, 179, 8, 0.72)';
    ctx.lineWidth = isZoomed ? 0.042 : 0.05;
    ctx.setLineDash([0.14, 0.1]);
    ctx.beginPath();
    ctx.arc(SHEET.teeX, SHEET.centerY, entry.dist, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = isZoomed ? 0.048 : 0.055;
    ctx.beginPath();
    ctx.moveTo(SHEET.teeX, SHEET.centerY);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = isZoomed ? 0.075 : 0.09;
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE.radius * 1.28, 0, Math.PI * 2);
    ctx.stroke();

    if (isZoomed) {
      const bx = s.x;
      const by = s.y - STONE.radius - 0.24;
      const tag = `#${i + 1} · ${entry.cm}cm`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.roundRect(bx - 0.56, by - 0.16, 1.12, 0.32, 0.08);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = '800 0.19px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx, by + 0.01);
    }
  }

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(SHEET.teeX, SHEET.centerY, 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Render speckled Ailsa Craig granite stones with rotating gooseneck handles, shadows & halos. */
export function renderGraniteStones(ctx, state, isZoomed) {
  const house = measureHouseStones(state.stones);
  const shotRockId = house.ranked.length > 0 ? house.ranked[0].stone.id : null;
  const fgzActive = isFreeGuardZoneActive(state.stonesThrownInEnd + (state.phase === 'aiming' ? 1 : 0));

  const renderList = [...state.stones];
  if (state.phase === 'aiming' && state.stonesRemaining[state.currentTeam] > 0) {
    renderList.push({
      id: '__hack_ready__',
      team: state.currentTeam,
      x: SHEET.hackX,
      y: SHEET.centerY,
      angle: state.aimAngle,
      moving: false,
      outOfPlay: false,
      stoneIndex: MATCH.stonesPerTeam - state.stonesRemaining[state.currentTeam] + 1,
      isReadyInHack: true,
    });
  }

  for (const s of renderList) {
    if (s.outOfPlay) continue;
    const t = TEAMS[s.team];
    const r = STONE.radius;

    ctx.save();
    ctx.translate(s.x, s.y);

    if (s.moving && !s.isReadyInHack) {
      const spd = Math.hypot(s.vx || 0, s.vy || 0);
      if (spd > 0.6) {
        const ux = (s.vx || 0) / spd;
        const uy = (s.vy || 0) / spd;
        const tailLen = Math.min(1.4, spd * 0.28);
        const wake = ctx.createLinearGradient(0, 0, -ux * tailLen, -uy * tailLen);
        wake.addColorStop(0, t.glow);
        wake.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = wake;
        ctx.lineWidth = r * 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-ux * tailLen, -uy * tailLen);
        ctx.stroke();
      }
    }

    if (s.id === shotRockId && state.phase !== 'scoring' && state.phase !== 'gameover') {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = isZoomed ? 0.052 : 0.065;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (fgzActive && !s.isReadyInHack && isInFreeGuardZone(s) && isZoomed) {
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.72)';
      ctx.lineWidth = 0.04;
      ctx.setLineDash([0.09, 0.07]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
    ctx.beginPath();
    ctx.arc(0.045, 0.055, r * 1.03, 0, Math.PI * 2);
    ctx.fill();

    const granGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    granGrad.addColorStop(0.0, '#cbd5e1');
    granGrad.addColorStop(0.58, '#7b8aa0');
    granGrad.addColorStop(0.86, '#475569');
    granGrad.addColorStop(1.0, '#1e293b');
    ctx.fillStyle = granGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (isZoomed) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let k = 0; k < 7; k++) {
        const a = s.angle + k * 0.91 + (s.stoneIndex || 1);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84, 0.015, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const teamGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.06, 0, 0, r * 0.72);
    teamGrad.addColorStop(0, t.bright);
    teamGrad.addColorStop(0.7, t.primary);
    teamGrad.addColorStop(1, t.dark);
    ctx.fillStyle = teamGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(s.angle);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.beginPath();
    ctx.roundRect(-0.042, -0.125, 0.09, 0.25, 0.036);
    ctx.fill();

    ctx.fillStyle = t.dark;
    ctx.strokeStyle = t.highlight;
    ctx.lineWidth = 0.016;
    ctx.beginPath();
    ctx.roundRect(-0.044, -0.135, 0.088, 0.24, 0.038);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, -0.065, 0.032, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (s.id === state.activeStoneId && s.moving) {
      ctx.strokeStyle = state.sweepIntensity > 0.1 ? '#38bdf8' : 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 0.042;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

/** Render granite collision shockwave rings and sparkling ice-frost spray particles. */
export function renderFrostAndImpacts(ctx, state, isZoomed) {
  for (const imp of state.impacts) {
    const progress = 1 - imp.life;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 245, 210, ${(imp.life * 0.95).toFixed(2)})`;
    ctx.lineWidth = (isZoomed ? 0.065 : 0.08) * imp.life + 0.02;
    ctx.beginPath();
    ctx.arc(imp.x, imp.y, 0.18 + progress * (0.75 + imp.intensity * 0.55), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 255, ${(imp.life * 0.65).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(imp.x, imp.y, 0.16 * imp.life + 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const p of state.frostParticles) {
    ctx.save();
    const alpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.kind === 'spark'
      ? `rgba(254, 240, 138, ${alpha.toFixed(2)})`
      : `rgba(224, 247, 255, ${(alpha * 0.85).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Render dual synchronized curling brooms actively scrubbing ahead of the sliding stone. */
export function renderDualSweepers(ctx, state, isZoomed) {
  if (state.phase !== 'sliding') return;
  if (!state.sweeping && state.sweepIntensity < 0.12) return;
  const active = state.stones.find((s) => s.id === state.activeStoneId);
  if (!active || !active.moving || active.outOfPlay) return;

  const spd = Math.hypot(active.vx, active.vy);
  const ux = spd > 0.01 ? active.vx / spd : 1;
  const uy = spd > 0.01 ? active.vy / spd : 0;
  const nx = -uy;
  const ny = ux;

  const phase = state.frozenShot ? 0.65 : state.elapsedTime * 22;
  const scrubOffset = Math.sin(phase) * 0.24;

  const brooms = [
    { ahead: 0.56, lateral: -0.18 + scrubOffset, handleDir: -1 },
    { ahead: 0.86, lateral: 0.18 - scrubOffset, handleDir: 1 },
  ];

  for (const b of brooms) {
    const bx = active.x + ux * b.ahead + nx * b.lateral;
    const by = active.y + uy * b.ahead + ny * b.lateral;
    const angle = Math.atan2(uy, ux);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.18, 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0369a1';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    ctx.roundRect(-0.085, -0.24, 0.17, 0.48, 0.055);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = isZoomed ? 0.055 : 0.065;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0.28, b.handleDir * 0.92);
    ctx.stroke();

    ctx.strokeStyle = TEAMS[active.team].primary;
    ctx.lineWidth = isZoomed ? 0.068 : 0.075;
    ctx.beginPath();
    ctx.moveTo(0.16, b.handleDir * 0.54);
    ctx.lineTo(0.26, b.handleDir * 0.86);
    ctx.stroke();

    ctx.restore();
  }
}
