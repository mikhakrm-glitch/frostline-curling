// Top-down animated curlers: dual parkas sweeping ahead of sliding stones, Skip calling target & hack deliverer.

import { SHEET, TEAMS } from './constants.js';

/** Render a top-down curling athlete figure with jacket, shoulders, knit hat & outstretched broom arm. */
function drawCurlerFigure(ctx, x, y, facingAngle, teamColors, phase, role = 'sweeper') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(facingAngle);

  // Soft ice contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0.03, 0.04, 0.24, 0.30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sliding shoes / stance stride
  const stride = role === 'sweeper' ? Math.sin(phase) * 0.06 : 0.05;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(-0.08 + stride, -0.14, 0.11, 0.055, 0.1, 0, Math.PI * 2);
  ctx.ellipse(0.06 - stride, 0.14, 0.11, 0.055, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Team curling jacket torso
  const coatGrad = ctx.createLinearGradient(-0.18, -0.24, 0.18, 0.24);
  coatGrad.addColorStop(0, teamColors.bright);
  coatGrad.addColorStop(0.65, teamColors.primary);
  coatGrad.addColorStop(1, teamColors.dark);
  ctx.fillStyle = coatGrad;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 0.024;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.18, 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crisp white shoulder stripe for championship broadcast readability
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 0.032;
  ctx.beginPath();
  ctx.arc(0, 0, 0.19, -0.95, 0.95);
  ctx.stroke();

  // Knit cap / beanie head
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0.02, 0, 0.115, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = teamColors.highlight;
  ctx.beginPath();
  ctx.arc(0.01, 0, 0.052, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Render the Skip standing behind the Tee holding the target broom on the player's delivery line. */
export function renderSkipCallingTarget(ctx, state, isZoomed) {
  if (state.phase !== 'aiming' || state.isAITurn || !isZoomed) return;
  const team = TEAMS[state.currentTeam];
  const broomY = Math.max(0.7, Math.min(SHEET.width - 0.7, SHEET.centerY + Math.tan(state.aimAngle) * (SHEET.teeX - SHEET.hackX) * 0.86));
  const broomX = SHEET.teeX + 0.18;

  ctx.save();
  // Target broom pad resting on the ice
  ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
  ctx.beginPath();
  ctx.arc(broomX, broomY, 0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = team.primary;
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.roundRect(broomX - 0.06, broomY - 0.17, 0.12, 0.34, 0.04);
  ctx.fill();
  ctx.stroke();

  // Skip standing behind the back line signaling line
  const skipX = SHEET.backX - 0.22;
  const skipY = broomY + (broomY > SHEET.centerY ? -0.35 : 0.35);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 0.046;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(broomX, broomY);
  ctx.lineTo(skipX - 0.14, skipY);
  ctx.stroke();

  drawCurlerFigure(ctx, skipX, skipY, Math.PI, team, 0, 'skip');
  ctx.restore();
}

/** Render the crouched deliverer pushing out of the hack behind the ready stone. */
export function renderDelivererAtHack(ctx, state) {
  if (state.phase !== 'aiming' || state.stonesRemaining[state.currentTeam] <= 0) return;
  const team = TEAMS[state.currentTeam];
  drawCurlerFigure(ctx, SHEET.hackX - 0.44, SHEET.centerY, state.aimAngle, team, 0, 'deliverer');
}

/** Render dual animated curlers actively sweeping ahead of the sliding stone with frost plumes. */
export function renderActiveSweepTeam(ctx, state, isZoomed) {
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
  const scrubOffset = Math.sin(phase) * 0.22;
  const team = TEAMS[active.team];

  const sweepers = [
    { ahead: 0.56, lateral: -0.18 + scrubOffset, curlerLat: -0.92, handleDir: -1 },
    { ahead: 0.88, lateral: 0.18 - scrubOffset, curlerLat: 0.92, handleDir: 1 },
  ];

  for (const s of sweepers) {
    const bx = active.x + ux * s.ahead + nx * s.lateral;
    const by = active.y + uy * s.ahead + ny * s.lateral;
    const cx = active.x + ux * (s.ahead + 0.18) + nx * s.curlerLat;
    const cy = active.y + uy * (s.ahead + 0.18) + ny * s.curlerLat;
    const angle = Math.atan2(uy, ux);

    // Broom head + glowing thermal polish halo
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.20, 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0369a1';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    ctx.roundRect(-0.085, -0.24, 0.17, 0.48, 0.055);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Broom shaft connecting broom head to curler's hands
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = isZoomed ? 0.052 : 0.062;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    ctx.strokeStyle = team.primary;
    ctx.lineWidth = isZoomed ? 0.064 : 0.072;
    ctx.beginPath();
    ctx.moveTo((bx + cx) * 0.5, (by + cy) * 0.5);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.restore();

    // Animated curler figure leaning in toward the broom path
    const faceAngle = Math.atan2(by - cy, bx - cx);
    drawCurlerFigure(ctx, cx, cy, faceAngle, team, phase * (s.handleDir < 0 ? 1 : -1), 'sweeper');
  }
}
