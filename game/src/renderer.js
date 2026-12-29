import { SHEET, STONE, TEAMS } from './constants.js';
import { evaluateHouse, predictPath } from './physics.js';

export class SheetRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = { scale: 1, offsetX: 0, offsetY: 0, width: 0, height: 0 };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(rect.width * dpr));
    const h = Math.max(240, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const padX = 28 * dpr;
    const padY = 24 * dpr;
    const scaleX = (w - padX * 2) / SHEET.length;
    const scaleY = (h - padY * 2) / SHEET.width;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = (w - SHEET.length * scale) * 0.5;
    const offsetY = (h - SHEET.width * scale) * 0.5;
    this.view = { scale, offsetX, offsetY, width: w, height: h, dpr };
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.view.dpr || 1;
    const px = (clientX - rect.left) * dpr;
    const py = (clientY - rect.top) * dpr;
    return {
      x: (px - this.view.offsetX) / this.view.scale,
      y: (py - this.view.offsetY) / this.view.scale,
    };
  }

  render(state) {
    this.resize();
    const { ctx, view } = this;
    const { width, height, scale, offsetX, offsetY } = view;

    ctx.clearRect(0, 0, width, height);

    // Arena floor backdrop
    const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.5, 40, width * 0.5, height * 0.5, width * 0.7);
    bgGrad.addColorStop(0, '#132032');
    bgGrad.addColorStop(1, '#090f18');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    this.#drawIceSheet(ctx);
    this.#drawBrushTrail(ctx, state.brushTrail);
    this.#drawAimGuide(ctx, state);
    this.#drawStones(ctx, state.stones, state.activeStoneId);
    this.#drawImpacts(ctx, state.impacts);
    this.#drawBroom(ctx, state);

    ctx.restore();

    // Live tactical House Zoom inset in bottom-left or top-left corner of arena
    this.#drawHouseInset(ctx, state);
  }

  #drawIceSheet(ctx) {
    // Wooden rink boards
    const boardPad = 0.24;
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(-boardPad, -boardPad, SHEET.length + boardPad * 2, SHEET.width + boardPad * 2);
    ctx.strokeStyle = '#6b442a';
    ctx.lineWidth = 0.08;
    ctx.strokeRect(-boardPad, -boardPad, SHEET.length + boardPad * 2, SHEET.width + boardPad * 2);

    // Main pebble ice surface
    const iceGrad = ctx.createLinearGradient(0, 0, SHEET.length, 0);
    iceGrad.addColorStop(0, '#dcecf7');
    iceGrad.addColorStop(0.5, '#e8f4fc');
    iceGrad.addColorStop(1, '#d7e9f6');
    ctx.fillStyle = iceGrad;
    ctx.fillRect(0, 0, SHEET.length, SHEET.width);

    // Subtle lengthwise ice sheen & pebble texture bands
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(0, SHEET.centerY - 0.9, SHEET.length, 1.8);

    // Club watermark under ice
    ctx.save();
    ctx.fillStyle = 'rgba(30, 64, 105, 0.08)';
    ctx.font = '700 0.72px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FROSTLINE CURLING CLUB · SHEET A', SHEET.length * 0.43, SHEET.centerY);
    ctx.restore();

    // House rings at Tee Line
    for (const ring of SHEET.houseRadii) {
      ctx.beginPath();
      ctx.arc(SHEET.teeX, SHEET.centerY, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.fill;
      ctx.fill();
      ctx.lineWidth = 0.03;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.stroke();
    }

    // Sheet lines: Center, Near Hog, Far Hog, Tee, Back
    ctx.strokeStyle = 'rgba(30, 58, 95, 0.35)';
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.moveTo(SHEET.hackX, SHEET.centerY);
    ctx.lineTo(SHEET.backX, SHEET.centerY);
    ctx.stroke();

    // Hog lines (bold red)
    for (const hx of [SHEET.nearHogX, SHEET.farHogX]) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.fillRect(hx - 0.09, 0, 0.18, SHEET.width);
    }

    // Tee line & Back line
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 0.04;
    for (const lx of [SHEET.teeX, SHEET.backX]) {
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, SHEET.width);
      ctx.stroke();
    }

    // Hack blocks on the left
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(SHEET.hackX - 0.25, SHEET.centerY - 0.35, 0.25, 0.22);
    ctx.fillRect(SHEET.hackX - 0.25, SHEET.centerY + 0.13, 0.25, 0.22);

    // Line labels
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.font = '700 0.28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HACK', SHEET.hackX, 0.36);
    ctx.fillText('HOG', SHEET.nearHogX, 0.36);
    ctx.fillText('HOG', SHEET.farHogX, 0.36);
    ctx.fillText('TEE', SHEET.teeX, 0.36);
    ctx.fillText('BACK', SHEET.backX, 0.36);
  }

  #drawBrushTrail(ctx, brushTrail) {
    if (!brushTrail || brushTrail.length < 2) return;
    for (let i = 1; i < brushTrail.length; i++) {
      const p0 = brushTrail[i - 1];
      const p1 = brushTrail[i];
      const alpha = Math.max(0.08, p1.life) * 0.55;
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      // Inner bright ice-polish core
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  #drawAimGuide(ctx, state) {
    if (state.phase !== 'aiming' || state.isAITurn) return;
    const pts = predictPath(state.aimAngle, state.weight, state.curlDir, 150);
    if (pts.length < 2) return;

    const teamColor = TEAMS[state.currentTeam].primary;
    ctx.save();
    ctx.setLineDash([0.28, 0.22]);
    ctx.lineWidth = 0.075;
    ctx.strokeStyle = teamColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
    ctx.restore();

    // Ghost landing marker
    const last = pts[pts.length - 1];
    ctx.save();
    ctx.strokeStyle = teamColor;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.arc(last.x, last.y, STONE.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  #drawStones(ctx, stones, activeStoneId) {
    for (const s of stones) {
      if (s.outOfPlay) continue;
      const t = TEAMS[s.team];

      ctx.save();
      ctx.translate(s.x, s.y);

      // Soft drop shadow on ice
      ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.beginPath();
      ctx.arc(0.03, 0.04, STONE.radius * 1.03, 0, Math.PI * 2);
      ctx.fill();

      // Granite outer ring
      const granGrad = ctx.createRadialGradient(-0.04, -0.04, 0.02, 0, 0, STONE.radius);
      granGrad.addColorStop(0, '#94a3b8');
      granGrad.addColorStop(0.7, '#64748b');
      granGrad.addColorStop(1, '#334155');
      ctx.fillStyle = granGrad;
      ctx.beginPath();
      ctx.arc(0, 0, STONE.radius, 0, Math.PI * 2);
      ctx.fill();

      // Team striking band
      ctx.fillStyle = t.primary;
      ctx.beginPath();
      ctx.arc(0, 0, STONE.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // Rotating handle
      ctx.rotate(s.angle);
      ctx.fillStyle = t.dark;
      ctx.beginPath();
      ctx.roundRect(-0.032, -0.095, 0.064, 0.19, 0.025);
      ctx.fill();

      ctx.fillStyle = t.light;
      ctx.beginPath();
      ctx.arc(0, -0.045, 0.024, 0, Math.PI * 2);
      ctx.fill();

      // Active stone highlight ring
      if (s.id === activeStoneId && s.moving) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 0.035;
        ctx.beginPath();
        ctx.arc(0, 0, STONE.radius * 1.24, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  #drawImpacts(ctx, impacts) {
    for (const imp of impacts) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${imp.life.toFixed(2)})`;
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.arc(imp.x, imp.y, (1 - imp.life) * 0.75 + 0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  #drawBroom(ctx, state) {
    if (state.phase !== 'sliding' || !state.sweeping) return;
    const active = state.stones.find((s) => s.id === state.activeStoneId);
    if (!active || !active.moving) return;

    const bx = state.sweepPos ? state.sweepPos.x : active.x + 0.55;
    const by = state.sweepPos ? state.sweepPos.y : active.y;
    const wobble = Math.sin(performance.now() * 0.035) * 0.16;

    ctx.save();
    ctx.translate(bx, by + wobble);
    ctx.rotate(-0.35);

    // Broom head
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.roundRect(-0.08, -0.24, 0.16, 0.48, 0.05);
    ctx.fill();
    ctx.stroke();

    // Broom handle
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0.85, -0.45);
    ctx.stroke();
    ctx.restore();
  }

  #drawHouseInset(ctx, state) {
    const { width, height, dpr = 1 } = this.view;
    const size = Math.min(186 * dpr, height * 0.42);
    const x0 = 18 * dpr;
    const y0 = height - size - 18 * dpr;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, 12 * dpr);
    ctx.fillStyle = 'rgba(13, 21, 33, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(86, 204, 242, 0.42)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();
    ctx.clip();

    const cx = x0 + size * 0.5;
    const cy = y0 + size * 0.54;
    const zoomScale = (size * 0.39) / SHEET.houseRadii[0].r;

    // Ice background
    ctx.fillStyle = '#e2eff9';
    ctx.fillRect(x0, y0, size, size);

    // Rings
    for (const ring of SHEET.houseRadii) {
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r * zoomScale, 0, Math.PI * 2);
      ctx.fillStyle = ring.fill;
      ctx.fill();
    }

    // Tee & center crosshairs
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 + size, cy);
    ctx.moveTo(cx, y0);
    ctx.lineTo(cx, y0 + size);
    ctx.stroke();

    // Stones in/near house
    for (const s of state.stones) {
      if (s.outOfPlay) continue;
      const dx = (s.x - SHEET.teeX) * zoomScale;
      const dy = (s.y - SHEET.centerY) * zoomScale;
      if (Math.abs(dx) > size * 0.6 || Math.abs(dy) > size * 0.6) continue;
      const t = TEAMS[s.team];
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, STONE.radius * zoomScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.primary;
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, STONE.radius * zoomScale * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inset header label
    const evalHouse = evaluateHouse(state.stones);
    ctx.fillStyle = 'rgba(11, 17, 26, 0.85)';
    ctx.fillRect(x0, y0, size, 22 * dpr);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 ${10 * dpr}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = evalHouse.team
      ? `HOUSE · ${TEAMS[evalHouse.team].name} +${evalHouse.points}`
      : 'HOUSE · EMPTY';
    ctx.fillText(label, x0 + 8 * dpr, y0 + 11 * dpr);
    ctx.restore();
  }
}
