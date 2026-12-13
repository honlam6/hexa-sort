// 2.5D Glossy Rounded Hex Canvas Renderer with Offscreen Sprite Caching & Colorblind Symbols

import { COLORS, ASPECT_Y } from '../core/constants.js';
import { axialToPixel } from '../core/hexMath.js';
import { getTopRunCount } from '../core/mergeEngine.js';

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class HexRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layout = {
      width: 360,
      height: 540,
      dpr: 1,
      hexR: 32,
      tileThick: 5.5,
      boardCenterX: 180,
      boardCenterY: 220,
      trayY: 460,
      trayCenters: [70, 180, 290]
    };
    this.sortedCellsCache = [];
    this.tileSpriteCache = new Map();
    this.tileSpriteKey = '';
  }

  refreshSortedCells(cells) {
    this.sortedCellsCache = Array.from(cells.values()).sort((a, b) => a.y - b.y);
  }

  recomputeLayout(cells) {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const layout = this.layout;
    layout.width = Math.max(260, rect.width);
    layout.height = Math.max(360, rect.height);
    layout.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this.canvas.width = Math.round(layout.width * layout.dpr);
    this.canvas.height = Math.round(layout.height * layout.dpr);
    this.ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const cell of cells.values()) {
      const p = axialToPixel(cell.q, cell.r, 1, 0, 0);
      if (p.x - 1 < minX) minX = p.x - 1;
      if (p.x + 1 > maxX) maxX = p.x + 1;
      if (p.y - ASPECT_Y < minY) minY = p.y - ASPECT_Y;
      if (p.y + ASPECT_Y > maxY) maxY = p.y + ASPECT_Y;
    }
    if (!isFinite(minX)) {
      minX = -3; maxX = 3; minY = -3; maxY = 3;
    }

    const boardSpanX = maxX - minX;
    const boardSpanY = maxY - minY;
    const trayAreaH = Math.min(126, Math.max(96, layout.height * 0.22));
    const availW = layout.width - 22;
    const availH = layout.height - trayAreaH - 30;

    const rByW = availW / (boardSpanX * 1.03);
    const rByH = availH / (boardSpanY * 1.06);
    layout.hexR = Math.max(20, Math.min(44, Math.min(rByW, rByH)));
    layout.tileThick = Math.max(4.0, Math.min(6.4, layout.hexR * 0.165));

    const midNormX = (minX + maxX) * 0.5;
    const midNormY = (minY + maxY) * 0.5;
    layout.boardCenterX = layout.width * 0.5 - midNormX * layout.hexR;
    layout.boardCenterY = (layout.height - trayAreaH) * 0.52 - midNormY * layout.hexR + 6;

    for (const cell of cells.values()) {
      const pos = axialToPixel(cell.q, cell.r, layout.hexR, layout.boardCenterX, layout.boardCenterY);
      cell.x = pos.x;
      cell.y = pos.y;
    }

    layout.trayY = layout.height - trayAreaH * 0.44;
    const traySpread = Math.min(layout.width * 0.31, layout.hexR * 3.15);
    layout.trayCenters = [
      layout.width * 0.5 - traySpread,
      layout.width * 0.5,
      layout.width * 0.5 + traySpread
    ];

    this.refreshSortedCells(cells);
  }

  traceRoundedHex(c, cx, cy, r, cornerR, squashY) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i;
      pts.push({
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle) * squashY
      });
    }

    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const prev = pts[(i + 5) % 6];
      const curr = pts[i];
      const next = pts[(i + 1) % 6];

      const v1x = prev.x - curr.x;
      const v1y = prev.y - curr.y;
      const len1 = Math.hypot(v1x, v1y);
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const len2 = Math.hypot(v2x, v2y);

      const cr = Math.min(cornerR, len1 * 0.35, len2 * 0.35);
      const p1x = curr.x + (v1x / len1) * cr;
      const p1y = curr.y + (v1y / len1) * cr;
      const p2x = curr.x + (v2x / len2) * cr;
      const p2y = curr.y + (v2y / len2) * cr;

      if (i === 0) c.moveTo(p1x, p1y);
      else c.lineTo(p1x, p1y);
      c.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
    }
    c.closePath();
  }

  drawBoardSlot(cell, score, isHovered, isSwapSelected) {
    const ctx = this.ctx;
    const r = this.layout.hexR * 0.94;
    const corner = r * 0.22;

    this.traceRoundedHex(ctx, cell.x, cell.y + 3, r, corner, ASPECT_Y);
    ctx.fillStyle = 'rgba(12, 18, 38, 0.34)';
    ctx.fill();

    this.traceRoundedHex(ctx, cell.x, cell.y, r, corner, ASPECT_Y);
    if (cell.unlockGoal > 0) {
      ctx.fillStyle = 'rgba(26, 33, 56, 0.62)';
    } else if (isHovered) {
      ctx.fillStyle = 'rgba(130, 232, 255, 0.38)';
    } else {
      ctx.fillStyle = 'rgba(218, 228, 255, 0.22)';
    }
    ctx.fill();

    ctx.lineWidth = isHovered || isSwapSelected ? 2.6 : 1.2;
    ctx.strokeStyle = isHovered
      ? '#7bf2ff'
      : isSwapSelected
        ? '#ffd426'
        : cell.unlockGoal > 0
          ? 'rgba(255, 255, 255, 0.14)'
          : 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();

    if (cell.unlockGoal > 0) {
      const remain = Math.max(0, cell.unlockGoal - score);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (r >= 25) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = `700 ${Math.round(r * 0.42)}px sans-serif`;
        ctx.fillText('🔒', cell.x, cell.y - r * 0.22);
        ctx.fillStyle = '#ffe57f';
        ctx.font = `800 ${Math.round(r * 0.33)}px -apple-system, sans-serif`;
        ctx.fillText(`消${remain}解锁`, cell.x, cell.y + r * 0.28);
      } else {
        const label = `🔒${remain}`;
        ctx.font = `800 ${Math.max(10, Math.round(r * 0.42))}px -apple-system, sans-serif`;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(15, 20, 42, 0.85)';
        ctx.strokeText(label, cell.x, cell.y);
        ctx.fillStyle = '#ffe57f';
        ctx.fillText(label, cell.x, cell.y);
      }
      ctx.restore();
    }
  }

  drawTileShape(c, x, y, r, colorIdx, thick, scaleX, scaleY) {
    const col = COLORS[colorIdx] || COLORS[0];
    const corner = r * 0.22;

    c.save();
    c.translate(x, y);
    c.scale(scaleX, scaleY);

    this.traceRoundedHex(c, 0, thick, r, corner, ASPECT_Y);
    const sideGrad = c.createLinearGradient(-r, 0, r, 0);
    sideGrad.addColorStop(0, col.sideDark);
    sideGrad.addColorStop(0.5, col.side);
    sideGrad.addColorStop(1, col.sideDark);
    c.fillStyle = sideGrad;
    c.fill();

    this.traceRoundedHex(c, 0, 0, r, corner, ASPECT_Y);
    const topGrad = c.createLinearGradient(-r * 0.5, -r * 0.7, r * 0.6, r * 0.7);
    topGrad.addColorStop(0, col.topHi);
    topGrad.addColorStop(0.45, col.top);
    topGrad.addColorStop(1, col.side);
    c.fillStyle = topGrad;
    c.fill();

    c.lineWidth = 1.2;
    c.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    c.stroke();

    c.restore();
  }

  buildTileSprite(colorIdx) {
    const r = this.layout.hexR * 0.87;
    const thick = this.layout.tileThick;
    const pad = 4;
    const dpr = this.layout.dpr;
    const cssW = 2 * r + pad * 2;
    const cssH = 2 * r * ASPECT_Y + thick + pad * 2;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(cssW * dpr));
    cv.height = Math.max(1, Math.ceil(cssH * dpr));
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawTileShape(c, pad + r, pad + r * ASPECT_Y, r, colorIdx, thick, 1, 1);
    return { canvas: cv, cssW, cssH, offX: pad + r, offY: pad + r * ASPECT_Y };
  }

  getTileSprite(colorIdx) {
    const key = this.layout.hexR.toFixed(2) + '|' + this.layout.tileThick.toFixed(2) + '|' + this.layout.dpr;
    if (key !== this.tileSpriteKey) {
      this.tileSpriteCache.clear();
      this.tileSpriteKey = key;
    }
    let sp = this.tileSpriteCache.get(colorIdx);
    if (!sp) {
      sp = this.buildTileSprite(colorIdx);
      this.tileSpriteCache.set(colorIdx, sp);
    }
    return sp;
  }

  drawSingleTile(x, y, r, colorIdx, thick, scaleX = 1, scaleY = 1) {
    const baseR = this.layout.hexR * 0.87;
    const k = baseR > 0 ? r / baseR : 0;
    if (k > 0.05 && Math.abs(k - thick / this.layout.tileThick) < 0.02) {
      const sp = this.getTileSprite(colorIdx);
      this.ctx.save();
      this.ctx.translate(x, y);
      this.ctx.scale(scaleX * k, scaleY * k);
      this.ctx.drawImage(sp.canvas, -sp.offX, -sp.offY, sp.cssW, sp.cssH);
      this.ctx.restore();
      return;
    }
    this.drawTileShape(this.ctx, x, y, r, colorIdx, thick, scaleX, scaleY);
  }

  drawStack(x, y, stack, scale = 1, bounce = 0, showShadow = true, isSelected = false, colorblindMode = false) {
    if (!stack.length) return;
    const ctx = this.ctx;
    const r = this.layout.hexR * 0.87 * scale;
    const thick = this.layout.tileThick * scale;

    if (showShadow) {
      ctx.save();
      this.traceRoundedHex(ctx, x, y + thick + 4, r * 1.02, r * 0.22, ASPECT_Y);
      ctx.fillStyle = 'rgba(8, 12, 28, 0.36)';
      ctx.fill();
      ctx.restore();
    }

    const bounceScaleX = 1 + Math.sin(bounce * Math.PI) * 0.08;
    const bounceScaleY = 1 - Math.sin(bounce * Math.PI) * 0.06;
    const lift = isSelected ? 10 : 0;

    for (let i = 0; i < stack.length; i++) {
      const ty = y - i * thick - lift;
      this.drawSingleTile(x, ty, r, stack[i], thick, bounceScaleX, bounceScaleY);
    }

    const topCount = getTopRunCount(stack);
    const topColorIdx = stack[stack.length - 1];
    const topY = y - (stack.length - 1) * thick - lift;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (colorblindMode) {
      const sym = (COLORS[topColorIdx] || COLORS[0]).symbol;
      const symSize = Math.max(9, Math.round(r * 0.36));
      ctx.font = `700 ${symSize}px sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillText(sym, x, topY - r * 0.34);
    }

    const fontSize = Math.round(r * (colorblindMode ? 0.56 : 0.68));
    ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
    ctx.lineWidth = Math.max(3, fontSize * 0.22);
    ctx.strokeStyle = 'rgba(18, 22, 42, 0.72)';
    ctx.lineJoin = 'round';
    const numY = colorblindMode ? topY + r * 0.14 : topY + 1;
    ctx.strokeText(String(topCount), x, numY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(topCount), x, numY);
    ctx.restore();
  }

  render(state, colorblindMode = false) {
    const ctx = this.ctx;
    const layout = this.layout;
    ctx.clearRect(0, 0, layout.width, layout.height);

    const sortedCells = this.sortedCellsCache;

    for (const cell of sortedCells) {
      const isHovered = state.drag && state.drag.hoverKey === cell.key;
      const isSwapSelected = state.swapFirstKey === cell.key;
      this.drawBoardSlot(cell, state.score, isHovered, isSwapSelected);
    }

    for (const ub of state.unlockBursts) {
      ctx.save();
      this.traceRoundedHex(ctx, ub.x, ub.y, layout.hexR * (0.9 + ub.t * 0.9), layout.hexR * 0.2, ASPECT_Y);
      ctx.strokeStyle = `rgba(139, 255, 186, ${1 - ub.t})`;
      ctx.lineWidth = 4 * (1 - ub.t);
      ctx.stroke();
      ctx.restore();
    }

    for (const cell of sortedCells) {
      if (cell.stack.length > 0) {
        const isSelected = state.swapFirstKey === cell.key;
        this.drawStack(cell.x, cell.y, cell.stack, 1, cell.bounce, true, isSelected, colorblindMode);
      }
    }

    // Bottom tray glow backdrop
    ctx.save();
    const trayPanelY = layout.trayY - layout.hexR * 1.25;
    const grad = ctx.createLinearGradient(0, trayPanelY, 0, layout.height);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(1, 'rgba(15, 20, 40, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, trayPanelY, layout.width, layout.height - trayPanelY);
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const slot = state.tray[i];
      const cx = layout.trayCenters[i];
      const cy = layout.trayY;

      ctx.save();
      this.traceRoundedHex(ctx, cx, cy + 4, layout.hexR * 0.86, layout.hexR * 0.2, ASPECT_Y);
      ctx.fillStyle = 'rgba(10, 16, 36, 0.16)';
      ctx.fill();
      ctx.restore();

      if (slot) {
        const s = easeOutCubic(slot.popScale) * 0.94;
        this.drawStack(cx, cy, slot.stack, s, 0, true, false, colorblindMode);
      }
    }

    for (const ft of state.flyingTiles) {
      if (ft.delay > 0) continue;
      const p = easeInOutQuad(Math.min(1, ft.t));
      const x = ft.sx + (ft.ex - ft.sx) * p;
      const linearY = ft.sy + (ft.ey - ft.sy) * p;
      const arcLift = Math.sin(p * Math.PI) * layout.hexR * 1.45;
      const flipScaleY = Math.max(0.22, Math.abs(Math.cos(p * Math.PI)));
      const r = layout.hexR * 0.87;
      this.drawSingleTile(x, linearY - arcLift, r, ft.colorIdx, layout.tileThick, 1, flipScaleY);
    }

    if (state.returning) {
      const p = easeOutCubic(Math.min(1, state.returning.t));
      const rx = state.returning.startX + (state.returning.endX - state.returning.startX) * p;
      const ry = state.returning.startY + (state.returning.endY - state.returning.startY) * p;
      this.drawStack(rx, ry, state.returning.stack, 0.96, 0, true, false, colorblindMode);
    }

    if (state.drag) {
      ctx.save();
      this.traceRoundedHex(ctx, state.drag.x, state.drag.y + 22, layout.hexR * 0.9, layout.hexR * 0.2, ASPECT_Y);
      ctx.fillStyle = 'rgba(6, 10, 24, 0.34)';
      ctx.fill();
      ctx.restore();

      this.drawStack(state.drag.x, state.drag.y, state.drag.stack, state.drag.scale, 0, false, false, colorblindMode);
    }

    for (const p of state.particles) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      this.traceRoundedHex(ctx, 0, 0, p.size, p.size * 0.25, 1);
      ctx.fill();
      ctx.restore();
    }

    for (const pop of state.popups) {
      const progress = pop.life / pop.maxLife;
      const alpha = progress < 0.7 ? 1 : (1 - progress) / 0.3;
      const yOff = easeOutCubic(progress) * 44;
      const popScale = pop.scale * (progress < 0.18 ? 0.7 + (progress / 0.18) * 0.4 : 1.0);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(pop.x, pop.y - yOff);
      ctx.scale(popScale, popScale);
      ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 20, 42, 0.8)';
      ctx.lineJoin = 'round';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }
}
