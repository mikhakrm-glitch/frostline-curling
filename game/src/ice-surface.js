// Procedural offscreen textures for pebbled curling ice, overhead floodlight sheen & oiled cedar timber.

import { CLUB, SHEET } from './constants.js';

/** Deterministic integer hash for crisp repeatable pebble and wood-grain patterns. */
function hash2D(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Build a cached high-resolution offscreen canvas of the pebbled curling sheet surface. */
export function buildPebbledIceCanvas(pixelWidth = 1700, pixelHeight = 320, rink = null) {
  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const ctx = canvas.getContext('2d');

  const tintA = rink ? rink.iceTintA : '#d7ebf8';
  const tintB = rink ? rink.iceTintB : '#e9f6fe';
  const clubText = rink ? `${rink.clubName}  ·  ${rink.sheetLabel}` : `${CLUB.name}  ·  ${CLUB.sheetLabel}`;
  const markColor = rink ? rink.iceWatermarkColor : 'rgba(25, 58, 102, 0.085)';

  // Deep translucent glacial ice base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, pixelWidth, 0);
  baseGrad.addColorStop(0.0, tintA);
  baseGrad.addColorStop(0.28, tintB);
  baseGrad.addColorStop(0.68, tintB);
  baseGrad.addColorStop(1.0, tintA);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, pixelWidth, pixelHeight);

  // Subtle cross-sheet frosty edge shading near the rink boards
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, pixelHeight);
  edgeGrad.addColorStop(0.0, 'rgba(130, 174, 212, 0.24)');
  edgeGrad.addColorStop(0.14, 'rgba(255, 255, 255, 0.0)');
  edgeGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
  edgeGrad.addColorStop(0.86, 'rgba(255, 255, 255, 0.0)');
  edgeGrad.addColorStop(1.0, 'rgba(130, 174, 212, 0.24)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, pixelWidth, pixelHeight);

  // Longitudinal ice-scraper polish bands
  for (let i = 0; i < 6; i++) {
    const y = (pixelHeight / 6) * i;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(180, 216, 240, 0.06)';
    ctx.fillRect(0, y, pixelWidth, pixelHeight / 6);
  }

  // Overhead warm-white curling hall floodlight reflections on the ice
  const lampPositions = [0.16, 0.42, 0.68, 0.86];
  for (const frac of lampPositions) {
    const lx = pixelWidth * frac;
    const ly = pixelHeight * 0.5;
    const rad = pixelHeight * 0.85;
    const lamp = ctx.createRadialGradient(lx, ly, rad * 0.04, lx, ly, rad);
    lamp.addColorStop(0, 'rgba(255, 252, 244, 0.26)');
    lamp.addColorStop(0.55, 'rgba(240, 250, 255, 0.08)');
    lamp.addColorStop(1, 'rgba(240, 250, 255, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(lx - rad, 0, rad * 2, pixelHeight);
  }

  // Frozen pebble droplets across the full sheet
  for (let i = 0; i < 3200; i++) {
    const px = hash2D(i, 11) * pixelWidth;
    const py = hash2D(i, 29) * pixelHeight;
    const r = 0.6 + hash2D(i, 47) * 1.35;
    const bright = hash2D(i, 71) > 0.45;
    ctx.fillStyle = bright ? 'rgba(255, 255, 255, 0.34)' : 'rgba(148, 190, 224, 0.20)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine skate-free stone slide micro-scratches along delivery lanes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 42; i++) {
    const sx = hash2D(i, 101) * pixelWidth * 0.8;
    const sy = pixelHeight * (0.18 + hash2D(i, 131) * 0.64);
    const len = 45 + hash2D(i, 157) * 160;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy + (hash2D(i, 173) - 0.5) * 6);
    ctx.stroke();
  }

  // Under-ice painted club crest & sheet watermark (translucent beneath ice glaze)
  const scaleX = pixelWidth / SHEET.length;
  const centerY = pixelHeight * 0.5;
  ctx.save();
  ctx.fillStyle = markColor;
  ctx.font = `800 ${Math.round(pixelHeight * 0.115)}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clubText, scaleX * 14.5, centerY - pixelHeight * 0.01);

  // Subtle decorative diamond emblem painted into mid-ice
  ctx.strokeStyle = markColor;
  ctx.lineWidth = 2;
  const emX = scaleX * 14.5;
  ctx.beginPath();
  ctx.moveTo(emX, centerY - pixelHeight * 0.28);
  ctx.lineTo(emX + pixelHeight * 0.42, centerY);
  ctx.lineTo(emX, centerY + pixelHeight * 0.28);
  ctx.lineTo(emX - pixelHeight * 0.42, centerY);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  return canvas;
}

/** Build a cached seamless warm oiled-timber pattern for rink walkways and boards. */
export function buildCedarWoodCanvas(width = 256, height = 96, tone = 'cedar') {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const palettes = {
    cedar: ['#442a1a', '#3b2416', '#4a2f1d', '#372013'],
    pine: ['#28303b', '#202731', '#2c3643', '#1c232d'],
    walnut: ['#2b2320', '#231c19', '#322825', '#1d1715'],
    maple: ['#543a24', '#49311d', '#5c4128', '#412b19'],
  };
  const tones = palettes[tone] || palettes.cedar;
  ctx.fillStyle = tones[1];
  ctx.fillRect(0, 0, width, height);

  const planks = 4;
  const plankH = height / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    ctx.fillStyle = tones[p % tones.length];
    ctx.fillRect(0, y0, width, plankH - 1);

    // Subtle wood grain fibers
    for (let g = 0; g < 12; g++) {
      const gy = y0 + hash2D(p * 17 + g, 5) * (plankH - 2);
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(255, 212, 168, 0.045)' : 'rgba(15, 8, 4, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy + (hash2D(p, g + 31) - 0.5) * 2.5);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(10, 5, 2, 0.42)';
    ctx.fillRect(0, y0 + plankH - 1, width, 1);
  }

  return canvas;
}
