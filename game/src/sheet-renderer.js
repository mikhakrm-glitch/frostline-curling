// Dual-view Alderwick Curling Hall renderer: full top-down sheet + synchronized 2.2x Hero House Cam.

import { CLUB, MATCH, SHEET, STONE, TEAMS } from './constants.js';
import {
  renderActiveSweepTeam,
  renderDelivererAtHack,
  renderSkipCallingTarget,
} from './curlers-and-brooms-renderer.js';
import { isFreeGuardZoneActive, measureHouseStones } from './curling-rules.js';
import { predictShotTrajectory } from './ice-physics.js';
import { buildCedarWoodCanvas, buildPebbledIceCanvas } from './ice-surface.js';
import {
  renderEndMeasurementCalipers,
  renderFrostAndImpacts,
  renderGraniteStones,
  renderSweepTrail,
  renderUnsweptComparisonArc,
} from './stone-renderer.js';

export class SheetRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cachedRinkId = null;
    this.iceCanvas = null;
    this.woodCanvas = null;
    this.woodPattern = null;

    this.fullView = { scale: 1, offsetX: 0, offsetY: 0, x0: 0, y0: 0, w: 0, h: 0, bandH: 0 };
    this.houseView = { scale: 1, offsetX: 0, offsetY: 0, x0: 0, y0: 0, w: 0, h: 0, worldMinX: 19.6, worldMaxX: 31.8 };
    this.viewport = { width: 0, height: 0, dpr: 1 };
  }

  #ensureRinkTextures(rink) {
    const id = rink ? rink.id : 'sheet3';
    if (this.cachedRinkId === id && this.iceCanvas && this.woodPattern) return;
    this.cachedRinkId = id;
    this.iceCanvas = buildPebbledIceCanvas(1700, 320, rink);
    this.woodCanvas = buildCedarWoodCanvas(256, 96, rink ? rink.woodTone : 'cedar');
    this.woodPattern = this.ctx.createPattern(this.woodCanvas, 'repeat');
  }

  /** Recompute full-sheet and synchronized 2.6x Hero House Cam viewports on resize. */
  resize(telemetryDockWidthCss = 336) {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(480, Math.floor(rect.width * dpr));
    const h = Math.max(320, Math.floor(rect.height * dpr));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const padX = 16 * dpr;
    const upperBandH = Math.round(h * 0.355);
    const sheetMarginTop = 44 * dpr;
    const sheetMarginBot = 16 * dpr;
    const availFullW = w - padX * 2;
    const availFullH = Math.max(92 * dpr, upperBandH - sheetMarginTop - sheetMarginBot);

    const fullScale = Math.min(availFullW / SHEET.length, availFullH / SHEET.width);
    const fullSheetW = SHEET.length * fullScale;
    const fullSheetH = SHEET.width * fullScale;
    const fullOffsetX = (w - fullSheetW) * 0.5;
    const fullOffsetY = sheetMarginTop + (availFullH - fullSheetH) * 0.5;

    this.fullView = {
      scale: fullScale,
      offsetX: fullOffsetX,
      offsetY: fullOffsetY,
      x0: fullOffsetX,
      y0: fullOffsetY,
      w: fullSheetW,
      h: fullSheetH,
      bandH: upperBandH,
    };

    const dockReserve = w > 760 * dpr ? (telemetryDockWidthCss + 24) * dpr : 18 * dpr;
    const houseX0 = padX;
    const houseY0 = upperBandH + 8 * dpr;
    const houseW = Math.max(280 * dpr, w - padX - dockReserve);
    const houseH = Math.max(180 * dpr, h - houseY0 - 10 * dpr);

    const visibleWorldY = 5.45;
    const houseHeaderH = 26 * dpr;
    const innerH = houseH - houseHeaderH - 6 * dpr;
    const houseScale = innerH / visibleWorldY;
    const worldSpanX = (houseW - 12 * dpr) / houseScale;
    const worldMaxX = 31.85;
    const worldMinX = Math.max(18.8, worldMaxX - worldSpanX);
    const houseOffsetX = houseX0 + 6 * dpr - worldMinX * houseScale;
    const houseOffsetY = houseY0 + houseHeaderH + innerH * 0.5 - SHEET.centerY * houseScale;

    this.houseView = {
      scale: houseScale,
      offsetX: houseOffsetX,
      offsetY: houseOffsetY,
      x0: houseX0,
      y0: houseY0,
      w: houseW,
      h: houseH,
      headerH: houseHeaderH,
      worldMinX,
      worldMaxX,
    };

    this.viewport = { width: w, height: h, dpr };
  }

  /** Map pointer coordinates from either the full sheet or Hero House Cam into logical sheet meters. */
  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.viewport.dpr || 1;
    const px = (clientX - rect.left) * dpr;
    const py = (clientY - rect.top) * dpr;

    const hv = this.houseView;
    if (px >= hv.x0 && px <= hv.x0 + hv.w && py >= hv.y0 && py <= hv.y0 + hv.h) {
      return {
        x: (px - hv.offsetX) / hv.scale,
        y: (py - hv.offsetY) / hv.scale,
        inHouseCam: true,
      };
    }

    const fv = this.fullView;
    return {
      x: (px - fv.offsetX) / fv.scale,
      y: (py - fv.offsetY) / fv.scale,
      inHouseCam: false,
    };
  }

  /** Render the complete Alderwick Curling Hall frame: upper full sheet + lower Hero House Close-Up. */
  render(state) {
    this.resize();
    this.#ensureRinkTextures(state.rink);
    const { ctx, viewport, fullView } = this;
    const { width, height, dpr } = viewport;

    let shakeX = 0;
    let shakeY = 0;
    if (state.cameraTrauma > 0.005 && !state.frozenShot) {
      const mag = state.cameraTrauma * state.cameraTrauma * 9 * dpr;
      const t = state.elapsedTime * 42;
      shakeX = Math.sin(t * 1.7) * mag;
      shakeY = Math.cos(t * 2.3) * mag * 0.7;
    }

    ctx.clearRect(0, 0, width, height);

    const rink = state.rink;
    const hallGrad = ctx.createLinearGradient(0, 0, 0, height);
    hallGrad.addColorStop(0, rink ? rink.hallBgTop : '#1e1611');
    hallGrad.addColorStop(0.38, '#16110e');
    hallGrad.addColorStop(1, rink ? rink.hallBgBot : '#100d0b');
    ctx.fillStyle = hallGrad;
    ctx.fillRect(0, 0, width, height);

    this.#drawHallArchitecture(ctx, state, dpr);

    ctx.save();
    ctx.translate(fullView.offsetX + shakeX * 0.5, fullView.offsetY + shakeY * 0.5);
    ctx.scale(fullView.scale, fullView.scale);
    this.#drawSheetContents(ctx, state, false);
    this.#drawHouseCamBracketOnFullSheet(ctx);
    ctx.restore();

    this.#drawCameraLeaderLines(ctx, dpr);
    this.#drawHeroHouseCamera(ctx, state, shakeX, shakeY, dpr);
  }

  #drawHallArchitecture(ctx, state, dpr) {
    const { width } = this.viewport;
    const fv = this.fullView;

    ctx.save();
    if (this.woodPattern) {
      ctx.fillStyle = this.woodPattern;
      ctx.fillRect(0, 0, width, fv.bandH);
    }
    ctx.fillStyle = 'rgba(18, 12, 8, 0.36)';
    ctx.fillRect(0, 0, width, fv.bandH);

    const adjIceH = Math.max(12 * dpr, fv.y0 - 24 * dpr);
    ctx.fillStyle = 'rgba(206, 232, 248, 0.16)';
    ctx.fillRect(fv.x0, 0, fv.w, adjIceH);
    ctx.strokeStyle = 'rgba(186, 152, 102, 0.35)';
    ctx.lineWidth = 1.2 * dpr;
    ctx.beginPath();
    ctx.moveTo(fv.x0, adjIceH);
    ctx.lineTo(fv.x0 + fv.w, adjIceH);
    ctx.stroke();

    ctx.fillStyle = 'rgba(229, 193, 124, 0.85)';
    ctx.font = `700 ${9 * dpr}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const rink = state.rink;
    const adjLabel = rink && rink.id === 'highland'
      ? 'CAIRNGORM LOCH  ·  LANTERN BONSPIEL'
      : rink && rink.id === 'arena'
        ? 'FROST-EDGE ARENA  ·  CHAMPIONSHIP ICE'
        : 'SHEET 2  ·  PRACTICE ICE';
    ctx.fillText(adjLabel, fv.x0 + 8 * dpr, adjIceH * 0.5);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(214, 228, 244, 0.76)';
    const spd = rink ? rink.iceSpeedSec : CLUB.iceSpeedSec;
    const temp = rink ? rink.pebbleTempC : CLUB.pebbleTempC;
    const skipName = rink && rink.rivalSkip ? rink.rivalSkip.name.toUpperCase() : 'SKIP AI';
    ctx.fillText(`ICE ${spd}s  ·  ${temp}°C PEBBLE  ·  VS ${skipName}`, fv.x0 + fv.w - 6 * dpr, adjIceH * 0.5);

    this.#drawWaitingStoneRack(ctx, fv.x0 + 12 * dpr, adjIceH + (fv.y0 - adjIceH) * 0.45, 'red', state.stonesRemaining.red, dpr);
    this.#drawWaitingStoneRack(ctx, fv.x0 + 12 * dpr, fv.y0 + fv.h + (fv.bandH - (fv.y0 + fv.h)) * 0.52, 'yellow', state.stonesRemaining.yellow, dpr);

    // Club bench & lantern accents along the right cedar walkway so top edges feel richly populated
    ctx.fillStyle = 'rgba(223, 184, 108, 0.22)';
    for (let lx = fv.x0 + 190 * dpr; lx < fv.x0 + fv.w - 40 * dpr; lx += 140 * dpr) {
      ctx.fillRect(lx, fv.y0 + fv.h + 4 * dpr, 56 * dpr, 6 * dpr);
    }

    ctx.fillStyle = 'rgba(212, 175, 106, 0.34)';
    ctx.fillRect(0, fv.bandH - 1.5 * dpr, width, 1.5 * dpr);
    ctx.restore();
  }

  #drawWaitingStoneRack(ctx, startX, centerY, team, count, dpr) {
    const t = TEAMS[team];
    const r = 4.6 * dpr;
    const gap = 12 * dpr;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 26, 0.58)';
    ctx.beginPath();
    ctx.roundRect(startX - 8 * dpr, centerY - 7 * dpr, MATCH.stonesPerTeam * gap + 48 * dpr, 14 * dpr, 4 * dpr);
    ctx.fill();

    ctx.fillStyle = t.highlight;
    ctx.font = `700 ${8 * dpr}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.short, startX - 3 * dpr, centerY + 0.5 * dpr);

    for (let i = 0; i < MATCH.stonesPerTeam; i++) {
      const cx = startX + 28 * dpr + i * gap;
      ctx.beginPath();
      ctx.arc(cx, centerY, r, 0, Math.PI * 2);
      if (i < count) {
        ctx.fillStyle = '#64748b';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, centerY, r * 0.68, 0, Math.PI * 2);
        ctx.fillStyle = t.primary;
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  #drawCameraLeaderLines(ctx, dpr) {
    const fv = this.fullView;
    const hv = this.houseView;
    const leftX = fv.offsetX + hv.worldMinX * fv.scale;
    const rightX = fv.offsetX + Math.min(SHEET.length, hv.worldMaxX) * fv.scale;
    const topY = fv.y0 + fv.h + 4 * dpr;

    ctx.save();
    ctx.strokeStyle = 'rgba(218, 179, 108, 0.28)';
    ctx.lineWidth = 1.2 * dpr;
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    ctx.beginPath();
    ctx.moveTo(leftX, topY);
    ctx.lineTo(hv.x0 + 8 * dpr, hv.y0);
    ctx.moveTo(rightX, topY);
    ctx.lineTo(hv.x0 + hv.w - 8 * dpr, hv.y0);
    ctx.stroke();
    ctx.restore();
  }

  #drawHouseCamBracketOnFullSheet(ctx) {
    const hv = this.houseView;
    const x1 = hv.worldMinX;
    const x2 = Math.min(SHEET.length, hv.worldMaxX);
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 194, 118, 0.55)';
    ctx.lineWidth = 0.06;
    ctx.setLineDash([0.32, 0.24]);
    ctx.strokeRect(x1, 0.06, x2 - x1, SHEET.width - 0.12);
    ctx.restore();
  }

  #drawHeroHouseCamera(ctx, state, shakeX, shakeY, dpr) {
    const hv = this.houseView;
    const house = measureHouseStones(state.stones);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(hv.x0, hv.y0, hv.w, hv.h, 10 * dpr);
    ctx.fillStyle = '#14110f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(223, 184, 108, 0.58)';
    ctx.lineWidth = 1.6 * dpr;
    ctx.stroke();
    ctx.clip();

    ctx.save();
    ctx.beginPath();
    ctx.rect(hv.x0, hv.y0 + hv.headerH, hv.w, hv.h - hv.headerH);
    ctx.clip();
    ctx.translate(hv.offsetX + shakeX, hv.offsetY + shakeY);
    ctx.scale(hv.scale, hv.scale);
    this.#drawSheetContents(ctx, state, true);
    ctx.restore();

    const hdrGrad = ctx.createLinearGradient(hv.x0, hv.y0, hv.x0 + hv.w, hv.y0);
    hdrGrad.addColorStop(0, '#2a1d14');
    hdrGrad.addColorStop(1, '#1a130e');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(hv.x0, hv.y0, hv.w, hv.headerH);

    ctx.fillStyle = '#e7c47a';
    ctx.font = `800 ${10.5 * dpr}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HERO HOUSE CAM  ·  2.6×  (CLICK HOUSE TO AIM)', hv.x0 + 11 * dpr, hv.y0 + hv.headerH * 0.52);

    const fgzActive = isFreeGuardZoneActive(state.stonesThrownInEnd + (state.phase === 'aiming' ? 1 : 0));
    let badgeText = house.team ? `SHOT ROCK: ${TEAMS[house.team].name} +${house.points}` : 'HOUSE OPEN';
    let badgeColor = house.team ? TEAMS[house.team].bright : '#94a3b8';

    if (state.phase === 'sliding' && state.impacts.length > 0 && !state.sweeping) {
      badgeText = 'GRANITE IMPACT — TAKEOUT IN THE 4-FOOT!';
      badgeColor = '#facc15';
    } else if (state.phase === 'sliding' && state.sweepIntensity > 0.1) {
      badgeText = 'SWEEPING ICE — HOLDING LINE & EXTENDING CARRY';
      badgeColor = '#38bdf8';
    } else if (state.phase === 'scoring' || state.phase === 'gameover') {
      badgeText = house.team
        ? `MEASURED RESULT: ${TEAMS[house.team].name} SCORES ${house.points}`
        : 'MEASURED RESULT: BLANK END (0–0)';
      badgeColor = '#facc15';
    } else if (fgzActive && state.phase === 'aiming') {
      badgeText = `${badgeText}  ·  5-ROCK FGZ PROTECTED`;
    }

    ctx.fillStyle = badgeColor;
    ctx.textAlign = 'right';
    ctx.fillText(badgeText, hv.x0 + hv.w - 11 * dpr, hv.y0 + hv.headerH * 0.52);

    ctx.strokeStyle = 'rgba(218, 179, 108, 0.28)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(hv.x0, hv.y0 + hv.headerH);
    ctx.lineTo(hv.x0 + hv.w, hv.y0 + hv.headerH);
    ctx.stroke();

    ctx.restore();
  }

  #drawSheetContents(ctx, state, isZoomed) {
    this.#drawBoardsAndIce(ctx, state, isZoomed);
    this.#drawPersistentPolishLanes(ctx, state, isZoomed);
    renderUnsweptComparisonArc(ctx, state, isZoomed);
    renderSweepTrail(ctx, state.sweepMarks, isZoomed);
    this.#drawSkipHintLine(ctx, state, isZoomed);
    this.#drawComparePlanArc(ctx, state, isZoomed);
    this.#drawAimTrajectory(ctx, state, isZoomed);
    renderDelivererAtHack(ctx, state);
    renderSkipCallingTarget(ctx, state, isZoomed);
    renderGraniteStones(ctx, state, isZoomed);
    renderEndMeasurementCalipers(ctx, state, isZoomed);
    renderFrostAndImpacts(ctx, state, isZoomed);
    renderActiveSweepTeam(ctx, state, isZoomed);
  }

  #drawPersistentPolishLanes(ctx, state, isZoomed) {
    if (!state.polishedLanes || state.polishedLanes.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const lane of state.polishedLanes) {
      if (!lane.points || lane.points.length < 2) continue;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.lineWidth = isZoomed ? 0.42 : 0.48;
      ctx.beginPath();
      ctx.moveTo(lane.points[0].x, lane.points[0].y);
      for (let i = 1; i < lane.points.length; i++) ctx.lineTo(lane.points[i].x, lane.points[i].y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = isZoomed ? 0.14 : 0.16;
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawComparePlanArc(ctx, state, isZoomed) {
    if (state.phase !== 'aiming' || !state.comparePlanPath || state.comparePlanPath.length < 3) return;
    const pts = state.comparePlanPath;
    ctx.save();
    ctx.setLineDash([0.16, 0.14]);
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.72)';
    ctx.lineWidth = isZoomed ? 0.055 : 0.068;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    if (isZoomed) {
      const endPt = pts[pts.length - 1];
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.85)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, STONE.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const lx = endPt.x - 0.15;
      const ly = endPt.y - 0.56;
      ctx.fillStyle = 'rgba(20, 17, 15, 0.92)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
      ctx.lineWidth = 0.025;
      ctx.beginPath();
      ctx.roundRect(lx - 1.18, ly - 0.16, 2.36, 0.32, 0.08);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#bae6fd';
      ctx.font = '800 0.16px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ALT: BUTTON DRAW 59%', lx, ly + 0.01);
    }
    ctx.restore();
  }

  #drawBoardsAndIce(ctx, state, isZoomed) {
    const pad = 0.18;
    ctx.fillStyle = '#3e2314';
    ctx.fillRect(-pad, -pad, SHEET.length + pad * 2, SHEET.width + pad * 2);
    ctx.strokeStyle = '#9a7144';
    ctx.lineWidth = 0.055;
    ctx.strokeRect(-pad + 0.025, -pad + 0.025, SHEET.length + pad * 2 - 0.05, SHEET.width + pad * 2 - 0.05);

    ctx.drawImage(this.iceCanvas, 0, 0, SHEET.length, SHEET.width);

    // Subtle club pendant / lantern light pools reflected across the pebbled ice
    const lampTint = state.rink ? state.rink.lampColor : 'rgba(255, 246, 224, 0.11)';
    for (const lampX of [6.5, 15.8, 25.5, SHEET.teeX]) {
      const lamp = ctx.createRadialGradient(lampX, SHEET.centerY, 0.15, lampX, SHEET.centerY, 3.2);
      lamp.addColorStop(0, lampTint);
      lamp.addColorStop(1, 'rgba(255, 246, 224, 0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(lampX - 3.2, 0, 6.4, SHEET.width);
    }

    const fgzActive = isFreeGuardZoneActive(state.stonesThrownInEnd + (state.phase === 'aiming' ? 1 : 0));
    if (fgzActive) {
      ctx.save();
      ctx.fillStyle = 'rgba(245, 196, 81, 0.065)';
      ctx.fillRect(SHEET.farHogX, 0, SHEET.teeX - SHEET.farHogX, SHEET.width);
      ctx.fillStyle = 'rgba(146, 98, 16, 0.42)';
      ctx.font = `700 ${isZoomed ? 0.22 : 0.27}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('FREE GUARD ZONE', (SHEET.farHogX + SHEET.teeX - 1.95) * 0.5, SHEET.width - 0.22);
      ctx.restore();
    }

    for (const ring of SHEET.houseRadii) {
      ctx.beginPath();
      ctx.arc(SHEET.teeX, SHEET.centerY, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.fill;
      ctx.fill();
      ctx.lineWidth = 0.032;
      ctx.strokeStyle = ring.stroke;
      ctx.stroke();
    }

    const houseGlaze = ctx.createRadialGradient(
      SHEET.teeX - 0.55,
      SHEET.centerY - 0.55,
      0.1,
      SHEET.teeX,
      SHEET.centerY,
      2.1
    );
    houseGlaze.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    houseGlaze.addColorStop(0.7, 'rgba(255, 255, 255, 0.04)');
    houseGlaze.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = houseGlaze;
    ctx.beginPath();
    ctx.arc(SHEET.teeX, SHEET.centerY, 2.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(22, 46, 78, 0.36)';
    ctx.lineWidth = 0.038;
    ctx.beginPath();
    ctx.moveTo(SHEET.hackX - 0.4, SHEET.centerY);
    ctx.lineTo(SHEET.backX + 0.8, SHEET.centerY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(15, 28, 48, 0.48)';
    ctx.lineWidth = 0.04;
    for (const lx of [SHEET.teeX, SHEET.backX]) {
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, SHEET.width);
      ctx.stroke();
    }

    for (const hx of [SHEET.nearHogX, SHEET.farHogX]) {
      ctx.fillStyle = 'rgba(196, 30, 44, 0.78)';
      ctx.fillRect(hx - 0.085, 0, 0.17, SHEET.width);
    }

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(SHEET.teeX, SHEET.centerY, 0.045, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(SHEET.hackX - 0.28, SHEET.centerY - 0.38, 0.28, 0.22);
    ctx.fillRect(SHEET.hackX - 0.28, SHEET.centerY + 0.16, 0.28, 0.22);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.02;
    ctx.strokeRect(SHEET.hackX - 0.28, SHEET.centerY - 0.38, 0.28, 0.22);
    ctx.strokeRect(SHEET.hackX - 0.28, SHEET.centerY + 0.16, 0.28, 0.22);

    ctx.fillStyle = 'rgba(18, 36, 62, 0.56)';
    ctx.font = `800 ${isZoomed ? 0.24 : 0.31}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const [lbl, lx] of [['HACK', SHEET.hackX], ['HOG', SHEET.nearHogX], ['FAR HOG', SHEET.farHogX], ['TEE', SHEET.teeX], ['BACK', SHEET.backX]]) {
      ctx.fillText(lbl, lx, 0.14);
    }
  }

  #tracePath(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  }

  #drawSkipHintLine(ctx, state, isZoomed) {
    if (!state.showSkipHint || !state.skipHint || state.phase !== 'aiming') return;
    const h = state.skipHint;
    const pred = predictShotTrajectory(state.stones, state.currentTeam, h.aimAngle, h.weight, h.curlDir, 0, state.rink);
    if (pred.path.length < 2) return;
    ctx.save();
    ctx.setLineDash([0.18, 0.16]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.82)';
    ctx.lineWidth = isZoomed ? 0.065 : 0.075;
    this.#tracePath(ctx, pred.path);
    ctx.stroke();
    ctx.restore();
  }

  #drawAimTrajectory(ctx, state, isZoomed) {
    if (state.phase !== 'aiming' || state.isAITurn) return;
    const pred = predictShotTrajectory(state.stones, state.currentTeam, state.aimAngle, state.weight, state.curlDir, 0, state.rink);
    if (pred.path.length < 2) return;
    const team = TEAMS[state.currentTeam];
    ctx.save();
    ctx.setLineDash([0.28, 0.18]);
    ctx.lineWidth = isZoomed ? 0.072 : 0.088;
    ctx.strokeStyle = team.primary;
    ctx.globalAlpha = 0.88;
    this.#tracePath(ctx, pred.path);
    ctx.stroke();
    if (pred.firstImpact) {
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 0.045;
      ctx.beginPath();
      ctx.arc(pred.firstImpact.x, pred.firstImpact.y, 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (pred.struckPath.length >= 2) this.#drawArrowPath(ctx, pred.struckPath, '#f59e0b', isZoomed ? 0.075 : 0.09);
      if (pred.rollPath.length >= 2) this.#drawArrowPath(ctx, pred.rollPath, team.bright, isZoomed ? 0.068 : 0.082);
    } else {
      ctx.setLineDash([]);
      ctx.fillStyle = team.glow;
      ctx.strokeStyle = team.primary;
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.arc(pred.finalX, pred.finalY, STONE.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(pred.finalX - 0.12, pred.finalY);
      ctx.lineTo(pred.finalX + 0.12, pred.finalY);
      ctx.moveTo(pred.finalX, pred.finalY - 0.12);
      ctx.lineTo(pred.finalX, pred.finalY + 0.12);
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawArrowPath(ctx, pts, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = 0.9;
    this.#tracePath(ctx, pts);
    ctx.stroke();
    const pPrev = pts[Math.max(0, pts.length - 2)];
    const pEnd = pts[pts.length - 1];
    const ang = Math.atan2(pEnd.y - pPrev.y, pEnd.x - pPrev.x);
    ctx.beginPath();
    ctx.moveTo(pEnd.x, pEnd.y);
    ctx.lineTo(pEnd.x - 0.28 * Math.cos(ang - 0.45), pEnd.y - 0.28 * Math.sin(ang - 0.45));
    ctx.lineTo(pEnd.x - 0.28 * Math.cos(ang + 0.45), pEnd.y - 0.28 * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
